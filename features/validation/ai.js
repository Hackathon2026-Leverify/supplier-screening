import { research, str, obj, http, data } from '../../shared/claude.js';
import { clip } from '../../shared/text.js';
import { CHECKS } from './report.js';

export async function researchChecks(input, known, opt) {
  const ids = CHECKS.map(c => c.id);
  const r = await research(`Validate this supplier for an Amazon US wholesale buyer. Return a result for each of the 16 checks.
<supplier>${data(input)}</supplier>
<already_found>${data(known)}</already_found>

Checks: ${CHECKS.map(c => `${c.id} = ${c.name}`).join('; ')}.
Rules:
- pass = confirmed good. caution = mixed or partial. fail = confirmed bad. na = does not apply to this region (bbb and sos are US only; vies is EU only; register is Europe and UK).
- Reviews: look for patterns of non-delivery, ghosting and wrong items. Discount five-star reviews with clustered dates or generic text and report that under botted.
- sos: pass only if the entity is Active or in Good Standing. bbb: F is a fail.
- listed, loa and warnings: work from each brand's official website and return one brand_results entry per brand and check. listed fails only when a complete published dealer list omits the supplier. warnings is caution when the brand warns about unauthorized sellers.
- domain: under 1 year is a fail. address: a home or virtual mailbox (UPS Store, Regus) is a fail.
- rating_out_of_5: the published star score for review sites, otherwise -1.`, {
    name: 'submit_validation', description: 'Submit the finished validation. Call once, at the end.',
    input_schema: obj({
      checks: { type: 'array', items: obj({ id: { type: 'string', enum: ids }, status: { type: 'string', enum: ['pass', 'caution', 'fail', 'unverified', 'na'] }, evidence: str, source_url: str, rating_out_of_5: { type: 'number' } }) },
      brand_results: { type: 'array', items: obj({ brand: str, check: { type: 'string', enum: ['listed', 'loa', 'warnings'] }, status: { type: 'string', enum: ['pass', 'caution', 'fail', 'unverified'] }, evidence: str, source_url: str }) },
    }),
  }, { maxSearches: 25, ...opt });
  const clean = c => { const url = http(c.source_url), st = !url && ['pass', 'caution', 'fail'].includes(c.status) ? 'unverified' : c.status; return { status: st, evidence: clip(c.evidence, 360), url }; };
  const checks = {};
  for (const c of r.checks) checks[c.id] = { ...clean(c), ...(c.rating_out_of_5 > 0 && c.rating_out_of_5 <= 5 ? { rating: c.rating_out_of_5 * 2 } : {}) };
  return { checks, brandResults: r.brand_results.map(b => ({ brand: b.brand, check: b.check, ...clean(b) })) };
}
