// Runs the app on your own computer. On Netlify, netlify/functions/ does this job instead.
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { handleApi, RUNNERS } from './shared/app.js';
import { createAuth } from './shared/auth.js';
import { memoryJobs } from './shared/jobs.js';
import { openStore } from './shared/store.js';
import { detect, aiState } from './shared/claude.js';

const ROOT = path.dirname(fileURLToPath(import.meta.url)), PUB = path.join(ROOT, 'public');
const PORT = +(process.env.PORT || 4173), HOST = process.env.HOST || '127.0.0.1';
const { ADMIN_USER, ADMIN_PASSWORD, SESSION_SECRET, TRUST_PROXY } = process.env;
if (!ADMIN_USER || !ADMIN_PASSWORD) { console.error('Set ADMIN_USER and ADMIN_PASSWORD in the .env file (or in your hosting settings) before starting.'); process.exit(1); }

const store = await openStore(process.env.DB_FILE || path.join(ROOT, 'data', 'db.json')), open = async () => store;
detect();
const env = { auth: createAuth({ user: ADMIN_USER, password: ADMIN_PASSWORD, secret: SESSION_SECRET || undefined }), open, jobs: memoryJobs(open, RUNNERS), ai: { state: aiState, detect }, poll: { busy: 1200, idle: 10000 } };

const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const LOCAL = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i;
async function readBody(req) { const parts = []; let n = 0; for await (const c of req) { if ((n += c.length) > 5_000_000) break; parts.push(c); } return Buffer.concat(parts).toString(); }

http.createServer(async (req, res) => {
  const send = (code, body, h) => { res.writeHead(code, { 'x-content-type-options': 'nosniff', ...h }); res.end(body); };
  const plain = { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' };
  try {
    // Local app: refuse other hostnames (DNS rebinding)
    if (HOST === '127.0.0.1' && !LOCAL.test(req.headers.host || '')) return send(403, '{"error":"Unknown host"}', plain);
    const { pathname } = new URL(req.url, 'http://x');
    if (pathname.startsWith('/api/')) {
      const h = req.headers, r = await handleApi(env, { method: req.method, path: pathname, host: h.host, origin: h.origin, cookie: h.cookie, secure: h['x-forwarded-proto'] === 'https', client: (TRUST_PROXY && String(h['x-forwarded-for'] || '').split(',')[0].trim()) || req.socket.remoteAddress, body: () => readBody(req) });
      return send(r.status, r.body, r.headers);
    }
    const f = path.join(PUB, path.normalize(decodeURIComponent(pathname === '/' ? '/index.html' : pathname)));
    const buf = f.startsWith(PUB + path.sep) && await fs.readFile(f).catch(() => null);
    if (!buf) return send(404, '{"error":"Not found"}', plain);
    send(200, buf, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-cache', 'content-security-policy': "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'" });
  } catch (e) { console.error(e); if (!res.headersSent) send(500, '{"error":"Something went wrong on the server. See the terminal for details."}', plain); }
}).listen(PORT, HOST, () => console.log(`Supplier Screening is running at http://localhost:${PORT}`));
