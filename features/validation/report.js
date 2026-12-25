// Option 3: the checks, the decision rules and the five-part report. Pure functions.
export const PHASES = { 1: 'Surface Reputation', 2: 'Business Legitimacy', 3: 'Brand Authorization', 4: 'Digital Footprint Analysis' };
export const CHECKS = [
  { id: 'trustpilot', phase: 1, name: 'Trustpilot reviews' },
  { id: 'google', phase: 1, name: 'Google Reviews' },
  { id: 'sitejabber', phase: 1, name: 'SiteJabber reviews' },
  { id: 'complaints', phase: 1, name: 'Non-delivery, ghosting or wrong-item patterns' },
  { id: 'botted', phase: 1, name: 'Botted 5-star reviews filtered out' },
  { id: 'bbb', phase: 2, name: 'Better Business Bureau rating', only: 'US' },
  { id: 'sos', phase: 2, name: 'Secretary of State filing', only: 'US' },
  { id: 'vies', phase: 2, name: 'EU VAT number (VIES)', only: 'EU' },
  { id: 'register', phase: 2, name: 'Local company register', only: 'EUUK' },
  { id: 'dnb', phase: 2, name: 'D&B D-U-N-S and Paydex' },
  { id: 'listed', phase: 3, name: 'Listed by the brand as authorized', critical: true },
  { id: 'loa', phase: 3, name: 'Letter of Authorization requirement', critical: true },
  { id: 'warnings', phase: 3, name: 'Unauthorized-seller warnings', critical: true },
  { id: 'portfolio', phase: 3, name: 'Authorized for the brands it carries' },
  { id: 'domain', phase: 4, name: 'Domain age (Whois)' },
  { id: 'address', phase: 4, name: 'Physical address' },
  { id: 'revenue', phase: 4, name: 'Annual revenue and company size' },
];
export const STATUSES = { pass: 'Pass', caution: 'Caution', fail: 'Fail', unverified: 'Unverified', na: 'Not applicable' };
export const RULES = [
  { id: 'auth', verdict: 'nogo', text: 'Not listed as authorized and the brand warns about unauthorized sellers', why: 'Amazon can remove the listing and suspend the account, and invoices from this supplier would not prove authenticity.' },
  { id: 'inactive', verdict: 'nogo', text: 'Company filing or VAT number is inactive or invalid', why: 'There is no active legal entity to hold to account if funds are lost.' },
  { id: 'domain', verdict: 'nogo', text: 'Wholesale site is less than 1 year old', why: 'New “wholesale” domains are the most common advance-payment scam pattern.' },
  { id: 'complaints', verdict: 'nogo', text: 'Repeated reports of non-delivery, ghosting or wrong items', why: 'A pattern of undelivered orders puts funds at direct risk.' },
  { id: 'bbb', verdict: 'nogo', text: 'BBB rating is F', why: 'An F rating reflects unresolved complaints or known deception.' },
  { id: 'address', verdict: 'nogo', text: 'Residential or virtual-mailbox address and no confirmed company filing', why: 'Neither a real location nor a legal entity can be confirmed.' },
];

const strip = s => String(s || '').replace(/[.\s]+$/, '');

export function evaluate(v) {
  const checks = CHECKS.map(d => {
    const a = STATUSES[v.checks?.[d.id]?.status] ? v.checks[d.id] : { status: 'unverified', evidence: d.id === 'portfolio' ? 'This validation was made before this check was added. Run it again to check the brands this supplier carries.' : 'No evidence collected' };
    const o = v.overrides?.[d.id];
    return { ...d, phaseName: PHASES[d.phase], status: o ? o.status : a.status, statusName: STATUSES[o ? o.status : a.status], evidence: o ? o.note || 'Set manually' : a.evidence, url: a.url || null, perBrand: a.perBrand || null, rating: o ? null : a.rating ?? null, overridden: !!o, auto: { status: a.status, evidence: a.evidence } };
  });
  const s = Object.fromEntries(checks.map(c => [c.id, c.status])), by = Object.fromEntries(checks.map(c => [c.id, c]));
  // Per brand: a brand that both omits the supplier and warns about resellers is enough on its own
  const pair = !by.listed.overridden && !by.warnings.overridden && (by.listed.perBrand || []).some(l => l.status === 'fail' && (by.warnings.perBrand || []).some(w => w.brand === l.brand && ['caution', 'fail'].includes(w.status)));
  const legal = ['sos', 'vies', 'register'], legalOk = legal.some(k => s[k] === 'pass');
  const multi = (v.brands || []).length > 1;
  const hit = {
    auth: pair || (s.listed === 'fail' && ['caution', 'fail'].includes(s.warnings) && (!multi || by.listed.overridden || by.warnings.overridden || !by.listed.perBrand)),
    inactive: legal.some(k => s[k] === 'fail'), domain: s.domain === 'fail', complaints: s.complaints === 'fail', bbb: s.bbb === 'fail', address: s.address === 'fail' && !legalOk,
  };
  const triggered = RULES.filter(r => hit[r.id]);
  const goNeeds = [
    { ok: (v.brands || []).length > 0 && s.listed === 'pass', text: 'Every brand lists the supplier as authorized' },
    { ok: legalOk, text: 'Active company filing or valid VAT number confirmed' },
    { ok: s.domain === 'pass', text: 'Domain is more than 3 years old' },
    { ok: ['pass', 'caution'].includes(s.address), text: 'Physical address located' },
    { ok: !checks.some(c => c.status === 'fail'), text: 'No failed checks' },
  ];
  const verdict = triggered.length ? 'nogo' : goNeeds.every(g => g.ok) ? 'go' : 'caution';
  const redFlags = [...triggered.map(r => ({ title: r.text, detail: r.why, breaker: true })), ...checks.filter(c => c.status === 'fail').map(c => ({ title: c.name, detail: c.evidence, breaker: false }))];

  const auth = s.listed === 'pass' ? { level: 'good', title: 'Verifiable', text: 'The brand itself names this supplier, so invoices should stand up to an Amazon authenticity request.' }
    : s.listed === 'fail' ? { level: 'bad', title: 'Not verifiable', text: 'The supplier is missing from the brand’s own list. Without a Letter of Authorization, invoices may be rejected by Amazon.' }
      : { level: 'warn', title: 'Not yet verifiable', text: (v.brands || []).length ? 'The brand’s authorized list could not confirm or rule out this supplier. Ask for a Letter of Authorization and confirm it with the brand.' : 'No brand was given to check. Add the brands you plan to buy and run the validation again.' };

  const repIds = ['bbb', 'trustpilot', 'google', 'sitejabber'], val = { pass: 9, caution: 5, fail: 1 };
  const rated = repIds.map(id => by[id]).filter(c => val[c.status] !== undefined).map(c => c.rating != null ? c.rating : val[c.status]);
  const reputation = { score: rated.length ? Math.round(rated.reduce((a, b) => a + b, 0) / rated.length * 10) / 10 : null, sources: rated.length, of: repIds.filter(id => s[id] !== 'na').length, items: repIds.map(id => ({ name: by[id].name, status: s[id], statusName: by[id].statusName, evidence: by[id].evidence, url: by[id].url })) };

  const n = k => checks.filter(c => c.status === k).length;
  const verdictName = { go: 'GO', nogo: 'NO-GO', caution: 'PROCEED WITH CAUTION' }[verdict];
  const missing = goNeeds.filter(g => !g.ok).map(g => g.text);
  const open = checks.filter(c => c.status === 'unverified').map(c => c.name);
  const summary = verdict === 'nogo' ? `Do not send money to ${v.name}. ${triggered[0].text}: ${triggered[0].why}`
    : verdict === 'go' ? `${v.name} passes the checks that protect the Amazon account and your funds.`
      : `Nothing disqualifies ${v.name}, but ${missing.length} of ${goNeeds.length} conditions for a GO ${missing.length === 1 ? 'is' : 'are'} not met. Hold payment until they are closed.`;
  const reasoning = [
    `Of ${CHECKS.length} checks, ${n('pass')} passed, ${n('caution')} need care, ${n('fail')} failed, ${n('unverified')} could not be verified and ${n('na')} did not apply.`,
    ...(triggered.length ? triggered.map(r => `Deal-breaker: ${r.text}. ${r.why}`) : missing.map(m => `Still needed for GO: ${m.charAt(0).toLowerCase() + m.slice(1)}.`)),
    `Amazon compliance: ${auth.text}`,
    verdict === 'go' ? 'Fund security: start with a small order, pay by card or a protected method, and keep every invoice.' : verdict === 'nogo' ? 'Fund security: make no deposit, wire or prepayment.' : 'Fund security: no wire or prepayment yet. Use a card or escrow for any test order.',
  ];
  return { id: v.id, name: v.name, url: v.url, brands: v.brands || [], region: v.region, notes: v.notes || '', ranAt: v.ranAt, method: v.method, verdict, verdictName, summary, redFlags, authenticity: { ...auth, listed: by.listed, loa: by.loa, warnings: by.warnings, portfolio: by.portfolio }, reputation, reasoning, goNeeds, open, checks, rules: RULES.map(r => ({ ...r, hit: hit[r.id] })), counts: { pass: n('pass'), caution: n('caution'), fail: n('fail'), unverified: n('unverified'), na: n('na') }, runNotes: v.runNotes || [] };
}

export const validationSummary = e => ({ id: e.id, name: e.name, url: e.url, brands: e.brands, region: e.region, ranAt: e.ranAt, verdict: e.verdict, verdictName: e.verdictName, counts: e.counts, reputation: e.reputation.score, redFlags: e.redFlags.filter(f => f.breaker).map(f => f.title) });

export function toMarkdown(e) {
  const link = u => u ? ` ([source](${u.replace(/[()\s]/g, encodeURIComponent)}))` : '';
  const t = s => strip(String(s ?? '').replace(/\s+/g, ' ').replace(/([|*_`<>[\]])/g, '\\$1'));
  const L = [`# Supplier validation: ${t(e.name)}`, '', `- Website: ${e.url || 'not given'}`, `- Brands: ${e.brands.map(t).join(', ') || 'none given'}`, `- Region: ${e.region}`, `- Run: ${e.ranAt}`, ...(e.notes ? [`- Notes: ${t(e.notes)}`] : []), '',
    '## 1. EXECUTIVE SUMMARY', '', `**${e.verdictName}**. ${t(e.summary)}.`, '', '## 2. KEY RED FLAGS', '',
    ...(e.redFlags.length ? e.redFlags.map(f => `- ${f.breaker ? '**Deal-breaker:** ' : ''}${t(f.title)}. ${t(f.detail)}`) : ['- None found']), '',
    '## 3. BRAND AUTHENTICITY', '', `**${e.authenticity.title}.** ${t(e.authenticity.text)}.`, '', ...[e.authenticity.listed, e.authenticity.loa, e.authenticity.warnings, e.authenticity.portfolio].map(c => `- ${c.name}: ${c.statusName}. ${t(c.evidence)}${link(c.url)}`), '',
    '## 4. REPUTATION SCORE', '', e.reputation.score == null ? 'No review source could be verified.' : `**${e.reputation.score}/10** from ${e.reputation.sources} of ${e.reputation.of} sources.`, '', ...e.reputation.items.map(c => `- ${c.name}: ${c.statusName}. ${t(c.evidence)}${link(c.url)}`), '',
    '## 5. FINAL VERDICT', '', ...e.reasoning.map(r => `- ${t(r)}`), '', `## All ${CHECKS.length} checks`, ''];
  for (const p of Object.keys(PHASES)) {
    L.push(`### Phase ${p}: ${PHASES[p]}`, '', '| Check | Result | Evidence | Source |', '|---|---|---|---|');
    for (const c of e.checks.filter(c => c.phase == p)) L.push(`| ${c.name} | ${c.statusName}${c.overridden ? ' (manual)' : ''} | ${t(c.evidence)} | ${c.url ? `[link](${c.url.replace(/[()|\s]/g, encodeURIComponent)})` : ''} |`);
    L.push('');
  }
  return L.join('\n');
}
