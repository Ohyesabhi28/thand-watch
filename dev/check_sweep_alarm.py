"""Read-only CloudWatch regression checks for the deployed morning sweep alarm."""
from datetime import datetime, timedelta, timezone
import json

from aws_admin import aws, require


def check(name):
    alarm = aws("cloudwatch", "describe-alarms", "--alarm-names", name)["MetricAlarms"][0]
    periods = alarm["EvaluationPeriods"]
    require(periods == alarm["DatapointsToAlarm"] == 26, "Expected 26 completed hourly buckets")
    require(alarm["Threshold"] == 1 and alarm["ComparisonOperator"] == "LessThanThreshold", "Unexpected threshold")
    require(alarm["TreatMissingData"] == "breaching", "Missing invocation data must count as a missed sweep")
    require(alarm["ActionsEnabled"], "Alarm actions are disabled")

    queries = {query["Id"]: query for query in alarm["Metrics"]}
    require(queries["runs"]["MetricStat"]["Period"] == 3600, "Unexpected bucket size")
    expression = queries["heartbeat"]["Expression"]
    require(expression == "IF(HOUR(runs)==3,FILL(runs,0),0)", "Unexpected monitored time window")

    topic = aws("cloudformation", "describe-stack-resource", "--stack-name", "thand-watch",
                "--logical-resource-id", "AlertTopic")["StackResourceDetail"]["PhysicalResourceId"]
    require(alarm["AlarmActions"] == [topic], "Alarm action must remain the stack's original SNS topic")

    schedule = aws("scheduler", "get-schedule", "--name", "SweepFunctionMorning")
    require(schedule["State"] == "ENABLED"
            and schedule["ScheduleExpression"] == "cron(0 9 * * ? *)"
            and schedule["ScheduleExpressionTimezone"] == "Asia/Kolkata", "Recheck morning window")
    function_arn = schedule["Target"]["Arn"]
    function_name = function_arn.split(":function:", 1)[-1].split(":", 1)[0]
    metric = queries["runs"]["MetricStat"]["Metric"]
    require(metric["Namespace"] == "AWS/Lambda" and metric["MetricName"] == "Invocations"
            and metric["Dimensions"] == [{"Name": "FunctionName", "Value": function_name}],
            "Alarm must watch the scheduled function")

    # Ask CloudWatch to evaluate synthetic series; no metric data is published.
    end = datetime.now(timezone.utc).replace(minute=0, second=0, microsecond=0)
    scenarios = [
        ("silence", "TIME_SERIES(0)", True),
        ("off-hours only", "IF(HOUR(TIME_SERIES(1))==14,1,0)", True),
        ("scheduled run", "IF(HOUR(TIME_SERIES(1))==3,1,0)", False),
    ]
    for label, source, expected_alarm in scenarios:
        series = [
            {"Id": "runs", "Expression": source, "Period": 3600, "ReturnData": False},
            {"Id": "heartbeat", "Expression": expression, "Period": 3600},
        ]
        response = aws("cloudwatch", "get-metric-data", "--start-time",
                       (end - timedelta(hours=periods)).isoformat(), "--end-time", end.isoformat(),
                       "--metric-data-queries", json.dumps(series))
        result = next((item for item in response["MetricDataResults"] if item["Id"] == "heartbeat"), None)
        require(result is not None and result["StatusCode"] == "Complete", "Incomplete " + label + " series")
        require(len(result["Values"]) == periods, "Incomplete " + label + " datapoints")
        alarmed = all(value < 1 for value in result["Values"])
        require(alarmed == expected_alarm, label + " failed")
        print(label, "PASS")


if __name__ == "__main__":
    check("thand-watch-SweepMissing")
