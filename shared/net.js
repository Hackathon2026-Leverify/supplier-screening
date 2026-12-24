// Outbound HTTP: public hosts only, size and time limits, robots.txt, polite search queue.
import dns from 'node:dns/promises';
import net from 'node:net';
import * as cheerio from 'cheerio';
import { clip } from './text.js';

const BOT = 'SupplierScreeningTool';
export const UA = `Mozilla/5.0 (compatible; ${BOT}/1.0)`;
const MAX = 3_000_000;

const blocked = new net.BlockList();
for (const [a, p] of [['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['224.0.0.0', 3]]) blocked.addSubnet(a, p, 'ipv4');
for (const [a, p] of [['::', 128], ['::1', 128], ['fc00::', 7], ['fe80::', 10], ['ff00::', 8]]) blocked.addSubnet(a, p, 'ipv6');
export function isPrivateIp(ip) {
  const m = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(ip); if (m) ip = m[1];
  const v = net.isIP(ip); return !v || blocked.check(ip, v === 6 ? 'ipv6' : 'ipv4');
}
async function assertPublic(url) {
  const u = new URL(url);
  if (!/^https?:$/.test(u.protocol)) throw new Error('Only http and https addresses are supported');
  const h = u.hostname.replace(/^\[|\]$/g, '');
  const ips = net.isIP(h) ? [{ address: h }] : await dns.lookup(h, { all: true }).catch(() => { throw new Error('Website address does not exist'); });
  if (!ips.length || ips.some(i => isPrivateIp(i.address))) throw new Error('Private network addresses are not allowed');
}

/** Never throws: returns {ok, status, url, text, type, error}. */
export async function get(url, { timeout = 12000, headers = {}, signal } = {}) {
  let cur = url;
  try {
    const sig = AbortSignal.any([AbortSignal.timeout(timeout), ...(signal ? [signal] : [])]);
    for (let hop = 0; hop < 6; hop++) {
      await assertPublic(cur);
      const r = await fetch(cur, { redirect: 'manual', signal: sig, headers: { 'user-agent': UA, accept: 'text/html,application/xhtml+xml,*/*;q=0.5', 'accept-language': 'en-US,en;q=0.9', ...headers } });
      const loc = r.headers.get('location');
      if (r.status >= 300 && r.status < 400 && loc) { await r.body?.cancel(); cur = new URL(loc, cur).href; continue; }
      const chunks = []; let n = 0;
      if (r.body) for await (const c of r.body) { chunks.push(c); n += c.length; if (n > MAX) break; }
      const buf = Buffer.concat(chunks), type = r.headers.get('content-type') || '';
      const cs = /charset=["']?([\w-]+)/i.exec(type)?.[1] || /<meta[^>]+charset=["']?([\w-]+)/i.exec(buf.subarray(0, 2048).toString('latin1'))?.[1] || 'utf-8';
      let text; try { text = new TextDecoder(cs).decode(buf); } catch { text = buf.toString('utf8'); }
      return { ok: r.ok, status: r.status, url: cur, text, type };
    }
    return { ok: false, status: 0, url: cur, text: '', type: '', error: 'Too many redirects' };
  } catch (e) {
    const error = e.name === 'TimeoutError' ? 'Timed out' : e.cause?.code || e.message;
    return { ok: false, status: 0, url: cur, text: '', type: '', error };
  }
}
export async function getJson(url, opt) { const r = await get(url, { ...opt, headers: { accept: 'application/json', ...opt?.headers } }); try { return r.ok ? JSON.parse(r.text) : null; } catch { return null; } }

export async function robots(origin) {
  const r = await get(origin + '/robots.txt', { timeout: 7000 });
  const rules = [], maps = []; let groups = [], agents = [], open = false;
  if (r.ok && !/html/i.test(r.type)) for (const line of r.text.split(/\r?\n/)) {
    const m = /^\s*([\w-]+)\s*:\s*([^#]*)/.exec(line); if (!m) continue;
    const k = m[1].toLowerCase(), v = m[2].trim();
    if (k === 'sitemap') maps.push(v);
    else if (k === 'user-agent') { if (!open) { agents = []; open = true; groups.push({ agents, rules: [] }); } agents.push(v.toLowerCase()); }
    else if ((k === 'allow' || k === 'disallow') && groups.length) { open = false; if (v) groups.at(-1).rules.push([k === 'allow', v]); }
  }
  const mine = groups.filter(g => g.agents.some(a => a !== '*' && BOT.toLowerCase().includes(a)));
  for (const g of mine.length ? mine : groups.filter(g => g.agents.includes('*'))) rules.push(...g.rules);
  const rx = rules.map(([allow, p]) => [allow, p.length, new RegExp('^' + p.replace(/[.+?^{}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\$(?!$)/g, '\\$'))]);
  return {
    sitemaps: maps,
    allowed(url) {
      const u = new URL(url), path = u.pathname + u.search; let best = [true, -1];
      for (const [allow, len, re] of rx) if (re.test(path) && (len > best[1] || (len === best[1] && allow))) best = [allow, len];
      return best[0];
    },
  };
}

// One search at a time with a gap. A declined query is skipped; three in a row and searching rests for two minutes.
let queue = Promise.resolve(), pausedUntil = 0, refusals = 0;
const cache = new Map();
export const searchUrl = q => 'https://duckduckgo.com/?q=' + encodeURIComponent(q);
/** Returns {ok, results:[{title,url,snippet}], link}. ok=false means the search could not be made. */
export function search(q) {
  const hit = cache.get(q); if (hit && Date.now() - hit.at < 3600e3) return Promise.resolve(hit.v);
  const run = async () => {
    if (Date.now() < pausedUntil) return { ok: false, results: [], link: searchUrl(q) };
    const ask = () => get('https://html.duckduckgo.com/html/?q=' + encodeURIComponent(q), { timeout: 12000 }), wait = ms => new Promise(s => setTimeout(s, ms));
    const declined = r => r.status !== 200 || /anomaly|challenge-form/i.test(r.text);
    const r = await ask(); await wait(2200);
    const $ = cheerio.load(r.text), results = [];
    $('.result').not('.result--ad').each((_, el) => {
      const a = $(el).find('.result__a').first(); let url = a.attr('href') || '';
      try { url = new URL(url, 'https://duckduckgo.com').searchParams.get('uddg') || url; } catch { /* keep raw */ }
      if (/^https?:/.test(url)) results.push({ title: clip(a.text(), 160), url, snippet: clip($(el).find('.result__snippet').text(), 400) });
    });
    if (declined(r)) { if (++refusals >= 3) { pausedUntil = Date.now() + 120e3; refusals = 0; } return { ok: false, results: [], link: searchUrl(q) }; }
    refusals = 0; const v = { ok: true, results, link: searchUrl(q) };
    if (cache.size > 500) cache.clear();
    cache.set(q, { at: Date.now(), v }); return v;
  };
  const p = queue.then(run); queue = p.catch(() => {}); return p;
}
