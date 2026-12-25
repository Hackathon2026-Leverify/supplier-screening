import { readFileSync, readdirSync } from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildReport, credibility, categoryVerdict, DEFAULT_SETTINGS as S } from '../features/screening/scoring.js';
import { evaluate, toMarkdown, CHECKS } from '../features/validation/report.js';
import { parseBrandList, brandKey, domainOf, normalizeUrl, dropCounts } from '../shared/text.js';
import { SEED_BRANDS } from '../shared/knowledge.js';
import { isPrivateIp } from '../shared/net.js';
import { findVat, classify } from '../features/screening/crawler.js';
import { carriedBrands, checkCarried, MAX_CARRIED } from '../features/validation/portfolio.js';
import { botted, combine, combineCarried, keepEarlier, isFullDealerList } from '../shared/research.js';
import { bestMove, winner } from '../public/games.js';

const wanted = SEED_BRANDS.map(name => ({ name }));
const sup = (country, names, x = {}) => ({ id: 'a', name: 'S', url: 'https://s.com', stage: 'screened', scannedAt: '2026-01-01', scan: { country, brands: names.map(n => ({ name: n, confidence: 'listed' })), credibility: {}, ...x.scan }, ...x.top });
const rep = (...a) => buildReport(sup(...a), wanted, S);
const brand = (r, n) => r.brands.find(b => b.name === n);

test('seed list has the ten requested brands', () => assert.equal(SEED_BRANDS.length, 10));
test('EU sports sells easily, EU networking does not', () => {
  assert.equal(categoryVerdict('sports', 'EU').level, 'easy'); assert.equal(categoryVerdict('networking', 'EU').level, 'difficult');
  assert.equal(categoryVerdict('power', 'EU').level, 'avoid'); assert.equal(categoryVerdict('power', 'EU').returns, 'High'); assert.equal(categoryVerdict('networking', 'US').level, 'easy');
});
test('all-networking EU supplier is No-Go, wholesome sports supplier is Go', () => {
  const bad = rep('DE', ['AVM', 'Devolo', 'Digitus', 'Dehn', 'Brennenstuhl']); assert.equal(bad.verdict, 'nogo'); assert.ok(bad.blockers.length);
  const good = rep('US', ['Aramith', 'TAOM', 'Wilson', 'Petzl']); assert.equal(good.verdict, 'go'); assert.equal(good.categories.length, 2); assert.equal(good.scope, 'Multi-category');
});
test('wanted brand with a spec issue is OK-but, unwanted is not OK', () => {
  const s = sup('DE', ['Devolo', 'Digitus']); const r = buildReport(s, [...wanted, { name: 'devolo GmbH' }], S);
  assert.equal(brand(r, 'Devolo').label, 'OK brand, but networking spec issue'); assert.equal(brand(r, 'Devolo').status, 'no'); assert.equal(brand(r, 'Devolo').buy.usOnly, true); assert.equal(brand(r, 'Digitus').status, 'no');
});
const own = names => names.map(name => ({ name }));
test('Ubiquiti: not from a European supplier, possible from a US one', () => {
  const eu = buildReport(sup('DE', ['Ubiquiti']), own(['Ubiquiti']), S), us = buildReport(sup('US', ['Ubiquiti']), own(['Ubiquiti']), S);
  assert.equal(brand(eu, 'Ubiquiti').buy.title, 'Only from a US supplier'); assert.equal(eu.answer.level, 'no'); assert.ok(eu.nextSteps.some(s => s.includes('Find a US supplier for: Ubiquiti')));
  assert.equal(brand(us, 'Ubiquiti').buy.level, 'check'); assert.ok(!brand(us, 'Ubiquiti').flags.some(f => f.type === 'spec' || f.type === 'tariff'));
  for (const c of ['JP', 'CN', 'GB', 'IN']) assert.equal(brand(buildReport(sup(c, ['Ubiquiti']), [], S), 'Ubiquiti').buy.usOnly, true, c);
});
test('EU computer components are easy while networking is not, in the same supplier', () => {
  const r = rep('DE', ['Noctua', 'Corsair', 'AVM']), cat = id => r.categories.find(c => c.id === id);
  assert.equal(cat('components').verdict.level, 'easy'); assert.equal(cat('networking').verdict.level, 'difficult'); assert.equal(brand(r, 'Noctua').buy.level, 'yes');
});
test('filter counts are not part of brand names; real numbers stay', () => {
  const r = rep('NL', ['Crucial 142', 'Dell 6', 'Intel 115', 'Kioxia 2', 'MSI 27', 'Micron 3', 'Other 2']);
  assert.ok(brand(r, 'Crucial')); assert.equal(brand(r, 'Crucial').products, 142); assert.equal(r.brands.length, 6); assert.ok(brand(rep('US', ['Forever 21', 'Petzl', 'Aramith']), 'Forever 21'));
});
test('an empty search does not mark a well-known brand as missing from Amazon', () => {
  const s = sup('US', []); s.scan.brands = [{ name: 'AMD', confidence: 'listed', marketplace: { status: 'notfound' } }, { name: 'Zzyx Tools', confidence: 'listed', category: 'tools', marketplace: { status: 'notfound' } }];
  const r = buildReport(s, [], S); assert.equal(brand(r, 'AMD').marketplace.status, 'reference'); assert.equal(brand(r, 'Zzyx Tools').marketplace.status, 'notfound');
});
test('different spellings of a wanted brand still match', () => {
  for (const [a, b] of [['Ubiquiti Networks', 'Ubiquiti'], ['UniFi', 'Ubiquiti Networks'], ['WD', 'Western Digital'], ['L\'Oreal Paris', 'L’Oréal']]) assert.equal(buildReport(sup('DE', [b]), own([a]), S).brands[0].wanted, true, a);
  assert.equal(brand(buildReport(sup('DE', ['Ubiquiti']), own(['Ubiquiti Networks']), S), 'Ubiquiti').buy.usOnly, true);
});
test('gun accessories only from US suppliers', () => {
  const eu = rep('DE', ['Leupold']), us = rep('US', ['Leupold']); assert.equal(brand(eu, 'Leupold').buy.usOnly, true); assert.equal(eu.categories[0].verdict.level, 'avoid'); assert.equal(brand(us, 'Leupold').buy.level, 'check');
  assert.equal(classify('Rifle scope and red dot sight shop').id, 'guns');
});
test('high tariffs are highlighted, domestic goods have none', () => {
  assert.equal(categoryVerdict('apparel', 'EU').tariff.level, 'high'); assert.equal(categoryVerdict('sports', 'CN').tariff.level, 'high'); assert.equal(categoryVerdict('automotive', 'OTHER').tariff.level, 'high'); assert.equal(categoryVerdict('apparel', 'US').tariff.level, 'none');
  const r = rep('DE', ['Anker', 'Birkenstock']); assert.equal(brand(r, 'Anker').tariff.level, 'high'); assert.ok(r.blockers.some(b => b.title.startsWith('High tariff')));
});
test('categories outside our own brand list are marked new', () => { const r = rep('US', ['Aramith', 'Kong']); assert.equal(r.categories.find(c => c.id === 'sports').isNew, false); assert.equal(r.categories.find(c => c.id === 'pet').isNew, true); });
test('importing brands re-matches without touching the scan', () => {
  const s = sup('US', ['Acme Cues']), before = JSON.stringify(s); assert.equal(buildReport(s, wanted, S).brands[0].wanted, false);
  assert.equal(buildReport(s, [{ name: 'ACME cues' }], S).brands[0].wanted, true); assert.equal(JSON.stringify(s), before);
});
test('no brands gives an incomplete Conditional; pasted list completes it', () => {
  const r = rep('US', []); assert.equal(r.verdict, 'conditional'); assert.equal(r.incomplete, true); assert.equal(r.score, null);
  const p = rep('US', [], { top: { pastedBrands: ['Aramith', 'Petzl'] } }); assert.equal(p.incomplete, false); assert.equal(p.verdict, 'go');
});
test('mention-only brands never reach OK unless confirmed', () => { const r = buildReport({ ...sup('US', []), scan: { country: 'US', brands: [{ name: 'Wilson', confidence: 'mention' }] } }, [], S); assert.equal(r.brands[0].status, 'check'); });
test('credibility: bounds, unverified is almost nothing, override applies', () => {
  const ids = Object.keys(S.credWeights), all = r => Object.fromEntries(ids.map(k => [k, { rating: r, evidence: '' }]));
  assert.equal(credibility({ credibility: all('strong') }, [], {}, S).score, 10); assert.equal(credibility({ credibility: all('redflag') }, [], {}, S).score, 0);
  const u = credibility({ credibility: {} }, [], {}, S); assert.equal(u.score, 1); assert.equal(u.confidence, 'Low'); assert.equal(u.band, 'High risk');
  const o = credibility({ credibility: {} }, [], { commercial: { rating: 'strong', note: 'Net 30' } }, S); assert.equal(o.score, 1.9); assert.equal(o.params.find(p => p.id === 'commercial').evidence, 'Net 30');
  assert.equal(Object.values(S.credWeights).reduce((a, b) => a + b), 10); assert.equal(o.params.length, 8);
});
test('unknown category is never waved through', () => { const r = rep('DE', ['Nobody Cables', 'Eaton', 'Devolo']); assert.equal(brand(r, 'Nobody Cables').status, 'check'); });
test('weights are tunable', () => { const s = structuredClone(S); s.brandWeights = { portfolio: 100, spec: 0, marketplace: 0, risk: 0 }; assert.equal(buildReport(sup('DE', ['Petzl']), wanted, s).brands[0].score, 100); });

const V = (st, x = {}) => evaluate({ id: 'v', name: 'S', brands: ['Petzl'], region: 'US', ranAt: '', checks: Object.fromEntries(CHECKS.map(c => [c.id, { status: st[c.id] || st.all || 'unverified', evidence: 'e', url: 'https://x.com/a(b)' }])), ...x });
test('17 checks in 4 phases', () => { assert.equal(CHECKS.length, 17); assert.deepEqual([...new Set(CHECKS.map(c => c.phase))], [1, 2, 3, 4]); });
test('validation verdict rules', () => {
  assert.equal(V({ all: 'pass' }).verdict, 'go'); assert.equal(V({}).verdict, 'caution');
  assert.equal(V({ all: 'pass', listed: 'fail', warnings: 'caution' }).verdict, 'nogo'); assert.equal(V({ all: 'pass', listed: 'fail' }).verdict, 'caution');
  for (const k of ['domain', 'sos', 'vies', 'register', 'complaints', 'bbb']) assert.equal(V({ all: 'pass', [k]: 'fail' }).verdict, 'nogo', k);
  assert.equal(V({ address: 'fail' }).verdict, 'nogo'); assert.equal(V({ all: 'pass', address: 'fail' }).verdict, 'caution');
  assert.equal(V({ all: 'pass' }, { brands: [] }).verdict, 'caution');
});
test('omission and warning must come from the same brand', () => {
  const mk = (l, w) => { const e = V({ all: 'pass' }).checks; const checks = Object.fromEntries(e.map(c => [c.id, { status: c.status, evidence: '' }])); checks.listed = combine(l); checks.warnings = combine(w); return evaluate({ id: 'v', name: 'S', brands: ['A', 'B'], region: 'US', ranAt: '', checks }); };
  const f = (brand, status) => ({ brand, status, evidence: '' });
  assert.equal(mk([f('A', 'fail'), f('B', 'pass')], [f('A', 'pass'), f('B', 'caution')]).verdict, 'caution'); assert.equal(mk([f('A', 'fail'), f('B', 'pass')], [f('A', 'caution'), f('B', 'pass')]).verdict, 'nogo');
});
test('overrides recompute the verdict and export carries all sections', () => {
  const e = V({ all: 'pass', domain: 'fail' }, { overrides: { domain: { status: 'pass', note: 'Known | firm' } } }); assert.equal(e.verdict, 'go');
  const md = toMarkdown(e); for (const h of ['1. EXECUTIVE SUMMARY', '2. KEY RED FLAGS', '3. BRAND AUTHENTICITY', '4. REPUTATION SCORE', '5. FINAL VERDICT']) assert.ok(md.includes(h)); assert.ok(md.includes('Known \\| firm')); assert.equal((md.match(/^\| (?!Check)[^-]/gm) || []).length, 17);
});
test('re-run keeps earlier evidence only when a lookup was declined', () => {
  const old = { status: 'pass', evidence: 'A+' }; assert.equal(keepEarlier({ status: 'unverified', retry: true }, old), old); assert.equal(keepEarlier({ status: 'unverified' }, old).status, 'unverified'); assert.equal(keepEarlier({ status: 'fail' }, old).status, 'fail');
  const p = keepEarlier(combine([{ brand: 'A', status: 'unverified', evidence: '', retry: true }]), combine([{ brand: 'A', status: 'fail', evidence: 'x' }])); assert.equal(p.status, 'fail');
});
test('brands the supplier carries: which are checked and what the results mean', async () => {
  const L = (name, x = {}) => ({ name, confidence: 'listed', ...x });
  const l = carriedBrands([L('Zeta', { products: 50 }), L('Alpha', { products: 9 }), L('Petzl'), { name: 'Bose', confidence: 'mention' }], { scan: { brands: [L('Alpha', { authorized: 'claimed' })] }, pastedBrands: ['Pasted'] }, [{ name: 'Petzl' }]).map(b => b.name);
  assert.deepEqual(l, ['Alpha', 'Petzl', 'Zeta', 'Pasted']); assert.deepEqual(carriedBrands([{ name: 'Bose', confidence: 'mention' }]).map(b => b.name), ['Bose']);
  const job = { live() {}, detail() {} }, asked = [], ask = st => async brand => { asked.push(brand); return { listed: { brand, status: st[brand] || 'unverified', evidence: 'e', url: 'https://b.com' }, warnings: { status: 'caution', evidence: 'Brand warns' } }; };
  const known = [{ listed: { brand: 'Petzl', status: 'pass', evidence: 'e', url: 'https://p.com' }, warnings: { status: 'pass' } }], go = (st, k = []) => checkCarried([L('Petzl'), L('A'), L('B')], k, 'S', 's.com', job, null, ask(st));
  const r = await go({ A: 'fail' }, known); assert.deepEqual(asked, ['A', 'B']); assert.equal(r.status, 'caution'); assert.equal(r.perBrand.length, 3); assert.match(r.perBrand[1].evidence, /Brand warns/); assert.match(r.evidence, /Checked 3 of 3 brands.*confirmed by the brand: Petzl.*could read: A.*confirmed: B/);
  assert.equal((await go({}, known)).status, 'pass'); assert.equal((await go({ A: 'fail', B: 'fail' })).status, 'caution'); assert.equal((await go({})).status, 'unverified'); assert.equal((await checkCarried([], [], 'S', '', job, null, ask({}))).status, 'unverified');
  const viking = trade => checkCarried([L('Viking')], [], 'S', '', job, trade, async brand => ({ about: 'range cooker kitchen cookware oven. kitchen cookware',  listed: { brand, status: 'fail', evidence: 'e', url: 'https://vikingrange.com', guess: 'vikingrange.com' }, warnings: {} })); const wrong = await viking('sports'); assert.equal(wrong.status, 'unverified'); assert.equal((await viking(classify('kitchen cookware oven', 1).id)).perBrand[0].status, 'fail'); assert.match(wrong.perBrand[0].evidence, /another company/);
  const names = l => dropCounts(l.map(name => ({ name }))).map(b => b.name); assert.deepEqual(names(['ADATA 16', 'AMD 95', 'G.SKILL 23', 'Dell 6', '3M']), ['ADATA', 'AMD', 'G.SKILL', 'Dell', '3M']); assert.deepEqual(names(['Triple 60', 'Joss', 'Viking', 'TAOM', 'Predator']), ['Triple 60', 'Joss', 'Viking', 'TAOM', 'Predator']);
  asked.length = 0; await checkCarried(Array.from({ length: 40 }, (_, i) => L('N' + i)), [], 'S', '', job, null, ask({})); assert.equal(asked.length, MAX_CARRIED);
  const kept = keepEarlier(combineCarried([{ brand: 'A', status: 'unverified', evidence: '', retry: true }], 5), combineCarried([{ brand: 'A', status: 'pass', evidence: 'x' }], 5)); assert.equal(kept.status, 'pass'); assert.match(kept.evidence, /1 of 5/);
  assert.equal(V({ all: 'pass', portfolio: 'fail' }).verdict, 'caution');
});
test('dealer locators never count as proof that a supplier is not listed', () => {
  const p = { url: 'https://b.com/authorized-dealers', text: 'Our authorized dealers', ext: 30, map: false };
  assert.equal(isFullDealerList(p), true); assert.equal(isFullDealerList({ ...p, url: 'https://b.com/find-a-seller' }), false); assert.equal(isFullDealerList({ ...p, map: true }), false); assert.equal(isFullDealerList({ ...p, text: 'authorized dealers near you' }), false); assert.equal(isFullDealerList({ ...p, ext: 8 }), false);
});
test('brand list parsing', () => {
  assert.deepEqual(parseBrandList('Petzl\r\n petzl \n2. Focal\n- TAOM').brands, ['Petzl', 'Focal', 'TAOM']); assert.deepEqual(parseBrandList('A1, B2; C3'.replace(';', ',')).brands, ['A1', 'B2', 'C3']);
  assert.deepEqual(parseBrandList('sku,Brand,price\n1,"Smith, Jones",2\n2,3M,4').brands, ['Smith, Jones', '3M']);
  const big = parseBrandList(Array.from({ length: 1200 }, (_, i) => 'Brand' + i).join('\n')); assert.equal(big.brands.length, 1000); assert.equal(big.skipped, 200);
  assert.equal(brandKey('Focal Audio'), 'focal'); assert.equal(brandKey('Müller®'), 'muller');
});
test('urls and private networks', () => {
  assert.equal(domainOf('https://shop.foo.co.uk/x'), 'foo.co.uk'); assert.equal(normalizeUrl('foo.com'), 'https://foo.com/'); assert.throws(() => normalizeUrl('javascript:alert(1)')); assert.throws(() => normalizeUrl('localhost'));
  for (const ip of ['127.0.0.1', '10.1.1.1', '192.168.0.1', '169.254.169.254', '::1', '::ffff:127.0.0.1', 'fd00::1']) assert.ok(isPrivateIp(ip), ip); assert.ok(!isPrivateIp('8.8.8.8'));
});
test('extraction helpers', () => {
  assert.deepEqual(findVat('USt-IdNr.: DE 123 456 789'), { country: 'DE', prefix: 'DE', number: '123456789' }); assert.equal(findVat('VAT included in price'), null);
  assert.equal(classify('climbing harness and carabiner').id, 'outdoor');
  const r = Array.from({ length: 8 }, () => ({ stars: 5, date: '2026-01-04', text: 'Great service' })); assert.equal(botted(r, 'x.com').status, 'caution');
});
test('tic-tac-toe engine blocks and wins', () => { assert.equal(bestMove(['X', 'X', null, null, 'O', null, null, null, null]).i, 2); assert.equal(winner(['X', 'X', 'X', null, null, null, null, null, null]).who, 'X'); });

test('browser files: every shared name used is imported, and every import exists', () => {
  const read = f => readFileSync(new URL('../public/' + f, import.meta.url), 'utf8');
  const exportsOf = s => new Set([...s.matchAll(/export (?:const|let|class|(?:async )?function) ([^\n]*)/g)].flatMap(m => [...m[1].matchAll(/^([$\w]+)|, ([$\w]+)(?= = )/g)].map(x => x[1] || x[2])).concat([...s.matchAll(/export \{ ([^}]+) \}/g)].flatMap(m => m[1].split(', '))));
  const core = exportsOf(read('core.js'));
  for (const f of ['app.js', ...readdirSync(new URL('../public/features/', import.meta.url)).map(n => 'features/' + n)]) {
    const s = read(f), mine = new Set();
    for (const m of s.matchAll(/import \{ ([^}]+) \} from '([^']+)'/g)) { const from = exportsOf(read(m[2].replace(/^\.\.\//, '').replace(/^\.\//, f.includes('/') ? 'features/' : ''))); for (const n of m[1].split(', ')) { mine.add(n); assert.ok(from.has(n), `${f} imports ${n}, which ${m[2]} does not export`); } }
    const body = s.replace(/^import .*$/gm, '');
    for (const n of core) if (n.length > 1 && !mine.has(n) && new RegExp(`(?<![\\w.$'"-])${n}(?:\\(|\\.\\w)`).test(body) && !new RegExp(`(?:const|let|function|import \\* as) ${n}\\b|[(,] ?${n}[,)] ?.*=>`).test(s)) assert.fail(`${f} uses ${n} without importing it`);
  }
});
