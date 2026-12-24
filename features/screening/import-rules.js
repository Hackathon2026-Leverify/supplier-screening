// US import and tariff rules used by supplier screening. EDIT THIS FILE when tariffs change.
// These are planning estimates, not customs advice: the exact rate depends on the HTS code and the country of origin.
export const RULES_CHECKED = '2026-12-24';
export const RULE_SOURCES = [
  { name: 'Section 301 and China duties', url: 'https://tariffs4us.com/tariff-tracker/' },
  { name: 'Section 232 metals, auto parts and furniture', url: 'https://airliftusa.com/tariff-updates/section-232' },
  { name: 'FCC rule on foreign-made routers', url: 'https://www.mayerbrown.com/en/insights/publications/2026/03/fcc-expands-its-covered-list-to-include-foreign-produced-routers' },
  { name: 'ATF import permits', url: 'https://www.atf.gov/firearms/import-firearms-ammunition-and-implements-war' },
];

// Categories the team only buys from suppliers inside the US, with the reason shown to the user
export const US_ONLY = {
  networking: 'Routers and access points sold abroad use other plugs and radio settings and may lack FCC approval. The FCC also stopped approving new foreign-made consumer router models in March 2026',
  power: 'Surge protectors, UPS and power strips are built for the local mains voltage and plug, so non-US versions are unsafe or unusable in the US',
  guns: 'Importing gun accessories and scopes adds customs paperwork and possible export licences, and most firearm parts need an ATF import permit',
};
// Mexico and Canada share US mains power, so these stay possible there after checks
const NEAR_US_OK = ['networking', 'power'];
export const usOnlyReason = (cat, region) => (region === 'US' || region === 'UNKNOWN' || (region === 'NA' && NEAR_US_OK.includes(cat)) ? null : US_ONLY[cat] || null);

const LEVELS = { none: 'No import duty for you', low: 'Lower tariff', possible: 'Tariff could be high', high: 'High tariff' };
// Extra duty by country of origin, on top of or including the normal rate
const BASE = {
  EU: 'about 10% in total for most goods', GB: 'about 10% on top of the normal duty', CA: 'nothing extra if the goods qualify under USMCA, otherwise about 10% on top of the normal duty', MX: 'nothing extra if the goods qualify under USMCA, otherwise about 10% on top of the normal duty',
  JP: 'about 12.5% in total for most goods', TW: 'about 10% in total for most goods', CN: 'about 12.5%, plus 7.5% to 25% for most product lists, plus the normal duty', HK: 'about 12.5% on top of the normal duty',
};
const EXEMPT = ['networking', 'computers', 'components']; // computers and network equipment sit on the exemption list of the 2026 duty
const METAL = ['tools', 'kitchen', 'powertools', 'industrial', 'appliances', 'garden'];

export function tariff(cat, region, originCountry) {
  const out = (level, text) => ({ level, label: LEVELS[level], text });
  if (region === 'US') return out('none', 'Bought inside the US, so the supplier has already paid any import duty');
  if (region === 'UNKNOWN') return { level: 'unknown', label: 'Tariff unknown', text: 'Supplier region is not identified, so the tariff cannot be estimated' };
  const china = originCountry === 'CN' || originCountry === 'HK' || region === 'CN';
  if (china) return out('high', `Chinese goods: expect ${BASE.CN}. Shipping them through another country does not remove this`);
  const base = region === 'EU' ? BASE.EU : region === 'UK' ? BASE.GB : region === 'NA' ? BASE.CA : region === 'JP' ? BASE[originCountry === 'TW' ? 'TW' : 'JP'] : 'about 10% to 12.5%, depending on the country';
  if (cat === 'automotive') return out(['EU', 'UK', 'JP'].includes(region) ? 'possible' : 'high', 'Auto parts carry their own duty: 25% as standard, about 15% from the EU and Japan, about 10% from the UK');
  if (cat === 'apparel') return out('high', 'Clothing and shoes already carry high normal duties, often 10% to 30% or more depending on the material');
  if (cat === 'home') return out('possible', `Expect ${base}. Upholstered furniture is 25%, rising to 30% on 1 January 2027 (about 15% from the EU and Japan, 10% from the UK)`);
  if (METAL.includes(cat)) return out('possible', `Expect ${base}. Items made mainly of steel, aluminium or copper can be charged 25% to 50% instead`);
  if (EXEMPT.includes(cat)) return out('low', 'Computers, network equipment and many chips are exempt from the 2026 extra duty; the normal duty is usually low or zero. Goods made in China still pay the China duty');
  return out('low', `Expect ${base}`);
}
