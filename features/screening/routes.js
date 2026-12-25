import { randomUUID } from 'node:crypto';
import { Bad, csv, file, findDup, link, need, own, text } from '../../shared/http.js';
import { brandKey, domainOf, parseBrandList } from '../../shared/text.js';
import { buildReport, summary, CRED_PARAMS, RATINGS, DEFAULT_SETTINGS } from './scoring.js';
import { scanSupplier, SCAN_STAGES } from './scan.js';

export const STAGES = { screened: 'Screened', approved: 'Approved for scraping', feed: 'Feed file', asin: 'ASIN evaluation' };

/** One screening: run() gathers the facts, commit() saves them. */
export const scanJob = {
  stages: SCAN_STAGES,
  run: (input, db, job) => scanSupplier(input, { wanted: db.wanted, useAi: input.useAi }, job),
  commit(db, input, facts) {
    const { name, url, requestedBrand, notes, pasted } = input;
    // Look up again: the record may have changed while the scan ran
    const cur = own(db.suppliers, input.id) || findDup(db.suppliers, name, url), at = new Date().toISOString();
    const s = { id: cur?.id || randomUUID().slice(0, 8), name, url, requestedBrand, notes, stage: cur?.stage || 'screened', overrides: cur?.overrides || {}, pastedBrands: [...new Set([...(cur?.pastedBrands || []), ...pasted])], scan: facts, scannedAt: at, firstScannedAt: cur?.firstScannedAt || at };
    db.suppliers[s.id] = s; const r = buildReport(s, db.wanted, db.settings);
    return { id: s.id, verdict: r.verdict, verdictName: r.verdictName, score: r.score, incomplete: r.incomplete };
  },
};

export function screeningRoutes({ db, save, jobs }) {
  const report = s => buildReport(s, db.wanted, db.settings);
  const scan = (input, existing) => jobs.start('scan', input.name, domainOf(input.url), { ...input, id: existing?.id, hadBrands: !!existing?.scan?.brands?.length });
  return [
  ['POST', '/api/scan', async (_, b) => {
    const input = { name: text(b.name, 120, 'Supplier name', true), url: link(b.url, true), requestedBrand: text(b.requestedBrand, 80, 'Requested brand'), notes: text(b.notes, 2000, 'Notes'), pasted: parseBrandList(b.brandList || '').brands, useAi: b.useAi !== false };
    const dup = findDup(db.suppliers, input.name, input.url);
    if (dup && !b.force) return { duplicate: summary(report(dup)) };
    return { job: await scan(input, dup) };
  }],
  ['GET', '/api/suppliers', () => Object.values(db.suppliers).map(s => summary(report(s))).sort((a, b) => b.scannedAt.localeCompare(a.scannedAt))],
  ['GET', '/api/suppliers/:id', ({ id }) => report(need(db.suppliers, id, 'Supplier'))],
  ['DELETE', '/api/suppliers/:id', async ({ id }) => { need(db.suppliers, id, 'Supplier'); delete db.suppliers[id]; await save(); return { ok: true }; }],
  ['POST', '/api/suppliers/:id/rescan', async ({ id }, b) => { const s = need(db.suppliers, id, 'Supplier'); return { job: await scan({ name: s.name, url: s.url, requestedBrand: s.requestedBrand, notes: s.notes, pasted: [], useAi: b.useAi !== false }, s) }; }],
  ['POST', '/api/suppliers/:id/brands', async ({ id }, b) => { const s = need(db.suppliers, id, 'Supplier'), { brands } = parseBrandList(b.list); if (!brands.length && !b.replace) throw new Bad('No brand names found in that text'); const base = b.replace ? [] : s.pastedBrands || [], seen = new Set(base.map(brandKey)); s.pastedBrands = [...base, ...brands.filter(x => !seen.has(brandKey(x)))].slice(0, 1000); await save(); return report(s); }],
  ['POST', '/api/suppliers/:id/stage', async ({ id }, b) => { const s = need(db.suppliers, id, 'Supplier'); if (!own(STAGES, b.stage)) throw new Bad('Unknown stage'); s.stage = b.stage; await save(); return report(s); }],
  ['POST', '/api/suppliers/:id/override', async ({ id }, b) => { const s = need(db.suppliers, id, 'Supplier'); if (!own(CRED_PARAMS, b.param)) throw new Bad('Unknown parameter'); s.overrides ??= {}; if (b.rating == null) delete s.overrides[b.param]; else { if (!own(RATINGS, b.rating)) throw new Bad('Unknown rating'); s.overrides[b.param] = { rating: b.rating, note: text(b.note, 500, 'Note'), at: new Date().toISOString() }; } await save(); return report(s); }],
  ['POST', '/api/settings', async (_, b) => {
    if (b.reset) { db.settings = structuredClone(DEFAULT_SETTINGS); await save(); return db.settings; }
    const nw = structuredClone(db.settings);
    for (const g of Object.keys(DEFAULT_SETTINGS)) for (const k of Object.keys(DEFAULT_SETTINGS[g])) if (b[g]?.[k] !== undefined) { const n = Number(b[g][k]); if (b[g][k] === '' || b[g][k] === null || !Number.isFinite(n) || n < 0 || n > 100) throw new Bad('Weights and thresholds must be numbers from 0 to 100'); nw[g][k] = n; }
    if (!Object.values(nw.brandWeights).some(Boolean) || !Object.values(nw.credWeights).some(Boolean)) throw new Bad('At least one weight must be above zero');
    if (nw.thresholds.brandMin > nw.thresholds.brandOk || nw.thresholds.supplierNoGo > nw.thresholds.supplierGo) throw new Bad('The lower threshold cannot be above the upper one');
    db.settings = nw; await save(); return nw;
  }],
  ['GET', '/api/export.json', () => file('suppliers.json', 'application/json; charset=utf-8', JSON.stringify(Object.values(db.suppliers).map(report), null, 2))],
  ['GET', '/api/export.csv', () => file('suppliers.csv', 'text/csv; charset=utf-8', csv([['Supplier', 'Website', 'Verdict', 'Viability score', 'Credibility /10', 'Credibility band', 'Credibility confidence', 'Pipeline stage', 'Region', 'Scope', 'Categories', 'OK brands', 'Check-first brands', 'Not-OK brands', 'Blockers', 'Requested brand', 'Notes', 'Screened at'],
    ...Object.values(db.suppliers).map(report).map(r => { const n = st => r.brands.filter(b => b.status === st).map(b => b.name).join('; '); return [r.name, r.url, r.verdictName, r.score ?? '', r.credibility.score, r.credibility.band, r.credibility.confidence, STAGES[r.stage], r.regionName, r.scope, r.categories.map(c => `${c.name} (${c.verdict.label})`).join('; '), n('ok'), n('check'), n('no'), r.blockers.map(b => b.title).join('; '), r.requestedBrand, r.notes, r.scannedAt]; })]))],
  ];
}
