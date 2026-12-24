// Built-in reference data. Everything here is a starting assumption that the UI labels as
// "reference list": live evidence and manual overrides always take precedence.
import { norm } from './text.js';

// elec: 0 none, 1 battery/low voltage/USB, 2 mains powered, 3 networking / surge / power distribution
// gate: Amazon US approval or compliance paperwork is commonly needed for the category
export const CATEGORIES = {
  networking: { name: 'Networking', icon: 'router', elec: 3, words: ['networking', 'router', 'ethernet', 'network switch', 'wifi', 'wi-fi', 'access point', 'patch panel', 'patch cable', 'structured cabling', 'netzwerk', 'réseau', 'modem', 'firewall'] },
  power: { name: 'Power & Surge Protection', icon: 'zap', elec: 3, words: ['surge', 'surge protection', 'ups systems', 'uninterruptible', 'power strip', 'extension lead', 'circuit breaker', 'überspannungsschutz', 'pdu', 'power supply', 'switchgear', 'transformer', 'electrical supplies'] },
  computers: { name: 'Computers & Accessories', icon: 'laptop', elec: 1, words: ['laptop', 'computer', 'keyboard', 'monitor', 'printer', 'ssd', 'hard drive', 'usb', 'webcam'] },
  components: { name: 'Computer Components', icon: 'cpu', elec: 0, importNote: 'PC power supplies sold abroad come with a non-US power cord, so ask for the US version', words: ['pc component', 'computer component', 'graphics card', 'motherboard', 'mainboard', 'processor', 'cpu', 'gpu', 'ram memory', 'memory module', 'cpu cooler', 'pc case', 'solid state drive', 'grafikkarte'] },
  electronics: { name: 'Audio & Electronics', icon: 'headphones', elec: 2, words: ['headphone', 'loudspeaker', 'speaker', 'amplifier', 'hi-fi', 'hifi', 'audio', 'television', 'camera', 'electronics', 'soundbar', 'turntable'] },
  gaming: { name: 'Video Games & Consoles', icon: 'gamepad-2', elec: 1, importNote: 'Non-US editions can be region-locked and carry PEGI instead of ESRB ratings, which leads to returns', words: ['video game', 'videogame', 'game console', 'playstation', 'xbox', 'nintendo switch', 'gaming accessories'] },
  caraudio: { name: 'Car Audio', icon: 'speaker', elec: 1, words: ['car audio', 'car stereo', 'car subwoofer', 'car amplifier', 'coaxial speaker', '12v'] },
  appliances: { name: 'Small Appliances', icon: 'microwave', elec: 2, words: ['appliance', 'blender', 'toaster', 'kettle', 'coffee machine', 'espresso machine', 'vacuum', 'mixer', 'air fryer', 'microwave', 'hair dryer'] },
  lighting: { name: 'Lighting', icon: 'lightbulb', elec: 2, words: ['lighting', 'lamp', 'led bulb', 'chandelier', 'luminaire', 'light fixture', 'beleuchtung'] },
  powertools: { name: 'Power Tools', icon: 'drill', elec: 2, words: ['power tool', 'cordless drill', 'angle grinder', 'circular saw', 'impact driver', 'compressor'] },
  tools: { name: 'Hand Tools & Hardware', icon: 'wrench', elec: 0, words: ['hand tool', 'wrench', 'screwdriver', 'fastener', 'pliers', 'workwear', 'padlock', 'tool storage'] },
  kitchen: { name: 'Kitchen & Dining', icon: 'cooking-pot', elec: 0, words: ['kitchen', 'cookware', 'cutlery', 'knife', 'knives', 'cutting board', 'bakeware', 'tableware', 'pasta machine', 'glassware', 'barware', 'dinnerware', 'foodservice', 'restaurant supply'] },
  home: { name: 'Home & Decor', icon: 'sofa', elec: 0, words: ['home decor', 'bedding', 'candle', 'furniture', 'cushion', 'rug', 'storage box', 'housewares', 'giftware', 'homeware', 'wall art', 'towel'] },
  garden: { name: 'Garden & Patio', icon: 'sprout', elec: 0, words: ['garden', 'lawn', 'patio', 'planter', 'irrigation', 'bbq', 'grill'] },
  sports: { name: 'Sports', icon: 'trophy', elec: 0, words: ['sport', 'fitness', 'football', 'tennis', 'golf', 'cycling', 'bicycle', 'swim', 'billiard', 'snooker', 'pool cue', 'basketball', 'baseball', 'yoga', 'running', 'ski', 'darts', 'boxing', 'hockey'] },
  outdoor: { name: 'Outdoor & Climbing', icon: 'mountain', elec: 0, words: ['outdoor', 'climbing', 'camping', 'hiking', 'carabiner', 'harness', 'headlamp', 'tent', 'backpack', 'fishing', 'hunting', 'mountaineering'] },
  guns: { name: 'Gun Accessories & Scopes', icon: 'crosshair', elec: 0, gate: 'Amazon bans many weapon-related items; scopes are generally allowed, but check each item against its weapons policy', words: ['riflescope', 'rifle scope', 'gun scope', 'red dot sight', 'gun accessories', 'firearm', 'holster', 'gun cleaning', 'ammunition', 'shooting accessories', 'zielfernrohr'] },
  toys: { name: 'Toys', icon: 'blocks', elec: 0, gate: 'Children’s Product Certificate (CPC) and seasonal toy approval may be needed', words: ['toy', 'toys', 'puzzle', 'doll', 'plush', 'building blocks', 'playset', 'action figure', 'spielzeug', 'jouet'] },
  hobby: { name: 'Games & Hobby', icon: 'dices', elec: 0, words: ['board game', 'tabletop', 'miniature', 'warhammer', 'trading card', 'model kit', 'card game', 'role-playing', 'hobby', 'dice', 'model railway'] },
  art: { name: 'Art, Craft & Airbrush', icon: 'palette', elec: 0, words: ['airbrush', 'art supplies', 'craft', 'paint brush', 'canvas', 'acrylic paint', 'sewing', 'yarn', 'pencil', 'marker'] },
  supplements: { name: 'Vitamins & Supplements', icon: 'pill', elec: 0, gate: 'Amazon requires third-party testing documents for dietary supplements', words: ['supplement', 'vitamin', 'protein', 'whey', 'nutrition', 'probiotic', 'collagen', 'pre-workout'] },
  beauty: { name: 'Beauty & Personal Care', icon: 'spray-can', elec: 0, gate: 'Topicals and some beauty brands need Amazon approval with invoices', words: ['beauty', 'cosmetic', 'skincare', 'skin care', 'makeup', 'fragrance', 'perfume', 'shampoo', 'hair care', 'nail polish'] },
  medical: { name: 'Health & Medical', icon: 'stethoscope', elec: 0, gate: 'Medical devices may need FDA registration and Amazon approval', words: ['medical', 'first aid', 'orthopedic', 'surgical', 'mobility aid', 'bandage', 'thermometer', 'pharmacy', 'ppe'] },
  grocery: { name: 'Grocery & Beverages', icon: 'shopping-basket', elec: 0, gate: 'Food needs FDA prior notice on import, expiry control and sometimes approval', words: ['grocery', 'food', 'snack', 'beverage', 'coffee', 'tea', 'confectionery', 'chocolate', 'sauce', 'organic food'] },
  pet: { name: 'Pet Supplies', icon: 'paw-print', elec: 0, words: ['pet', 'dog', 'cat', 'aquarium', 'pet food', 'leash', 'bird cage', 'equine'] },
  baby: { name: 'Baby', icon: 'baby', elec: 0, gate: 'Children’s Product Certificate (CPC) needed; some items are restricted', words: ['baby', 'infant', 'stroller', 'nursery', 'diaper', 'car seat', 'pacifier'] },
  office: { name: 'Office & Stationery', icon: 'paperclip', elec: 0, words: ['office supplies', 'stationery', 'notebook', 'binder', 'pens', 'labels', 'school supplies'] },
  automotive: { name: 'Automotive', icon: 'car', elec: 0, words: ['automotive', 'car care', 'motor oil', 'brake', 'auto parts', 'motorcycle', 'wheel', 'tyre', 'tire'] },
  apparel: { name: 'Apparel & Footwear', icon: 'shirt', elec: 0, words: ['apparel', 'clothing', 't-shirt', 'footwear', 'shoes', 'boots', 'socks', 'jacket', 'hat', 'gloves'] },
  jewelry: { name: 'Jewelry & Watches', icon: 'watch', elec: 0, gate: 'Watches and fine jewelry usually need Amazon approval', words: ['jewelry', 'jewellery', 'watch', 'watches', 'necklace', 'bracelet', 'earring'] },
  music: { name: 'Musical Instruments', icon: 'guitar', elec: 0, words: ['guitar', 'musical instrument', 'drum', 'violin', 'piano', 'ukulele', 'instrument strings'] },
  industrial: { name: 'Industrial & Janitorial', icon: 'factory', elec: 0, words: ['industrial', 'janitorial', 'safety equipment', 'abrasive', 'bearing', 'adhesive', 'packaging', 'cleaning supplies', 'mro'] },
  books: { name: 'Books & Media', icon: 'book-open', elec: 0, gate: 'Media sales often need category approval', words: ['book', 'books', 'dvd', 'vinyl record', 'publisher', 'magazine'] },
  other: { name: 'Uncategorised', icon: 'package', elec: 0, unknown: true, words: [] },
};

// name | category | brand country | flags (ip = known to file IP complaints / tightly controls resale, gated = brand approval usually needed, pl = private label)
const BRANDS = `
John Boos|kitchen|US
Petzl|outdoor|FR
Marcato|kitchen|IT
Aramith|sports|BE
Iwata|art|JP
TAOM|sports|FI
GENEPRO|supplements|US
Audison|caraudio|IT
Games Workshop|hobby|GB|ip
Warhammer|hobby|GB|ip
Citadel|hobby|GB|ip
Focal|electronics|FR
Hertz|caraudio|IT
Black Diamond|outdoor|US
Mammut|outdoor|CH
Edelrid|outdoor|DE
Osprey|outdoor|US
Deuter|outdoor|DE
Garmin|electronics|US|gated
Leatherman|tools|US
Victorinox|kitchen|CH
Wusthof|kitchen|DE
Zwilling|kitchen|DE
Le Creuset|kitchen|FR|gated
Staub|kitchen|FR
Lodge|kitchen|US
Global|kitchen|JP
Shun|kitchen|JP
OXO|kitchen|US|ip
Yeti|outdoor|US|ip gated
Hydro Flask|outdoor|US|ip gated
Stanley|outdoor|US|ip
Bialetti|kitchen|IT
De Buyer|kitchen|FR
Emile Henry|kitchen|FR
Riedel|kitchen|AT
Libbey|kitchen|US
Vollrath|kitchen|US
Winco|kitchen|US
Cambro|kitchen|US
KitchenAid|appliances|US|gated
Cuisinart|appliances|US
Vitamix|appliances|US|ip
Breville|appliances|AU|ip
DeLonghi|appliances|IT
Dyson|appliances|GB|ip gated
Braun|appliances|DE
Philips|appliances|NL
Bosch|powertools|DE
Makita|powertools|JP
DeWalt|powertools|US
Milwaukee|powertools|US
Metabo|powertools|DE
Festool|powertools|DE
Knipex|tools|DE
Wera|tools|DE
Wiha|tools|DE
Klein Tools|tools|US
Bahco|tools|SE
Fiskars|tools|FI
Cisco|networking|US|ip gated
Ubiquiti|networking|US|ip
MikroTik|networking|LV
Netgear|networking|US
TP-Link|networking|CN
D-Link|networking|TW
Zyxel|networking|TW
AVM|networking|DE
Fritz!Box|networking|DE
Devolo|networking|DE
Digitus|networking|DE
Lancom|networking|DE
Huawei|networking|CN
LogiLink|networking|DE
APC|power|US
Eaton|power|IE
Brennenstuhl|power|DE
Dehn|power|DE
Phoenix Contact|power|DE
Schneider Electric|power|FR
Legrand|power|FR
CyberPower|power|TW
Tripp Lite|power|US
TEAMGROUP|components|TW
ADATA|components|TW
PNY|components|US
Aquacomputer|components|DE
PowerColor|components|TW
EVGA|components|US
XFX|components|US
Sparkle|components|TW
Sapphire|components|HK
Lian Li|components|TW
Raspberry Pi|components|GB
ASUS|components|TW
Lexar|components|CN
WD_BLACK|components|US
Inno3D|components|HK
Palit|components|TW
Patriot|components|US
Kioxia|components|JP
Micron|components|US
Transcend|components|TW
Toshiba|components|JP
Microsoft|computers|US
Logitech G|computers|CH
Lexmark|computers|US
Evolis|computers|FR
Jabra|computers|DK
BlueParrott|computers|DK
POLY|computers|US
Plantronics|computers|US
Vantec|computers|US
Dell|computers|US
HP|computers|US
AmpliFi|networking|US|ip
Nintendo|gaming|JP|gated
PlayStation|gaming|JP|gated
Electronic Arts|gaming|US
Ubisoft|gaming|FR
Aspyr|gaming|US
Activision|gaming|US
Bethesda|gaming|US
Datel|gaming|GB
Steam Deck|gaming|US
Turtle Beach|gaming|US
Audio-Technica|electronics|JP
LG|electronics|KR|gated
instax|electronics|JP
Fujifilm|electronics|JP
We Are Rewind|electronics|FR
Roku|electronics|US
NiSi|electronics|CN
Hollyland|electronics|CN
Audient|electronics|GB
ADAM Audio|electronics|DE
Pro-Ject|electronics|AT
Ortofon|electronics|DK
OM SYSTEM|electronics|JP
JVC|electronics|JP
DJI|electronics|CN|gated
Blackmagic Design|electronics|AU
Marshall|electronics|GB
Raynox|electronics|JP
Panasonic|electronics|JP|gated
Google|electronics|US|gated
AT&T|electronics|US
Honeywell Home|electronics|US
AudioControl|caraudio|US
Philips Hue|lighting|NL|gated
Miele|appliances|DE
XLERATOR|appliances|US
Presto|appliances|US
Andis|appliances|US
Stihl|powertools|DE
RYOBI|powertools|JP
Tormek|powertools|SE
ESAB|powertools|SE
Mitutoyo|tools|JP
Bergeon|tools|CH
Woodford|tools|US
Kason|tools|US
LaMotte|industrial|US
HM Digital|industrial|US
AgraTronix|industrial|US
Mytee Products|industrial|US
Mirka|industrial|FI
Beyblade|toys|JP
BLOKEES|toys|CN
McFarlane Toys|toys|US
Hot Wheels|toys|US|gated
Mattel Games|toys|US|gated
Rhode Island Novelty|toys|US
Play-Doh|toys|US|gated
Banpresto|hobby|JP
Nemesis Now|hobby|GB
Fanattik|hobby|GB
DSPIAE|hobby|CN
Topps|hobby|US
Beast Kingdom|hobby|TW
Graftobian|beauty|US
RASASI|beauty|AE
HALSTON|beauty|US
Perfumer's Workshop|beauty|US
Versace|beauty|IT|gated
Vicky Tiel|beauty|US
Al-Rehab|beauty|SA
Walker Tape|beauty|US
Queen Helene|beauty|US
Luster's|beauty|US
Eco Style|beauty|US
Dr. Bronner's|beauty|US
Surya Brasil|beauty|BR
Rubis|beauty|CH
wahoo|sports|US
Magura|sports|DE
POLAR|sports|FI
Fizik|sports|IT
Selle Italia|sports|IT
SCUBAPRO|sports|US
CRESSI|sports|IT
Datrex|outdoor|US
OPINEL|outdoor|FR
Vortex|guns|US|ip
Envu|garden|US
Advanced Nutrients|garden|CA
Bud Candy|garden|CA
Pioneer Pet|pet|US
DYMO|office|US
Coats & Clark|art|US
Red Heart|art|US
Zassenhaus|kitchen|DE
Mepilex|medical|SE
Y.S. Organic Bee Farms|grocery|US
YS Organic|grocery|US
Motul|automotive|FR
iCarsoft|automotive|CN
Nilight|automotive|CN
Range Technology|automotive|US
Corsair|components|US
Intel|components|US
AMD|components|US
Nvidia|components|US
MSI|components|TW
Gigabyte|components|TW
ASRock|components|TW
Kingston|components|US
Crucial|components|US
G.Skill|components|TW
Noctua|components|AT
Cooler Master|components|TW
NZXT|components|US
Western Digital|components|US
Seagate|components|US
Vortex Optics|guns|US|ip
Leupold|guns|US
Bushnell|guns|US
Burris|guns|US
Trijicon|guns|US
EOTech|guns|US
Aimpoint|guns|SE
Holosun|guns|CN
Magpul|guns|US
Nightforce|guns|US
Hawke Optics|guns|GB
Logitech|computers|CH
SanDisk|computers|US|gated
Samsung|electronics|KR|gated
Sony|electronics|JP|gated
Apple|electronics|US|ip gated
Bose|electronics|US|ip gated
JBL|electronics|US
Sennheiser|electronics|DE|ip
Beyerdynamic|electronics|DE
Bowers & Wilkins|electronics|GB|ip
Klipsch|electronics|US
Sonos|electronics|US|ip gated
Canon|electronics|JP|gated
Nikon|electronics|JP|gated
GoPro|electronics|US|ip gated
Anker|electronics|CN|ip
Ugreen|computers|CN|ip
Baseus|computers|CN
Xiaomi|electronics|CN
Pioneer|caraudio|JP
Kenwood|caraudio|JP
Alpine|caraudio|JP
Rockford Fosgate|caraudio|US
JL Audio|caraudio|US|ip
Nike|apparel|US|ip gated
Adidas|sports|DE|ip gated
Puma|sports|DE|gated
Under Armour|apparel|US|ip gated
The North Face|apparel|US|ip gated
Patagonia|apparel|US|ip
Carhartt|apparel|US|gated
Crocs|apparel|US|ip
Birkenstock|apparel|DE|ip
Wilson|sports|US
Babolat|sports|FR
Head|sports|AT
Yonex|sports|JP
Speedo|sports|GB
Arena|sports|IT
Uhlsport|sports|DE
Erima|sports|DE
Kempa|sports|DE
Select|sports|DK
Molten|sports|JP
Mikasa|sports|JP
Spalding|sports|US
Butterfly|sports|JP
Donic|sports|DE
Predator|sports|US
Winmau|sports|GB
Target Darts|sports|GB
Shimano|sports|JP
Continental|sports|DE
Titleist|sports|US|ip
Callaway|sports|US
TRX|sports|US|ip
Theragun|sports|US|ip
LEGO|toys|DK|gated ip
Playmobil|toys|DE
Ravensburger|toys|DE
Schleich|toys|DE
Hape|toys|DE
Melissa & Doug|toys|US
Hasbro|toys|US|gated
Mattel|toys|US|gated
Fisher-Price|toys|US|gated
Barbie|toys|US|gated
Funko|toys|US|gated
Jellycat|toys|GB|ip
Djeco|toys|FR
Janod|toys|FR
Bandai|hobby|JP
Tamiya|hobby|JP
Revell|hobby|DE
Vallejo|hobby|ES
The Army Painter|hobby|DK
Asmodee|hobby|FR
Fantasy Flight Games|hobby|US
Wizards of the Coast|hobby|US|gated
Pokemon|hobby|JP|gated ip
Ultra Pro|hobby|US
Faber-Castell|art|DE
Staedtler|art|DE
Copic|art|JP
Winsor & Newton|art|GB
Harder & Steenbeck|art|DE
Badger|art|US
Paasche|art|US
Moleskine|office|IT
Lamy|office|DE
Pilot|office|JP
3M|industrial|US|gated ip
Loctite|industrial|DE
WD-40|industrial|US
Rubbermaid|home|US
Yankee Candle|home|US
Weber|garden|US|ip
Gardena|garden|DE
Traeger|garden|US|ip
Kong|pet|US
Hill's|pet|US|gated
Royal Canin|pet|FR|gated
Trixie|pet|DE
Optimum Nutrition|supplements|US|gated
Now Foods|supplements|US
Garden of Life|supplements|US|gated
MuscleTech|supplements|CA
CeraVe|beauty|US|gated
La Roche-Posay|beauty|FR|gated ip
Nivea|beauty|DE|gated
L'Oreal|beauty|FR|gated
Maybelline|beauty|US|gated
Chanel|beauty|FR|ip gated
Bioderma|beauty|FR|gated
Medela|baby|CH|gated
Philips Avent|baby|NL|gated
Chicco|baby|IT
Graco|baby|US
BabyBjorn|baby|SE|ip
Omron|medical|JP|gated
Casio|jewelry|JP|gated
Seiko|jewelry|JP|gated
Fossil|jewelry|US|gated
Fender|music|US
Ernie Ball|music|US
D'Addario|music|US
Yamaha|music|JP
Hohner|music|DE
Meguiar's|automotive|US
Chemical Guys|automotive|US|ip
Castrol|automotive|GB
Liqui Moly|automotive|DE
Haribo|grocery|DE
Lindt|grocery|CH
Lavazza|grocery|IT
AmazonBasics|home|US|pl
Amazon Basics|home|US|pl
Kirkland Signature|grocery|US|pl`.trim().split('\n').map(l => {
  const [name, cat, country, flags = ''] = l.split('|');
  const f = flags.split(' ').filter(Boolean);
  return { name, cat, country, ip: f.includes('ip'), gated: f.includes('gated'), privateLabel: f.includes('pl') };
});

export const KB_BRANDS = BRANDS;
const kbIndex = new Map(BRANDS.map(b => [norm(b.name), b]));
export const kbLookup = name => kbIndex.get(norm(name)) || null;

// Official sites, so the critical authorization check does not depend on a search engine
const SITES = { 'john boos': 'johnboos.com', petzl: 'petzl.com', marcato: 'marcato.it', aramith: 'aramith.com', iwata: 'iwata-airbrush.com', audison: 'audison.com', 'games workshop': 'warhammer.com', warhammer: 'warhammer.com', citadel: 'warhammer.com', focal: 'focal.com', predator: 'predatorcues.com', hertz: 'hertz-audio.com', head: 'head.com', stanley: 'stanley1913.com', apple: 'apple.com', bose: 'bose.com', garmin: 'garmin.com', leatherman: 'leatherman.com', yeti: 'yeti.com', osprey: 'osprey.com', oxo: 'oxo.com', lodge: 'lodgecastiron.com', vitamix: 'vitamix.com' };
export const officialSite = name => SITES[norm(name)] || null;

export const SEED_BRANDS = ['John Boos', 'Petzl', 'Marcato', 'Aramith', 'Iwata', 'TAOM', 'GENEPRO', 'Audison', 'Games Workshop', 'Focal'];

const EU = 'AT BE BG HR CY CZ DK EE FI FR DE GR HU IE IT LV LT LU MT NL PL PT RO SK SI ES SE EL NO CH IS LI'.split(' ');
export const COUNTRY_NAMES = { US: 'United States', GB: 'United Kingdom', DE: 'Germany', FR: 'France', IT: 'Italy', ES: 'Spain', NL: 'Netherlands', BE: 'Belgium', AT: 'Austria', CH: 'Switzerland', PL: 'Poland', SE: 'Sweden', DK: 'Denmark', FI: 'Finland', NO: 'Norway', IE: 'Ireland', PT: 'Portugal', CZ: 'Czechia', LV: 'Latvia', LT: 'Lithuania', EE: 'Estonia', HU: 'Hungary', RO: 'Romania', BG: 'Bulgaria', GR: 'Greece', SK: 'Slovakia', SI: 'Slovenia', HR: 'Croatia', LU: 'Luxembourg', CN: 'China', HK: 'Hong Kong', TW: 'Taiwan', JP: 'Japan', KR: 'South Korea', CA: 'Canada', MX: 'Mexico', AU: 'Australia', NZ: 'New Zealand', IN: 'India', TR: 'Türkiye', AE: 'United Arab Emirates', PK: 'Pakistan', BD: 'Bangladesh', SG: 'Singapore', IL: 'Israel' };

export function regionOf(country) {
  if (!country) return 'UNKNOWN';
  if (country === 'US') return 'US';
  if (country === 'GB') return 'UK';
  if (EU.includes(country)) return 'EU';
  if (country === 'CA' || country === 'MX') return 'NA';
  if (country === 'CN' || country === 'HK') return 'CN';
  if (country === 'JP' || country === 'TW') return 'JP';
  return 'OTHER';
}

export const REGIONS = {
  US: { name: 'United States', power: '120 V / 60 Hz, plug type A/B', compatible: true },
  NA: { name: 'Canada / Mexico', power: '120–127 V / 60 Hz, plug type A/B', compatible: true, imported: true },
  EU: { name: 'Europe', power: '230 V / 50 Hz, plug type C/E/F', imported: true },
  UK: { name: 'United Kingdom', power: '230 V / 50 Hz, plug type G', imported: true },
  CN: { name: 'China / Hong Kong', power: '220 V / 50 Hz, plug type A/I/G', imported: true },
  JP: { name: 'Japan / Taiwan', power: '100–110 V, plug type A', imported: true, near: true },
  OTHER: { name: 'Other region', power: 'non-US mains specification likely', imported: true },
  UNKNOWN: { name: 'Not identified', power: 'unknown mains specification', unknown: true },
};
