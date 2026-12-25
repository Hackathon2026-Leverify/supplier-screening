// Groq's part of a screening: sorts brands and fills credibility gaps. It cannot confirm authorization or Amazon
// presence (the app checks brand sites and Amazon itself) or a brand's country (its guesses were wrong in testing).
import { research, grounded, str, obj, cite, data } from '../../shared/groq.js';
import { gather } from '../../shared/evidence.js';
import { CATEGORIES, kbLookup } from '../../shared/knowledge.js';
import { brandKey, clip, domainOf, norm } from '../../shared/text.js';
import { CRED_PARAMS, RATINGS } from './scoring.js';

const PARAMS = Object.keys(CRED_PARAMS).filter(k => !CRED_PARAMS[k].derived && k !== 'authorization');
export async function enrichScan(facts, { name, url, requestedBrand, wantedNames }, opt) {
  const keep = new Set([requestedBrand, ...wantedNames].filter(Boolean).map(brandKey)), own = facts._texts || [], domain = domainOf(url);
  const list = [...facts.brands].filter(b => !kbLookup(b.name)).sort((a, b) => keep.has(brandKey(b.name)) - keep.has(brandKey(a.name)) || (b.products || 0) - (a.products || 0)).slice(0, 25);
  opt.progress?.('Searching for reviews and company records');
  const sources = await gather({ name, domain, own, live: () => opt.signal?.throwIfAborted(), queries: [`${domain || name} trustpilot reviews`, `${name} complaints never received order wrong item`, `${name} annual revenue employees company profile`] });
  const r = await research({ name: 'supplier_profile', sources, task: `Assess the supplier ${data({ name, url, country: facts.country, description: facts.description })}.
1. brands: for each of ${data(list.map(b => b.name))} give its category from general knowledge. Set is_brand false when it is plainly not a brand.
2. more_brands: up to 20 other product brands that the supplier's own extracts say it sells.
3. credibility: rate each of ${PARAMS.map(k => `${k} (${CRED_PARAMS[k].hint})`).join('; ')}.`,
    schema: obj({
      brands: { type: 'array', items: obj({ name: str, is_brand: { type: 'boolean' }, category: { type: 'string', enum: Object.keys(CATEGORIES) } }) },
      more_brands: { type: 'array', items: str },
      credibility: { type: 'array', items: obj({ parameter: { type: 'string', enum: PARAMS }, rating: { type: 'string', enum: Object.keys(RATINGS) }, evidence: str, ...cite }) },
    }) }, opt);
  const byKey = new Map(facts.brands.map(b => [brandKey(b.name), b])), asked = new Set(list.map(b => brandKey(b.name)));
  for (const b of r.brands) {
    const k = brandKey(b.name), cur = asked.has(k) && byKey.get(k); if (!cur) continue;
    if (!b.is_brand) { if (cur.confidence !== 'pasted' && !keep.has(k)) byKey.delete(k); continue; }
    if (b.category !== 'other' && (!cur.category || cur.category === 'other')) cur.category = b.category;
  }
  // A brand is added only when its name is really on the supplier's pages
  for (const n of r.more_brands) { const k = brandKey(n), page = k.length > 2 && own.find(t => ` ${norm(t.text)} `.includes(` ${norm(n).trim()} `)); if (page && !byKey.has(k)) byKey.set(k, { name: clip(n, 60), confidence: 'mention', source: 'Groq research', url: page.url }); }
  facts.brands = [...byKey.values()];
  const cred = {};
  for (const c of r.credibility) { const x = c.rating !== 'unverified' && grounded(c, sources); if (x && !(x.own && ['weak', 'redflag'].includes(c.rating))) cred[c.parameter] = { rating: c.rating, evidence: clip(`${c.evidence} (“${c.quote}”)`, 320), url: x.url }; }
  return cred;
}
