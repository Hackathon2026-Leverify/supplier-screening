import fs from 'node:fs/promises';
import path from 'node:path';
import { DEFAULT_SETTINGS } from '../features/screening/scoring.js';
import { SEED_BRANDS } from './knowledge.js';

const fresh = () => ({ version: 1, settings: structuredClone(DEFAULT_SETTINGS), wanted: SEED_BRANDS.map(name => ({ name, source: 'Seed list' })), suppliers: {}, validations: {} });
export async function openStore(file) {
  let db;
  try { db = { ...fresh(), ...JSON.parse(await fs.readFile(file, 'utf8')) }; }
  catch (e) {
    // Never overwrite an unreadable database: set it aside first
    if (e.code !== 'ENOENT') { const bak = `${file}.unreadable-${Date.now()}`; await fs.copyFile(file, bak); console.warn(`Database could not be read; a copy is kept at ${bak}`); }
    db = fresh();
  }
  let chain = Promise.resolve();
  const save = () => (chain = chain.catch(() => {}).then(async () => {
    await fs.mkdir(path.dirname(file), { recursive: true });
    const tmp = file + '.tmp'; await fs.writeFile(tmp, JSON.stringify(db));
    // OneDrive and antivirus can hold the file for a moment on Windows
    for (let i = 0; ; i++) try { await fs.rename(tmp, file); break; } catch (e) { if (i > 8 || !['EPERM', 'EBUSY', 'EACCES'].includes(e.code)) throw e; await new Promise(r => setTimeout(r, 60 * (i + 1))); }
  }));
  return { db, save };
}
