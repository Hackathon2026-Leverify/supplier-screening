// Reads a supplier's public pages (no login) and extracts brands, categories and identity facts.
import * as cheerio from 'cheerio';
import { get, getJson, robots, search } from '../../shared/net.js';
import { CATEGORIES, KB_BRANDS, SEED_BRANDS, kbLookup, regionOf } from '../../shared/knowledge.js';
import { brandKey, norm, clip, hasWord, domainOf, esc, dropCounts } from '../../shared/text.js';

const PAGE_LIMIT = 26, BUDGET = 60_000;
const BRAND_PATH = /\/(?:shop-by-)?(?:brands?|our-brands|manufacturers?|vendors?|marken|marques?|hersteller|marche|marcas|merken|producers?)(?:[/?.\-_]|$)/i;
const PRIORITY = [
  [/brand|manufacturer|vendor|marken|marque|hersteller|marcas|merken|line-?card/i, 100], [/about|company|who-we-are|ueber-uns|uber-uns|a-propos|chi-siamo|history|our-story/i, 80],
  [/contact|kontakt|impressum|legal-notice|mentions-legales|imprint/i, 78], [/wholesale|trade|dealer|reseller|b2b|open-an?-account|distribut/i, 70],
  [/terms|conditions|agb|cgv/i, 60], [/shipping|delivery|returns|refund|payment|faq/i, 58], [/privacy|compliance|certif|quality/i, 45], [/categor|collections|products|catalog|shop/i, 40],
];
const STOP = new Set(`home|about|about us|contact|contact us|login|log in|sign in|sign up|register|account|my account|cart|basket|checkout|search|menu|shop|shop all|view all|see all|show all|all|all brands|brands|our brands|brand|brand list|manufacturers|manufacturer|products|product|new|new arrivals|sale|clearance|blog|news|faq|faqs|help|support|terms|terms and conditions|privacy|privacy policy|cookies|cookie policy|careers|jobs|learn more|read more|shop now|next|previous|back|back to top|close|filter|sort|more|logo|image|banner|icon|facebook|instagram|twitter|x|linkedin|youtube|pinterest|tiktok|whatsapp|visa|mastercard|paypal|american express|amex|apple pay|google pay|klarna|discover|shipping|returns|delivery|wishlist|compare|gift cards|gift card|sitemap|english|deutsch|francais|categories|category|collections|collection|all products|best sellers|featured|download|catalog|catalogue|wholesale|trade|customer service|subscribe|newsletter|email|phone|shop by brand|a z|view products|default title|other|misc|various|n a|none|unknown|generic|example|test|sample|services|company|history|team|skip to content|open account|quick view|add to cart|details|view brand|visit website|website|0 9|resources|events|locations|request a quote|order now|toggle navigation|play|pause|hersteller|marken|angebot|suchen|kontakt|mehr|e mail|trustpilot|reddit|please wait|home page|read reviews|show more|load more|view more|top|name|price|featured brands|popular brands|other brands|related posts`.split('|'));

function plausibleBrand(s) {
  s = clip(s, 200).replace(/\s*\(\d+\)\s*$/, '').replace(/^(shop|view|buy|visit)\s+(all\s+)?/i, '').replace(/\s+(logo|brand|products?|logo image)$/i, '').trim();
  const n = norm(s);
  if (!n || n.length < 2 || s.length > 42 || STOP.has(n) || n.split(' ').length > 5) return null;
  if (/[?!:;{}<>|=@]|https?|www\.|\.(jpe?g|png|svg|webp|gif)$|^\d+([.,]\d+)?$|[$€£]/i.test(s)) return null;
  if (/^(img|image|photo|picture|slide|banner|icon|logo)[\s_-]?\d*$/i.test(s)) return null;
  if (Object.values(CATEGORIES).some(c => norm(c.name) === n || c.words.includes(n))) return null;
  return s;
}

const wordRx = Object.entries(CATEGORIES).filter(([, c]) => c.words.length).map(([id, c]) => [id, c.words.map(w => [new RegExp(`(?<![\\p{L}\\p{N}])${esc(w)}(?:s|es)?(?![\\p{L}\\p{N}])`, 'giu'), w.includes(' ') ? 2 : 1])]);
export function classify(text, min = 1) {
  const t = String(text || '').slice(0, 60000); let best = null, top = 0; const scores = {};
  for (const [id, ws] of wordRx) {
    let s = 0; for (const [re, w] of ws) s += Math.min(8, (t.match(re) || []).length) * w;
    if (s) scores[id] = s; if (s > top) { top = s; best = id; }
  }
  return { id: top >= min ? best : null, scores };
}

// A brand link's text and address should name the same thing; "Contact us" pointing at /brands/x is not a brand
function slugMatch(label, slug) {
  let s = slug; try { s = decodeURIComponent(slug); } catch { /* keep */ }
  s = norm(s).replace(/ /g, ''); const l = norm(label).replace(/ /g, '');
  return !/\p{L}/u.test(s) || (l.length >= 2 && (s.includes(l) || (l.length > 4 && s.includes(l.slice(0, Math.max(4, Math.ceil(l.length * 0.6)))))));
}

function jsonLd($) {
  const out = [];
  $('script[type="application/ld+json"]').each((_, el) => {
    try { const walk = o => { if (Array.isArray(o)) o.forEach(walk); else if (o && typeof o === 'object') { if (o['@type']) out.push(o); if (o['@graph']) walk(o['@graph']); if (o.itemListElement) walk(o.itemListElement); if (o.item) walk(o.item); } }; walk(JSON.parse($(el).text())); } catch { /* malformed */ }
  });
  return out;
}
const isType = (o, re) => [].concat(o['@type']).some(t => re.test(String(t)));

const CC = { 'united states': 'US', usa: 'US', 'u.s.a.': 'US', 'united kingdom': 'GB', uk: 'GB', england: 'GB', scotland: 'GB', wales: 'GB', germany: 'DE', deutschland: 'DE', france: 'FR', italy: 'IT', italia: 'IT', spain: 'ES', netherlands: 'NL', nederland: 'NL', belgium: 'BE', austria: 'AT', österreich: 'AT', switzerland: 'CH', poland: 'PL', polska: 'PL', sweden: 'SE', denmark: 'DK', finland: 'FI', norway: 'NO', ireland: 'IE', portugal: 'PT', 'czech republic': 'CZ', latvia: 'LV', lithuania: 'LT', estonia: 'EE', china: 'CN', 'hong kong': 'HK', taiwan: 'TW', japan: 'JP', canada: 'CA', mexico: 'MX', australia: 'AU', india: 'IN', turkey: 'TR', pakistan: 'PK', bangladesh: 'BD', singapore: 'SG' };
const PHONE = { 44: 'GB', 49: 'DE', 33: 'FR', 39: 'IT', 34: 'ES', 31: 'NL', 32: 'BE', 43: 'AT', 41: 'CH', 48: 'PL', 46: 'SE', 45: 'DK', 358: 'FI', 47: 'NO', 353: 'IE', 351: 'PT', 420: 'CZ', 371: 'LV', 370: 'LT', 372: 'EE', 86: 'CN', 852: 'HK', 886: 'TW', 81: 'JP', 61: 'AU', 91: 'IN', 90: 'TR' };
const VAT = { AT: 'U\\d{8}', BE: '[01]\\d{9}', DE: '\\d{9}', DK: '\\d{8}', ES: '[A-Z\\d]\\d{7}[A-Z\\d]', FI: '\\d{8}', FR: '[A-Z\\d]{2}\\d{9}', IE: '\\d[A-Z\\d]\\d{5}[A-Z]{1,2}', IT: '\\d{11}', LU: '\\d{8}', NL: '\\d{9}B\\d{2}', PL: '\\d{10}', PT: '\\d{9}', SE: '\\d{12}', CZ: '\\d{8,10}', LV: '\\d{11}', LT: '\\d{9}(?:\\d{3})?', EE: '\\d{9}', HU: '\\d{8}', RO: '\\d{2,10}', BG: '\\d{9,10}', SK: '\\d{10}', SI: '\\d{8}', HR: '\\d{11}', GB: '\\d{9}(?:\\d{3})?', CY: '\\d{8}[A-Z]', MT: '\\d{8}', EL: '\\d{9}' };
const US_ADDR = /\b(\d{1,6}\s+[A-Z0-9][\w.'’# -]{3,50}?,?\s*(?:[\w#. -]{0,25},\s*)?[A-Z][A-Za-z. ]{2,25},?\s+(A[KLRZ]|C[AOT]|D[CE]|FL|GA|HI|I[ADLN]|K[SY]|LA|M[ADEINOST]|N[CDEHJMVY]|O[HKR]|PA|RI|S[CD]|T[NX]|UT|V[AT]|W[AIVY])\.?,?\s+\d{5}(?:-\d{4})?)\b/;
const UK_ADDR = /([\w .,'’&/-]{10,90}?,?\s*\b[A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2})\b/;

export function findVat(text) {
  for (const m of text.matchAll(/(?:VAT|USt|UID|TVA|P\.?\s?IVA|Partita IVA|BTW|NIF|CIF|MwSt|DIČ|Moms|ALV|PVN)[^A-Z0-9]{0,30}(?:[A-Za-z.\-]{0,14}[^A-Z0-9]{0,6})?([A-Z]{2})[\s.]?([A-Z0-9][A-Z0-9 .\-]{6,17})/g)) {
    const re = VAT[m[1]]; if (!re) continue;
    const hit = new RegExp('^' + re).exec(m[2].replace(/[ .\-]/g, ''));
    if (hit) return { country: m[1] === 'EL' ? 'GR' : m[1], prefix: m[1], number: hit[0] };
  }
  return null;
}

// Names that are also everyday words; they only count with a ® or ™ next to them
const HOMONYM = new Set(['apple', 'head', 'global', 'select', 'arena', 'stanley', 'alpine', 'badger', 'fossil', 'pilot', 'target', 'kong', 'continental', 'focal', 'puma', 'shun', 'wilson', 'citadel', 'pioneer', 'predator', 'butterfly', 'molten', 'weber', 'braun', 'staub', 'lodge', 'hertz']);
const namedIn = (text, n) => n.length >= 3 && hasWord(text, n) && (!HOMONYM.has(brandKey(n)) || new RegExp(`${esc(n)}(?:®|™)`).test(text));

// The site declines automated reading: use what a search engine already shows publicly about it
async function fromSearch(facts, url, name, names, progress) {
  progress('Portal blocks automated reading; using public search results');
  const site = domainOf(url), rs = [];
  for (const q of [`site:${site} brands`, `site:${site} about contact`]) { const s = await search(q); if (!s.ok) break; rs.push(...s.results.filter(r => domainOf(r.url) === site)); }
  if (!rs.length) return;
  const text = rs.map(r => `${r.title}. ${r.snippet}`).join(' \n ');
  for (const n of new Map(names.map(n => [brandKey(n), n])).values()) if (brandKey(n) !== brandKey(name) && namedIn(text, n)) facts.brands.push({ name: n, confidence: 'mention', source: 'Search results', url: rs.find(r => hasWord(`${r.title} ${r.snippet}`, n))?.url || url, products: null, category: null });
  const c = classify(text, 2), top = Object.entries(c.scores).sort((a, b) => b[1] - a[1]);
  facts.siteCategories = top.filter(x => x[1] >= 2).slice(0, 5).map(x => x[0]); if (top.length && (top.length === 1 || top[0][1] >= top[1][1] * 1.8)) facts.mainCategory = c.id;
  facts.description = clip(rs[0].snippet, 260);
  const us = US_ADDR.exec(text); if (us) { facts.identity.address = clip(us[1], 160); facts.country = 'US'; facts.regionEvidence = 'US address in search results'; }
  else if (/\.uk$/.test(site)) { facts.country = 'GB'; facts.regionEvidence = '.uk domain'; } else { const t = site.split('.').at(-1).toUpperCase(); if (t.length === 2 && !['OTHER', 'UNKNOWN'].includes(regionOf(t))) { facts.country = t; facts.regionEvidence = `.${t.toLowerCase()} domain`; } }
  facts.notes.push('This portal blocks automated reading, so the profile comes from search results and is incomplete. Paste the brand list for a full verdict.');
}

export async function crawl(startUrl, { pageLimit = PAGE_LIMIT, wanted = [], requestedBrand = '', name = '', progress = () => {} } = {}) {
  const t0 = Date.now(), left = () => BUDGET - (Date.now() - t0);
  const facts = { pages: [], brands: [], siteCategories: [], identity: {}, notes: [] };
  const first = await get(startUrl, { timeout: 18000 });
  facts.pages.push({ url: first.url, status: first.status, title: '' });
  if (!first.ok) {
    facts.unreachable = true;
    facts.readIssue = first.status === 403 || first.status === 429 || first.status === 503 ? `The portal blocks automated reading (HTTP ${first.status}). Paste the brand list to continue.`
      : first.status === 401 ? 'The portal needs a login. Paste the brand list to continue.' : `The portal could not be opened (${first.error || 'HTTP ' + first.status}). Check the address or paste the brand list.`;
    facts.loginWalled = first.status === 401;
    if (first.status) await fromSearch(facts, startUrl, name, [...KB_BRANDS.map(b => b.name), ...wanted.map(w => w.name), requestedBrand].filter(Boolean), progress);
    return facts;
  }
  const origin = new URL(first.url).origin, site = domainOf(first.url);
  const bots = await robots(origin);
  const seen = new Set(), docs = [], queue = new Map(); let refused = 0;
  const key = u => { const x = new URL(u); return x.hostname.replace(/^www\./, '') + x.pathname.replace(/\/$/, '') + x.search; };
  const isLetter = u => { const x = new URL(u); return BRAND_PATH.test(x.pathname) && (/\/[a-z]\/?$/i.test(x.pathname) || /[?&]\w+=[a-z]$/i.test(x.search)); };
  const rank = (u, label = '') => { if (isLetter(u)) return 120; const p = new URL(u).pathname, d = p.split('/').filter(Boolean).length; let s = 0; for (const [re, w] of PRIORITY) if (re.test(p) || re.test(label)) { s = w; break; } return s - d * 4; };
  const add = (href, base, label) => {
    try {
      const u = new URL(href, base); u.hash = '';
      if (!/^https?:$/.test(u.protocol) || domainOf(u.href) !== site || /\.(pdf|jpe?g|png|gif|svg|webp|zip|css|js|xml|mp4|docx?|xlsx?)$/i.test(u.pathname) || /\/(cart|checkout|account|login|logout|wishlist)\b/i.test(u.pathname)) return;
      const k = key(u.href); if (seen.has(k)) return;
      const r = rank(u.href, label); if (r > 0 && r > (queue.get(k)?.r ?? 0)) queue.set(k, { url: u.href, r });
    } catch { /* bad href */ }
  };
  const read = r => { try { readPage(r); return true; } catch { return false; } }; // one malformed page must not end the scan
  const readPage = r => {
    const $ = cheerio.load(r.text), ld = jsonLd($), title = clip($('title').first().text(), 120);
    const hasPw = $('input[type="password"]').length > 0, desc = $('meta[name="description"]').attr('content') || $('meta[property="og:description"]').attr('content') || '';
    const prices = $('[itemprop="price"],.price,.product-price,.money').length;
    $('a[href]').each((_, a) => add($(a).attr('href'), r.url, clip($(a).text(), 60)));
    const navText = $('nav a, header a, [class*="menu"] a').map((_, a) => clip($(a).text(), 50)).get();
    $('script,style,noscript,template,svg').remove();
    $('br,p,div,li,td,th,h1,h2,h3,h4,h5,h6,tr,option,a').after(' ');
    const text = $('body').text().replace(/\s+/g, ' ').trim();
    docs.push({ url: r.url, title, $, ld, text, hasPw, desc, navText, prices });
  };
  seen.add(key(first.url));
  if (!read(first)) { facts.unreachable = true; facts.readIssue = 'The portal page could not be parsed. Paste the brand list to continue.'; return facts; }
  facts.pages[0].title = docs[0].title;

  // Sitemap entries help reach brand pages that menus load with scripts
  const maps = bots.sitemaps.length ? bots.sitemaps.slice(0, 2) : [origin + '/sitemap.xml'];
  const mapUrls = [];
  const readMap = async u => { const m = await get(u, { timeout: 8000 }); return m.ok ? [...m.text.matchAll(/<loc>\s*(?:<!\[CDATA\[)?([^<\]]+)/g)].map(x => x[1].trim().replace(/&amp;/g, '&')) : []; };
  for (const list of await Promise.all(maps.map(readMap))) {
    const subs = list.filter(u => /\.xml/i.test(u));
    mapUrls.push(...list.filter(u => !/\.xml/i.test(u)));
    const pick = [...subs.filter(u => /brand|manufact|vendor|page|collection/i.test(u)), ...subs].slice(0, 3);
    for (const l of await Promise.all([...new Set(pick)].map(readMap))) mapUrls.push(...l);
  }
  for (const u of mapUrls.slice(0, 20000)) if (PRIORITY.slice(0, 5).some(([re]) => { try { return re.test(new URL(u).pathname); } catch { return false; } })) add(u, origin);
  progress(`Reading public pages of ${site}`);

  while (docs.filter(d => !isLetter(d.url)).length < pageLimit && docs.length < pageLimit + 28 && queue.size && left() > 0) {
    const batch = [...queue.entries()].sort((a, b) => b[1].r - a[1].r);
    // Individual brand pages all look alike; a couple are enough and leave room for other pages
    const chosen = []; for (const e of batch) { const deep = !isLetter(e[1].url) && BRAND_PATH.test(e[1].url) && new URL(e[1].url).pathname.split('/').filter(Boolean).length > 1; if (deep && docs.filter(d => BRAND_PATH.test(d.url)).length >= 8) { queue.delete(e[0]); continue; } chosen.push(e); if (chosen.length === 4) break; }
    if (!chosen.length) break;
    const rs = await Promise.all(chosen.map(async ([k, e]) => { queue.delete(k); seen.add(k); if (!bots.allowed(e.url)) { refused++; return null; } return get(e.url, { timeout: 12000 }); }));
    for (const r of rs) if (r) { const good = r.ok && /html/i.test(r.type || 'html') && read(r); facts.pages.push({ url: r.url, status: r.status, title: good ? docs.at(-1).title : r.error || '' }); }
    progress(`Read ${docs.length} pages of ${site}`);
  }
  if (refused) facts.notes.push(`${refused} page${refused > 1 ? 's were' : ' was'} skipped because the site’s robots.txt asks crawlers not to read ${refused > 1 ? 'them' : 'it'}`);

  // ---- Public product feeds
  progress('Extracting brands and categories');
  const found = new Map();
  const put = (n, o) => {
    const c = plausibleBrand(n); if (!c) return; const k = brandKey(c); if (!k || k === brandKey(name) || k === brandKey(site.split('.')[0])) return;
    const old = found.get(k);
    if (!old) found.set(k, { name: c, products: 0, text: '', ...o, texts: [o.text || ''] });
    else { old.products += o.products || 0; if (old.texts.length < 40) old.texts.push(o.text || ''); if (o.confidence === 'listed') { old.confidence = 'listed'; } }
  };
  let products = 0, feedCapped = false;
  const isShopify = /cdn\.shopify\.com|Shopify\.theme/i.test(first.text), isWoo = /woocommerce|wp-content/i.test(first.text);
  if (isShopify && bots.allowed(origin + '/products.json')) for (let p = 1; p <= 8 && left() > -15000; p++) {
    const j = await getJson(`${origin}/products.json?limit=250&page=${p}`); if (!j?.products?.length) break;
    products += j.products.length; feedCapped = p === 8;
    for (const x of j.products) put(x.vendor, { products: 1, confidence: 'listed', source: 'Product feed', url: `${origin}/collections/vendors?q=${encodeURIComponent(x.vendor)}`, text: `${x.product_type} ${x.title}` });
    if (j.products.length < 250) break;
  }
  if (isWoo && bots.allowed(origin + '/wp-json/wc/store/v1/products')) for (let p = 1; p <= 4 && left() > -15000; p++) {
    const j = await getJson(`${origin}/wp-json/wc/store/v1/products?per_page=100&page=${p}`); if (!Array.isArray(j) || !j.length) break;
    products += j.length; feedCapped = p === 4;
    for (const x of j) for (const b of x.brands || []) put(b.name, { products: 1, confidence: 'listed', source: 'Product feed', url: b.link, text: `${(x.categories || []).map(c => c.name).join(' ')} ${x.name}` });
    if (j.length < 100) break;
  }

  // ---- Brand links, brand pages, structured data
  for (const d of docs) {
    const { $ } = d;
    $('a[href]').each((_, a) => {
      let u; try { u = new URL($(a).attr('href'), d.url); } catch { return; }
      if (domainOf(u.href) !== site || !BRAND_PATH.test(u.pathname + u.search)) return;
      const slug = u.pathname.split('/').filter(Boolean); if (slug.length < 2 && !u.search) return;
      const label = clip($(a).text(), 80) || $(a).attr('title') || $(a).find('img').attr('alt') || ''; if (slugMatch(label, slug.at(-1) + ' ' + u.search)) put(label, { confidence: 'listed', source: 'Brand link', url: u.href, text: '' });
    });
    const segs = new URL(d.url).pathname.split('/').filter(Boolean);
    if (/^(?:all |our |shop (?:all |by )?|top )?(?:brands?\b|manufacturers\b|marken\b|hersteller\b|line ?card)|\bbrands (?:a|we)\b/i.test(d.title) || ((isLetter(d.url) || BRAND_PATH.test('/' + (segs.at(-1) || ''))) && segs.length <= 3)) {
      const root = ['main', '[role=main]', '#content', '#main', '.main-content', 'body'].map(s => $(s).first()).find(e => e.length);
      // Group candidates by where they sit; the brand list is the largest uniform group on the page
      const groups = new Map();
      root.find('a, img[alt], li, h3, h4').each((_, el) => {
        const e = $(el); if (e.closest('nav,header,footer,form,[class*=breadcrumb],[class*=footer],[class*=menu]').length) return;
        const n = plausibleBrand(el.name === 'img' ? e.attr('alt') : e.find('a,img').length > 1 ? '' : e.text() || (el.name === 'a' ? e.attr('title') : '')); if (!n || !/^[\p{Lu}\d]/u.test(n)) return;
        const href = el.name === 'a' ? e.attr('href') : e.closest('a').attr('href'); let g = `${el.name}.${e.parent().attr('class') || ''}`;
        if (href) try { const u = new URL(href, d.url); g = domainOf(u.href) === site ? 'link:' + u.pathname.replace(/\/?[^/]*\/?$/, '') : 'external'; } catch { /* keep */ }
        if (!groups.has(g)) groups.set(g, new Set()); groups.get(g).add(n);
      });
      const big = [...groups.values()].sort((x, y) => y.size - x.size)[0];
      if (big?.size >= 6) for (const n of [...big].slice(0, 800)) put(n, { confidence: 'listed', source: 'Brand page', url: d.url, text: '' });
    }
    for (const o of d.ld) if (isType(o, /Product/i)) { const b = typeof o.brand === 'string' ? o.brand : o.brand?.name; if (b) put(b, { products: 1, confidence: 'listed', source: 'Product data', url: d.url, text: `${o.category || ''} ${o.name || ''}` }); }
  }
  { const l = dropCounts([...found.values()]); found.clear(); for (const b of l) if (!found.has(brandKey(b.name))) found.set(brandKey(b.name), b); }
  // ---- Known, wanted and requested names mentioned in page text
  const known = [...KB_BRANDS.map(b => b.name), ...SEED_BRANDS, ...wanted.map(w => w.name), ...(requestedBrand ? [requestedBrand] : [])];
  const allText = docs.map(d => d.text + ' ' + d.$('img[alt]').map((_, i) => d.$(i).attr('alt')).get().join(' ')).join('\n');
  for (const n of known) if (!found.has(brandKey(n)) && namedIn(allText, n)) put(n, { confidence: 'mention', source: 'Page text', url: docs.find(d => hasWord(d.text, n))?.url || first.url, text: '' });

  const navAll = [...new Set(docs.slice(0, 6).flatMap(d => d.navText))];
  const siteCats = {}; for (const n of navAll) { if (found.has(brandKey(n))) continue; const c = classify(n).id; if (c) siteCats[c] = (siteCats[c] || 0) + 1; }
  facts.siteCategories = Object.entries(siteCats).sort((a, b) => b[1] - a[1]).slice(0, 12).map(x => x[0]);
  const siteText = `${docs[0].title} ${docs[0].desc} ${docs.filter(d => /about|company/i.test(d.url)).map(d => d.text.slice(0, 4000)).join(' ')} ${navAll.join(' ')}`;
  const cls = classify(siteText, 2), ranked = Object.entries(cls.scores).sort((a, b) => b[1] - a[1]);
  // Only treat the site's main category as every brand's category when it clearly dominates
  if (cls.id && (ranked.length === 1 || ranked[0][1] >= ranked[1][1] * 1.8)) facts.mainCategory = cls.id;
  facts.brands = [...found.values()].slice(0, 800).map(({ texts, text, ...b }) => ({ ...b, products: b.products || null, category: classify(texts.join(' ')).id || null }));

  // "Osprey" on a games site is not the backpack brand: drop reference names from categories the site does not carry
  const own = new Set([...facts.siteCategories, facts.mainCategory, ...facts.brands.map(b => b.confidence === 'listed' && b.category)].filter(Boolean)), keep = new Set([...wanted.map(w => brandKey(w.name)), brandKey(requestedBrand)]);
  if (own.size) facts.brands = facts.brands.filter(b => { const cat = kbLookup(b.name)?.cat; return b.confidence !== 'mention' || !cat || keep.has(brandKey(b.name)) || own.has(cat) || !(facts.mainCategory || facts.siteCategories.length > 1); });

  // ---- Identity
  const ld = docs.flatMap(d => d.ld), org = ld.find(o => isType(o, /Organization|LocalBusiness|Store|Corporation/i) && (o.address || o.telephone || o.legalName)) || {};
  const contact = docs.filter(d => /contact|about|kontakt|impressum|legal|terms|imprint/i.test(d.url)).concat(docs[0]);
  const ctext = contact.map(d => d.text).join(' \n '), a = [].concat(org.address)[0];
  const src = contact[0].url, id = facts.identity;
  if (a && typeof a === 'object' && a.streetAddress) id.address = clip([a.streetAddress, a.addressLocality, a.addressRegion, a.postalCode].filter(Boolean).join(', '), 160);
  const usA = US_ADDR.exec(ctext), ukA = UK_ADDR.exec(ctext);
  if (!id.address && usA) id.address = clip(usA[1], 160); else if (!id.address && ukA) id.address = clip(ukA[1], 130);
  id.addressUrl = src;
  id.phone = org.telephone || clip(docs.map(d => d.$('a[href^="tel:"]').first().attr('href')).find(Boolean)?.slice(4) || '', 30) || null; if (id.phone) try { id.phone = decodeURIComponent(id.phone); } catch { /* keep */ }
  id.email = clip(docs.map(d => d.$('a[href^="mailto:"]').first().attr('href')).find(Boolean)?.slice(7).split('?')[0] || '', 80) || null;
  id.legalName = org.legalName || (/(?:©|\(c\)|copyright)\s*(?:\d{4}(?:\s*[-–]\s*\d{4})?)?,?\s*([A-Z][\w&.,'’ -]{2,60}?(?:Inc|LLC|Ltd|Limited|GmbH|Corp|Co|B\.?V|S\.?A|S\.?r\.?l|AG|plc)\b\.?)/.exec(allText)?.[1]) || null;
  const vat = findVat(ctext) || findVat(allText); if (vat) id.vat = vat;
  id.companyNumber = /(?:company|registration|registered)\s*(?:reg(?:istration)?\.?\s*)?(?:no|number|nr)\.?\s*:?\s*((?:SC|NI|OC)?\d{6,8})\b/i.exec(allText)?.[1] || null;
  const tel = /^\s*(?:\+|00)(\d{1,3})/.exec(id.phone || '') || /(?:tel|phone|call)[^+\d]{0,12}\+(\d{1,3})/i.exec(ctext);
  const tld = site.split('.').at(-1), tldC = { uk: 'GB', eu: null, us: 'US' }[tld] ?? (tld.length === 2 && regionOf(tld.toUpperCase()) !== 'OTHER' ? tld.toUpperCase() : null);
  const ac = a && typeof a === 'object' ? String(a.addressCountry?.name || a.addressCountry || '') : '';
  const ph = tel && Object.keys(PHONE).sort((x, y) => y.length - x.length).find(p => tel[1].startsWith(p));
  const named = Object.keys(CC).find(c => new RegExp(`(?:headquarter|based|located|office|warehouse|address)[^.]{0,60}\\b${esc(c)}\\b`, 'i').test(ctext));
  const pick = [[ac && (CC[ac.toLowerCase()] || (/^[A-Z]{2}$/.test(ac) ? ac : null)), 'Company address in site data'], [vat?.country, 'VAT number on site'], [!id.address || id.address === clip(usA?.[1], 160) ? usA && 'US' : null, 'US address on site'], [tldC, `.${tld} domain`], [ph && PHONE[ph], 'Phone country code'], [ukA && /\b(UK|United Kingdom|England)\b/.test(ctext) && 'GB', 'UK postcode on site'], [tel?.[1]?.[0] === '1' || /\b1?[-. ]?\(?8(00|88|77|66|55|44|33)\)?[-. ]\d{3}[-. ]\d{4}/.test(ctext) ? 'US' : null, 'US phone number'], [named && CC[named], 'Location stated on site']].find(x => x[0]);
  if (pick) { facts.country = pick[0]; facts.regionEvidence = pick[1]; }

  // ---- History, catalogue, terms
  const now = new Date().getFullYear();
  for (const d of [...contact, ...docs]) { const m = /\b(?:since|established|founded|est\.?|seit|depuis|dal)\s*(?:in\s*)?((?:18|19|20)\d{2})\b/i.exec(d.text); if (m && +m[1] <= now) { facts.foundedYear = +m[1]; facts.foundedEvidence = { text: clip(d.text.slice(Math.max(0, m.index - 60), m.index + 90)), url: d.url }; break; } }
  const mapProducts = mapUrls.filter(u => /\/(products?|item|p)\//i.test(u)).length, claim = /\b(?:over|more than)?\s*(\d{1,3}(?:[,.]\d{3})+|\d{3,6})\+?\s*(?:products|items|SKUs|articles|Artikel)\b/i.exec(allText);
  if (products) { facts.catalogueSize = products; facts.catalogueEvidence = `${products}${feedCapped ? '+' : ''} products in the public feed`; }
  else if (mapProducts) { facts.catalogueSize = mapProducts; facts.catalogueEvidence = `${mapProducts}+ product pages in the part of the sitemap read`; }
  else if (claim) { facts.catalogueSize = +claim[1].replace(/[,.]/g, ''); facts.catalogueEvidence = `Site states “${clip(claim[0], 60)}”`; }
  facts.description = clip(docs[0].desc || docs[0].text, 260);
  const nature = []; if (/wholesal/i.test(allText)) nature.push('wholesale'); if (/distribut/i.test(allText)) nature.push('distributor'); if (/manufactur(?:er|ing) (?:of|our)|we manufacture|our factory/i.test(allText)) nature.push('manufacturer'); if (/add to (cart|basket|bag)|in den warenkorb|ajouter au panier/i.test(allText)) nature.push('online shop'); if (/drop ?ship/i.test(allText)) nature.push('dropshipping');
  facts.productNature = nature.length ? nature.join(', ') : null;

  const authRx = /[^.!?\n]{0,140}\b(?:authori[sz]ed|official|exclusive)\s+(?:\w+\s+){0,2}(?:distributor|dealer|reseller|retailer|partner|stockist)s?\b[^.!?\n]{0,160}/gi;
  for (const d of docs) for (const m of d.text.matchAll(authRx)) {
    facts.authorizationClaim ??= { text: clip(m[0]), url: d.url };
    for (const b of facts.brands) if (!b.authorized && hasWord(m[0], b.name)) { b.authorized = 'claimed'; b.authorizedEvidence = { text: `Supplier’s own claim: “${clip(m[0], 160)}”`, url: d.url }; }
  }
  const page = re => docs.find(d => re.test(d.url) || re.test(d.title));
  const sig = facts.signals = {};
  const sign = (k, re) => { const d = docs.find(d => re.test(d.text)); if (d) sig[k] = { url: d.url, text: clip(d.text.slice(Math.max(0, d.text.search(re) - 40), d.text.search(re) + 120), 170) }; };
  sign('moq', /minimum (order|purchase)|\bMOQ\b|mindestbestell/i); sign('payment', /payment terms|net ?30|bank transfer|credit card|payment method|zahlungs/i); sign('shipping', /shipping (policy|rates|cost|times?)|delivery (time|cost|charge)|ships? (within|from)|versandkosten/i); sign('returns', /returns? (policy|within|are|&)|refund|rücksend|widerruf/i); sign('certs', /\bISO ?9001|\bISO ?14001|UL[- ]listed|\bCE[- ]mark|FDA[- ]registered|\bGMP\b|NSF certified/i);
  if (page(/privacy|datenschutz|confidentialite/i)) sig.privacy = { url: page(/privacy|datenschutz|confidentialite/i).url }; if (page(/terms|conditions|agb|cgv/i)) sig.terms = { url: page(/terms|conditions|agb|cgv/i).url };
  sig.prices = docs.some(d => d.prices > 2) || products > 0; sig.loginPrices = /(log ?in|sign ?in|register)\s+(to|for)\s+(see|view)?\s*(price|pricing)/i.test(allText);

  const thin = docs[0].text.length < 500;
  if (!facts.brands.length) {
    facts.loginWalled = docs[0].hasPw || sig.loginPrices || docs.some(d => d.hasPw && d.text.length < 1500);
    facts.readIssue = facts.loginWalled ? 'The brand list sits behind a login. Paste it to get a verdict.' : thin ? 'The site loads its content with scripts, so its pages could not be read. Paste the brand list to get a verdict.' : 'No brand list was found on the public pages. Paste it to get a verdict.';
  } else if (sig.loginPrices) { facts.loginWalled = true; facts.notes.push('Prices are only shown after login'); }
  facts._texts = docs.map(d => ({ url: d.url, title: d.title, text: d.text })); // used during the run, never stored
  return facts;
}
