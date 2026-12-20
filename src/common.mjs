import { AsyncLocalStorage } from 'node:async_hooks';
import { randomUUID } from 'node:crypto';
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, PutCommand, QueryCommand, UpdateCommand, GetCommand } from '@aws-sdk/lib-dynamodb';
import { SNSClient, PublishCommand } from '@aws-sdk/client-sns';
import { assess } from './triage.mjs';

const db = DynamoDBDocumentClient.from(new DynamoDBClient({}), { marshallOptions: { removeUndefinedValues: true } });
const sns = new SNSClient({});
const TABLE = process.env.TABLE_NAME;
const TOPIC = process.env.TOPIC_ARN;
const scope = new AsyncLocalStorage();
export async function familyFor(sub) {
  const read = async (pk, sk) => (await db.send(new GetCommand({ TableName: TABLE, Key: {pk, sk}, ConsistentRead: true }))).Item;
  const member = await read('MEMBERS', sub);
  return member?.family ? read('FAMILIES', member.family) : null;
}
export function withFamily(family, run) {
  if (!/^[a-z0-9-]{1,48}$/.test(family.sk)) throw Error('Invalid family');
  const home = family.sk === 'home';
  return scope.run({
    prefix: home ? '' : 'FAMILY#' + family.sk + '#',
    topic: home ? TOPIC : family.notifications === true && TOPIC ? TOPIC.split(':').slice(0,5).join(':') + ':thand-watch-family-' + family.sk : null
  }, run);
}
const partition = key => scope.getStore().prefix + key;
export async function scheduledSweep(hours, target) {
  const families = await allRows('FAMILIES');
  if (!families.length) throw Error('Missing family configuration');
  const flagged = [];
  for (const family of families) {
    if (target && target.family !== family.sk) continue;
    flagged.push(...await withFamily(family, () => sweep(hours, { elderId: target?.elderId })));
  }
  return flagged;
}

export async function createElder(name) {
  const id = randomUUID();
  const now = new Date().toISOString();
  const elder = { pk: partition('ELDERS'), sk: `ELDER#${id}`, id, name, age: null, location: '', photo: '', contacts: [], history: [], alerts: [], status: 'waiting', createdAt: now, lastCheckinAt: now, lastText: '', reasons: [] };
  await db.send(new PutCommand({ TableName: TABLE, Item: elder, ConditionExpression: 'attribute_not_exists(pk)' }));
  return strip(elder);
}

const istDay = ms => new Date(ms + 19800000).toISOString().slice(0, 10);

export async function listElders() {
  const elders = [];
  const today = istDay(Date.now());
  for (const item of await allRows(partition('ELDERS'))) {
    const elder = strip(item);
    if (istDay(Date.parse(elder.lastCheckinAt)) !== today && elder.lastMissedDay !== today) {
      Object.assign(elder, { status: 'waiting', lastText: '', reasons: [] });
    }
    const rows = await allRows(partition(`ELDER#${elder.id}`));
    elder.history = rows.map(toEvent).filter(Boolean).sort((a, b) => b.at.localeCompare(a.at));
    elder.alerts = elder.history.filter((event) => event.state && event.state !== 'resolved');
    elders.push(elder);
  }
  return elders.sort((a, b) => a.name.localeCompare(b.name));
}

async function allRows(pk) {
  const items = [];
  let key;
  do {
    const out = await db.send(new QueryCommand({ TableName: TABLE, KeyConditionExpression: 'pk = :p', ExpressionAttributeValues: { ':p': pk }, ConsistentRead: true, ExclusiveStartKey: key }));
    items.push(...(out.Items || []));
    key = out.LastEvaluatedKey;
  } while (key);
  return items;
}

function toEvent(row) {
  if (row.sk?.startsWith('CHECKIN#')) {
    const kind = row.kind || row.status;
    if (!kind || kind !== 'ok') return null; // Older deployments also wrote a separate ALERT row for concerns.
    return { id: row.id || row.sk, at: row.at || row.sk.slice(8), kind, message: row.message ?? row.text ?? '', ...(row.reasons ? { reasons: row.reasons } : {}) };
  }
  if (row.sk?.startsWith('ALERT#')) {
    return { id: row.id || row.sk.slice(6), at: row.at || row.sk.slice(6), kind: row.kind || 'needs_help', message: row.message || '', state: row.state || 'open', ...(row.acknowledgedAt ? { acknowledgedAt: row.acknowledgedAt } : {}), ...(row.resolvedAt ? { resolvedAt: row.resolvedAt } : {}) };
  }
  return null;
}

async function getElder(id) {
  const out = await db.send(new GetCommand({ TableName: TABLE, Key: { pk: partition('ELDERS'), sk: `ELDER#${id}` } }));
  return out.Item;
}

export async function updateProfile(body) {
  const { id, name, age, location, photo = '', contacts } = body;
  const valid = (value, limit) => typeof value === 'string' && value.length <= limit;
  if (!valid(id, 64) || !id || !valid(name, 60) || !name.trim() || !valid(location, 100) || !(age === null || (Number.isInteger(age) && age >= 1 && age <= 125)) || !valid(photo, 250000) || (photo && !/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]+=*$/.test(photo)) || !Array.isArray(contacts) || contacts.length > 8 || contacts.some((c) => !c || !valid(c.name, 60) || !c.name.trim() || !valid(c.relationship, 40) || !valid(c.phone, 30) || !/^\+?[\d ()-]+$/.test(c.phone) || !/^\d{7,15}$/.test(c.phone.replace(/\D/g, '')))) return { error: 'Check the profile fields. Contact numbers need 7–15 digits.' };
  const elder = await getElder(String(id));
  if (!elder) return null;
  const profile = { name: name.trim(), age, location: location.trim(), photo, contacts: contacts.map(({ name: n, relationship, phone }) => ({ name: n.trim(), relationship: relationship.trim(), phone: phone.trim() })) };
  await db.send(new UpdateCommand({ TableName: TABLE, Key: { pk: partition('ELDERS'), sk: `ELDER#${id}` }, UpdateExpression: 'SET #n = :n, #a = :a, #l = :l, #p = :p, #c = :c', ExpressionAttributeNames: { '#n': 'name', '#a':'age', '#l':'location', '#p':'photo', '#c':'contacts' }, ExpressionAttributeValues: { ':n': profile.name, ':a': profile.age, ':l': profile.location, ':p': profile.photo, ':c': profile.contacts }, ConditionExpression: 'attribute_exists(pk)' }));
  return { saved: true };
}

export async function checkin(id, text, { sos = false } = {}) {
  const elder = await getElder(id);
  if (!elder) return null;
  const now = new Date().toISOString();
  const result = assess(text, sos);
  const idForEvent = randomUUID();
  const event = { id: idForEvent, at: now, kind: result.status, message: sos ? 'SOS' : text, ...(result.status === 'ok' ? {} : { state: 'open' }), reasons: result.reasons };
  if (result.status === 'ok') await db.send(new PutCommand({ TableName: TABLE, Item: { pk: partition(`ELDER#${id}`), sk: `CHECKIN#${now}#${idForEvent}`, ...event, text: sos ? 'SOS' : text, score: result.score } }));
  await db.send(new UpdateCommand({ TableName: TABLE, Key: { pk: partition('ELDERS'), sk: `ELDER#${id}` }, UpdateExpression: 'SET #s = :s, lastCheckinAt = :t, lastText = :x, reasons = :r, #score = :c', ExpressionAttributeNames: { '#s': 'status', '#score':'score' }, ExpressionAttributeValues: { ':s': result.status, ':t': now, ':x': sos ? 'SOS' : text, ':r': result.reasons, ':c': result.score } }));

  let alertResult = { recorded: false, notification: 'not_needed' };
  if (result.status !== 'ok') alertResult = await notify(elder, event);
  return { ...result, alerted: result.status !== 'ok', ...alertResult };
}

export async function respond(elderId, id, state) {
  if (!['acknowledged', 'resolved'].includes(state)) return { error: 'invalid state' };
  if (!elderId || !id) return { error: 'missing elder or alert id' };
  const prior = state === 'acknowledged' ? 'open' : 'acknowledged';
  const now = new Date().toISOString();
  try {
    const condition = prior === 'open' ? '#s = :prior OR attribute_not_exists(#s)' : '#s = :prior';
    const updated = await db.send(new UpdateCommand({ TableName: TABLE, Key: { pk: partition(`ELDER#${elderId}`), sk: `ALERT#${id}` }, UpdateExpression: 'SET #s = :next, #t = :now', ConditionExpression: 'attribute_exists(pk) AND (' + condition + ')', ExpressionAttributeNames: { '#s': 'state', '#t': `${state}At` }, ExpressionAttributeValues: { ':next': state, ':prior': prior, ':now': now }, ReturnValues: 'ALL_NEW' }));
    return toEvent(updated.Attributes);
  } catch (err) {
    if (err.name === 'ConditionalCheckFailedException') return { conflict: true };
    throw err;
  }
}

export async function sweep(hours, { onlyWaiting = false, elderId } = {}) {
  const cutoff = Date.now() - hours * 3600 * 1000;
  const today = istDay(Date.now());
  const flagged = [];
  for (const e of await listElders()) {
    if (elderId && e.id !== elderId) continue;
    const last = new Date(e.lastCheckinAt).getTime();
    if (onlyWaiting && e.status !== 'waiting') continue;
    if ((onlyWaiting || last < cutoff) && e.lastMissedDay !== today) {
      try {
        await db.send(new UpdateCommand({ TableName: TABLE, Key: { pk: partition('ELDERS'), sk: `ELDER#${e.id}` }, UpdateExpression: 'SET #s = :s, reasons = :r, lastMissedDay = :d', ConditionExpression: '(attribute_not_exists(lastMissedDay) OR lastMissedDay <> :d) AND lastCheckinAt = :last', ExpressionAttributeNames: { '#s': 'status' }, ExpressionAttributeValues: { ':s': 'no_response', ':r': ['no check-in received'], ':d': today, ':last': e.lastCheckinAt } }));
      } catch (err) {
        if (err.name === 'ConditionalCheckFailedException') continue;
        throw err;
      }
      await notify(e, { id: randomUUID(), at: new Date().toISOString(), kind: 'no_response', message: `No response: ${e.name} has not checked in for over ${hours === 0 ? 'the daily window' : `${hours} hours`}. Please call them.`, state: 'open' });
      flagged.push(e.name);
    }
  }
  return flagged;
}

async function notify(elder, event) {
  await db.send(new PutCommand({ TableName: TABLE, Item: { pk: partition(`ELDER#${elder.id}`), sk: `ALERT#${event.id}`, ...event } }));
  const topic = scope.getStore().topic;
  if (!topic) return { recorded: true, notification: 'not_configured' };
  try {
    await sns.send(new PublishCommand({ TopicArn: topic, Subject: `Thand Watch: ${event.kind.replace('_', ' ')} - ${elder.name}`.slice(0, 99), Message: event.message }));
    return { recorded: true, notification: 'submitted' };
  } catch (err) {
    console.error('SNS publish failed', err.name);
    return { recorded: true, notification: 'failed' };
  }
}

function strip({ pk, sk, ...rest }) { return rest; }
