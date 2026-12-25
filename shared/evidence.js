// Collects short, numbered extracts about a supplier for Groq to judge. Uses the app's own free search,
// which remembers results, so repeating a query from research.js costs nothing.
import * as cheerio from 'cheerio';
import { get, search } from './net.js';
import { belongs } from './identity.js';
import { clip, domainOf, norm } from './text.js';

const plain = html => { const $ = cheerio.load(html); $('script,style,noscript,nav,footer').remove(); $('br,p,div,li,td,h1,h2,h3').after(' '); return $('body').text().replace(/\s+/g, ' ').trim(); };
/** The part of a page around the first place the company is named. */
const around = (text, name, domain, size) => { const at = Math.max(0, ...[name, domain].filter(Boolean).map(k => text.toLowerCase().indexOf(k.toLowerCase()))); return clip(text.slice(Math.max(0, at - 150)), size); };

export async function gather({ queries, who, domain, own = [], live = () => {} }) {
  const out = [], seen = new Set(), add = (url, text, mine) => { const k = norm(text).slice(0, 120); if (k && !seen.has(k)) { seen.add(k); out.push({ url, text, own: mine }); } };
  const hits = [], open = []; // open: has the name, but its page must still prove it is the supplier
  for (const q of queries) { live(); for (const r of (await search(q)).results) { if (domainOf(r.url) === domain) continue; const b = belongs(r, who); if (b === 'yes') hits.push(r); else if (b === 'maybe') open.push(r); } }
  const pages = [...new Set([...hits.slice(0, 3), ...open].map(h => h.url))].slice(0, 6);
  live();
  const read = new Map((await Promise.all(pages.map(async u => { const r = await get(u, { timeout: 9000 }).catch(() => ({})); return [u, r.ok && /html/i.test(r.type || '') ? plain(r.text) : '']; }))).filter(([, t]) => t.length > 200 && belongs({ snippet: t }, who) === 'yes'));
  for (const h of [...hits, ...open.filter(o => read.has(o.url))].slice(0, 14)) add(h.url, clip(`${h.title}. ${h.snippet}`, 380));
  for (const [u, t] of read) add(u, around(t, who.name, domain, 700));
  for (const t of own.slice(0, 5)) add(t.url, clip(t.text, 700), true);
  let room = 10000; // characters, to stay inside Groq's free per-minute limit
  return out.filter(x => (room -= x.text.length) > 0).map((x, i) => ({ n: i + 1, ...x }));
}
