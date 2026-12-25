// Every /api request, for both homes of the app: server.js (your computer) and netlify/functions/api.mjs.
import { Bad } from './http.js';
import { Conflict, withStore } from './store.js';
import { backupRoutes } from './backup.js';
import { screeningRoutes, scanJob, STAGES } from '../features/screening/routes.js';
import { CRED_PARAMS, RATINGS, BANDS, DEFAULT_SETTINGS } from '../features/screening/scoring.js';
import { brandRoutes } from '../features/brands/routes.js';
import { validationRoutes, validateJob } from '../features/validation/routes.js';
import { CHECKS, STATUSES, PHASES, RULES } from '../features/validation/report.js';

/** The kinds of long run. Add one here to give it progress, cancel and the waiting room. */
export const RUNNERS = { scan: scanJob, validate: validateJob };
const MAX_BODY = 4_000_000;

const compile = list => list.map(([m, p, h]) => [m, new RegExp('^' + p.replace(/\./g, '\\.').replace(/:(\w+)/g, '(?<$1>[\\w-]+)') + '$'), h]);
const find = (list, method, path) => { for (const [m, rx, h] of list) { const hit = m === method && rx.exec(path); if (hit) return [h, hit.groups || {}]; } };
const cookieOf = header => (header || '').split(';').map(c => c.trim().split('=')).find(([k]) => k === 'ss_session')?.[1] || '';
const json = (status, body, headers) => ({ status, body: JSON.stringify(body), headers: { 'content-type': 'application/json; charset=utf-8', ...headers } });
const parse = raw => { if (raw.length > MAX_BODY) throw new Bad('That file is too large (limit 4 MB)', 413); let b; try { b = raw ? JSON.parse(raw) : {}; } catch { throw new Bad('Invalid request'); } if (!b || typeof b !== 'object') throw new Bad('Invalid request'); return b; };

/**
 * env: { auth, open, jobs, ai: {state, detect}, poll }
 * req: { method, path, host, origin, cookie, client, secure, body: async () => string }
 */
export async function handleApi(env, req) {
  const { auth, open, jobs, ai, poll } = env, { method, path } = req;
  const cookie = (value, age) => ({ 'set-cookie': ['ss_session=' + value, 'Path=/', 'HttpOnly', 'SameSite=Strict', 'Max-Age=' + age, req.secure && 'Secure'].filter(Boolean).join('; ') });
  const answer = out => out?.file ? { status: 200, body: out.file.body, headers: { 'content-type': out.file.type, 'content-disposition': `attachment; filename="${out.file.name}"` } } : json(200, out);
  let res;
  try {
    if (method !== 'GET' && req.origin && URL.parse(req.origin)?.host !== req.host) throw new Bad('Cross-site request refused', 403);
    // Sign-in: the only calls that work without a session
    if (method === 'GET' && path === '/api/session') res = json(200, { signedIn: auth.verify(cookieOf(req.cookie)) });
    else if (method === 'POST' && path === '/api/login') {
      const b = parse(await req.body());
      if (!await auth.attempt(req.client)) throw new Bad('Too many wrong attempts. Wait 15 minutes and try again.', 429);
      if (!auth.check(String(b.username ?? ''), String(b.password ?? ''))) throw new Bad('Wrong username or password', 401);
      await auth.clear(req.client); res = json(200, { ok: true }, cookie(auth.issue(), auth.maxAge));
    }
    else if (method === 'POST' && path === '/api/logout') res = json(200, { ok: true }, cookie('', 0));
    else if (!auth.verify(cookieOf(req.cookie))) throw new Bad('Please sign in', 401);
    else {
      const body = method === 'POST' ? parse(await req.body()) : {};
      // Calls that do not need the saved data, so checking progress stays cheap
      const light = find(compile([
        ['POST', '/api/ai/recheck', () => ai.detect()],
        ['GET', '/api/jobs', () => jobs.list()],
        ['GET', '/api/jobs/:id', async ({ id }) => await jobs.get(id) || (() => { throw new Bad('Job not found', 404); })()],
        ['DELETE', '/api/jobs/:id', async ({ id }) => ({ ok: await jobs.cancel(id) })],
      ]), method, path);
      res = answer(light ? await light[0](light[1], body) : await withStore(open, async ({ db, save }) => {
        const ctx = { db, save, jobs }, hit = find(compile([
          ['GET', '/api/meta', async () => ({ credParams: CRED_PARAMS, ratings: RATINGS, bands: BANDS, checks: CHECKS, statuses: STATUSES, phases: PHASES, rules: RULES, stages: STAGES, settings: db.settings, defaults: DEFAULT_SETTINGS, ai: await ai.state(), poll })],
          ...screeningRoutes(ctx), ...brandRoutes(ctx), ...validationRoutes(ctx), ...backupRoutes(ctx),
        ]), method, path);
        if (!hit) throw new Bad('Not found', 404);
        return hit[0](hit[1], body);
      }));
    }
  } catch (e) {
    const known = e instanceof Bad || e instanceof Conflict; if (!known) console.error(e);
    res = json(known ? e.code : 500, { error: known ? e.message : 'Something went wrong on the server. See its log for details.' });
  }
  Object.assign(res.headers, { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' });
  return res;
}
