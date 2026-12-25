// Option 1: gathers the raw facts for one supplier
import { crawl } from './crawler.js';
import { rateCredibility } from './credibility.js';
import { enrichScan } from './ai.js';
import * as R from '../../shared/research.js';
import { aiState } from '../../shared/groq.js';
import { kbLookup } from '../../shared/knowledge.js';
import { brandKey, domainOf } from '../../shared/text.js';

export const SCAN_STAGES = ['Reading the public portal', 'Checking brand authorization', 'Checking Amazon US presence', 'Rating supplier credibility', 'Scoring brands and verdict'];
export async function scanSupplier({ name, url, requestedBrand, pasted, hadBrands }, { wanted, useAi }, job) {
  job.stage(0);
  const facts = await crawl(url, { wanted, requestedBrand, name, progress: job.detail });
  if (facts.unreachable && !facts.pages[0].status && !pasted?.length) throw new Error(facts.readIssue.replace(' or paste the brand list', ''));
  if (facts.unreachable && hadBrands) throw new Error('The portal could not be read this time, so the earlier screening was kept');
  const wantedKeys = new Set(wanted.map(w => brandKey(w.name))), req = requestedBrand ? brandKey(requestedBrand) : '';
  const rank = b => (brandKey(b.name) === req ? 4 : 0) + (wantedKeys.has(brandKey(b.name)) ? 2 : 0) + (kbLookup(b.name) ? 1 : 0);
  const top = [...facts.brands].filter(b => b.confidence === 'listed').sort((a, b) => rank(b) - rank(a) || (b.products || 0) - (a.products || 0));
  const domain = domainOf(url); let aiCred = null; facts.method = 'public';
  if (useAi && aiState().ready) {
    job.stage(1, 'Groq is researching the supplier and its brands');
    try { aiCred = await enrichScan(facts, { name, url, requestedBrand, wantedNames: top.slice(0, 20).map(b => b.name) }, { signal: job.signal, progress: job.detail }); facts.method = 'groq'; }
    catch (e) { job.live(); console.error('Groq research failed:', e.message); facts.notes.push(`Groq research did not complete (${e.message}), so this scan uses public lookups only`); }
  }
  // Public checks fill in whatever the research left open
  {
    job.stage(1);
    for (const b of top.filter(b => rank(b) > 0).slice(0, 3).filter(b => !b.authorized)) {
      job.live(); job.detail(`Looking for ${name} on the ${b.name} website`);
      const { listed } = await R.brandAuth(b.name, name, domain);
      if (listed.status === 'pass') { b.authorized = 'confirmed'; b.authorizedEvidence = { text: listed.evidence, url: listed.url }; }
      else if (listed.status === 'fail') { b.authorized = 'denied'; b.authorizedEvidence = { text: listed.evidence, url: listed.url }; }
    }
    job.stage(2);
    for (const b of top.slice(0, 5).filter(b => !b.marketplace)) { job.live(); job.detail(`Checking ${b.name} on Amazon US`); const m = await R.amazonPresence(b.name); if (m) b.marketplace = m; }
  }
  job.stage(3, 'Company registers, VAT, domain records');
  facts.credibility = await rateCredibility(facts, name, url);
  if (aiCred) for (const [k, v] of Object.entries(aiCred)) if ((facts.credibility[k]?.rating || 'unverified') === 'unverified') facts.credibility[k] = v; // fills gaps only
  job.stage(4); delete facts._texts;
  return facts;
}
