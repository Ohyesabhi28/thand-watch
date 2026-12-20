// In-memory test doubles for the commands issued by src/common.mjs.
// No network, AWS credentials or real notifications.
export const rows = new Map();
export const messages = [];
export class DynamoDBClient {}
export class DynamoDBDocumentClient {
  static from() {
    return new DynamoDBDocumentClient();
  }
  async send(command) {
    return command.run();
  }
}
export class SNSClient extends DynamoDBDocumentClient {}
class Command {
  constructor(input) {
    this.input = input;
  }
}
const key = ({ pk, sk }) => JSON.stringify([pk, sk]);
export class PutCommand extends Command {
  run() {
    const item = this.input.Item;
    rows.set(key(item), structuredClone(item));
  }
}
export class GetCommand extends Command {
  run() {
    return { Item: structuredClone(rows.get(key(this.input.Key))) };
  }
}
export class QueryCommand extends Command {
  run() {
    const { ExpressionAttributeValues: v, ExclusiveStartKey: start } =
      this.input;
    const items = [...rows.values()]
      .filter((r) => r.pk === v[":p"])
      .sort((a, b) => a.sk.localeCompare(b.sk));
    // Force pagination even with tiny fixtures.
    const index = start ? items.findIndex((r) => r.sk === start.sk) + 1 : 0;
    return {
      Items: structuredClone(items.slice(index, index + 1)),
      LastEvaluatedKey: index + 1 < items.length ? items[index] : undefined,
    };
  }
}
export class UpdateCommand extends Command {
  run() {
    const {
      Key,
      ConditionExpression: condition = "",
      ExpressionAttributeValues: v,
      ExpressionAttributeNames: n = {},
      UpdateExpression,
    } = this.input;
    const item = rows.get(key(Key));
    const conflict = () => {
      throw Object.assign(new Error("conflict"), {
        name: "ConditionalCheckFailedException",
      });
    };
    if (condition.includes("AND ((#s = :prior")) {
      throw new Error("Invalid ConditionExpression: redundant parentheses");
    }
    if (!item && condition.includes("attribute_exists(pk)")) conflict();
    if (v[":prior"] && (item?.state ?? "open") !== v[":prior"]) conflict();
    if (
      v[":last"] &&
      (item.lastCheckinAt !== v[":last"] || item.lastMissedDay === v[":d"])
    )
      conflict();
    if (!item) throw Error("Unexpected update of missing item");
    for (const assignment of UpdateExpression.slice(4).split(",")) {
      const [field, value] = assignment.trim().split(" = ");
      item[n[field] || field] = v[value];
    }
    return { Attributes: structuredClone(item) };
  }
}
export class PublishCommand extends Command {
  run() {
    if (this.input.Message.includes("simulate-failure"))
      throw Error("simulated failure");
    messages.push(this.input);
  }
}
