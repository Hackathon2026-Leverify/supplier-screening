import { research, str, obj, http, data } from '../../shared/claude.js';
import { CATEGORIES } from '../../shared/knowledge.js';
import { brandKey, clip } from '../../shared/text.js';
import { CRED_PARAMS, RATINGS } from './scoring.js';

export async function enrichScan(facts, { name, url, requestedBrand, wantedNames }, opt) {
  const first = new Set([requestedBrand, ...wantedNames].filter(Boolean).map(brandKey));
  const list = [...facts.brands].sort((a, b) => first.has(brandKey(b.name)) - first.has(brandKey(a.name)) || (b.products || 0) - (a.products || 0)).slice(0, 40);
  const r = await research(`Research this supplier and return structured findings.
<supplier>${data({ name, url, requestedBrand, country: facts.country, identity: facts.identity, description: facts.description, founded: facts.foundedYear })}</supplier>
<brands_found>${data(list.map(b => ({ name: b.name, category: b.category })))}</brands_found>
<excerpts>${data((facts._texts || []).slice(0, 8).map(t => ({ url: t.url, text: clip(t.text, 2500) })))}</excerpts>

1. Brands: for each listed brand give category, two-letter country of the brand's headquarters, whether it is a private label or house brand of this supplier, and whether it has active listings on Amazon US. Drop entries that are clearly not brands by setting is_brand false. If brands_found is empty, look for the supplier's public brand list and add up to 40 brands.
2. Authorization: for up to 6 brands, requested and best-known first, check the brand's own dealer or distributor page for this supplier.
3. Credibility: rate each of ${Object.keys(CRED_PARAMS).filter(k => !CRED_PARAMS[k].derived).join(', ')}.
   ${Object.entries(CRED_PARAMS).filter(([, v]) => !v.derived).map(([k, v]) => `${k}: ${v.hint}`).join('; ')}.
4. Profile: country the supplier ships from, year founded, one-sentence description of what it sells.`, {
    name: 'submit_supplier_profile', description: 'Submit the finished supplier research. Call once, at the end.',
    input_schema: obj({
      country: { ...str, description: 'Two-letter ISO code, or empty string if unknown' }, founded_year: { type: 'integer', description: '0 if unknown' }, description: str,
      brands: { type: 'array', items: obj({ name: str, is_brand: { type: 'boolean' }, category: { type: 'string', enum: Object.keys(CATEGORIES) }, country: { ...str, description: 'Two-letter ISO code or empty' }, private_label: { type: 'boolean' }, amazon_us: { type: 'string', enum: ['active', 'notfound', 'unverified'] }, authorized: { type: 'string', enum: ['confirmed', 'denied', 'unverified'], description: 'confirmed only if the brand itself lists the supplier; denied only if a complete published list omits it' }, authorization_evidence: str, source_url: str }) },
      credibility: { type: 'array', items: obj({ parameter: { type: 'string', enum: Object.keys(CRED_PARAMS).filter(k => !CRED_PARAMS[k].derived) }, rating: { type: 'string', enum: Object.keys(RATINGS) }, evidence: str, source_url: str }) },
    }),
  }, { maxSearches: 15, ...opt });
  const byKey = new Map(facts.brands.map(b => [brandKey(b.name), b]));
  for (const b of r.brands) {
    const k = brandKey(b.name); if (!k) continue; let cur = byKey.get(k);
    if (!b.is_brand) { if (cur && cur.confidence !== 'pasted') { byKey.delete(k); } continue; }
    if (!cur) { if (!http(b.source_url)) continue; cur = { name: clip(b.name, 60), confidence: 'listed', source: 'Claude research', url: b.source_url }; byKey.set(k, cur); }
    if (b.category !== 'other') cur.category = b.category; if (/^[A-Z]{2}$/.test(b.country)) cur.origin = b.country; if (b.private_label) cur.privateLabel = true;
    if (b.amazon_us !== 'unverified') cur.marketplace = { status: b.amazon_us, url: `https://www.amazon.com/s?k=${encodeURIComponent(cur.name)}` };
    if (b.authorized !== 'unverified' && http(b.source_url)) { cur.authorized = b.authorized; cur.authorizedEvidence = { text: clip(b.authorization_evidence, 260), url: b.source_url }; }
  }
  facts.brands = [...byKey.values()];
  if (!facts.country && /^[A-Z]{2}$/.test(r.country)) { facts.country = r.country; facts.regionEvidence = 'Claude research'; }
  if (!facts.foundedYear && r.founded_year > 1700) facts.foundedYear = r.founded_year;
  if (r.description) facts.description = clip(r.description, 300);
  // A rating other than unverified has to carry a source
  return Object.fromEntries(r.credibility.filter(c => c.rating !== 'unverified' && http(c.source_url)).map(c => [c.parameter, { rating: c.rating, evidence: clip(c.evidence, 320), url: c.source_url }]));
}
