import { readFileSync } from 'node:fs';
import { authenticate, config } from './identity.mjs';
import { withFamily, familyFor, createElder, listElders, checkin, sweep, updateProfile, respond } from './common.mjs';

const staticFiles = {
  '/': ['index.html', 'text/html; charset=utf-8'],
  '/app.js': ['app.js', 'text/javascript; charset=utf-8'],
  '/care.css': ['care.css', 'text/css; charset=utf-8'],
  '/winter-nav.png': ['winter-nav.png', 'image/png'],
};
const assetCache = new Map();
function staticFile(path) {
  const entry = Object.hasOwn(staticFiles,path) && staticFiles[path];
  return entry && { body: readFileSync(new URL(`./public/${entry[0]}`, import.meta.url)), type: entry[1] };
}
function asset(file) {
  if (!/^[a-z0-9-]+\.svg$/.test(file || '')) return null;
  if (!assetCache.has(file)) {
    try { assetCache.set(file, readFileSync(new URL(`./assets/${file}`, import.meta.url), 'utf8')); }
    catch { return null; }
  }
  return assetCache.get(file);
}
const json = (code, body) => ({ statusCode: code, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' }, body: JSON.stringify(body) });

export const handler = async (event) => {
  const method = event.requestContext.http.method;
  const path = event.rawPath;
  try {
    if (method === 'GET' && staticFiles[path]) {
      const file = staticFile(path);
      return { statusCode: 200, headers: { 'content-type': file.type, 'x-content-type-options': 'nosniff', 'cache-control': path === '/' || path === '/app.js' || path === '/care.css' ? 'no-cache' : 'public, max-age=3600' }, body: file.type === 'image/png' ? file.body.toString('base64') : file.body.toString('utf8'), ...(file.type === 'image/png' ? { isBase64Encoded: true } : {}) };
    }
    if (method === 'GET' && path.startsWith('/assets/')) {
      const svg = asset(path.slice('/assets/'.length));
      return svg ? { statusCode: 200, headers: { 'content-type': 'image/svg+xml', 'cache-control': 'public, max-age=86400' }, body: svg } : json(404, { error: 'not found' });
    }
    if (method === 'GET' && path === '/api/config') return json(200, config);
    if (!path.startsWith('/api/')) return json(404, {error:'not found'});
    const sub = await authenticate(event.headers?.authorization);
    if (!sub) return json(401, {error: 'Sign in required'});
    const family = await familyFor(sub);
    if (!family) return json(403, {error: 'No family assigned to this sign-in'});
    return await withFamily(family, async () => {
      const body = event.body ? JSON.parse(event.isBase64Encoded ? Buffer.from(event.body, 'base64').toString() : event.body) : {};
      if (!body || typeof body !== 'object' || Array.isArray(body)) return json(400, { error: 'invalid request body' });

      if (method === 'GET' && path === '/api/elders') return json(200, await listElders());
      if (method === 'POST' && path === '/api/elders') {
        const name = String(body.name || '').trim().slice(0, 60);
        if (!name) return json(400, { error: 'name is required' });
        return json(201, await createElder(name));
      }
      if (method === 'POST' && path === '/api/profile') {
        const result = await updateProfile(body);
        if (result?.error) return json(400, { error: result.error });
        return result ? json(200, result) : json(404, { error: 'profile no longer exists' });
      }
      if (method === 'POST' && path === '/api/respond') {
        const result = await respond(String(body.elderId || ''), String(body.id || ''), body.state);
        if (!result) return json(404, { error: 'alert no longer exists' });
        if (result.conflict) return json(409, { error: 'Alert changed. Refresh and try again.' });
        if (result.error) return json(400, { error: result.error });
        return json(200, result);
      }
      if (method === 'POST' && path === '/api/checkin') {
        const text = String(body.text || '').trim().slice(0, 500);
        const sos = body.sos === true;
        if (!body.elderId || (!text && !sos)) return json(400, { error: 'elderId and text are required unless sos is true' });
        const result = await checkin(String(body.elderId), text || 'SOS', { sos });
        return result ? json(200, result) : json(404, { error: 'unknown elder' });
      }
      if (method === 'POST' && path === '/api/sweep') return json(200, { flagged: await sweep(0, { onlyWaiting: true }) });
      // Destructive reset is intentionally not exposed by the hosted API.
      return json(404, { error: 'not found' });
    });
  } catch (err) {
    console.error('Request failed',err.name);
    return json(err instanceof SyntaxError ? 400 : 500, { error: err instanceof SyntaxError ? 'invalid JSON' : 'server error' });
  }
};
