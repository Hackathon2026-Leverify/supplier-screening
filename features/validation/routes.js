import { randomUUID } from 'node:crypto';
import { Bad, csv, file, findDup, link, need, own, slug, text } from '../../shared/http.js';
import { keepEarlier } from '../../shared/research.js';
import { companyKey, domainOf, parseBrandList } from '../../shared/text.js';
import { evaluate, validationSummary, toMarkdown, CHECKS, STATUSES } from './report.js';
import { validateSupplier, VALIDATE_STAGES } from './run.js';

/** One validation: run() gathers the evidence, commit() saves it. */
export const validateJob = {
  stages: VALIDATE_STAGES,
  run: (input, db, job) => validateSupplier(input, { useAi: input.useAi, saved: findDup(db.suppliers, input.name, input.url), wanted: db.wanted }, job),
  commit(db, { useAi, ...input }, r) {
    const cur = findDup(db.validations, input.name, input.url), v = { ...input, regionInput: input.region, ...r, checks: Object.fromEntries(Object.entries(r.checks).map(([k, c]) => [k, keepEarlier(c, cur?.checks?.[k])])), id: cur?.id || randomUUID().slice(0, 8), overrides: cur?.overrides || {}, ranAt: new Date().toISOString() };
    db.validations[v.id] = v; const e = evaluate(v); return { id: v.id, verdict: e.verdict, verdictName: e.verdictName };
  },
};

export function validationRoutes({ db, save, jobs }) {
  return [
  ['POST', '/api/validate', async (_, b) => {
    const input = { name: text(b.name, 120, 'Supplier name', true), url: link(b.url), brands: parseBrandList(b.brands || '', 6).brands, region: ['auto', 'US', 'UK', 'EU', 'Other'].includes(b.region) ? b.region : 'auto', notes: text(b.notes, 2000, 'Notes') };
    const dup = findDup(db.validations, input.name, input.url); if (dup && !b.force) return { duplicate: validationSummary(evaluate(dup)) };
    return { job: await jobs.start('validate', input.name, domainOf(input.url) || companyKey(input.name), { ...input, useAi: b.useAi !== false }) };
  }],
  ['GET', '/api/validations', () => Object.values(db.validations).map(v => validationSummary(evaluate(v))).sort((a, b) => b.ranAt.localeCompare(a.ranAt))],
  ['GET', '/api/validations/export.csv', () => file('validations.csv', 'text/csv; charset=utf-8', csv([['Supplier', 'Website', 'Verdict', 'Summary', 'Region', 'Brands checked', 'Red flags', 'Reputation /10', ...CHECKS.map(c => c.name), 'Notes', 'Validated at'],
    ...Object.values(db.validations).map(evaluate).sort((a, b) => b.ranAt.localeCompare(a.ranAt)).map(e => [e.name, e.url, e.verdictName, e.summary, e.region, e.brands.join('; '), e.redFlags.map(f => f.title).join('; '), e.reputation.score, ...CHECKS.map(c => { const x = e.checks.find(y => y.id === c.id); return x ? `${x.statusName}${x.overridden ? ' (set by you)' : ''}: ${x.evidence}` : ''; }), e.notes, e.ranAt])]))],
  ['GET', '/api/validations/:id', ({ id }) => evaluate(need(db.validations, id, 'Validation'))],
  ['DELETE', '/api/validations/:id', async ({ id }) => { need(db.validations, id, 'Validation'); delete db.validations[id]; await save(); return { ok: true }; }],
  ['POST', '/api/validations/:id/override', async ({ id }, b) => { const v = need(db.validations, id, 'Validation'); if (!CHECKS.some(c => c.id === b.check)) throw new Bad('Unknown check'); v.overrides ??= {}; if (b.status == null) delete v.overrides[b.check]; else { if (!own(STATUSES, b.status)) throw new Bad('Unknown status'); v.overrides[b.check] = { status: b.status, note: text(b.note, 500, 'Note'), at: new Date().toISOString() }; } await save(); return evaluate(v); }],
  ['GET', '/api/validations/:id/export.md', ({ id }) => { const e = evaluate(need(db.validations, id, 'Validation')); return file(`validation-${slug(e.name)}.md`, 'text/markdown; charset=utf-8', toMarkdown(e)); }],
  ['GET', '/api/validations/:id/export.json', ({ id }) => { const e = evaluate(need(db.validations, id, 'Validation')); return file(`validation-${slug(e.name)}.json`, 'application/json; charset=utf-8', JSON.stringify(e, null, 2)); }],
  ];
}
