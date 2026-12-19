// Local preview server: serves the real page and assets, and implements the same API in memory.
// No AWS calls. Run: node dev/server.mjs   (default http://localhost:8787)
import http from 'node:http';
import { readFileSync } from 'node:fs';
import { triage } from '../src/triage.mjs';

const src = (p) => new URL(`../src/${p}`, import.meta.url);
const PORT = Number(process.env.PORT || 8787);
let elders = new Map(); // id -> elder
let alerts = new Map(); // id -> [{at, kind, message}]

const send = (res, code, body, type = 'application/json') => { res.writeHead(code, { 'content-type': type }); res.end(typeof body === 'string' ? body : JSON.stringify(body)); };
const pub = (e) => ({ ...e, alerts: (alerts.get(e.id) || []).slice(-3).reverse() });
const alert = (e, kind, message) => { const a = alerts.get(e.id) || []; a.push({ at: new Date().toISOString(), kind, message }); alerts.set(e.id, a); };

function sweep(onlyWaiting) {
  const flagged = [];
  for (const e of elders.values()) {
    if (onlyWaiting && e.status !== 'waiting') continue;
    if (e.status === 'no_response') continue;
    e.status = 'no_response'; e.reasons = ['no check-in received'];
    alert(e, 'no_response', `No response: ${e.name}`); flagged.push(e.name);
  }
  return flagged;
}

http.createServer((req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  const chunks = [];
  req.on('data', (c) => chunks.push(c));
  req.on('end', () => {
    let body = {};
    try { body = chunks.length ? JSON.parse(Buffer.concat(chunks).toString()) : {}; } catch { return send(res, 400, { error: 'invalid JSON' }); }
    const p = url.pathname;

    if (req.method === 'GET' && p === '/') return send(res, 200, readFileSync(src('page.html'), 'utf8'), 'text/html; charset=utf-8');
    if (req.method === 'GET' && p.startsWith('/assets/')) {
      const f = p.slice(8);
      if (!/^[a-z0-9-]+\.svg$/.test(f)) return send(res, 404, { error: 'not found' });
      try { return send(res, 200, readFileSync(src(`assets/${f}`), 'utf8'), 'image/svg+xml'); } catch { return send(res, 404, { error: 'not found' }); }
    }
    if (req.method === 'GET' && p === '/api/elders') return send(res, 200, [...elders.values()].map(pub).sort((a, b) => a.name.localeCompare(b.name)));
    if (req.method === 'POST' && p === '/api/elders') {
      const name = String(body.name || '').trim().slice(0, 60);
      if (!name) return send(res, 400, { error: 'name is required' });
      const id = Math.random().toString(36).slice(2, 10); const now = new Date().toISOString();
      const e = { id, name, status: 'waiting', createdAt: now, lastCheckinAt: now, lastText: '', reasons: [] };
      elders.set(id, e); return send(res, 201, e);
    }
    if (req.method === 'POST' && p === '/api/checkin') {
      const e = elders.get(String(body.elderId)); const text = String(body.text || '').trim().slice(0, 500);
      if (!e) return send(res, 404, { error: 'unknown elder' });
      if (!text) return send(res, 400, { error: 'elderId and text are required' });
      const r = triage(text);
      Object.assign(e, { status: r.status, lastCheckinAt: new Date().toISOString(), lastText: text, reasons: r.reasons, score: r.score });
      if (r.status !== 'ok') alert(e, r.status, `${r.status}: ${e.name} said "${text}"`);
      return send(res, 200, { ...r, alerted: r.status !== 'ok' });
    }
    if (req.method === 'POST' && p === '/api/sweep') return send(res, 200, { flagged: sweep(true) });
    if (req.method === 'POST' && p === '/api/reset') { const n = elders.size; elders = new Map(); alerts = new Map(); return send(res, 200, { deleted: n }); }
    // Preview-only helper: backdate an elder's last check-in so "x min ago" looks real in screenshots.
    if (req.method === 'POST' && p === '/dev/age') { const e = elders.get(String(body.elderId)); if (e) e.lastCheckinAt = new Date(Date.now() - Number(body.minutes || 0) * 60000).toISOString(); return send(res, 200, { ok: !!e }); }
    send(res, 404, { error: 'not found' });
  });
}).listen(PORT, () => console.log(`Thand Watch preview on http://localhost:${PORT}`));
