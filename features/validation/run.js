// Option 3: collects evidence for the 16 checks. Add a new check here and in report.js (CHECKS).
import { crawl } from '../screening/crawler.js';
import { researchChecks } from './ai.js';
import * as R from '../../shared/research.js';
import { aiState } from '../../shared/claude.js';
import { regionOf } from '../../shared/knowledge.js';
import { brandKey, domainOf } from '../../shared/text.js';

export const VALIDATE_STAGES = ['Phase 1: Surface reputation', 'Phase 2: Business legitimacy', 'Phase 3: Brand authorization', 'Phase 4: Digital footprint', 'Applying decision rules'];
export async function validateSupplier(input, { useAi }, job) {
  const { name, url, brands } = input, domain = domainOf(url), runNotes = [];
  job.stage(0, 'Reading the supplier’s site');
  const facts = url ? await crawl(url, { name, pageLimit: 12 }) : { identity: {}, signals: {}, pages: [] };
  if (facts.unreachable) runNotes.push(facts.readIssue.replace(/ ?Paste the brand list.*$/, ''));
  const id = facts.identity, legal = id.legalName || name;
  const region = input.region !== 'auto' ? input.region : { US: 'US', UK: 'UK', EU: 'EU' }[regionOf(facts.country)] || 'Other';
  const c = {};
  // The critical phase gets the first search slots
  const authRun = (async () => { const out = []; for (const br of brands) out.push(await R.brandAuth(br, name, domain)); return out; })(); authRun.catch(() => {});
  job.detail('Trustpilot, Google Reviews, SiteJabber');
  const [tp, sj] = await Promise.all([R.trustpilot(name, domain), R.sitejabber(name, domain)]);
  c.trustpilot = tp; c.sitejabber = sj.check; c.google = await R.googleReviews(name, id.address);
  c.complaints = await R.complaints(name, domain, sj.reviews); c.botted = R.botted(sj.reviews, domain);

  job.stage(1, 'BBB, state filings, VIES, Companies House, D&B');
  const na = t => ({ status: 'na', evidence: t, url: null }), g = await R.gleif(legal) || (legal !== name ? await R.gleif(name) : null);
  const [b, sos, v, reg, d] = await Promise.all([
    region === 'US' ? R.bbb(name, domain) : na('BBB covers US and Canadian companies'), region === 'US' ? R.usFiling(legal, g) : na('Only for US companies'),
    region === 'EU' ? R.vies(id.vat) : na(region === 'UK' ? 'UK VAT numbers left VIES after Brexit' : 'Only for EU companies'),
    region === 'UK' ? R.companiesHouse(legal, id.companyNumber) : region === 'EU' ? (g ? { status: g.status === 'ACTIVE' ? 'pass' : g.status === 'INACTIVE' ? 'fail' : 'unverified', evidence: `${g.name} is ${String(g.status).toLowerCase()} in the global LEI register (${g.jurisdiction})`, url: g.url, hard: true } : { status: 'unverified', evidence: 'No exact match in the LEI register. Search the national register through the EU e-Justice portal.', url: 'https://e-justice.europa.eu/topics/registers-business-insolvency-land/business-registers-search-company-eu_en' }) : na('Only for UK and European companies'),
    R.dnb(name)]);
  Object.assign(c, { bbb: b, sos, vies: v, register: reg, dnb: d });

  job.stage(2, brands.length ? `Reading the official ${brands.join(', ')} website${brands.length > 1 ? 's' : ''}` : ''); const per = await authRun;
  for (const k of ['listed', 'loa', 'warnings']) c[k] = R.combine(per.map(p => p[k]));

  job.stage(3, 'Domain records, address, revenue');
  const [dom, addr, rev] = await Promise.all([R.domainAge(url), R.address(id.address), R.revenue(name)]);
  Object.assign(c, { domain: dom, address: addr, revenue: rev });

  let method = 'public';
  if (useAi && aiState().ready) {
    job.detail('Claude is cross-checking all 16 points');
    try {
      const known = Object.fromEntries(Object.entries(c).map(([k, x]) => [k, { status: x.status, evidence: x.evidence, url: x.url }]));
      const r = await researchChecks({ name, url, brands, region, legalName: id.legalName, address: id.address, phone: id.phone, notes: input.notes }, known, { signal: job.signal, progress: job.detail });
      const merge = (old, nw) => !nw || old?.hard || old?.status === 'na' || (nw.status === 'unverified' && old?.status !== 'unverified') ? old : nw;
      for (const k of Object.keys(c)) if (!['listed', 'loa', 'warnings'].includes(k)) c[k] = merge(c[k], r.checks[k]);
      for (const k of ['listed', 'loa', 'warnings']) c[k] = brands.length ? R.combine(per.map(p => { const n = r.brandResults.find(x => x.check === k && brandKey(x.brand) === brandKey(p[k].brand)); return merge(p[k], n && { ...n, brand: p[k].brand }); })) : c[k];
      method = 'claude';
    } catch (e) { job.live(); console.error('Claude research failed:', e.message); runNotes.push(`Claude research did not complete (${e.message}), so this run uses public lookups only`); }
  }
  job.stage(4);
  return { checks: c, region, method, runNotes };
}
