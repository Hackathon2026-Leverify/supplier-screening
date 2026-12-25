// Backup and restore: moves all saved data between your computer and the hosted app.
import { Bad, file } from './http.js';
import { fresh } from './store.js';
import { buildReport, summary, DEFAULT_SETTINGS } from '../features/screening/scoring.js';
import { evaluate, validationSummary } from '../features/validation/report.js';

const ID = /^[\w-]{1,64}$/, isObj = o => !!o && typeof o === 'object' && !Array.isArray(o);
/** Returns clean data, or explains why the file cannot be used. */
export function readBackup(b) {
  if (!isObj(b) || !Array.isArray(b.wanted) || !isObj(b.suppliers) || !isObj(b.validations) || !isObj(b.settings)) throw new Bad('That is not a backup file from this app');
  const db = fresh();
  db.wanted = b.wanted.filter(w => typeof w?.name === 'string' && w.name.trim()).slice(0, 5000).map(w => ({ name: w.name.slice(0, 200), source: String(w.source || 'Backup').slice(0, 80), ...(typeof w.addedAt === 'string' && !Number.isNaN(Date.parse(w.addedAt)) && { addedAt: w.addedAt }) }));
  for (const g of Object.keys(DEFAULT_SETTINGS)) for (const k of Object.keys(DEFAULT_SETTINGS[g])) { const n = b.settings[g]?.[k]; if (typeof n === 'number' && n >= 0 && n <= 100) db.settings[g][k] = n; }
  // Build every report once: a damaged record must fail here, not later on a page
  try {
    for (const [id, s] of Object.entries(b.suppliers)) { if (!ID.test(id) || s.id !== id) throw 0; summary(buildReport(s, db.wanted, db.settings)).scannedAt.localeCompare(''); db.suppliers[id] = s; }
    for (const [id, v] of Object.entries(b.validations)) { if (!ID.test(id) || v.id !== id) throw 0; validationSummary(evaluate(v)).ranAt.localeCompare(''); db.validations[id] = v; }
  } catch { throw new Bad('Part of that backup is damaged, so nothing was changed'); }
  return db;
}
export const backupRoutes = ({ db, save }) => [
  ['GET', '/api/backup.json', () => file(`supplier-screening-backup-${new Date().toISOString().slice(0, 10)}.json`, 'application/json; charset=utf-8', JSON.stringify(db))],
  ['POST', '/api/restore', async (_, b) => { const n = readBackup(b); Object.assign(db, n); await save(); return { suppliers: Object.keys(db.suppliers).length, validations: Object.keys(db.validations).length, wanted: db.wanted.length }; }],
];
