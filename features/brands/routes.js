// Option 2: the wanted-brand database. Importing re-matches every screened supplier.
import { Bad, text } from '../../shared/http.js';
import { brandKey, parseBrandList } from '../../shared/text.js';
import { buildReport } from '../screening/scoring.js';

export function brandRoutes({ db, save }) {
  const report = s => buildReport(s, db.wanted, db.settings);
  return [
  ['GET', '/api/wanted', () => db.wanted],
  ['POST', '/api/wanted', async (_, b) => {
    const { brands, skipped } = parseBrandList(b.text, 1000); if (!brands.length) throw new Bad('No brand names found in that text');
    const before = Object.fromEntries(Object.values(db.suppliers).map(s => [s.id, report(s).brands.filter(x => x.wanted).length]));
    const base = b.mode === 'replace' ? [] : db.wanted, seen = new Set(base.map(w => brandKey(w.name))), src = text(b.source, 80, 'Source') || 'Pasted list', add = brands.filter(n => !seen.has(brandKey(n)));
    if (base.length + add.length > 5000) throw new Bad('The brand database holds up to 5,000 brands');
    db.wanted = [...base, ...add.map(name => ({ name, source: src }))]; await save();
    const matches = Object.values(db.suppliers).map(s => ({ id: s.id, name: s.name, matched: report(s).brands.filter(x => x.wanted).length, before: before[s.id] })).filter(m => m.matched || m.before);
    return { added: add.length, duplicates: brands.length - add.length, skipped, total: db.wanted.length, matches };
  }],
  ['POST', '/api/wanted/remove', async (_, b) => { const name = text(b.name, 200, 'Brand'); db.wanted = db.wanted.filter(w => w.name !== name); await save(); return db.wanted; }],
  ];
}
