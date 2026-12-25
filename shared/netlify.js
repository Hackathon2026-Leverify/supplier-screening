// Netlify version of the saved data, run progress and sign-in limits, all kept in Netlify Blobs.
// Functions there have no memory or disk of their own, so every write checks that nobody else wrote first.
import { createHash, randomBytes } from 'node:crypto';
import { getStore } from '@netlify/blobs';
import { createAuth } from './auth.js';
import { Bad } from './http.js';
import { execute, newJob, reporter } from './jobs.js';
import { Conflict, fresh, withStore } from './store.js';
import { RUNNERS } from './app.js';
import { detect, aiState } from './claude.js';

const blobs = name => getStore({ name, consistency: 'strong' });
const read = (s, key) => s.getWithMetadata(key, { type: 'json' });
const put = async (s, key, value, etag) => { if (!(await s.setJSON(key, value, etag ? { onlyIfMatch: etag } : { onlyIfNew: true })).modified) throw new Conflict(); };
/** Read, change, write; starts over when someone else wrote in between. fn returns null to leave it alone. */
const change = (s, key, fn) => withStore(() => read(s, key), async cur => { const v = fn(cur?.data ?? null); if (v) await put(s, key, v, cur?.etag); return v; }, 12);

export async function openBlobs() {
  const s = blobs('app'), cur = await read(s, 'db'), db = { ...fresh(), ...cur?.data };
  return { db, save: () => put(s, 'db', db, cur?.etag) };
}

let authP;
export const getAuth = () => authP ??= (async () => {
  const { ADMIN_USER: user, ADMIN_PASSWORD: password, SESSION_SECRET } = process.env;
  if (!user || !password) throw new Bad('Sign-in is not set up yet. Add ADMIN_USER and ADMIN_PASSWORD in the Netlify project settings, then deploy again.', 503);
  const s = blobs('app'); let secret = SESSION_SECRET || await s.get('secret');
  if (!secret) { await s.set('secret', randomBytes(32).toString('hex'), { onlyIfNew: true }); secret = await s.get('secret'); }
  const tries = blobs('sign-in'), k = c => createHash('sha256').update(String(c)).digest('hex');
  return createAuth({ user, password, secret, attempts: { update: (c, fn) => change(tries, k(c), v => fn(v || { n: 0, until: 0 })), clear: c => tries.delete(k(c)) } });
})().catch(e => { authP = null; throw e; });

// Netlify adds its own Claude key to every site and charges it to your credits, so this stays off until you ask for it
let aiP;
const off = { ready: false, hosted: true, reason: 'Claude research is switched off. Set USE_CLAUDE to 1 in the Netlify project settings to turn it on' };
export const ai = { detect: () => process.env.USE_CLAUDE === '1' ? (aiP = detect()) : off, state: async () => process.env.USE_CLAUDE === '1' ? (await (aiP ??= detect()), aiState()) : off };

const HOUR = 3600e3, LIMIT = 16 * 60e3; // Netlify stops a background function after 15 minutes
const view = ({ input, claimed, ...j }) => j.status === 'running' && Date.now() - j.startedAt > LIMIT ? { ...j, status: 'error', error: 'The run took too long and was stopped. Please try again.', finishedAt: j.startedAt + LIMIT } : j;
export function blobJobs(origin, auth) {
  const s = blobs('jobs');
  const list = async () => {
    const all = (await Promise.all((await s.list()).blobs.map(b => s.get(b.key, { type: 'json' })))).filter(Boolean).map(view), old = j => j.finishedAt && Date.now() - j.finishedAt > HOUR;
    await Promise.all(all.filter(old).map(j => s.delete(j.id)));
    return all.filter(j => !old(j));
  };
  return {
    list,
    get: async id => { const j = await s.get(id, { type: 'json' }); return j && view(j); },
    cancel: async id => { let found = false; await change(s, id, j => { found = !!j; return j?.status === 'running' ? { ...j, status: 'cancelled', finishedAt: Date.now() } : null; }); return found; },
    async start(type, name, key, input) {
      const same = (await list()).find(j => j.status === 'running' && j.key === `${type}:${key}`); if (same) return same.id;
      const job = { ...newJob(type, name, key, RUNNERS[type].stages), input }; await put(s, job.id, job);
      const r = await fetch(new URL('/internal/run-job', origin), { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id: job.id, sig: auth.sign('job:' + job.id) }) }).catch(e => ({ ok: false, status: e.message }));
      if (!r.ok) { console.error('Could not start the background run:', r.status); await s.delete(job.id); throw new Bad('The run could not be started. Please try again.', 502); }
      return job.id;
    },
  };
}

/** The background function. Never throws: Netlify would start a failed run again. */
export async function runJob(id) {
  const s = blobs('jobs'); let mine = false;
  const job = await change(s, id, j => { mine = !!j && j.status === 'running' && !j.claimed; return mine ? { ...j, claimed: true } : null; });
  if (!mine) return;
  const ctl = new AbortController(), local = { stage: 0, detail: '' }; let sent = '', busy = Promise.resolve();
  const sync = async () => {
    const now = JSON.stringify(local), stopped = v => v?.status !== 'running';
    const cur = now === sent ? await s.get(id, { type: 'json' }) : await change(s, id, j => stopped(j) ? null : { ...j, ...local });
    if (stopped(cur)) ctl.abort(); sent = now;
  };
  const timer = setInterval(() => { busy = busy.then(sync).catch(e => console.error('Progress not saved:', e.message)); }, 2000);
  let end;
  try {
    await ai.state();
    end = { status: 'done', result: await execute(RUNNERS[job.type], job.input, openBlobs, reporter(local, ctl.signal)), stage: job.stages.length };
  } catch (e) { if (!ctl.signal.aborted) console.error(e); end = { status: 'error', error: e.message || 'Unexpected error' }; }
  clearInterval(timer); await busy;
  await change(s, id, j => j?.status === 'running' ? { ...j, ...end, finishedAt: Date.now() } : null).catch(e => console.error('Result not recorded:', e));
}
