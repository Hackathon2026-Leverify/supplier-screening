// Groq's part of a validation: tries to settle checks the public lookups left unverified.
// Brand authorization is never decided here; only the brand's own website can do that (research.js, brandAuth).
import { research, grounded, str, obj, cite, data } from '../../shared/groq.js';
import { gather } from '../../shared/evidence.js';
import { clip, domainOf } from '../../shared/text.js';
import { CHECKS } from './report.js';

const BRAND = ['listed', 'loa', 'warnings', 'portfolio'], OWN = ['vies', 'domain', 'botted', ...BRAND]; // decided by registries and code, not by reading
export async function researchChecks(input, known, opt) {
  const open = CHECKS.filter(c => !OWN.includes(c.id) && known[c.id]?.status === 'unverified'); if (!open.length) return {};
  const { name, legalName, url } = input, domain = domainOf(url), ids = open.map(c => c.id);
  opt.progress?.('Collecting pages for the open checks');
  const sources = (await gather({ who: input.who, domain, live: () => opt.signal?.throwIfAborted(), queries: [`${domain || name} trustpilot reviews`, `${name} google reviews rating`, `${name} complaints never received order wrong item`, `${name} bbb.org business profile BBB rating`, `${legalName || name} company secretary of state business entity status`, `${name} dnb.com business directory company profile`, `${name} annual revenue employees company profile`] }));
  if (!sources.length) return {};
  const r = await research({ name: 'supplier_validation', sources, task: `Validate the supplier ${data({ name, legalName, url, address: input.address, phone: input.phone, region: input.region })}. Return one result for each of these checks: ${open.map(c => `${c.id} = ${c.name}`).join('; ')}.
pass = confirmed good. caution = mixed. fail = confirmed bad.
- complaints: fail only for a clear pattern of non-delivery, ghosting or wrong items by this company; one complaint is caution; no complaints found is unverified.
- sos and register: pass only if the extract says the entity is active or in good standing. bbb: grade F is a fail; a profile without a grade is unverified.
- trustpilot, google, sitejabber: rate only a score published on that same site; 3.8 or more of 5 is pass, under 2.5 is fail.
- address: a home or virtual mailbox (UPS Store, Regus) is a fail; the same street address in an independent directory is a pass.`,
    schema: obj({ checks: { type: 'array', items: obj({ id: { type: 'string', enum: ids }, status: { type: 'string', enum: ['pass', 'caution', 'fail', 'unverified'] }, evidence: str, rating_out_of_5: { type: 'number', description: 'Published star score, otherwise -1' }, ...cite }) } }) }, opt);
  const site = { trustpilot: /trustpilot\./, sitejabber: /sitejabber\./, bbb: /bbb\.org/, dnb: /dnb\.com/ }, out = {};
  for (const c of r.checks) {
    const x = c.status !== 'unverified' && grounded(c, sources); if (!x || x.own || (site[c.id] && !site[c.id].test(x.url))) continue;
    const star = c.rating_out_of_5, shown = star > 0 && star <= 5 && x.text.includes(String(star));
    out[c.id] = { status: c.status, evidence: clip(`${c.evidence} (“${c.quote}”)`, 360), url: x.url, ...(shown && ['trustpilot', 'google', 'sitejabber'].includes(c.id) ? { rating: star * 2 } : {}) };
  }
  return out;
}
