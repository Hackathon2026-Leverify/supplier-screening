// The page background behind each main tab. sea = under water, sky = deep space, aurora = snowy mountains.
// Every other page has no world and keeps the plain warm background.
const rnd = i => { const v = Math.sin(i * 78.2 + 9.7) * 43758.5; return v - Math.floor(v); };
const many = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join('');
const svg = (c, box, body, more = '') => `<svg class="${c}" viewBox="${box}" ${more}>${body}</svg>`;
const wide = 'preserveAspectRatio="xMinYMax slice"';

const FISH = 'M0 10q14-13 32-2l11-8v20l-11-8q-18 11-32-2z';
const shoal = (n, seed) => many(n, i => `<path d="${FISH}" transform="translate(${Math.round(i * 34 + rnd(seed + i) * 16)} ${Math.round(rnd(seed + i + 40) * 74)}) scale(${(.6 + rnd(seed + i + 80) * .5).toFixed(2)})"/>`);
const weed = (x, h, c) => svg('weed ' + c, '0 0 40 120', '<path d="M20 120C4 96 34 82 20 58S30 22 18 2C40 26 26 40 30 60s-14 34 2 60z"/>', `style="left:${x};height:${h}px;animation-delay:-${(rnd(h) * 6).toFixed(1)}s"`);
const pine = (x, y, s) => `<path transform="translate(${x} ${y}) scale(${s})" d="M0-60 14-36H7L20-14H10L25 8H4V18H-4V8H-25L-10-14H-20L-7-36H-14z"/>`;

const WORLD = {
  sea: () => `<i class="rays"></i>
    ${[[57, 78, 70, 0], [65, 54, 95, 1], [77, 86, 60, 0], [86, 62, 110, 1]].map(([top, secs, w, back], i) => svg(`shoal ${back ? 'back' : ''}`, '0 0 200 100', shoal(3 + i % 3, i * 11), `style="top:${top}%;width:${w * 1.6}px;animation-duration:${secs}s;animation-delay:-${Math.round(rnd(i + 3) * secs)}s"`)).join('')}
    ${many(18, i => `<i class="bubble" style="left:${(rnd(i) * 100).toFixed(1)}%;--w:${Math.round(5 + rnd(i + 30) * 13)}px;animation-duration:${Math.round(11 + rnd(i + 60) * 14)}s;animation-delay:-${Math.round(rnd(i + 90) * 25)}s"></i>`)}
    ${svg('submarine', '0 0 460 170', '<path class="beam" d="M128 78 460 0v170z"/><path d="M10 62v44M10 84h16" stroke="#ffd9b8" stroke-width="7" stroke-linecap="round"/><path d="M58 52V32h34v20M76 32V16h16" fill="#e2620f" stroke="#ffd9b8" stroke-width="5" stroke-linejoin="round"/><rect x="22" y="48" width="112" height="66" rx="33" fill="#ff8a3d"/><path d="M24 92a33 33 0 0 0 31 22h46a33 33 0 0 0 31-22z" fill="#d9560b"/><g fill="#c9f6ff" stroke="#fff3e6" stroke-width="5"><circle cx="58" cy="78" r="9"/><circle cx="86" cy="78" r="9"/></g><circle cx="128" cy="78" r="7" fill="#fff6c9"/>')}
    ${svg('bed', '0 0 1440 200', '<path class="b1" d="M0 96q160-60 340-14t380-10 380 6 340-30v152H0z"/><path class="b2" d="M0 150q200-54 420-12t460-14 560 10v66H0z"/>', wide)}
    ${weed('10px', 120, 'g1')}${weed('44px', 82, 'g2')}${weed('196px', 104, 'g2')}${weed('46%', 90, 'g1')}${weed('calc(100% - 46px)', 130, 'g1')}`,
  sky: () => `${svg('far', '0 0 1440 900', many(230, i => `<circle cx="${Math.round(rnd(i) * 1440)}" cy="${Math.round(rnd(i + 300) * 900)}" r="${(.6 + rnd(i + 600) ** 3 * 1.7).toFixed(1)}" opacity="${(.35 + rnd(i + 800) * .6).toFixed(2)}"/>`), 'preserveAspectRatio="xMinYMid slice"')}
    ${many(22, i => `<i class="star" style="left:${(i < 9 ? rnd(i + 5) * 17 : rnd(i + 5) * 100).toFixed(1)}%;top:${(i < 9 ? 54 + rnd(i + 45) * 40 : rnd(i + 45) * 96).toFixed(1)}%;--w:${Math.round(9 + rnd(i + 85) * 13)}px;animation-delay:-${(rnd(i + 25) * 5).toFixed(1)}s"></i>`)}
    ${svg('planet', '0 0 220 150', '<defs><linearGradient id="pl" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#ffd08a"/><stop offset=".55" stop-color="#f0769b"/><stop offset="1" stop-color="#6a3fc4"/></linearGradient><clipPath id="pc"><circle cx="110" cy="75" r="46"/></clipPath></defs><g transform="rotate(-18 110 75)"><ellipse cx="110" cy="75" rx="92" ry="22" class="orbit"/><circle cx="110" cy="75" r="46" fill="url(#pl)"/><g clip-path="url(#pc)" fill="#fff" opacity=".16"><path d="M60 52h100v9H60zM60 88h100v6H60z"/></g><path class="orbit" d="M18 75a92 22 0 0 0 184 0"/></g><circle cx="196" cy="24" r="8" fill="#d8ccff"/>')}
    <i class="comet"></i><i class="comet two"></i>`,
  aurora: () => `<i class="veil"></i><i class="veil two"></i>
    ${svg('far', '0 0 1440 900', many(80, i => `<circle cx="${Math.round(rnd(i + 9) * 1440)}" cy="${Math.round(rnd(i + 309) * 480)}" r="${(.6 + rnd(i + 609) * 1.1).toFixed(1)}" opacity=".7"/>`), 'preserveAspectRatio="xMinYMin slice"')}
    ${svg('peaks', '0 0 1440 460', `<path class="m1" d="M0 270 120 190l96 60L350 40l170 190L690 90l150 150L1010 60l180 170 130-110 120 100v240H0z"/><path class="snow" d="m120 190-36 24 20-3 16 9 18-10 16 3zM350 40l-54 57 28-9 24 20 26-22 34 11zM690 90l-46 40 26-6 20 16 22-16 24 8zM1010 60l-54 58 30-9 24 18 26-20 34 10zM1320 120l-34 30 20-5 14 12 16-12 20 6z"/><path class="m2" d="M0 300 90 220l130 90 160-110 190 130 180-100 210 120 200-130 170 110 110-60v210H0z"/><path class="m3" d="M0 372q180-52 400-14t460-16 580 8v110H0z"/><g class="pines">${many(30, i => pine(Math.round(i * 50 + rnd(i) * 30 + (i > 1 && i < 5 ? 260 : 0)), Math.round(384 + rnd(i + 20) * 14), (.55 + rnd(i + 50) * .5).toFixed(2)))}</g><g transform="translate(112 330)"><path d="M0 26h70v36H0z" fill="#5a3422"/><path d="M-10 30 35-6l45 36z" fill="#e9f7f4"/><path d="M42 36h16v14H42z" fill="#ffc860"/><path d="M14 36h14v26H14z" fill="#331b10"/><path d="M52-4h9v20l-9-8z" fill="#5a3422"/></g><path class="m4" d="M0 412q240-34 520-6t920-4v58H0z"/>`, wide)}
    ${many(30, i => `<i class="flake" style="left:${(rnd(i + 2) * 100).toFixed(1)}%;--w:${(2.5 + rnd(i + 32) * 4).toFixed(1)}px;animation-duration:${Math.round(12 + rnd(i + 62) * 14)}s;animation-delay:-${Math.round(rnd(i + 92) * 26)}s"></i>`)}`,
};

// Swaps the background only when the world changes, so motion carries on while a page is redrawn
export function world(kind = '') {
  if ((document.body.dataset.world || '') === kind) return;
  document.body.dataset.world = kind;
  for (const old of document.querySelectorAll('.world')) { old.classList.add('gone'); setTimeout(() => old.remove(), 700); }
  if (!kind) return;
  const el = document.createElement('div'); el.className = 'world ' + kind; el.setAttribute('aria-hidden', 'true'); el.innerHTML = WORLD[kind](); document.body.prepend(el);
}
