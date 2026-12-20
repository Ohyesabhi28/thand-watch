"""Administrator-only operations for the existing Thand Watch stack. Uses the AWS CLI profile."""
import argparse
import json
from pathlib import Path
import re
import shutil
import subprocess
import time


def aws(*args):
    raw = subprocess.check_output(["aws", *args, "--region", "ap-southeast-2", "--output", "json", "--no-cli-pager"])
    return json.loads(raw) if raw.strip() else {}


def require(condition, message):
    if not condition:
        raise SystemExit(message)


def preview(stack):
    """Package only runtime files. Always leave execution to the operator."""
    work = Path(".aws-sam") / ("private-" + str(int(time.time())))
    sweep = work / "SweepFunction"
    sweep.mkdir(parents=True)
    subprocess.run(["node", "dev/build.mjs", str(work / "ApiFunction")], check=True)
    for module in ("common", "sweep", "triage"):
        shutil.copy(Path("src") / (module + ".mjs"), sweep)
    source = Path("template.yaml").read_text(encoding="utf8")
    require(source.count("CodeUri: .") == source.count("CodeUri: src/") == 1, "Review code directories")
    source = source.replace("CodeUri: .", "CodeUri: ApiFunction/").replace("CodeUri: src/", "CodeUri: SweepFunction/")
    (work / "template.yaml").write_text(source, encoding="utf8")
    existing = aws("cloudformation", "get-template", "--stack-name", "thand-watch", "--template-stage", "Processed")["TemplateBody"]
    if isinstance(existing, str):
        existing = json.loads(existing)
    bucket = existing["Resources"]["ApiFunction"]["Properties"]["Code"]["S3Bucket"]
    packaged = work / "packaged.yaml"
    subprocess.run(["aws", "cloudformation", "package", "--region", "ap-southeast-2",
                    "--template-file", str(work / "template.yaml"), "--output-template-file", str(packaged),
                    "--s3-bucket", bucket, "--s3-prefix", "thand-watch/private"], check=True)
    aws("cloudformation", "create-change-set", "--stack-name", "thand-watch",
        "--change-set-name", work.name, "--role-arn", stack["RoleARN"],
        "--template-body", "file://" + str(packaged), "--capabilities", "CAPABILITY_IAM", "CAPABILITY_AUTO_EXPAND",
        "--parameters", *["ParameterKey=" + p["ParameterKey"] + ",UsePreviousValue=true" for p in stack["Parameters"]])
    print("Review change set", work.name, flush=True)
    for _ in range(30):
        plan = aws("cloudformation", "describe-change-set", "--stack-name", "thand-watch", "--change-set-name", work.name)
        if plan["Status"] in ("CREATE_COMPLETE", "FAILED"):
            break
        time.sleep(2)
    require(plan["Status"] == "CREATE_COMPLETE", plan.get("StatusReason", plan["Status"]))
    for change in plan["Changes"]:
        c = change["ResourceChange"]
        print(c["Action"], c["LogicalResourceId"], "replacement", c.get("Replacement", "-"))


def family_admin(args, stack):
    family = args.family
    require(re.fullmatch("[a-z0-9-]{1,48}", family or ""), "Supply a lowercase family slug")
    table = aws("cloudformation", "describe-stack-resource", "--stack-name", "thand-watch",
                "--logical-resource-id", "Table")["StackResourceDetail"]["PhysicalResourceId"]
    pool = next(p["ParameterValue"] for p in stack["Parameters"] if p["ParameterKey"] == "UserPoolId")

    def key(pk, sk):
        return {"pk": {"S": pk}, "sk": {"S": sk}}

    def put(item):
        aws("dynamodb", "put-item", "--table-name", table, "--item", json.dumps(item),
            "--condition-expression", "attribute_not_exists(pk)")

    record = key("FAMILIES", family)
    found = aws("dynamodb", "get-item", "--table-name", table, "--key", json.dumps(record), "--consistent-read")
    if args.action == "create":
        require("Item" not in found and family != "home", "Family already exists or reserved")
        put(record)
        print("Family registered. Alerts will remain in the dashboard until email is confirmed and enabled.")
        return
    require("Item" in found, "Unknown family")
    if args.action != "enable":
        require(re.fullmatch(r"[A-Za-z0-9._+%-]+@[A-Za-z0-9.-]+", args.email or ""), "Supply an email")
    if args.action == "invite":
        user = aws("cognito-idp", "admin-create-user", "--user-pool-id", pool, "--username", args.email,
                   "--user-attributes", "Name=email,Value=" + args.email, "--desired-delivery-mediums", "EMAIL")["User"]
        sub = next(a["Value"] for a in user["Attributes"] if a["Name"] == "sub")
        put(dict(key("MEMBERS", sub), family={"S": family}))
        return
    require(family != "home", "The original topic is managed separately")
    topic = aws("sns", "create-topic", "--name", "thand-watch-family-" + family)["TopicArn"]
    if args.action == "subscribe":
        aws("sns", "subscribe", "--topic-arn", topic, "--protocol", "email", "--notification-endpoint", args.email)
    else:
        subscriptions = aws("sns", "list-subscriptions-by-topic", "--topic-arn", topic)["Subscriptions"]
        confirmed = [s["Endpoint"] for s in subscriptions if s["SubscriptionArn"].startswith("arn:")]
        require(confirmed and len(confirmed) == len(subscriptions), "Wait for subscriber confirmation")
        require(all(s["Protocol"] == "email" for s in subscriptions), "Review non-email subscribers")
        print("Confirmed recipients", confirmed)
        require(input("Type the family slug to enable delivery: ") == family, "Cancelled")
        aws("dynamodb", "update-item", "--table-name", table, "--key", json.dumps(record),
            "--condition-expression", "attribute_exists(pk)", "--update-expression", "SET notifications = :yes",
            "--expression-attribute-values", json.dumps({":yes": {"BOOL": True}}))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("action", choices=["preview", "create", "invite", "subscribe", "enable"])
    parser.add_argument("family", nargs="?")
    parser.add_argument("email", nargs="?")
    args = parser.parse_args()
    stack = aws("cloudformation", "describe-stacks", "--stack-name", "thand-watch")["Stacks"][0]
    if args.action == "preview":
        preview(stack)
    else:
        family_admin(args, stack)
