"""Read-only CloudWatch checks for the deployed Thand Watch morning alarm."""
from datetime import datetime, timedelta, timezone
import json
from aws_admin import aws, require


def check(name):
    alarm = aws("cloudwatch", "describe-alarms", "--alarm-names", name)["MetricAlarms"][0]
    periods = alarm["EvaluationPeriods"]
    require(periods == alarm["DatapointsToAlarm"] == 26, "Expected 26 completed hourly buckets")
    require(alarm["Threshold"] == 1 and alarm["ComparisonOperator"] == "LessThanThreshold", "Unexpected threshold")
    queries = {q["Id"]: q for q in alarm["Metrics"]}
    require(queries["runs"]["MetricStat"]["Period"] == 3600, "Unexpected bucket size")
    schedule = aws("scheduler", "get-schedule", "--name", "SweepFunctionMorning")
    require(schedule["State"] == "ENABLED" and schedule["ScheduleExpression"] == "cron(0 9 * * ? *)"
            and schedule["ScheduleExpressionTimezone"] == "Asia/Kolkata", "Recheck morning window")
    metric = queries["runs"]["MetricStat"]["Metric"]
    require(metric["Namespace"] == "AWS/Lambda" and metric["MetricName"] == "Invocations"
            and metric["Dimensions"] == [{"Name": "FunctionName", "Value": schedule["Target"]["Arn"].split(":")[-1]}],
            "Alarm must watch the scheduled function")

    # Ask CloudWatch itself to evaluate synthetic hourly series. No data is published.
    end = datetime.now(timezone.utc).replace(minute=0, second=0, microsecond=0)
    for label, source, expected in [
        ("silence", "TIME_SERIES(0)", True),
        ("off-hours only", "IF(HOUR(TIME_SERIES(1))==14,1,0)", True),
        ("scheduled run", "IF(HOUR(TIME_SERIES(1))==3,1,0)", False),
    ]:
        series = [{"Id": "runs", "Expression": source, "Period": 3600, "ReturnData": False},
                  {"Id": "heartbeat", "Expression": queries["heartbeat"]["Expression"], "Period": 3600}]
        response = aws("cloudwatch", "get-metric-data", "--start-time", (end - timedelta(hours=periods)).isoformat(),
                       "--end-time", end.isoformat(), "--metric-data-queries", json.dumps(series))
        result = response["MetricDataResults"][0]
        require(result["StatusCode"] == "Complete" and len(result["Values"]) == periods, "Incomplete series")
        require(all(value < 1 for value in result["Values"]) == expected, label + " failed")
        print(label, "PASS")


if __name__ == "__main__":
    check("thand-watch-SweepMissing")
