// The home banner: one living scene per tab, each with a radar of your real data.
// sea = screened suppliers (boats), sky = wanted brands (stars), aurora = validated suppliers (shields)
import { html, icon, initials, plural, Safe, TONE, $ } from './core.js';
const TURN = 6000, GOLD = 137.508; // TURN: keep in step with the sweep animation in styles.css
const ICON = { sea: 'scan-search', sky: 'tags', aurora: 'shield-check' };
export const now = () => `--now:-${Date.now() % 120000}ms`; // keeps motion smooth when a page is redrawn
export const centre = (name, kind = 'sea') => name?.trim() ? initials(name) : icon(ICON[kind]);
const place = (deg, r) => [(50 + r * Math.sin(deg * Math.PI / 180)).toFixed(2), (50 - r * Math.cos(deg * Math.PI / 180)).toFixed(2)];

// ---------- backgrounds
const rnd = i => { const v = Math.sin(i * 91.7 + 4.1) * 43758.5; return v - Math.floor(v); };
const dots = (n, h) => Array.from({ length: n }, (_, i) => `<circle cx="${Math.round(rnd(i) * 1440)}" cy="${Math.round(rnd(i + 500) * h)}" r="${(.7 + rnd(i + 900) * 1.5).toFixed(1)}"${i % 4 ? '' : ` class="tw" style="--d:${Math.round(rnd(i + 70) * 6000)}ms"`}/>`).join('');
const wave = (y, a, c) => `<path class="wave ${c}" d="M-360 ${y}${Array.from({ length: 7 }, () => `q90 ${-a} 180 0t180 0`).join('')}V420H-360z"/>`;
const BACK = {
  sea: `<g class="dots">${dots(60, 210)}</g><circle cx="905" cy="66" r="27" class="moon"/><circle cx="905" cy="66" r="50" class="glow"/>${wave(292, 20, 'w1')}<g class="sail"><path d="M612 300h92l-15 24h-62z"/><path d="M655 294v-66l36 58zM648 294v-52l-28 46z"/></g>${wave(322, 17, 'w2')}${wave(356, 14, 'w3')}`,
  sky: `<g class="dots">${dots(150, 400)}</g><g class="figure"><path d="M560 70l58 34 46-26 62 40-20 66-70 4-18-84M706 184l44 62 70-18"/>${[[560, 70], [618, 104], [664, 78], [726, 118], [706, 184], [636, 188], [750, 246], [820, 228]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="3.4"/>`).join('')}</g><path class="shoot" d="M0 0l120-46"/>`,
  aurora: `<g class="dots">${dots(70, 220)}</g><g class="lights"><path d="M-80 210C180 40 380 260 640 110S1120 30 1540 170v90C1160 130 900 250 660 210S220 190-80 330z"/><path d="M-80 130C220 230 420 40 720 150s480-70 820-40v70c-340-30-560 110-840 40S200 300-80 210z"/></g><path class="peak p1" d="M0 420V330l130-74 90 52 150-104 170 122 120-58 170 92 160-84 150 70 140-96 160 90v80z"/><path class="peak p2" d="M0 420v-44l210-48 190 42 240-52 260 54 250-46 290 52v42z"/>`,
};
export const scenery = kind => new Safe(`<svg class="scenery" viewBox="0 0 1440 400" preserveAspectRatio="xMidYMax slice" aria-hidden="true">${BACK[kind]}</svg>`);

// ---------- the radar
const SHIELD = new Safe('<svg class="shield" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 1.2 21.4 4.9v6.7c0 5.6-4 9.2-9.4 11.2-5.4-2-9.4-5.6-9.4-11.2V4.9z"/></svg>');
const MAX = 30;
function blips(kind, items) {
  const size = items.length <= 8 ? 42 : items.length <= 16 ? 35 : 29;
  return items.slice(0, MAX).map((s, i, l) => {
    const deg = (52 + i * GOLD) % 360, [x, y] = place(deg, l.length > 1 ? 21 + Math.sqrt(i / (l.length - 1)) * 22 : 30);
    const [href, verdict, more] = kind === 'aurora' ? [`#/validation/${s.id}`, s.verdictName, `, ${plural(s.counts.pass, 'check')} passed`] : [`#/supplier/${s.id}`, s.incomplete ? 'brand list needed' : s.verdictName, s.score != null ? `, ${s.score}/100` : ''];
    return html`<a class="blip ${TONE[s.verdict]} ${y < 40 ? 'low' : ''}" href="${href}" aria-label="${s.name}, ${verdict}" style="left:${x}%;top:${y}%;--w:${size}px;--hit:${Math.round(deg / 360 * TURN)}ms">${kind === 'aurora' && SHIELD}<b>${initials(s.name)}</b><span>${s.name}: ${verdict}${more}</span></a>`;
  });
}
const sparkle = (x, y, r) => { const k = r * .14, p = (a, b) => `${(x + a).toFixed(2)} ${(y + b).toFixed(2)}`; return `M${p(0, -r)}Q${p(k, -k)} ${p(r, 0)}Q${p(k, k)} ${p(0, r)}Q${p(-k, k)} ${p(-r, 0)}Q${p(-k, -k)} ${p(0, -r)}z`; };
// Every wanted brand is a star. Gold ones are carried by a supplier you have screened.
function stars(items, q) {
  const size = Math.max(1.5, Math.min(4.6, 38 / Math.sqrt(items.length || 1))), find = q.trim().toLowerCase();
  return html`<svg class="stars ${find ? 'finding' : ''}" viewBox="0 0 100 100" aria-hidden="true">${items.map((b, i) => { const deg = (20 + i * GOLD + rnd(i) * 9) % 360, [x, y] = place(deg, 14 + Math.sqrt((i + .5) / items.length) * 32 + rnd(i + 300) * 2), r = size * (b.found ? 1.45 : .6 + rnd(i + 600) * .7); return html`<path data-act="star" data-name="${b.name}" data-deg="${Math.round(deg)}" data-x="${x}" data-y="${y}" d="${sparkle(+x, +y, r)}" class="${b.found ? 'found' : ''} ${find && b.name.toLowerCase().includes(find) ? 'match' : ''}"/>`; })}</svg><span class="tip" id="tip" hidden></span>`;
}
export const radar = ({ kind = 'sea', items = [], name = '', q = '' } = {}) => html`<div class="radar"><i class="sweep" aria-hidden="true"></i>${kind === 'sky' ? stars(items, q) : blips(kind, items)}<span class="me ${name?.trim() ? 'typed' : ''}" id="me" data-kind="${kind}" aria-hidden="true">${centre(name, kind)}</span></div>`;

const CAPTION = {
  sea: n => n ? `${plural(n, 'supplier')} on the water. The best scores sail closest to the centre.` : 'Your first supplier will sail in here.',
  sky: (n, f) => n ? `${plural(n, 'brand')} in your sky. ${f ? `The ${f} gold ${f === 1 ? 'star is' : 'stars are'} carried by a supplier you screened.` : 'A star turns gold when a screened supplier carries it.'}` : 'Import your list and every brand becomes a star.',
  aurora: n => n ? `${plural(n, 'validated supplier')}. The more checks passed, the closer to the centre.` : 'Validated suppliers will appear here as shields.',
};
const TEXT = {
  sea: ['Know your supplier before you spend a dollar', 'Screen any portfolio against Amazon US wholesale criteria, and see which of your brands you can take.'],
  sky: ['Every brand you want, in one sky', 'Add the brands you work on. Each screened supplier is matched against them at once.'],
  aurora: ['Make sure they are real before money moves', 'Seventeen checks on reputation, registration, brand authorization and digital footprint.'],
};
export const hero = (kind, items, name, q) => html`<section class="hero" data-scene="${kind}" style="${now()}">${scenery(kind)}<div class="pitch"><h1>${TEXT[kind][0]}</h1><p>${TEXT[kind][1]}</p></div>
  <div class="radar-box">${radar({ kind, items, name, q })}<p>${CAPTION[kind](items.length, items.filter(b => b.found).length)}${kind !== 'sky' && items.length > MAX ? ` Showing the first ${MAX}.` : ''}</p></div></section>`;

// ---------- star names: on hover, and one at a time as the sweep passes
let held = false;
function nameStar(c) {
  const t = $('#tip'); if (!t) return; document.querySelector('.stars .lit')?.classList.remove('lit'); t.hidden = !c; if (!c) return;
  c.classList.add('lit'); t.textContent = c.dataset.name; const x = +c.dataset.x, y = +c.dataset.y; t.style.left = Math.min(76, Math.max(24, x)) + '%'; t.style.top = y + '%'; t.classList.toggle('low', y < 40);
}
document.addEventListener('pointerover', e => { const c = e.target.closest?.('.stars path'); if (c) { held = true; nameStar(c); } else if (held) { held = false; nameStar(null); } });
setInterval(() => {
  if (held || document.hidden || !$('.stars') || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const deg = Date.now() % TURN / TURN * 360, near = [...document.querySelectorAll('.stars.finding .match, .stars:not(.finding) path')].filter(c => (deg - c.dataset.deg + 360) % 360 < 40);
  if (near.length) nameStar(near[Math.floor(Math.random() * near.length)]);
}, 1700);
