// Input checks and response helpers used by every feature's routes
import { companyKey, domainOf, normalizeUrl } from './text.js';

export class Bad extends Error { constructor(m, code = 400) { super(m); this.code = code; } }
export const text = (v, max, label, need) => { const s = String(v ?? '').replace(/\s+/g, ' ').trim(); if (need && !s) throw new Bad(`${label} is required`); if (s.length > max) throw new Bad(`${label} is too long (limit ${max} characters)`); return s; };
export const own = (o, k) => Object.hasOwn(o, k) ? o[k] : undefined;
export const need = (o, k, what) => own(o, k) || (() => { throw new Bad(`${what} not found`, 404); })();
export const link = (v, required) => { const s = text(v, 500, 'Website', required); if (!s) return ''; try { return normalizeUrl(s); } catch { throw new Bad('Enter a website address such as https://supplier.com'); } };
export const findDup = (coll, name, url) => Object.values(coll).find(s => (url && s.url && domainOf(s.url) === domainOf(url)) || ((!url || !s.url) && companyKey(s.name) === companyKey(name)));
export const csv = rows => '\uFEFF' + rows.map(r => r.map(c => { let s = String(c ?? ''); if (/^[=+\-@\t]/.test(s)) s = "'" + s; return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; }).join(',')).join('\r\n');
export const file = (name, type, body) => ({ file: { name, type, body } });
export const slug = s => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50) || 'supplier';
