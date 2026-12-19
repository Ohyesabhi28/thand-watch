import { readFileSync } from 'node:fs';
import { createElder, listElders, checkin, sweep, resetAll } from './common.mjs';

const page = readFileSync(new URL('./page.html', import.meta.url), 'utf8');
// Icons exported from the Figma design, served from the bundle. Only plain file names are accepted.
const assetCache = new Map();
function asset(file) {
  if (!/^[a-z0-9-]+\.svg$/.test(file || '')) return null;
  if (!assetCache.has(file)) {
    try { assetCache.set(file, readFileSync(new URL(`./assets/${file}`, import.meta.url), 'utf8')); }
    catch { return null; }
  }
  return assetCache.get(file);
}
const json = (code, body) => ({ statusCode: code, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });

export const handler = async (event) => {
  const method = event.requestContext.http.method;
  const path = event.rawPath;
  try {
    if (method === 'GET' && path === '/') {
      return { statusCode: 200, headers: { 'content-type': 'text/html; charset=utf-8', 'x-content-type-options': 'nosniff' }, body: page };
    }
    if (method === 'GET' && path.startsWith('/assets/')) {
      const svg = asset(path.slice('/assets/'.length));
      return svg
        ? { statusCode: 200, headers: { 'content-type': 'image/svg+xml', 'cache-control': 'public, max-age=86400' }, body: svg }
        : json(404, { error: 'not found' });
    }
    const body = event.body ? JSON.parse(event.isBase64Encoded ? Buffer.from(event.body, 'base64').toString() : event.body) : {};

    if (method === 'GET' && path === '/api/elders') return json(200, await listElders());

    if (method === 'POST' && path === '/api/elders') {
      const name = String(body.name || '').trim().slice(0, 60);
      if (!name) return json(400, { error: 'name is required' });
      return json(201, await createElder(name));
    }

    if (method === 'POST' && path === '/api/checkin') {
      const text = String(body.text || '').trim().slice(0, 500);
      if (!body.elderId || !text) return json(400, { error: 'elderId and text are required' });
      const result = await checkin(String(body.elderId), text);
      return result ? json(200, result) : json(404, { error: 'unknown elder' });
    }

    // Demo helper: run the daily sweep now, flagging elders who have not answered yet.
    if (method === 'POST' && path === '/api/sweep') {
      return json(200, { flagged: await sweep(0, { onlyWaiting: true }) });
    }
    // Demo helper: clear all demo data so the video can be re-recorded from a clean state.
    if (method === 'POST' && path === '/api/reset') {
      return json(200, { deleted: await resetAll() });
    }
    return json(404, { error: 'not found' });
  } catch (err) {
    console.error(err);
    return json(err instanceof SyntaxError ? 400 : 500, { error: err instanceof SyntaxError ? 'invalid JSON' : 'server error' });
  }
};
