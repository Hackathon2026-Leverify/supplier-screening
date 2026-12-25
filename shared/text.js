export const norm = s => String(s ?? '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  .replace(/ß/g, 'ss').replace(/ø/g, 'o').replace(/&/g, ' and ').replace(/['’`®™©]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

const GENERIC_TAIL = new Set('inc llc ltd limited gmbh ag bv co corp corporation company usa us eu uk europe international group brand brands products official srl spa sa sas audio sports sport'.split(' '));
// Different spellings of one brand, written in normalised form (lower case, no punctuation). Add more here.
const ALIASES = { 'ubiquiti networks': 'ubiquiti', 'ubiquiti unifi': 'ubiquiti', unifi: 'ubiquiti', ui: 'ubiquiti', wd: 'western digital', 'wd black': 'western digital', 'logitech g': 'logitech', 'loreal paris': 'loreal', 'team group': 'teamgroup', 'ys organic bee farms': 'ys organic', 'y s organic bee farms': 'ys organic', 'y s organic': 'ys organic', 'hewlett packard': 'hp' };
export const brandKey = s => {
  const w = norm(s).split(' ');
  while (w.length > 1 && GENERIC_TAIL.has(w.at(-1))) w.pop();
  const key = w.join(' ').replace(/^the /, '');
  return ALIASES[key] || key;
};

const LEGAL = new Set('inc incorporated llc llp lp ltd limited plc gmbh ag kg ug bv nv co corp corporation company srl spa sa sas sarl oy ab as aps sl the and'.split(' '));
export const companyKey = s => norm(s).split(' ').filter(w => !LEGAL.has(w)).join(' ');

export const esc = s => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
export const clip = (s, n = 220) => { s = String(s ?? '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s; };

// Case-sensitive whole-word search, so "Focal" does not match "focal length"
export const hasWord = (text, w) => new RegExp(`(?<![\\p{L}\\p{N}])${esc(w)}(?![\\p{L}\\p{N}])`, 'u').test(text);

const SECOND = new Set('co com org net gov ac edu'.split(' '));
export function domainOf(url) {
  try {
    const h = new URL(/^https?:/i.test(url) ? url : 'https://' + url).hostname.toLowerCase();
    const p = h.split('.');
    if (p.length <= 2) return h;
    return p.slice(p.at(-1).length === 2 && SECOND.has(p.at(-2)) ? -3 : -2).join('.');
  } catch { return ''; }
}

export function normalizeUrl(u) {
  u = String(u ?? '').trim();
  if (!u) return '';
  if (!/^[a-z][a-z\d+.-]*:/i.test(u)) u = 'https://' + u;
  const x = new URL(u);
  if (!/^https?:$/.test(x.protocol) || !x.hostname.includes('.')) throw new Error('Enter a website address such as https://supplier.com');
  x.hash = ''; x.username = ''; x.password = '';
  return x.href;
}

function csvRows(text) {
  const rows = []; let row = [], cell = '', q = false;
  const first = text.split(/\r?\n/, 1)[0];
  const sep = [',', ';', '\t'].map(s => [s, first.split(s).length]).sort((a, b) => b[1] - a[1])[0][0];
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; }
    else if (c === '"' && !cell.trim()) { q = true; cell = ''; }
    else if (c === sep) { row.push(cell); cell = ''; }
    else if (c === '\n') { row.push(cell.replace(/\r$/, '')); rows.push(row); row = []; cell = ''; }
    else cell += c;
  }
  row.push(cell); rows.push(row);
  return rows.map(r => r.map(c => c.trim())).filter(r => r.some(Boolean));
}

const HEADER = /^(brands?|brand[ _]?names?|manufacturers?|vendors?|names?)$/i;
/** Accepts one-per-line, comma/semicolon separated, or a CSV with an optional header row. */
export function parseBrandList(text, limit = 1000) {
  const rows = csvRows(String(text ?? '').replace(/^\uFEFF/, ''));
  let names = [];
  if (rows.length) {
    const col = rows[0].findIndex(c => HEADER.test(c));
    if (col >= 0) names = rows.slice(1).map(r => r[col]);
    else {
      // A table repeats the same column count; free text of names does not carry a header.
      const tabular = rows.length > 2 && rows[0].length > 1 && rows.every(r => r.length === rows[0].length) && rows.some(r => r.some(c => /^[\d.$€£%-]+$/.test(c)));
      names = tabular ? rows.map(r => r[r.findIndex(c => c && !/^[\d.$€£%-]+$/.test(c))]) : rows.flat();
    }
  }
  const seen = new Set(), out = []; let skipped = 0;
  for (let n of names) {
    n = String(n ?? '').replace(/^\s*(?:[-*•]|\d+[.)])\s+/, '').trim();
    const k = brandKey(n);
    if (!k || n.length > 80 || seen.has(k)) continue;
    seen.add(k);
    if (out.length >= limit) { skipped++; continue; }
    out.push(n);
  }
  return { brands: out, skipped };
}

/** Some sites print the product count after each brand ("ADATA 16"). When most names end that way it is a count, not part of the name ("Triple 60"). */
export function dropCounts(brands) {
  const re = /^(.*\p{L}.*?)\s+\d{1,5}$/u, n = brands.filter(b => re.test(b.name)).length;
  return brands.length >= 5 && n >= brands.length * .6 ? brands.map(b => ({ ...b, name: re.exec(b.name)?.[1] || b.name })) : brands;
}
