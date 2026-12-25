// The saved data. On your computer it is one JSON file; on Netlify it lives in Netlify Blobs (shared/netlify.js).
import fs from 'node:fs/promises';
import path from 'node:path';
import { DEFAULT_SETTINGS } from '../features/screening/scoring.js';
import { SEED_BRANDS } from './knowledge.js';

export const fresh = () => ({ version: 1, settings: structuredClone(DEFAULT_SETTINGS), wanted: SEED_BRANDS.map(name => ({ name, source: 'Seed list' })), suppliers: {}, validations: {} });

/** Someone else saved between our read and our write. Read again and redo the change. */
export class Conflict extends Error { constructor() { super('The data changed at the same moment. Please try again.'); this.code = 409; } }
/** Runs fn({db, save}) on up-to-date data, starting over when another save got there first. */
export async function withStore(open, fn, tries = 8) {
  for (let i = 1; ; i++) try { return await fn(await open()); } catch (e) { if (!(e instanceof Conflict) || i >= tries) throw e; await new Promise(r => setTimeout(r, Math.random() * 80 * i)); }
}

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
