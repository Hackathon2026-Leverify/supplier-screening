// Automatic ratings for the eight credibility parameters
import { companiesHouse, domainAge, gleif, lei, vies, years, MAILBOX } from '../../shared/research.js';

import { whoIs } from '../../shared/identity.js';

export async function rateCredibility(facts, name, url) {
  const id = facts.identity, legal = id.legalName || name, who = whoIs({ name, url, identity: id, country: facts.country, title: facts._texts?.[0]?.title });
  const [dom, g, vat, ch] = await Promise.all([domainAge(url), gleif(legal, who), facts.country && facts.country !== 'US' && id.vat ? vies(id.vat) : null, facts.country === 'GB' ? companiesHouse(legal, id.companyNumber, { proven: !!id.legalName, places: who.places }) : null]);
  const out = {}, r = (rating, evidence, u) => ({ rating, evidence, url: u || null });
  if (dom.date) facts.domainCreated = dom.date;
  const reg = [ch, vat, g && lei(g)].filter(Boolean), pass = reg.find(x => x.status === 'pass'), fail = reg.find(x => x.status === 'fail'), contact = [id.address && 'address', id.phone && 'phone', id.email && 'email'].filter(Boolean);
  id.registry = pass || fail || null;
  const site = facts.pages[0]?.url;
  if (MAILBOX.test(id.address || '') && !pass) out.legitimacy = r('weak', `The published address is a mailbox or virtual office: ${id.address}`, id.addressUrl);
  else if (fail && !pass) out.legitimacy = r('redflag', fail.evidence, fail.url);
  else if (pass) out.legitimacy = r(id.address ? 'strong' : 'adequate', `${pass.evidence}${id.address ? `; address published: ${id.address}` : ''}`, pass.url);
  else if (contact.length) out.legitimacy = r(contact.length >= 2 && id.address ? 'adequate' : 'weak', `Site shows ${contact.join(', ')}; no company register match yet`, id.addressUrl || site);
  else if (!facts.unreachable) out.legitimacy = r('weak', 'No address, phone or email found on the public pages', site);
  const conf = facts.brands.filter(b => b.authorized === 'confirmed'), claim = facts.brands.filter(b => b.authorized === 'claimed'), denied = facts.brands.filter(b => b.authorized === 'denied');
  if (conf.length) out.authorization = r(denied.length ? 'adequate' : 'strong', `Listed by the brand itself: ${conf.map(b => b.name).join(', ')}`, conf[0].authorizedEvidence?.url);
  else if (denied.length) out.authorization = r('weak', `Not on the published dealer list of: ${denied.map(b => b.name).join(', ')}`, denied[0].authorizedEvidence?.url);
  else if (claim.length || facts.authorizationClaim) out.authorization = r('weak', `Supplier claims authorization, but no brand page confirms it yet${facts.authorizationClaim ? `: “${facts.authorizationClaim.text}”` : ''}`, facts.authorizationClaim?.url);
  const y = dom.date ? years(dom.date) : null, f = facts.foundedYear ? new Date().getFullYear() - facts.foundedYear : null;
  if (y != null || f != null) { const age = Math.max(y ?? 0, y != null && y < 2 ? 0 : f ?? 0); out.history = r(y != null && y < 1 && dom.status === 'fail' ? 'redflag' : y != null && y >= 10 ? 'strong' : age >= 4 ? 'adequate' : 'weak', [f != null && `site states founded ${facts.foundedYear}`, y != null && `domain dates from ${dom.date}`].filter(Boolean).join('; ').replace(/^./, c => c.toUpperCase()), y != null ? dom.url : facts.foundedEvidence?.url); }
  if (!facts.unreachable) {
    const s = facts.signals || {}, n = facts.brands.length;
    out.catalogue = r(n && s.prices && facts.catalogueSize ? 'strong' : n && (s.prices || facts.catalogueSize) ? 'adequate' : 'weak', `${n} brands public; ${facts.catalogueEvidence || 'catalogue size not shown'}; prices ${s.prices ? 'visible' : 'not visible without contact'}`, site);
    const t = ['moq', 'payment', 'shipping', 'returns'].filter(k => s[k]); if (t.length) out.commercial = r(t.length >= 4 ? 'strong' : t.length >= 2 ? 'adequate' : 'weak', `Published: ${t.map(k => ({ moq: 'minimum order', payment: 'payment', shipping: 'shipping', returns: 'returns' })[k]).join(', ')}`, s[t[0]].url);
    const c = [s.terms && 'terms', s.privacy && 'privacy policy', id.vat && 'VAT number', id.companyNumber && 'company number', s.certs && 'certifications'].filter(Boolean); if (c.length) out.compliance = r(c.length >= 4 || (s.certs && c.length >= 3) ? 'strong' : c.length >= 2 ? 'adequate' : 'weak', `Found: ${c.join(', ')}`, (s.certs || s.terms || s.privacy)?.url || site);
  }
  return out;
}
