// The "authorized for the brands it carries" check: picks brands from the supplier's own range and asks each brand's website.
import { brandAuth, combineCarried } from '../../shared/research.js';
import { classify } from '../screening/crawler.js';
import { kbLookup, officialSite } from '../../shared/knowledge.js';
import { brandKey, dropCounts } from '../../shared/text.js';

export const MAX_CARRIED = 10; // each brand means reading several pages of its website

/** Every brand the supplier carries, most useful to check first. saved = its earlier screening, if there is one. */
export function carriedBrands(crawled = [], saved = null, wanted = []) {
  const all = new Map(), want = new Set(wanted.map(w => brandKey(w.name)));
  const add = b => { const k = brandKey(b.name); if (!k) return; const o = all.get(k); if (!o) all.set(k, { ...b }); else { o.products = Math.max(o.products || 0, b.products || 0); o.authorized ||= b.authorized; } };
  const pasted = (saved?.pastedBrands || []).map(name => ({ name })), found = [...crawled, ...(saved?.scan?.brands || [])], listed = [crawled, saved?.scan?.brands || []].flatMap(l => dropCounts(l.filter(b => b.confidence === 'listed')));
  // Names that only appear in page text are used when there is nothing better
  for (const b of listed.length || pasted.length ? [...listed, ...pasted] : found) add(b);
  const rank = b => (b.authorized ? 8 : 0) + (want.has(brandKey(b.name)) ? 4 : 0) + (officialSite(b.name) ? 2 : 0) + (kbLookup(b.name) ? 1 : 0);
  return [...all.values()].sort((a, b) => rank(b) - rank(a) || (b.products || 0) - (a.products || 0));
}

/** known = results for brands the user typed in, so those are not looked up twice. trade = the supplier's main category. */
export async function checkCarried(brands, known, name, domain, job, trade = null, ask = brandAuth) {
  const done = new Map(known.map(p => [brandKey(p.listed.brand), p])), mine = brands.filter(b => done.has(brandKey(b.name))), rest = brands.filter(b => !done.has(brandKey(b.name))).slice(0, MAX_CARRIED), out = [];
  let i = 0;
  const worker = async () => {
    while (i < rest.length) {
      const n = i++, b = rest[n].name; job.live(); job.detail(`Is ${name} authorized for ${b}? (${n + 1} of ${rest.length} brands it carries)`);
      out[n] = await ask(b, name, domain).catch(() => ({ listed: { brand: b, status: 'unverified', evidence: `The ${b} website could not be read`, url: null, retry: true }, warnings: {} }));
      const cats = [rest[n].category, kbLookup(b)?.cat, trade].filter(Boolean);
      if (out[n].listed.guess && cats.includes(classify(out[n].about, 2).id)) delete out[n].listed.guess; // sells the same kind of goods, so it is the right company
    }
  };
  await Promise.all([worker(), worker(), worker()]);
  // These names were not typed by a person, so "Viking" may have led to another Viking. Only a page that names the supplier settles it.
  const unsure = l => l.guess && ['fail', 'unverified'].includes(l.status);
  const missing = (l, w) => ({ ...l, status: 'fail', evidence: `${l.evidence}. That list may cover only one country or product line, so ask for a Letter of Authorization.${['caution', 'fail'].includes(w.status) ? ` ${w.evidence}` : ''}` });
  const row = ({ listed: l, warnings: w }) => unsure(l) ? { ...l, status: 'unverified', evidence: `The website found for ${l.brand} (${l.guess}) may belong to another company with that name, so it was not used. Check the brand’s own site by hand.` } : l.status === 'fail' ? missing(l, w) : l;
  return combineCarried([...mine.map(b => done.get(brandKey(b.name))), ...out].map(row), brands.length);
}
