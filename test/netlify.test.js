// The Netlify storage layer, run against Netlify's own local Blobs server
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { BlobsServer } from '@netlify/blobs/server';

let dir, server, N, app, calls = [], realFetch;
before(async () => {
  dir = await fs.mkdtemp(path.join(os.tmpdir(), 'blobs-'));
  server = new BlobsServer({ directory: dir, token: 't', port: 0 });
  const { port } = await server.start(), at = `http://localhost:${port}`;
  process.env.NETLIFY_BLOBS_CONTEXT = Buffer.from(JSON.stringify({ edgeURL: at, uncachedEdgeURL: at, siteID: 'site', token: 't' })).toString('base64');
  Object.assign(process.env, { NODE_ENV: 'test', ADMIN_USER: 'Admin', ADMIN_PASSWORD: 'secret-pass' }); delete process.env.GROQ_API_KEY; delete process.env.SESSION_SECRET;
  realFetch = globalThis.fetch;
  // It also spots changes by file time and size, so writes are kept 5 ms apart.
  // The local server checks and writes in two steps; production does it in one. Handling one storage request at a time gives the same guarantee.
  let line = Promise.resolve(); const oneByOne = (u, o) => (line = line.catch(() => {}).then(async () => { const x = await realFetch(u, o); if (o?.method?.toUpperCase() === 'PUT') await new Promise(r => setTimeout(r, 5)); const body = [204, 304].includes(x.status) ? null : await x.arrayBuffer(); return new Response(body, { status: x.status, headers: x.headers }); }));
  globalThis.fetch = (u, o) => String(u).includes('/internal/run-job') ? (calls.push(JSON.parse(o.body)), Promise.resolve(new Response(null, { status: 202 }))) : oneByOne(u, o);
  N = await import('../shared/netlify.js'); app = await import('../shared/app.js');
});
after(async () => { globalThis.fetch = realFetch; await server.stop(); await fs.rm(dir, { recursive: true, force: true }); });

const call = async (method, p, body, cookie, client = 'c') => {
  const auth = await N.getAuth(), r = await app.handleApi({ auth, open: N.openBlobs, jobs: N.blobJobs('https://x.test', auth), ai: N.ai, poll: { busy: 1, idle: 1 } }, { method, path: p, host: 'x.test', origin: 'https://x.test', cookie, client, secure: true, body: async () => body ? JSON.stringify(body) : '' });
  return { ...r, json: JSON.parse(r.body || 'null') };
};
const signIn = async () => (await call('POST', '/api/login', { username: 'Admin', password: 'secret-pass' })).headers['set-cookie'].split(';')[0];

test('data and jobs need a session', async () => {
  for (const p of ['/api/meta', '/api/suppliers', '/api/jobs', '/api/backup.json']) assert.equal((await call('GET', p)).status, 401, p);
  assert.match((await call('POST', '/api/login', { username: 'Admin', password: 'secret-pass' })).headers['set-cookie'], /HttpOnly.*Secure/);
});
test('sign-in locks after five tries sent at once', async () => {
  const r = await Promise.all(Array.from({ length: 12 }, () => call('POST', '/api/login', { username: 'Admin', password: 'no' }, '', 'attacker')));
  assert.ok(r.filter(x => x.status === 401).length <= 5);
  assert.equal((await call('POST', '/api/login', { username: 'Admin', password: 'secret-pass' }, '', 'attacker')).status, 429);
});
test('changes made at the same moment are all kept', async () => {
  const c = await signIn(), r = await Promise.all(['Alpha', 'Beta', 'Gamma', 'Delta'].map(text => call('POST', '/api/wanted', { text }, c)));
  assert.deepEqual(r.map(x => x.status), [200, 200, 200, 200]);
  const names = (await call('GET', '/api/wanted', null, c)).json.map(w => w.name);
  for (const n of ['Petzl', 'Alpha', 'Beta', 'Gamma', 'Delta']) assert.ok(names.includes(n), n);
});
test('a scan runs in the background, saves its result and runs only once', async () => {
  const real = app.RUNNERS.scan.run; let runs = 0;
  app.RUNNERS.scan.run = async (input, db, job) => { runs++; job.stage(2, 'halfway'); return { brands: [{ name: 'Petzl', confidence: 'listed' }], pages: [], notes: [], identity: {}, signals: {}, credibility: {}, country: 'US' }; };
  const c = await signIn(), { json } = await call('POST', '/api/scan', { name: 'Test Co', url: 'https://example.com' }, c);
  assert.ok(json.job, JSON.stringify(json));
  assert.equal((await call('GET', '/api/jobs/' + json.job, null, c)).json.input, undefined, 'the input stays private');
  const sent = calls.at(-1), auth = await N.getAuth();
  assert.ok(auth.matches('job:' + sent.id, sent.sig)); assert.equal(auth.matches('job:other', sent.sig), false);
  await Promise.all([N.runJob(json.job), N.runJob(json.job)]); assert.equal(runs, 1);
  const j = (await call('GET', '/api/jobs/' + json.job, null, c)).json; assert.equal(j.status, 'done', j.error);
  assert.equal((await call('GET', '/api/suppliers', null, c)).json[0].name, 'Test Co');
  app.RUNNERS.scan.run = real;
});
test('a cancelled scan stops and saves nothing', async () => {
  const real = app.RUNNERS.scan.run;
  app.RUNNERS.scan.run = async (i, db, job) => { while (true) { job.live(); await new Promise(r => setTimeout(r, 50)); } };
  const c = await signIn(), { json } = await call('POST', '/api/scan', { name: 'Stop Co', url: 'https://example.org' }, c), run = N.runJob(json.job);
  await new Promise(r => setTimeout(r, 300)); await call('DELETE', '/api/jobs/' + json.job, null, c); await run;
  assert.equal((await call('GET', '/api/jobs/' + json.job, null, c)).json.status, 'cancelled');
  assert.ok(!(await call('GET', '/api/suppliers', null, c)).json.some(s => s.name === 'Stop Co'));
  app.RUNNERS.scan.run = real;
});
test('backup restores exactly, and a damaged one changes nothing', async () => {
  const c = await signIn(), b = JSON.parse((await call('GET', '/api/backup.json', null, c)).body);
  await call('POST', '/api/wanted', { text: 'Only One', mode: 'replace' }, c);
  assert.equal((await call('POST', '/api/restore', b, c)).status, 200);
  assert.deepEqual(JSON.parse((await call('GET', '/api/backup.json', null, c)).body), b);
  assert.equal((await call('POST', '/api/restore', { ...b, suppliers: { x: { id: 'x' } } }, c)).status, 400);
  assert.deepEqual(JSON.parse((await call('GET', '/api/backup.json', null, c)).body), b);
});
test('research needs your own Groq key; a Claude key set by Netlify is never used', async () => {
  process.env.ANTHROPIC_API_KEY = 'set-by-netlify'; assert.equal((await N.ai.state()).ready, false); assert.equal((await N.ai.state()).reason, 'No Groq API key found'); delete process.env.ANTHROPIC_API_KEY;
});
