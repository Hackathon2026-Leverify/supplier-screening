// Decides whether a search result is about the supplier or about another business with a similar name.
// Proof is the supplier's website, its phone number, or its full name together with its town or postcode.
import { companyKey, domainOf, norm } from './text.js';

const singular = s => s.split(' ').map(w => w.length > 3 ? w.replace(/s$/, '') : w).join(' ');
const key = s => singular(companyKey(s));
const digits = s => String(s || '').replace(/\D/g, '');
const COUNTRY = /^(?:usa?|united states(?: of america)?|uk|united kingdom|great britain|england|scotland|wales|ireland|germany|deutschland|netherlands|nederland|the netherlands|france|italy|italia|spain|poland|belgium|austria|canada)$/i;

/** Town and postcode from an address such as "702 East Chicago Road, Coldwater, MI, 49036". */
export function placeOf(address) {
  const a = String(address || ''), codes = a.match(/\b\d{5}\b(?=\D*$)|\b\d{4}\s?[A-Z]{2}\b|\b[A-Z]{1,2}\d[A-Z\d]?\s?\d[A-Z]{2}\b/g) || [];
  const towns = a.split(',').slice(1).map(p => p.replace(/\b\d{4}\s?[A-Z]{2}\b|\b[A-Z]{1,2}\d[A-Z\d]?\s?\d[A-Z]{2}\b|\b[A-Z]{2}\b|\d+/g, ' ').trim()).filter(p => p.length > 3 && !COUNTRY.test(p) && !/\b(?:unit|suite|floor|street|road|avenue|park|estate)\b/i.test(p));
  return [...codes, ...towns].map(norm).filter(Boolean);
}

/** Everything known about the supplier that can tell it apart from a namesake. */
export function whoIs({ name, url, identity = {}, country, title }) {
  const first = key(name), more = String(title || '').split(/\s[|–—-]\s|[|:]/).map(key).filter(k => first && k.startsWith(first));
  return { name, domain: domainOf(url), country: country || null, legalName: identity.legalName || null, names: [...new Set([first, key(identity.legalName || ''), ...more])].filter(Boolean), phone: digits(identity.phone).slice(-9), places: placeOf(identity.address) };
}

/** The company name at the start of a listing title, without words such as "Company Profile". */
export const listedName = title => key(String(title || '').split(/\s*[|·]\s*|\s+[-–—]\s*|,\s|:\s|\.\.\./)[0].replace(/\b(?:\d{4}\s+)?(?:company profile|business profile|information|overview|reviews?|customer reviews|complaints)\b.*$/i, ''));

/** 'yes' = proven to be the supplier. 'maybe' = it has the name, but nothing proves it. 'no' = something else. */
export function belongs({ title = '', url = '', snippet = '' }, who) {
  const all = `${title} ${snippet} ${url}`, words = ` ${norm(all)} `;
  if (who.domain && new RegExp(`(?<![\\w-])(?:www\\.)?${who.domain.replace(/[.]/g, '\\.')}(?![\\w-])`, 'i').test(all)) return 'yes';
  if (who.phone.length === 9 && digits(`${snippet} ${title}`.replace(/(\d)[\s().-]+(?=\d)/g, '$1')).includes(who.phone)) return 'yes';
  const full = who.names.includes(listedName(title));
  if (full && who.places.some(p => words.includes(` ${p} `))) return 'yes';
  return full || who.names.some(n => n.length > 3 && ` ${singular(norm(all))} `.includes(` ${n} `)) ? 'maybe' : 'no';
}
/** First proven result, else first possible one. */
export function pick(results, who) { let maybe = null; for (const r of results) { const b = belongs(r, who); if (b === 'yes') return { hit: r, sure: true }; if (b === 'maybe') maybe ??= r; } return { hit: maybe, sure: false }; }
