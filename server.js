import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { openStore } from './shared/store.js';
import { Bad } from './shared/http.js';
import { listJobs, getJob, cancelJob } from './shared/jobs.js';
import { detect, aiState } from './shared/claude.js';
import { screeningRoutes, STAGES } from './features/screening/routes.js';
import { CRED_PARAMS, RATINGS, BANDS, DEFAULT_SETTINGS } from './features/screening/scoring.js';
import { brandRoutes } from './features/brands/routes.js';
import { validationRoutes } from './features/validation/routes.js';
import { CHECKS, STATUSES, PHASES, RULES } from './features/validation/report.js';

const ROOT = path.dirname(fileURLToPath(import.meta.url)), PUB = path.join(ROOT, 'public');
const PORT = +(process.env.PORT || 4173), HOST = process.env.HOST || '127.0.0.1';
const { db, save } = await openStore(process.env.DB_FILE || path.join(ROOT, 'data', 'db.json'));
detect();

const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const ctx = { db, save };
const routes = [
  ['GET', '/api/meta', () => ({ credParams: CRED_PARAMS, ratings: RATINGS, bands: BANDS, checks: CHECKS, statuses: STATUSES, phases: PHASES, rules: RULES, stages: STAGES, settings: db.settings, defaults: DEFAULT_SETTINGS, ai: aiState() })],
  ['POST', '/api/ai/recheck', () => detect()],
  ['GET', '/api/jobs', () => listJobs()],
  ['GET', '/api/jobs/:id', ({ id }) => getJob(id) || (() => { throw new Bad('Job not found', 404); })()],
  ['DELETE', '/api/jobs/:id', ({ id }) => ({ ok: cancelJob(id) })],
  ...screeningRoutes(ctx),
  ...brandRoutes(ctx),
  ...validationRoutes(ctx),
].map(([m, p, h]) => [m, new RegExp('^' + p.replace(/\./g, '\\.').replace(/:(\w+)/g, '(?<$1>[\\w-]+)') + '$'), h]);

const LOCAL = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i;
const server = http.createServer(async (req, res) => {
  const send = (code, body, h = {}) => { res.writeHead(code, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', ...h }); res.end(body); };
  try {
    // Local app: refuse other hostnames (DNS rebinding) and cross-site writes
    if (HOST === '127.0.0.1' && !LOCAL.test(req.headers.host || '')) throw new Bad('Unknown host', 403);
    if (req.method !== 'GET' && req.headers.origin && new URL(req.headers.origin).host !== req.headers.host) throw new Bad('Cross-site request refused', 403);
    const { pathname } = new URL(req.url, 'http://x');
    if (pathname.startsWith('/api/')) {
      for (const [m, rx, h] of routes) {
        const hit = m === req.method && rx.exec(pathname); if (!hit) continue;
        let body = {};
        if (m === 'POST') { const parts = []; let n = 0; for await (const c of req) { if ((n += c.length) > 1_000_000) throw new Bad('That file is too large (limit 1 MB)', 413); parts.push(c); } try { body = n ? JSON.parse(Buffer.concat(parts)) : {}; } catch { throw new Bad('Invalid request'); } if (!body || typeof body !== 'object') throw new Bad('Invalid request'); }
        const out = await h(hit.groups || {}, body);
        return out?.file ? send(200, out.file.body, { 'content-type': out.file.type, 'content-disposition': `attachment; filename="${out.file.name}"` }) : send(200, JSON.stringify(out));
      }
      throw new Bad('Not found', 404);
    }
    const f = path.join(PUB, path.normalize(decodeURIComponent(pathname === '/' ? '/index.html' : pathname)));
    if (!f.startsWith(PUB + path.sep)) throw new Bad('Not found', 404);
    const buf = await fs.readFile(f).catch(() => { throw new Bad('Not found', 404); });
    send(200, buf, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-cache', 'content-security-policy': "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'" });
  } catch (e) { if (!(e instanceof Bad)) console.error(e); send(e.code >= 400 && e.code < 600 ? e.code : 500, JSON.stringify({ error: e instanceof Bad ? e.message : 'Something went wrong on the server. See the terminal for details.' })); }
});
server.listen(PORT, HOST, () => console.log(`Supplier Screening is running at http://localhost:${PORT}`));
