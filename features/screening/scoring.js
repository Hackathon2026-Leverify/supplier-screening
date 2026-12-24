// Pure functions: raw scan facts + settings + wanted list + overrides -> report.
// Reports are always recomputed on read, so tuning weights or importing brands never needs a re-scan.
import { CATEGORIES, REGIONS, COUNTRY_NAMES, regionOf, kbLookup } from '../../shared/knowledge.js';
import { brandKey } from '../../shared/text.js';
import { tariff, usOnlyReason, RULES_CHECKED, RULE_SOURCES } from './import-rules.js';

export const DEFAULT_SETTINGS = {
  brandWeights: { portfolio: 25, spec: 25, marketplace: 20, risk: 30 },
  credWeights: { legitimacy: 1.5, authorization: 1.5, portfolio: 1.5, risk: 1.5, history: 1, catalogue: 1, commercial: 1, compliance: 1 },
  thresholds: { brandOk: 70, brandMin: 50, supplierGo: 65, supplierNoGo: 40 },
};

export const CRED_PARAMS = {
  legitimacy: { name: 'Business legitimacy & identity', hint: 'Registered company, verifiable address and contact details' },
  authorization: { name: 'Authorized distribution & authenticity', hint: 'Brands confirm the supplier on their own website' },
  portfolio: { name: 'Portfolio quality', hint: 'Derived from the brand scores', derived: true },
  risk: { name: 'Risk profile', hint: 'Derived from spec, gating, IP and origin flags', derived: true },
  history: { name: 'Trading history & reputation', hint: 'Years in business, domain age, public track record' },
  catalogue: { name: 'Catalogue & pricing transparency', hint: 'Brands, products and prices visible without a login' },
  commercial: { name: 'Commercial terms & fulfilment', hint: 'MOQ, payment, shipping and returns terms published' },
  compliance: { name: 'Compliance & documentation', hint: 'Legal pages, tax IDs, certifications' },
};
export const RATINGS = { strong: { name: 'Strong', credit: 1 }, adequate: { name: 'Adequate', credit: 0.7 }, weak: { name: 'Weak', credit: 0.35 }, redflag: { name: 'Red flag', credit: 0 }, unverified: { name: 'Unverified', credit: 0.1 } };
export const BANDS = [
  { min: 8, name: 'Highly credible', tone: 'good', action: 'Proceed to account opening. Validate brand authorization before the first order.' },
  { min: 6.5, name: 'Credible', tone: 'good', action: 'Proceed, and close the remaining unverified items before paying.' },
  { min: 5, name: 'Moderate', tone: 'warn', action: 'Run a full validation. Start with a small test order on protected payment terms.' },
  { min: 3.5, name: 'Low credibility', tone: 'warn', action: 'Do not prepay. Ask for registration, brand authorization letters and trade references.' },
  { min: -1, name: 'High risk', tone: 'bad', action: 'Do not commit funds. Reconsider only if hard evidence changes the rating.' },
];
const SELL = { easy: 'Easy to sell in US', check: 'Clear checks first', difficult: 'Difficult', avoid: 'Avoid' };
const round = (n, d = 0) => Math.round(n * 10 ** d) / 10 ** d;
const uniq = a => [...new Set(a)];

export function categoryVerdict(catId, region) {
  const c = CATEGORIES[catId] || CATEGORIES.other, r = REGIONS[region] || REGIONS.UNKNOWN;
  const reasons = []; let level = 'easy', returns = 'Low';
  if (c.unknown) return { level: 'check', label: SELL.check, returns: 'Unknown', reasons: ['Category could not be identified from public pages, so confirm what these brands sell'], tariff: { level: 'unknown', label: 'Tariff unknown', text: 'The tariff depends on what the item is, so identify the category first' }, usOnly: false };
  if (c.elec && r.unknown) { level = 'check'; returns = 'Medium'; reasons.push('Supplier region is not identified, so plug type, voltage and frequency need confirming'); }
  else if (c.elec && !r.compatible) {
    if (r.near) { level = 'check'; returns = 'Medium'; reasons.push(`Stock may be built for ${r.power}; confirm US 120 V / 60 Hz versions`); }
    else if (c.elec === 3) { level = catId === 'power' ? 'avoid' : 'difficult'; returns = 'High'; reasons.push(`Built for ${r.power}, while the US needs 120 V / 60 Hz with type A/B plugs`, 'High return risk from plug, voltage and frequency mismatch; UL/FCC marks are often missing'); }
    else if (c.elec === 2) { level = 'difficult'; returns = 'High'; reasons.push(`Mains-powered items are usually ${r.power}; only buy US-specification SKUs`); }
    else { level = 'check'; returns = 'Medium'; reasons.push('Mostly low-voltage, but chargers and adapters may carry a non-US plug'); }
  }
  if (c.importNote && r.imported) reasons.push(c.importNote);
  const usOnly = usOnlyReason(catId, region), duty = tariff(catId, region);
  if (usOnly) { if (level !== 'avoid') level = catId === 'guns' ? 'avoid' : 'difficult'; reasons.unshift(`Only buy this from a US supplier. ${usOnly}`); if (returns === 'Low') returns = 'Medium'; }
  if (duty.level === 'high' && level === 'easy') level = 'check';
  if (c.gate) { if (level === 'easy') level = 'check'; if (returns === 'Low') returns = 'Medium'; reasons.push(c.gate); }
  if (!c.elec && !usOnly && !c.gate) reasons.push(r.imported ? `No plug, voltage or approval issue expected; goods from ${r.name} sell normally in the US` : 'No plug, voltage or approval issue expected');
  return { level, label: SELL[level], returns, reasons, tariff: duty, usOnly: !!usOnly };
}

export function scoreBrand(raw, ctx) {
  const { region, wantedKeys, settings, requestedKey } = ctx;
  const kb = kbLookup(raw.name) || kbLookup(brandKey(raw.name));
  const cat = kb?.cat || (CATEGORIES[raw.category] ? raw.category : 'other');
  const c = CATEGORIES[cat], r = REGIONS[region] || REGIONS.UNKNOWN;
  const country = raw.origin || kb?.country || null;
  const key = brandKey(raw.name);
  const wanted = wantedKeys.has(key), requested = !!requestedKey && requestedKey === key;
  const flags = []; // {type, severity: hard|soft|info, short, text}
  const flag = (type, severity, short, text) => flags.push({ type, severity, short, text });

  let portfolio = wanted ? 1 : requested ? 0.7 : 0.4;

  let spec = 1;
  if (r.unknown) { spec = c.elec ? 0.5 : 0.8; if (c.elec) flag('spec', 'soft', 'spec unconfirmed', 'Supplier region unknown, so confirm plug type and voltage'); }
  else if (!r.compatible && c.elec) {
    if (c.elec === 3 && (!r.near || usOnlyReason(cat, region))) { spec = 0.1; flag('spec', 'hard', `${cat === 'power' ? 'surge/power' : 'networking'} spec issue`, `${c.name} from ${r.name} is built for ${r.power}, not US 120 V / 60 Hz`); }
    else if (r.near) { spec = 0.6; flag('spec', 'soft', 'voltage check', `Stock may be ${r.power}`); }
    else if (c.elec === 2) { spec = 0.35; flag('spec', 'soft', 'plug/voltage issue', `Mains items are likely ${r.power}; order US-specification SKUs only`); }
    else { spec = 0.75; flag('spec', 'info', 'adapter check', 'Low voltage; check that any charger has a US plug'); }
  }
  const usOnly = usOnlyReason(cat, region), duty = tariff(cat, region, country);
  if (usOnly && !c.elec) { spec = 0.1; flag('usonly', 'hard', 'import restriction', usOnly); }
  if (r.imported) { spec = Math.max(0, spec - (duty.level === 'high' ? 0.2 : 0.05)); flag('tariff', duty.level === 'high' ? 'soft' : 'info', duty.level === 'high' ? 'high tariff' : 'tariff exposure', `${duty.label}. ${duty.text}`); }

  // An empty web search does not prove a well-known brand is missing from Amazon
  const seen = raw.marketplace?.status, mp = kb && seen !== 'active' ? 'reference' : seen || 'unverified';
  let marketplace = { active: 1, reference: 0.85, unverified: 0.45, notfound: 0.1 }[mp] ?? 0.45;
  const mpText = { active: 'Listings found on Amazon US', reference: 'Known US retail brand (built-in reference list); confirm current listings', unverified: 'Amazon US presence not checked', notfound: 'No Amazon US listing found' }[mp];
  if (mp === 'unverified') flag('market', 'info', 'Amazon demand not checked', 'Amazon US presence not checked yet');
  if (mp === 'notfound') flag('market', 'soft', 'no Amazon US presence', 'No Amazon US listing came up in a web search; check on Amazon directly');

  let risk = 1;
  const pl = raw.privateLabel || kb?.privateLabel;
  if (pl) { risk -= 0.7; flag('pl', 'hard', 'private label', 'Looks like a private-label or house brand, which has no wholesale demand to tap into'); }
  if (kb?.gated || raw.gated) { risk -= 0.3; flag('gating', 'soft', 'gating issue', 'Brand approval is commonly needed on Amazon US; check in Seller Central'); }
  if (c.gate) { risk -= 0.25; flag('gating', 'soft', 'category approval', c.gate); }
  if (kb?.ip || raw.ip) { risk -= 0.35; flag('ip', 'soft', 'IP-complaint issue', 'Brand tightly controls resale, so complaints are likely without authorization'); }
  if (country === 'CN' || country === 'HK') { risk -= 0.35; flag('china', 'soft', 'China-origin issue', 'China HQ or manufacturing origin: added tariff and authenticity exposure'); }
  if (raw.confidence === 'mention') { risk -= 0.1; flag('confidence', 'soft', 'only mentioned', 'Name appears in page text only; confirm the supplier really stocks it'); }
  if (cat === 'other') flag('category', 'soft', 'category unknown', 'Category not identified, so spec and gating could not be checked');
  risk = Math.max(0, risk);

  const w = settings.brandWeights, parts = { portfolio, spec, marketplace, risk };
  const total = Object.values(w).reduce((a, b) => a + b, 0) || 1;
  const score = round(Object.keys(w).reduce((s, k) => s + w[k] * parts[k], 0) / total * 100);
  const hard = flags.filter(f => f.severity === 'hard'), soft = flags.filter(f => f.severity === 'soft');
  const { brandOk, brandMin } = settings.thresholds;
  let status = hard.length || score < brandMin ? 'no' : soft.length || score < brandOk ? 'check' : 'ok';
  let label = { ok: 'OK', check: 'Check first', no: 'Not OK' }[status];
  if (wanted) {
    const issues = uniq([...hard, ...soft].map(f => f.short));
    if (issues.length) { status = hard.length ? 'no' : 'check'; label = `OK brand, but ${issues.join(' + ')}`; }
    else { status = 'ok'; label = 'OK brand'; }
  }
  // The plain answer a partnership manager needs: can we take this brand from this supplier?
  const buy = usOnly ? { level: 'no', usOnly: true, title: 'Only from a US supplier', text: usOnly }
    : status === 'no' ? { level: 'no', title: 'Do not take', text: hard[0]?.text || `Scores ${score}/100, below your minimum of ${brandMin}` }
    : status === 'check' ? { level: 'check', title: 'Yes, after checks', text: soft.map(f => f.text).join('. ') || `Scores ${score}/100, below your OK mark of ${brandOk}` }
    : { level: 'yes', title: 'Yes, you can take it', text: r.imported ? duty.text : 'No region, tariff or approval problem found' };
  return {
    buy, tariff: duty,
    name: raw.name, key, category: cat, categoryName: c.name, country, countryName: COUNTRY_NAMES[country] || null,
    wanted, requested, score, status, label, flags, products: raw.products || null, confidence: raw.confidence || 'listed',
    authorized: raw.authorized || null, authorizedEvidence: raw.authorizedEvidence || null, url: raw.url || null, source: raw.source || null,
    parts: Object.fromEntries(Object.keys(parts).map(k => [k, { points: round(w[k] * parts[k] / total * 100, 1), max: round(w[k] / total * 100, 1) }])),
    marketplace: { status: mp, text: mpText, url: raw.marketplace?.url || null },
  };
}

const deriveRating = (v, a, b, c) => v >= a ? 'strong' : v >= b ? 'adequate' : v >= c ? 'weak' : 'redflag';

export function credibility(scan, brands, overrides, settings) {
  const auto = { ...(scan.credibility || {}) };
  if (brands.length) {
    const avg = brands.reduce((s, b) => s + b.score, 0) / brands.length;
    auto.portfolio = { rating: deriveRating(avg, 75, 60, 45), evidence: `Average brand score ${round(avg)}/100 across ${brands.length} brand${brands.length > 1 ? 's' : ''}` };
    const n = brands.filter(b => b.flags.some(f => f.severity !== 'info')).length, h = brands.filter(b => b.flags.some(f => f.severity === 'hard')).length;
    const load = (n * 0.5 + h * 0.5) / brands.length;
    auto.risk = { rating: load <= 0.1 ? 'strong' : load <= 0.35 ? 'adequate' : load <= 0.7 ? 'weak' : 'redflag', evidence: `${n} of ${brands.length} brands carry a spec, gating, IP, origin or listing flag; ${h} serious` };
  }
  const sum = Object.values(settings.credWeights).reduce((a, b) => a + b, 0) || 1;
  const params = Object.keys(CRED_PARAMS).map(id => {
    const a = RATINGS[auto[id]?.rating] ? auto[id] : { rating: 'unverified', evidence: 'No public evidence found' };
    const o = overrides?.[id], cur = o ? { rating: o.rating, evidence: o.note || 'Set manually', url: null } : a;
    const max = settings.credWeights[id] / sum * 10;
    return { id, ...CRED_PARAMS[id], rating: cur.rating, ratingName: RATINGS[cur.rating].name, evidence: cur.evidence, url: cur.url || null, max: round(max, 2), points: round(max * RATINGS[cur.rating].credit, 2), overridden: !!o, auto: { rating: a.rating, evidence: a.evidence } };
  });
  const score = round(Math.min(10, params.reduce((s, p) => s + p.points, 0)), 1);
  const known = params.filter(p => p.rating !== 'unverified').reduce((s, p) => s + p.max, 0) / 10;
  const band = BANDS.find(b => score >= b.min), thin = known < 0.45 && score < 5 && !params.some(p => p.rating === 'redflag');
  return { evaluated: !!scan.credibility, score, band: band.name, tone: band.tone, action: thin ? 'Too little is verified to judge this supplier fairly. Do not pay until the unverified items are filled in.' : band.action, confidence: known >= 0.75 ? 'High' : known >= 0.45 ? 'Medium' : 'Low', verifiedShare: round(known * 100), params };
}

// Shop filters print a product count after each brand ("Crucial 142"). When many names end that way, the number is a count.
export function stripCounts(list) {
  const rx = /^(.*\p{L}.*?)\s*\(?\b(\d{1,5})\)?$/u, hits = list.filter(b => /\s\(?\d{1,5}\)?$/.test(b.name));
  if (hits.length < 6 || hits.length < list.length * 0.3) return list;
  return list.map(b => { const m = hits.includes(b) && b.name.match(rx); return m ? { ...b, name: m[1].trim(), products: b.products || Number(m[2]) } : b; }).filter(b => !/^(others?|misc|no brand|unbranded|sonstige|overige)$/i.test(b.name));
}

// Headline shown first in the report, so nobody has to read the scores to act
function answer(brands, categories, region) {
  const pick = (f) => brands.filter(f).map(b => b.name), mine = brands.filter(b => b.wanted);
  const take = pick(b => b.wanted && b.buy.level === 'yes'), after = pick(b => b.wanted && b.buy.level === 'check'), not = pick(b => b.wanted && b.buy.level === 'no');
  const others = pick(b => !b.wanted && b.buy.level === 'yes'), othersCheck = pick(b => !b.wanted && b.buy.level === 'check'), skip = categories.filter(c => c.brands.length && ['avoid', 'difficult'].includes(c.verdict.level)).map(c => c.name);
  const n = (l, w = 'brand') => `${l.length} ${w}${l.length === 1 ? '' : 's'}`;
  const title = !brands.length ? 'Paste the brand list to get an answer'
    : take.length ? `Yes. You can take ${`${take.length} of your brands`} from this supplier`
    : after.length ? `Maybe. ${after.length === 1 ? '1 of your brands needs' : `${after.length} of your brands need`} a check first`
    : not.length ? `No. This supplier has ${not.length} of your brands, but you should not take ${not.length === 1 ? 'it' : 'them'} from here`
    : others.length || othersCheck.length ? `None of your brands were found, but ${n(others.length ? others : othersCheck, 'other brand')} ${others.length ? 'could work' : 'may work after checks'}`
    : 'No. Nothing here is worth pursuing';
  const level = !brands.length ? 'check' : take.length ? 'yes' : after.length || others.length || othersCheck.length ? 'check' : 'no';
  const partial = brands.length > 0 && brands.length < 5;
  return { level, partial, title, mine: mine.map(b => ({ name: b.name, category: b.categoryName, buy: b.buy, tariff: b.tariff.label })), others, othersCheck, skip, where: region.name, imported: !!region.imported };
}

export function buildReport(sup, wanted, settings) {
  const scan = sup.scan, region = regionOf(scan.country);
  const raws = new Map();
  for (const b of [...stripCounts(scan.brands || []), ...(sup.pastedBrands || []).map(name => ({ name, source: 'Pasted list', confidence: 'listed' }))]) {
    const k = brandKey(b.name); if (!k) continue;
    const old = raws.get(k);
    raws.set(k, old ? { ...b, ...old, confidence: [old.confidence, b.confidence].includes('listed') ? 'listed' : old.confidence } : { ...b });
  }
  // Unlabelled brands inherit the supplier's category only when one category clearly dominates
  const tally = {}; for (const b of raws.values()) { const c = kbLookup(b.name)?.cat || b.category; if (c && c !== 'other') tally[c] = (tally[c] || 0) + 1; }
  const [lead] = Object.entries(tally).sort((a, b) => b[1] - a[1]), labelled = Object.values(tally).reduce((a, b) => a + b, 0);
  const main = lead && labelled >= 5 ? (lead[1] / labelled >= 0.7 ? lead[0] : null) : scan.mainCategory && scan.mainCategory !== 'other' ? scan.mainCategory : null;
  const ctx = { region, wantedKeys: new Set(wanted.map(w => brandKey(w.name))), settings, requestedKey: sup.requestedBrand ? brandKey(sup.requestedBrand) : '' };
  const brands = [...raws.values()].map(b => scoreBrand(b.category && b.category !== 'other' ? b : { ...b, category: main || 'other' }, ctx))
    .sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));

  // Categories the team already works in, judged from its own brand list
  const ours = new Set(wanted.map(w => kbLookup(w.name)?.cat).filter(Boolean)); for (const b of brands) if (b.wanted) ours.add(b.category);
  // Every category, including ones seen in site navigation with no brand attached
  const ids = uniq([...brands.map(b => b.category), ...(scan.siteCategories || [])]).filter(id => CATEGORIES[id]);
  const categories = ids.map(id => {
    const list = brands.filter(b => b.category === id);
    return { id, name: CATEGORIES[id].name, icon: CATEGORIES[id].icon, brands: list.map(b => ({ name: b.name, status: b.status, score: b.score })), share: brands.length ? round(list.length / brands.length * 100) : 0, verdict: categoryVerdict(id, region), isNew: id !== 'other' && ours.size > 0 && !ours.has(id), siteOnly: !list.length };
  }).sort((a, b) => b.share - a.share);
  const real = categories.filter(c => c.id !== 'other');

  const ok = brands.filter(b => b.status === 'ok'), check = brands.filter(b => b.status === 'check'), no = brands.filter(b => b.status === 'no');
  const cred = credibility(scan, brands, sup.overrides, settings);
  const T = settings.thresholds;
  let score = null, verdict = 'conditional'; const blockers = [], next = [];
  if (!brands.length) blockers.push({ title: 'No brands could be read', reason: scan.readIssue || 'The public pages do not show a brand list. Paste the brand list to get a real verdict.' });
  else if (brands.length) {
    const top = brands.slice(0, 10);
    score = round(top.reduce((s, b) => s + b.score, 0) / top.length * 0.6 + (ok.length + check.length * 0.5) / brands.length * 40);
    verdict = score >= T.supplierGo && ok.length ? 'go' : score < T.supplierNoGo || (!ok.length && !check.length) ? 'nogo' : 'conditional';
  }
  for (const c of real) if (['avoid', 'difficult'].includes(c.verdict.level) && c.brands.length) blockers.push({ title: `${c.name}: ${c.verdict.label.toLowerCase()}`, reason: c.verdict.reasons[0] });
  const count = t => brands.filter(b => b.flags.some(f => f.type === t && f.severity !== 'info'));
  for (const [t, title, reason] of [['pl', 'Private-label brands', 'House brands have no existing wholesale demand on Amazon US'], ['ip', 'IP-complaint exposure', 'Get written authorization before listing'], ['gating', 'Gated brands or categories', 'Confirm approval in Seller Central before buying'], ['china', 'China-origin brands', 'Check tariff and authenticity documents']]) {
    const l = count(t); if (l.length) blockers.push({ title: `${title} (${l.length})`, reason: `${reason}: ${l.slice(0, 5).map(b => b.name).join(', ')}${l.length > 5 ? '…' : ''}` });
  }
  const dear = categories.filter(c => c.verdict.tariff.level === 'high' && c.brands.length && !c.verdict.usOnly);
  if (dear.length) blockers.push({ title: `High tariff: ${dear.map(c => c.name).join(', ')}`, reason: dear[0].verdict.tariff.text });
  if (sup.requestedBrand) {
    const hit = brands.find(b => b.requested);
    if (!hit && brands.length) blockers.unshift({ title: `${sup.requestedBrand} not found`, reason: 'The requested brand does not appear on the public pages that were read. Ask the supplier directly.' });
  }
  if (!brands.length) next.push('Paste the supplier’s brand list (from a login, price list or email) to complete the screening');
  const usBuy = brands.filter(b => b.wanted && b.buy.usOnly);
  if (usBuy.length) next.push(`Find a US supplier for: ${usBuy.slice(0, 5).map(b => b.name).join(', ')}`);
  if (brands.length && verdict === 'nogo') next.push('Do not pursue unless the supplier can offer US-specification or different brands');
  else if (brands.length) {
    if (ok.length) next.push(`Request the price list and open an account for: ${ok.slice(0, 5).map(b => b.name).join(', ')}`);
    if (check.length) next.push(`Clear the open checks on: ${check.slice(0, 5).map(b => b.name).join(', ')}`);
  }
  const unchecked = [...ok, ...check].filter(b => b.marketplace.status === 'unverified').length;
  if (unchecked && verdict !== 'nogo') next.push(`Confirm Amazon US demand for ${unchecked} brand${unchecked > 1 ? 's' : ''} that could not be checked automatically`);
  next.push('Validate the supplier before committing any funds');
  if (region === 'UNKNOWN') next.push('Confirm where the supplier ships from; the region could not be identified');
  if (verdict === 'go') next.push('Move to “approved for scraping” so the feed file can be prepared');

  return {
    id: sup.id, name: sup.name, url: sup.url, requestedBrand: sup.requestedBrand || '', notes: sup.notes || '', stage: sup.stage, scannedAt: sup.scannedAt, method: scan.method || 'public',
    verdict, verdictName: { go: 'Go', conditional: 'Conditional', nogo: 'No-Go' }[verdict], score, incomplete: !brands.length,
    answer: answer(brands, categories, REGIONS[region]), importRules: { checked: RULES_CHECKED, sources: RULE_SOURCES },
    region, regionName: REGIONS[region].name, power: REGIONS[region].power, brands, counts: { ok: ok.length, check: check.length, no: no.length },
    shortlist: [...ok, ...check].sort((a, b) => b.score - a.score).slice(0, 10).map(b => b.name),
    categories, scope: real.length > 1 ? 'Multi-category' : real.length ? 'Single-category' : 'Not identified', credibility: cred, blockers, nextSteps: next,
    pastedBrands: sup.pastedBrands || [],
    profile: { country: scan.country ? COUNTRY_NAMES[scan.country] || scan.country : null, regionEvidence: scan.regionEvidence, foundedYear: scan.foundedYear, foundedEvidence: scan.foundedEvidence, domainCreated: scan.domainCreated, catalogueSize: scan.catalogueSize, catalogueEvidence: scan.catalogueEvidence, productNature: scan.productNature, description: scan.description, identity: scan.identity || {}, authorizedBrands: brands.filter(b => b.authorized).map(b => ({ name: b.name, level: b.authorized, evidence: b.authorizedEvidence })), authorizationClaim: scan.authorizationClaim || null, pages: scan.pages || [], loginWalled: !!scan.loginWalled, readIssue: scan.readIssue || null, notes: scan.notes || [] },
  };
}

export const summary = r => ({ id: r.id, name: r.name, url: r.url, verdict: r.verdict, verdictName: r.verdictName, score: r.score, incomplete: r.incomplete, stage: r.stage, scannedAt: r.scannedAt, region: r.regionName, scope: r.scope, categories: r.categories.map(c => ({ name: c.name, icon: c.icon, level: c.verdict.level })), okBrands: r.brands.filter(b => b.status === 'ok').map(b => b.name), counts: r.counts, brandCount: r.brands.length, brandNames: r.brands.map(b => b.name), credibility: { score: r.credibility.score, band: r.credibility.band, tone: r.credibility.tone, confidence: r.credibility.confidence, evaluated: r.credibility.evaluated } });
