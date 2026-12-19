import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, PutCommand, QueryCommand, UpdateCommand, GetCommand, ScanCommand, BatchWriteCommand } from '@aws-sdk/lib-dynamodb';
import { SNSClient, PublishCommand } from '@aws-sdk/client-sns';
import { triage } from './triage.mjs';

const db = DynamoDBDocumentClient.from(new DynamoDBClient({}), { marshallOptions: { removeUndefinedValues: true } });
const sns = new SNSClient({});
const TABLE = process.env.TABLE_NAME;
const TOPIC = process.env.TOPIC_ARN;

const ELDERS = 'ELDERS';

export async function createElder(name) {
  const id = Math.random().toString(36).slice(2, 10);
  const now = new Date().toISOString();
  const elder = { pk: ELDERS, sk: `ELDER#${id}`, id, name, status: 'waiting', createdAt: now, lastCheckinAt: now, lastText: '', reasons: [] };
  await db.send(new PutCommand({ TableName: TABLE, Item: elder }));
  return strip(elder);
}

export async function listElders() {
  const out = await db.send(new QueryCommand({
    TableName: TABLE, KeyConditionExpression: 'pk = :p', ExpressionAttributeValues: { ':p': ELDERS },
  }));
  const elders = (out.Items || []).map(strip);
  for (const e of elders) {
    const a = await db.send(new QueryCommand({
      TableName: TABLE, KeyConditionExpression: 'pk = :p AND begins_with(sk, :s)',
      ExpressionAttributeValues: { ':p': `ELDER#${e.id}`, ':s': 'ALERT#' }, ScanIndexForward: false, Limit: 3,
    }));
    e.alerts = (a.Items || []).map((x) => ({ at: x.at, kind: x.kind, message: x.message }));
  }
  return elders.sort((a, b) => a.name.localeCompare(b.name));
}

async function getElder(id) {
  const out = await db.send(new GetCommand({ TableName: TABLE, Key: { pk: ELDERS, sk: `ELDER#${id}` } }));
  return out.Item;
}

export async function checkin(id, text) {
  const elder = await getElder(id);
  if (!elder) return null;
  const now = new Date().toISOString();
  const result = triage(text);

  await db.send(new PutCommand({
    TableName: TABLE,
    Item: { pk: `ELDER#${id}`, sk: `CHECKIN#${now}`, at: now, text, ...result },
  }));
  await db.send(new UpdateCommand({
    TableName: TABLE, Key: { pk: ELDERS, sk: `ELDER#${id}` },
    UpdateExpression: 'SET #s = :s, lastCheckinAt = :t, lastText = :x, reasons = :r, score = :c',
    ExpressionAttributeNames: { '#s': 'status' },
    ExpressionAttributeValues: { ':s': result.status, ':t': now, ':x': text, ':r': result.reasons, ':c': result.score },
  }));

  let alerted = false;
  if (result.status !== 'ok') {
    const label = result.status === 'emergency' ? 'EMERGENCY' : 'Needs help';
    await alert(elder, result.status, `${label}: ${elder.name} said "${text}" (${result.reasons.join(', ')})`);
    alerted = true;
  }
  return { ...result, alerted };
}

// Marks elders with no recent check-in and alerts family once per missed window.
export async function sweep(hours, { onlyWaiting = false } = {}) {
  const cutoff = Date.now() - hours * 3600 * 1000;
  const flagged = [];
  for (const e of await listElders()) {
    const last = new Date(e.lastCheckinAt).getTime();
    if (onlyWaiting && e.status !== 'waiting') continue; // demo mode: only those who have not answered yet
    if (last < cutoff && e.status !== 'no_response') {
      await db.send(new UpdateCommand({
        TableName: TABLE, Key: { pk: ELDERS, sk: `ELDER#${e.id}` },
        UpdateExpression: 'SET #s = :s, reasons = :r',
        ExpressionAttributeNames: { '#s': 'status' },
        ExpressionAttributeValues: { ':s': 'no_response', ':r': ['no check-in received'] },
      }));
      await alert(e, 'no_response', `No response: ${e.name} has not checked in for over ${hours === 0 ? 'the daily window' : `${hours} hours`}. Please call them.`);
      flagged.push(e.name);
    }
  }
  return flagged;
}

// Deletes every item in the table (demo reset). Returns how many were removed.
export async function resetAll() {
  let deleted = 0; let key;
  do {
    const page = await db.send(new ScanCommand({ TableName: TABLE, ProjectionExpression: 'pk, sk', ExclusiveStartKey: key }));
    const items = page.Items || [];
    for (let i = 0; i < items.length; i += 25) {
      const chunk = items.slice(i, i + 25);
      await db.send(new BatchWriteCommand({ RequestItems: { [TABLE]: chunk.map((it) => ({ DeleteRequest: { Key: { pk: it.pk, sk: it.sk } } })) } }));
      deleted += chunk.length;
    }
    key = page.LastEvaluatedKey;
  } while (key);
  return deleted;
}

async function alert(elder, kind, message) {
  const at = new Date().toISOString();
  await db.send(new PutCommand({ TableName: TABLE, Item: { pk: `ELDER#${elder.id}`, sk: `ALERT#${at}`, at, kind, message } }));
  if (!TOPIC) return;
  try {
    await sns.send(new PublishCommand({ TopicArn: TOPIC, Subject: `Thand Watch: ${kind.replace('_', ' ')} - ${elder.name}`.slice(0, 99), Message: message }));
  } catch (err) {
    console.error('SNS publish failed', err); // the alert is still stored and shown on the dashboard
  }
}

function strip({ pk, sk, ...rest }) { return rest; }
