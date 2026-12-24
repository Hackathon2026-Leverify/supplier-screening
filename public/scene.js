// The harbour on the home page. Colours come from CSS tokens, so the same drawing works by day and by night.
import { Safe } from './core.js';
const C = ['--c-blue', '--c-red', '--c-green', '--c-yellow', '--c-white', '--c-orange'];
const crate = (x, y, w, h, c) => `<g transform="translate(${x} ${y})"><path d="M0 0h${w}v${h}h-${w}z" style="fill:var(${C[c]})"/><path d="${Array.from({ length: Math.floor((w - 8) / 7) }, (_, i) => `M${7 + i * 7} 4v${h - 8}`).join('')}" class="rib"/><path d="M0 ${h - 4}h${w}v4h-${w}z" class="shade"/></g>`;
const stack = (x, rows) => rows.map((r, i) => r.map((c, j) => c == null ? '' : crate(x + j * 74, 262 - i * 28, 72, 27, c)).join('')).join('');
const windows = (x, y, n) => Array.from({ length: n }, (_, i) => `<path d="M${x + i * 15} ${y}h9v8h-9z" class="lit"/>`).join('');
export const portScene = () => new Safe(`<svg class="port" viewBox="0 0 1440 460" preserveAspectRatio="xMaxYMax slice" aria-hidden="true">
<defs><linearGradient id="skyg" x1="0" y1="0" x2="0" y2="1"><stop style="stop-color:var(--sky1)"/><stop offset="1" style="stop-color:var(--sky2)"/></linearGradient><linearGradient id="seag" x1="0" y1="0" x2="0" y2="1"><stop style="stop-color:var(--sea1)"/><stop offset="1" style="stop-color:var(--sea2)"/></linearGradient></defs>
<path d="M0 0h1440v340H0z" fill="url(#skyg)"/>
<g class="stars">${[[610, 84], [668, 196], [800, 90], [842, 214], [905, 76], [1010, 100], [1100, 72], [1418, 96], [1240, 74], [700, 74]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.8"/>`).join('')}</g>
<circle cx="735" cy="128" r="34" class="orbit"/>
<g class="cloud"><path d="M940 178c4-20 34-26 46-8 12-16 44-8 44 12 18 0 24 22 6 24H930c-20 0-18-26 10-28z"/><path d="M1268 214c4-16 28-20 38-6 10-12 34-6 34 10 14 0 18 18 4 20h-84c-16 0-14-22 8-24z"/></g>
<path d="M0 312c120-34 210-40 330-14 90-30 190-34 300-4 130-26 260-26 380 0 150-30 290-24 430 6v50H0z" class="hill"/>
<path d="M0 318h1440v142H0z" fill="url(#seag)"/>
<path d="M60 344h120M260 364h90M430 340h70M560 372h130M1320 346h80" class="wave"/>
<g class="ship"><path d="M790 290h470l-34 86H836z" class="hull"/><path d="M790 290h470l-5 13H796z" class="hull2"/><path d="M1158 176h64v114h-64z" class="house"/><path d="M1148 176h84v12h-84z" class="hull2"/>${windows(1165, 198, 4)}${windows(1165, 218, 4)}${windows(1165, 238, 4)}<path d="M1180 146h18v30h-18z" style="fill:var(--c-orange)"/>
${stack(848, [[1, 3, 2, 0], [4, 2, 3, 1], [0, null, null, 4]])}</g>
<g class="crane"><path d="M1296 128h16v272h-16zM1386 128h16v272h-16z"/><path d="M1296 250l106-90M1296 340l106-90" class="brace"/><path d="M836 128h590v15H836z"/><path d="M1349 78L860 128M1349 78l66 50M1349 78v50" class="brace"/><path d="M1322 143h48v34h-48z" class="house"/>${windows(1335, 155, 2)}</g>
<g class="load"><path d="M938 143v61M980 143v61" class="cable"/><path d="M926 137h66v10h-66z" class="hull"/><path d="M926 200h66v6h-66z" class="hull"/>${crate(922, 206, 72, 27, 5)}</g>
<path d="M0 408h1440v52H0z" class="quay"/><path d="M0 408h1440v7H0z" class="kerb"/></svg>`);
