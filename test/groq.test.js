// Groq research against a stand-in for Groq's API, so no key or usage is needed
import test, { afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { detect, aiState, research, grounded, obj, str } from '../shared/groq.js';
import { enrichScan } from '../features/screening/ai.js';
import { researchChecks } from '../features/validation/ai.js';
import { CHECKS } from '../features/validation/report.js';

const real = globalThis.fetch; let sent = [];
afterEach(() => { globalThis.fetch = real; sent = []; delete process.env.GROQ_API_KEY; });
const reply = (body, status = 200, headers = {}) => new Response(JSON.stringify(body), { status, headers });
const answers = (...list) => { process.env.GROQ_API_KEY = 'k'; globalThis.fetch = async (u, o) => { sent.push({ u: String(u), auth: o.headers.authorization, body: o.body && JSON.parse(o.body) }); const next = list.shift(); return typeof next === 'function' ? next() : next; }; };
const json = (v, finish_reason = 'stop') => reply({ choices: [{ finish_reason, message: { content: JSON.stringify(v) } }] });
const ask = opt => research({ task: 't', name: 'n', sources: [{ n: 1, url: 'https://a.com', text: 'x' }], schema: obj({ a: str }) }, opt || {});

test('connection check: no key, refused key, missing model, connected', async () => {
  assert.equal((await detect()).reason, 'No Groq API key found');
  answers(reply({}, 401)); assert.match((await detect()).reason, /not accepted/);
  answers(reply({ data: [{ id: 'other' }] })); assert.equal((await detect()).ready, false);
  answers(reply({ data: [{ id: 'openai/gpt-oss-120b' }] })); assert.equal((await detect()).ready, true); assert.equal(aiState().ready, true);
});
test('one request per run, strict format, only to Groq, no paid web search', async () => {
  answers(json({ a: 'b' })); assert.deepEqual(await ask(), { a: 'b' }); assert.equal(sent.length, 1);
  assert.equal(sent[0].body.response_format.json_schema.strict, true); assert.equal(sent[0].body.tools, undefined);
  assert.ok(sent[0].u.startsWith('https://api.groq.com/') && sent[0].auth === 'Bearer k');
});
test('a finding needs a quote that is really in its extract', () => {
  const src = [{ n: 1, url: 'https://a.com', text: 'Acme Ltd is Active, in good standing since 2001.' }];
  assert.equal(grounded({ source: 1, quote: 'is active, in Good Standing' }, src).url, 'https://a.com');
  for (const bad of [{ source: 1, quote: 'has excellent reviews everywhere' }, { source: 2, quote: 'in good standing' }, { source: 1, quote: '' }, { source: 1, quote: 'Active' }]) assert.equal(grounded(bad, src), null);
});
test('waits for the per-minute limit, stops at the daily limit, and explains other failures', async () => {
  const said = []; answers(reply({}, 429, { 'retry-after': '0.05' }), json({ a: '' }));
  await ask({ progress: t => said.push(t) }); assert.ok(said.some(t => t.startsWith('Waiting')));
  answers(reply({}, 429, { 'retry-after': '4000' })); await assert.rejects(ask(), /usage limit/);
  answers(reply({ error: { message: 'Parsing failed', failed_generation: '' } }, 400), json({ a: '' })); await ask();
  answers(reply({}, 413)); await assert.rejects(ask(), /larger than your Groq plan/);
  answers(json({}, 'length')); await assert.rejects(ask(), /cut short/);
});
test('cancelling stops a wait at once', async () => {
  const c = new AbortController(); answers(reply({}, 429, { 'retry-after': '60' })); setTimeout(() => c.abort(), 50);
  const t = Date.now(); await assert.rejects(ask({ signal: c.signal })); assert.ok(Date.now() - t < 2000);
});
// Everything except Groq is offline here: searches fail, and the supplier's own pages are given
const offline = answer => { process.env.GROQ_API_KEY = 'k'; globalThis.fetch = async (u, o) => String(u).includes('api.groq.com') ? (sent.push(JSON.parse(o.body)), json(answer)) : new Response('', { status: 503 }); };
test('screening keeps quoted findings, wanted brands and real brand names only', async () => {
  const cr = (parameter, rating, quote) => ({ parameter, rating, evidence: 'e', source: 1, quote });
  offline({ brands: [{ name: 'Zorbix', is_brand: false, category: 'other' }, { name: 'Quuxo', is_brand: false, category: 'other' }], more_brands: ['Blenko', 'Notthere'], credibility: [cr('catalogue', 'strong', 'prices shown for all items'), cr('commercial', 'weak', 'prices shown for all items'), cr('history', 'strong', 'trading since 1950')] });
  const facts = { brands: ['Zorbix', 'Quuxo'].map(name => ({ name, confidence: 'listed' })), _texts: [{ url: 'https://s.com/about', text: 'We sell Blenko glass, prices shown for all items.' }] };
  const cred = await enrichScan(facts, { name: 'Shopco', url: 'https://s.com', wantedNames: ['Zorbix'] }, {});
  assert.deepEqual(facts.brands.map(b => b.name), ['Zorbix', 'Blenko']); assert.deepEqual(Object.keys(cred), ['catalogue']);
});
test('validation does not ask Groq when nothing is open or nothing was found', async () => {
  offline({ checks: [] }); const all = status => Object.fromEntries(CHECKS.map(c => [c.id, { status }]));
  assert.deepEqual(await researchChecks({ name: 'Shopco', url: 'https://s.com' }, all('pass'), {}), {}); assert.equal(sent.length, 0);
});
