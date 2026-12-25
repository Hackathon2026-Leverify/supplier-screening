import test from 'node:test';
import assert from 'node:assert/strict';
import { brandRoutes } from '../features/brands/routes.js';
import { validationRoutes } from '../features/validation/routes.js';
import { CHECKS } from '../features/validation/report.js';
import { readBackup } from '../shared/backup.js';
import { fresh } from '../shared/store.js';

const run = (routes, m, p, b) => routes.find(r => r[0] === m && r[1] === p)[2]({}, b);
const check = { status: 'pass', evidence: 'Rated "A", good', url: null };
const setup = () => { const db = fresh(); db.validations.a1 = { id: 'a1', name: 'Test, Co', url: 'https://t.com', brands: ['Petzl'], region: 'US', notes: '=1+1', ranAt: '2026-12-25T10:00:00.000Z', overrides: {}, runNotes: [], checks: Object.fromEntries(CHECKS.map(c => [c.id, check])) }; return { db, save: async () => {}, jobs: {} }; };

test('brand CSV shows new brands first, with the date they were added', async () => {
  const ctx = setup(), r = brandRoutes(ctx);
  await run(r, 'POST', '/api/wanted', { text: 'New Brand', source: 'list.csv' });
  const lines = run(r, 'GET', '/api/wanted/export.csv').file.body.split('\r\n');
  assert.equal(lines[0], '\uFEFFBrand,Source,Added on,Found at');
  assert.match(lines[1], /^New Brand,list\.csv,\d{4}-\d\d-\d\d,/);
  assert.equal(lines.length, 12);
  assert.ok(readBackup(JSON.parse(JSON.stringify(ctx.db))).wanted.at(-1).addedAt, 'a backup keeps the date');
});
test('validation CSV has a column for each of the 16 checks and safe cells', () => {
  const body = run(validationRoutes(setup()), 'GET', '/api/validations/export.csv').file.body, [head, row] = body.split('\r\n');
  assert.equal(head.replace(/"[^"]*"/g, 'x').split(',').length, 10 + CHECKS.length);
  assert.ok(row.startsWith('"Test, Co",https://t.com,')); assert.ok(row.includes('Rated ""A"", good')); assert.ok(row.includes("'=1+1"));
});
