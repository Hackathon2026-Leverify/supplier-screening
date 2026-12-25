// Evidence gathering from public registries, review sites, brand sites and search. No guesses:
// whatever cannot be confirmed is returned as "unverified" with a link for a manual look.
import * as cheerio from 'cheerio';
import { officialSite } from './knowledge.js';
import { get, getJson, search } from './net.js';
import { belongs, pick } from './identity.js';
import { clip, companyKey, domainOf, norm, hasWord } from './text.js';

const q = encodeURIComponent;
const res = (status, evidence, url, x = {}) => ({ status, evidence, url: url || null, ...x });
const noSearch = link => res('unverified', 'The search engine declined automated lookups just now. Run again in a few minutes, or open the source link.', link, { retry: true });
const other = (what, hit, link) => res('unverified', `Search shows a ${what} under a similar name (${clip(hit.title, 80)}), but nothing proves it is this supplier. Open it and compare the address and website.`, hit.url || link);
const sameCompany = (a, b) => { const x = companyKey(a), y = companyKey(b); return !!x && x === y; };
export const mentions = (text, name, domain) => { const t = norm(text), k = companyKey(name); return (k.length > 3 && ` ${t} `.includes(` ${k} `)) || (domain && text.toLowerCase().includes(domain)); };
export const years = d => (Date.now() - new Date(d)) / 31557600e3;

// ---------- Registries
export async function domainAge(url) {
  const domain = domainOf(url); if (!domain) return res('unverified', 'No website was given');
  const link = `https://lookup.icann.org/en/lookup?name=${q(domain)}`;
  const j = await getJson(`https://rdap.org/domain/${domain}`, { timeout: 12000, headers: { accept: 'application/rdap+json, application/json' } });
  let date = j?.events?.find(e => e.eventAction === 'registration')?.eventDate, src = 'Registered';
  if (!date) { const w = await getJson(`https://web.archive.org/cdx/search/cdx?url=${q(domain)}&limit=1&output=json&fl=timestamp`, { timeout: 15000 }); const t = w?.[1]?.[0]; if (t) { date = `${t.slice(0, 4)}-${t.slice(4, 6)}-${t.slice(6, 8)}`; src = 'Registry hides the date; first archived'; } }
  if (!date || isNaN(new Date(date))) return res('unverified', `The registry does not publish a creation date for ${domain}`, link);
  const y = years(date), ago = y < 1 ? `${Math.max(1, Math.round(y * 12))} month(s)` : `${Math.floor(y)} year(s)`;
  // An archive date only proves a minimum age, so it cannot fail a site
  const st = y >= 3 ? 'pass' : y >= 1 || src !== 'Registered' ? 'caution' : 'fail';
  return res(st, `${src} ${String(date).slice(0, 10)}, ${ago} ago${st === 'fail' ? '. Less than 1 year old: high risk' : ''}`, src === 'Registered' ? link : `https://web.archive.org/web/*/${domain}`, { date: String(date).slice(0, 10), hard: true });
}

export async function vies(vat) {
  const link = 'https://ec.europa.eu/taxation_customs/vies/';
  if (!vat) return res('unverified', 'No VAT number found on the public pages. Ask the supplier for it.', link);
  if (vat.prefix === 'GB') return res('na', 'UK VAT numbers are not in VIES. Use the HMRC checker.', 'https://www.gov.uk/check-uk-vat-number');
  const j = await getJson(`https://ec.europa.eu/taxation_customs/vies/rest-api/ms/${vat.prefix}/vat/${vat.number}`, { timeout: 15000 });
  if (!j || !['VALID', 'INVALID'].includes(j.userError)) return res('unverified', `VIES could not answer for ${vat.prefix}${vat.number} (${j?.userError || 'no reply'}). Try again later.`, link);
  return j.isValid ? res('pass', `${vat.prefix}${vat.number} is valid${j.name && j.name !== '---' ? `, registered to ${clip(j.name, 80)}` : ''}`, link, { hard: true, company: j.name })
    : res('fail', `${vat.prefix}${vat.number}, shown on the supplier’s site, is not a valid VAT number in VIES`, link, { hard: true });
}

/** proven: the name is the legal name shown on the supplier's own site. */
export async function companiesHouse(name, number, { proven = true, places = [] } = {}) {
  const base = 'https://find-and-update.company-information.service.gov.uk', link = `${base}/search/companies?q=${q(number || name)}`;
  let path = number ? `/company/${number.toUpperCase().padStart(8, '0')}` : null;
  if (!path) {
    const r = await get(link); if (!r.ok) return res('unverified', 'Companies House did not respond', link);
    const $ = cheerio.load(r.text);
    $('li.type-company a').each((_, a) => { const h = $(a).attr('href') || ''; if (!path && /^\/company\/\w+$/.test(h) && sameCompany($(a).text(), name)) path = h; });
    if (!path) return res('unverified', `No exact match for “${name}” at Companies House. The legal name may differ.`, link);
  }
  const r = await get(base + path); if (!r.ok) return res('unverified', 'The company record could not be opened', link);
  const $ = cheerio.load(r.text), title = clip($('.company-header .heading-xlarge, h1').first().text(), 80), st = clip($('#company-status').text(), 60), inc = clip($('#company-creation-date').text(), 30);
  if (!st) return res('unverified', 'The company record shows no status', base + path);
  if (number && !mentions(title, name, '') && !companyKey(title).split(' ').some(w => w.length > 3 && companyKey(name).includes(w))) return res('caution', `Number ${number} on the site belongs to ${title} (${st}). Confirm how it relates to the supplier.`, base + path, { hard: true });
  if (!number && !proven && !places.some(p => ` ${norm($('body').text())} `.includes(` ${p} `))) return res('unverified', `${title} (${st}) has the same name, but the supplier's site does not confirm that it is this company. Ask for its company number.`, base + path);
  return /^active$/i.test(st) ? res('pass', `${title} is Active${inc ? `, incorporated ${inc}` : ''}`, base + path, { hard: true })
    : res(/dissolved|liquidation|closed|removed/i.test(st) ? 'fail' : 'caution', `${title} status: ${st}`, base + path, { hard: true });
}

/** An exact name in the wrong country, or a trade name without a matching town, is treated as another company. */
export async function gleif(name, who) {
  const j = await getJson(`https://api.gleif.org/api/v1/lei-records?filter%5Bentity.legalName%5D=${q(name)}&page%5Bsize%5D=20`, { timeout: 12000 });
  const m = j?.data?.find(({ attributes: { entity: e } }) => {
    if (!sameCompany(e.legalName.name, name)) return false; if (!who) return true;
    if (who.country && e.legalAddress?.country !== who.country) return false;
    return (who.country && who.legalName && sameCompany(who.legalName, name)) || who.places.some(p => ` ${norm(JSON.stringify([e.legalAddress, e.headquartersAddress]))} `.includes(` ${p} `));
  }); if (!m) return null;
  const e = m.attributes.entity;
  return { name: e.legalName.name, status: e.status, country: e.legalAddress?.country, jurisdiction: e.jurisdiction, address: [e.headquartersAddress?.addressLines?.[0], e.headquartersAddress?.city].filter(Boolean).join(', '), url: `https://search.gleif.org/#/record/${m.id}` };
}
export const lei = g => g.status === 'ACTIVE' ? res('pass', `${g.name} is an active legal entity (${g.jurisdiction}) in the global LEI register`, g.url, { hard: true }) : res(g.status === 'INACTIVE' ? 'fail' : 'unverified', `${g.name} is ${String(g.status).toLowerCase()} in the global LEI register`, g.url, { hard: true });

export async function usFiling(name, g, who) {
  const nass = 'https://www.nass.org/business-services/corporate-registration';
  if (g && g.country === 'US') return lei(g);
  const s = await search(`${name} company secretary of state business entity status`); if (!s.ok) return noSearch(nass);
  for (const r of s.results) {
    const t = `${r.title}. ${r.snippet}`; if (!/opencorporates|bizapedia|corporationwiki|\.gov|sos\.|sunbiz|bizprofile/i.test(r.url) || belongs(r, who) !== 'yes') continue;
    if (/\b(dissolved|inactive|revoked|forfeited|withdrawn|suspended|delinquent)\b/i.test(t)) return res('caution', `A filing directory mentions an inactive record, which may be an older or different entity: “${clip(r.snippet, 150)}”`, r.url);
    if (/status[^.]{0,30}\bactive\b|\bactive\b[^.]{0,30}(company|corporation|status|llc)|good standing/i.test(t)) return res('caution', `A filing directory shows it as active: “${clip(r.snippet, 150)}”. Confirm on the state site.`, r.url);
  }
  return res('unverified', 'State filings cannot be searched automatically. Look the company up on its state’s site and set the result here.', nass);
}

// ---------- Reviews
function ratingIn(t) {
  const m = /(?:trustscore|rated|rating|score)[^.\d]{0,40}([0-5](?:[.,]\d)?)\s*(?:\/|out of|stars?|$|\s)/i.exec(t) || /\b([0-5][.,]\d)\s*(?:\/\s*5|out of 5|stars?)/i.exec(t);
  const v = m && parseFloat(m[1].replace(',', '.')); return v >= 0 && v <= 5 ? v : null;
}
const starStatus = v => v >= 3.8 ? 'pass' : v >= 2.5 ? 'caution' : 'fail';
export async function trustpilot(name, domain, who) {
  const link = domain ? `https://www.trustpilot.com/review/${domain}` : `https://www.trustpilot.com/search?query=${q(name)}`;
  const s = await search(`${domain || name} trustpilot reviews`); if (!s.ok) return noSearch(link);
  const hits = s.results.filter(r => /trustpilot\.com\/review\//.test(r.url) && (domain ? r.url.toLowerCase().includes(domain) : belongs(r, who) === 'yes'));
  if (!hits.length) return res('unverified', 'No Trustpilot page found in search', link);
  const v = hits.map(h => ratingIn(`${h.title}. ${h.snippet}`)).find(x => x != null);
  return v == null ? res('unverified', 'A Trustpilot page exists, but its rating is not visible in search. Open it to read the score.', link) : res(starStatus(v), `Search shows a rating of ${v}/5 on Trustpilot`, link, { rating: v * 2 });
}
export async function sitejabber(name, domain) {
  if (!domain) return { check: res('unverified', 'No website given', `https://www.sitejabber.com/search/?q=${q(name)}`), reviews: [] };
  const link = `https://www.sitejabber.com/reviews/${domain}`, r = await get(link);
  if (r.status === 404) return { check: res('unverified', 'No SiteJabber page for this website', link), reviews: [] };
  if (!r.ok) return { check: res('unverified', `SiteJabber did not open (HTTP ${r.status || 'error'})`, link), reviews: [] };
  const $ = cheerio.load(r.text); let agg = null; const reviews = [];
  const walk = o => { if (Array.isArray(o)) return o.forEach(walk); if (!o || typeof o !== 'object') return; if (o['@type'] === 'AggregateRating') agg ??= o; if (o['@type'] === 'Review') reviews.push({ stars: +(o.reviewRating?.ratingValue ?? 0), date: o.datePublished, text: clip(`${o.name || ''} ${o.reviewBody || o.description || ''}`, 600) }); Object.values(o).forEach(walk); };
  $('script[type="application/ld+json"]').each((_, e) => { try { walk(JSON.parse($(e).text())); } catch { /* skip */ } });
  const v = agg && +agg.ratingValue, n = agg && +agg.reviewCount;
  if (!v || !n) return { check: res('unverified', 'The SiteJabber page has no reviews yet', link), reviews };
  return { check: n < 5 ? res('caution', `${v}/5 from only ${n} review(s), too few to rely on`, link, { rating: v * 2 }) : res(starStatus(v), `${v}/5 from ${n} reviews`, link, { rating: v * 2 }), reviews };
}
export async function googleReviews(name, address, who) {
  const link = `https://www.google.com/maps/search/${q(`${name} ${address || ''}`.trim())}`;
  const s = await search(`${name} google reviews rating`); if (!s.ok) return noSearch(link);
  const hit = s.results.find(r => /google\.|birdeye|yelp/.test(r.url) && belongs(r, who) === 'yes' && ratingIn(r.snippet) != null);
  if (!hit) return res('unverified', 'Google does not allow automated reading of its reviews. Open the map link and enter what you see.', link);
  const v = ratingIn(hit.snippet); return res(v >= 3.8 ? 'pass' : 'caution', `${domainOf(hit.url)} shows ${v}/5: “${clip(hit.snippet, 130)}”`, hit.url, { rating: v * 2 });
}
const BAD = [[/never (?:received|arrived|delivered|shipped|came)|(?:not|didn.?t|did not|haven.?t) (?:received?|delivered?|arrived?)|non[- ]?delivery/i, 'non-delivery'], [/no (?:response|reply|answer)|ignor(?:ed|ing) (?:my|our|all)|ghost(?:ed|ing)|stopped (?:responding|replying)|won.?t (?:respond|reply)/i, 'ghosting'], [/wrong (?:items?|products?)\b|(?:sent|received|shipped|delivered|got)(?: me| us)?(?: the| an?)? (?:wrong|incorrect)|incorrect items?|counterfeit|\bfakes?\b/i, 'wrong or fake items'], [/\bscam(?:med|mers?)?\b|fraud|stole my money/i, 'scam reports']];
export async function complaints(name, domain, reviews, who) {
  const link = `https://duckduckgo.com/?q=${q(`"${name}" complaints never received scam wrong item`)}`, hits = [];
  // Reviews on the supplier's own review page are first-hand; search snippets only support them
  const low = reviews.filter(r => r.stars && r.stars <= 2);
  for (const r of low) for (const [re, k] of BAD) if (re.test(r.text)) { hits.push({ k, text: r.text, first: true }); break; }
  const s = await search(`${name} complaints never received order wrong item`);
  let url = null, unsure = null;
  for (const r of s.results) { const t = `${r.title}. ${r.snippet}`; if (!mentions(t, name, domain) || domainOf(r.url) === domain || /\bis\b.{0,40}\b(legit|scam)\b.*\?|scam ?adviser|not a scam|avoid scams/i.test(t)) continue; const b = BAD.find(([re]) => re.test(t)); if (!b) continue; if (belongs(r, who) !== 'yes') { unsure ??= r; continue; } hits.push({ k: b[1], text: r.snippet }); url ??= r.url; }
  const first = hits.filter(h => h.first).length, kinds = [...new Set(hits.map(h => h.k))].join(', ');
  const src = first ? `https://www.sitejabber.com/reviews/${domain}` : url || link;
  if (hits.length) {
    const share = reviews.length ? first / reviews.length : 0, bad = first >= 4 && share >= 0.3;
    return res(bad ? 'fail' : 'caution', `${[first && `${first} of ${reviews.length} recent reviews`, hits.length > first && `${hits.length - first} search result(s)`].filter(Boolean).join(' and ')} mention ${kinds}. Example: “${clip(hits[0].text, 140)}”`, src);
  }
  if (!s.ok && !reviews.length) return noSearch(link);
  if (unsure) return res('unverified', `A possible complaint about a business with a similar name was found. Open it to see whether it is this supplier: “${clip(unsure.snippet, 140)}”`, unsure.url);
  return reviews.length >= 5 ? res('pass', `No such pattern in ${reviews.length} recent reviews or in search`, link) : res('unverified', 'No complaint pattern found, but there are too few public reviews to call it clean', link);
}
export function botted(reviews, domain) {
  const link = domain ? `https://www.sitejabber.com/reviews/${domain}` : null, five = reviews.filter(r => r.stars >= 5);
  if (reviews.length < 5) return res('unverified', 'Too few readable reviews to test for botted patterns', link);
  const days = {}; for (const r of five) if (r.date) (days[String(r.date).slice(0, 7)] ??= []).push(r);
  const cluster = Math.max(0, ...Object.values(days).map(x => x.length));
  const generic = five.filter(r => r.text.split(' ').length < 9 || /^(great|good|excellent|amazing|best|nice)\b.{0,50}$/i.test(r.text)).length;
  const sus = five.length >= 4 && (cluster / five.length > 0.6 || generic / five.length > 0.5);
  if (!five.length) return res('pass', `None of the ${reviews.length} recent reviews has five stars, so there is nothing to discount`, link);
  return sus ? res('caution', `${five.length} five-star reviews look unreliable: ${cluster} in one month, ${generic} with generic text. Ignore them.`, link) : res('pass', `${five.length} five-star reviews of ${reviews.length} show no date clustering or generic wording`, link);
}
export async function bbb(name, who) {
  const link = `https://www.bbb.org/search?find_country=USA&find_text=${q(name)}`;
  const s = await search(`${name} bbb.org business profile BBB rating`); if (!s.ok) return noSearch(link);
  const { hit, sure } = pick(s.results.filter(r => /bbb\.org\/.+\/profile/.test(r.url)), who); if (!hit) return res('unverified', 'No matching BBB profile found in search', link);
  if (!sure) return other('BBB profile', hit, link);
  const t = `${hit.title}. ${hit.snippet}`, g = /(?:rating|rated|grade)[^A-Za-z]{0,6}(?:of |is |: ?)?(?:an? )?([A-D][+-]?|F)(?![A-Za-z])/.exec(t)?.[1], acc = /not (?:a )?BBB accredited/i.test(t) ? 'not accredited' : /BBB accredited since/i.test(t) ? 'accredited' : '';
  if (!g) return res('unverified', `BBB profile exists${acc ? ` (${acc})` : ''}, but its rating is not visible in search. Open it to read the grade.`, hit.url);
  return res(g === 'F' ? 'fail' : /^[AB]/.test(g) ? 'pass' : 'caution', `BBB rating ${g}${acc ? `, ${acc}` : ''}`, hit.url, { rating: { A: 9.5, B: 7.5, C: 5, D: 3, F: 0 }[g[0]] });
}
export async function dnb(name, who) {
  const link = `https://www.dnb.com/business-directory/company-search.html?term=${q(name)}`;
  const s = await search(`${name} dnb.com business directory company profile`); if (!s.ok) return noSearch(link);
  const { hit, sure } = pick(s.results.filter(r => /dnb\.com\/business-directory\/company-profiles\.\w/.test(r.url)), who);
  if (hit && !sure) return other('D&B profile', hit, link);
  return hit ? res('pass', `D&B profile found. Paydex is a paid report, so order it before giving or taking credit.`, hit.url) : res('unverified', 'No D&B profile found in search. Ask the supplier for its D-U-N-S number.', link);
}
export async function revenue(name, who) {
  const s = await search(`${name} annual revenue employees company profile`); if (!s.ok) return noSearch(s.link);
  for (const r of s.results) { const t = `${r.title}. ${r.snippet}`; if (belongs(r, who) !== 'yes') continue; const m = /[$€£]\s?\d[\d.,]*\s?(?:million|billion|[MBK]\b)/i.exec(t), near = m && /revenue|sales|turnover/i.test(t); if (near) { const big = /million|billion|[MB]$/i.test(m[0]); return res(big ? 'pass' : 'caution', `${domainOf(r.url)} estimates revenue at ${m[0]}. Third-party estimates are approximate.`, r.url); } }
  return res('unverified', 'No public revenue estimate found', s.link);
}
export const MAILBOX = /\bPMB\b|UPS Store|virtual office|Regus|mail ?box/i;
export async function address(addr) {
  const link = addr ? `https://www.google.com/maps/search/${q(addr)}` : null;
  if (!addr) return res('unverified', 'No physical address found on the public pages. Ask for one before paying.', null);
  if (/\bP\.?\s?O\.?\s?Box\b/i.test(addr)) return res('caution', `${addr} is a postal box, not premises. Ask for the street address of the warehouse or office.`, link);
  if (MAILBOX.test(addr)) return res('fail', `${addr} is a mailbox or virtual office: high risk`, link);
  const j = await getJson(`https://nominatim.openstreetmap.org/search?q=${q(addr)}&format=jsonv2&addressdetails=1&extratags=1&limit=3`, { timeout: 12000, headers: { 'user-agent': 'SupplierScreeningTool/1.0' } });
  const hit = j?.[0]; if (!hit) return res('unverified', `${addr} could not be placed on the map. Check it in Street View.`, link);
  const kind = `${hit.category}/${hit.type}`;
  if (j.some(x => /ups store|mail boxes|regus/i.test(x.name || ''))) return res('fail', `${addr} maps to ${j[0].name}: mailbox or virtual office`, link);
  if (/^building\/(house|residential|detached|apartments|semidetached_house|terrace|bungalow)$/.test(kind)) return res('fail', `${addr} maps to a residential building: high risk`, link);
  if (/^(office|shop|craft|industrial)\//.test(kind) || /^building\/(industrial|commercial|warehouse|office|retail)/.test(kind)) return res('pass', `${addr} maps to a commercial building`, link);
  return res('caution', `${addr} exists on the map, but the building type is not recorded. Confirm in Street View that it is a business.`, link);
}

// ---------- Brand side
const DEALER = /where[- ]?to[- ]?buy|\bdealers?\b|\bdistribut(?:ors?|ion)\b|\bretailers?\b|\bstockists?\b|\bresellers?\b|authori[sz]ed|find[- ]a[- ]|store[- ]?(?:locator|finder)|\/partners?\/?$|points?-of-sale/i;
const LOA = /letter of authori[sz]ation|authori[sz]ed (?:online |amazon )?(?:reseller|seller|dealer) (?:program|agreement|application|policy)|reseller (?:agreement|policy)|\bMAP policy\b|minimum advertised price|authori[sz]ation (?:is )?required/i;
const WARN = /unauthori[sz]ed (?:\w+ )?(?:sellers?|resellers?|dealers?|retailers?|websites?|distributors?|sources?)|not (?:an )?authori[sz]ed (?:to sell|dealer|reseller|retailer)|(?:warranty|guarantee)[^.]{0,120}(?:only|void|not (?:valid|apply|cover))[^.]{0,80}authori[sz]ed|(?:amazon|marketplace)[^.]{0,80}(?:prohibit|not permitted|not allowed|forbidden)/i;
const quote = (t, re) => { const m = re.exec(t); return m ? clip(t.slice(Math.max(0, m.index - 70), m.index + m[0].length + 90), 220) : ''; };
const siteCache = new Map();
/** "Not listed" only counts against a supplier when the page is plainly a complete, static list. */
export function isFullDealerList(p) {
  return p.ext >= 20 && !p.map && !/find[- ]a[- ]|locator|finder/i.test(p.url) && /authori[sz]ed|official/i.test(p.text)
    && !/zip ?code|postal code|near(?:est)? (?:you|me)|enter (?:your|a) (?:location|address|city)|search by|select (?:a|your) (?:country|state|region)|load more|enable javascript/i.test(p.text);
}
async function brandSite(brand) {
  const k = norm(brand); if (siteCache.has(k)) return siteCache.get(k);
  const slug = k.replace(/ /g, ''), site = officialSite(brand), s = site ? { ok: true, results: [], link: `https://${site}/` } : await search(`${brand} official website authorized dealers where to buy`);
  const cands = s.results.map(r => domainOf(r.url)), own = site || cands.find(d => { const h = d.split('.')[0].replace(/-/g, ''); return h === slug || (h.includes(slug) && slug.length >= 4) || (slug.includes(h) && h.length >= 5); });
  const out = { searchOk: s.ok, link: s.link, domain: own || null, pages: [], guess: !site && own && own.split('.')[0].replace(/-/g, '') !== slug ? own : null };
  let root = null;
  if (own) root = `https://www.${own}/`; else { const g = await get(`https://www.${slug}.com/`, { timeout: 9000 }); if (g.ok && norm(g.text.slice(0, 6000)).includes(k)) { out.domain = domainOf(g.url); root = g.url; } }
  if (root) {
    const urls = new Set(s.results.filter(r => domainOf(r.url) === out.domain).map(r => r.url).slice(0, 4));
    let home = await get(root, { timeout: 12000 }); if (!home.ok && own) home = await get(`https://${own}/`, { timeout: 12000 });
    const take = r => { const $ = cheerio.load(r.text), links = []; $('a[href]').each((_, a) => { try { const u = new URL($(a).attr('href'), r.url); u.hash = ''; links.push([u.href, clip($(a).text(), 60)]); } catch { /* skip */ } }); const raw = r.text.toLowerCase(); $('script,style,noscript').remove(); $('br,p,div,li,td,a,h1,h2,h3,h4').after(' '); const body = $('body').text().replace(/\s+/g, ' ').trim(); if (body.length < 300) return links; out.pages.push({ url: r.url, text: body, raw, ext: new Set(links.map(l => domainOf(l[0])).filter(d => d && d !== out.domain)).size, dealer: DEALER.test(new URL(r.url).pathname), map: /locator|google\.maps|maps\.googleapis|mapbox|storerocket|stockist\.co|leaflet/i.test(raw) }); return links; };
    if (home.ok) for (const [u, t] of take(home)) if (domainOf(u) === out.domain && (DEALER.test(t) || DEALER.test(new URL(u).pathname) || /terms|warranty|polic/i.test(new URL(u).pathname))) { if (urls.size < 9) urls.add(u); }
    for (const r of await Promise.all([...urls].filter(u => u !== home.url).map(u => get(u, { timeout: 12000 })))) if (r.ok && /html/i.test(r.type)) take(r);
  }
  if (siteCache.size > 200) siteCache.clear(); if (s.ok) siteCache.set(k, out);
  return out;
}
export async function brandAuth(brand, name, domain) {
  const b = await brandSite(brand);
  if (!b.pages.length) { const e = b.searchOk ? `The official ${brand} website could not be read automatically. Check its dealer page by hand.` : `The official ${brand} website could not be looked up just now. Run again in a few minutes.`; const r = { brand, ...res('unverified', e, b.link, b.searchOk ? {} : { retry: true }) }; return { listed: r, loa: r, warnings: r }; }
  if (b.domain === domain) { const r = res('pass', `${brand}’s own website is the supplier`, b.pages[0].url); return { listed: { brand, ...r }, loa: { brand, ...r, evidence: 'Buying from the brand itself' }, warnings: { brand, ...r, evidence: 'Buying from the brand itself' } }; }
  const dealer = b.pages.filter(p => p.dealer), hit = b.pages.find(p => (domain && p.raw.includes(domain)) || (companyKey(name).length > 3 && ` ${norm(p.text)} `.includes(` ${companyKey(name)} `)));
  let listed;
  if (hit) listed = res(hit.dealer ? 'pass' : 'caution', hit.dealer ? `${brand} names ${name} on its dealer page` : `${brand} mentions ${name}, but not on a dealer page`, hit.url);
  else if (!dealer.length) listed = res('unverified', `No “where to buy” page could be read on ${b.domain}`, b.pages[0].url);
  else { const full = dealer.find(isFullDealerList); listed = full ? res('fail', `${name} is not on ${brand}’s published dealer list`, full.url) : res('unverified', `${brand}’s dealer page could not be read as a complete list, so absence proves nothing. Look the supplier up there.`, dealer[0].url); }
  const lp = b.pages.find(p => LOA.test(p.text)), wp = b.pages.find(p => WARN.test(p.text));
  const loa = lp ? res(listed.status === 'pass' ? 'pass' : 'caution', `${brand} refers to reseller authorization: “${quote(lp.text, LOA)}”`, lp.url) : res('unverified', `No LOA or reseller-agreement wording found on the ${brand} pages read. Ask the brand what it requires.`, b.pages[0].url);
  const warnings = wp ? res(listed.status === 'pass' ? 'pass' : 'caution', `${brand} warns: “${quote(wp.text, WARN)}”${listed.status === 'pass' ? '. The supplier is authorized, so this does not apply to it.' : ''}`, wp.url) : res(b.pages.length >= 4 ? 'pass' : 'unverified', `No unauthorized-seller warning on the ${b.pages.length} ${brand} page(s) that could be read${b.pages.length >= 4 ? '' : ', which is too few to rule one out'}`, b.pages[0].url);
  return { listed: { brand, ...listed, ...(b.guess && { guess: b.guess }) }, loa: { brand, ...loa }, warnings: { brand, ...warnings }, about: b.pages.slice(0, 4).map(p => p.text.slice(0, 6000)).join(' ') };
}
const ORDER = ['fail', 'caution', 'unverified', 'pass'];
export function combine(list) {
  if (!list.length) return res('unverified', 'No brand was given to check');
  const w = [...list].sort((a, b) => ORDER.indexOf(a.status) - ORDER.indexOf(b.status))[0];
  return res(w.status, list.map(x => list.length > 1 ? `${x.brand}: ${x.evidence}` : x.evidence).join(' · '), w.url, { perBrand: list });
}

/** Sums up the brands a supplier carries. One confirmed brand counts for it. Being left off a list is a warning, never a fail: these lists often cover one country or product line. */
export function combineCarried(list, total) {
  if (!list.length) return res('unverified', 'No brand list could be read from the supplier’s site. Screen this supplier with its brand list pasted in, then run this validation again.', null, { carried: 0 });
  const of = s => list.filter(x => x.status === s), say = (l, t) => l.length ? ` ${t}: ${l.map(x => x.brand).join(', ')}.` : '', yes = of('pass'), no = of('fail'), named = of('caution');
  const status = yes.length && !no.length ? 'pass' : yes.length || no.length || named.length ? 'caution' : 'unverified';
  return res(status, `Checked ${list.length} of ${total} brand${total === 1 ? '' : 's'} it carries.${say(yes, 'Authorized, confirmed by the brand')}${say(no, 'Not on the dealer list we could read')}${say(named, 'Mentioned by the brand, but not as a dealer')}${say(of('unverified'), 'Could not be confirmed')}`, (yes[0] || no[0] || named[0] || list[0]).url, { perBrand: list, carried: total });
}

/** Keeps earlier evidence when a re-run could not repeat a lookup. */
export function keepEarlier(now, before) {
  if (!before) return now;
  const per = now.perBrand?.map(n => { const o = (before.perBrand || []).find(b => b.brand === n.brand); return n.retry && o && !o.retry ? o : n; });
  if (per) return now.carried != null ? combineCarried(per, now.carried) : combine(per);
  return now.retry && !before.retry && before.status !== 'na' ? before : now;
}

export async function amazonPresence(brand) {
  const s = await search(`site:amazon.com "${brand}"`); if (!s.ok) return null;
  const hit = s.results.find(r => /amazon\.com$/.test(domainOf(r.url)) && hasWord(`${r.title} ${r.snippet}`.toLowerCase(), brand.toLowerCase()));
  return hit ? { status: 'active', url: `https://www.amazon.com/s?k=${q(brand)}` } : { status: 'notfound', url: `https://www.amazon.com/s?k=${q(brand)}` };
}
