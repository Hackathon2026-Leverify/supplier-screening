// The radar: every dot is a real screened supplier, best score nearest the centre. It lights up as the sweep passes.
import { html, icon, initials, TONE } from './core.js';
const TURN = 6000; // keep in step with the sweep animation in styles.css
export const centre = name => name?.trim() ? initials(name) : icon('scan-search');
export function radar(list = [], name = '') {
  const best = [...list].sort((a, b) => (b.score ?? -1) - (a.score ?? -1)).slice(0, 10);
  const dots = best.map((s, i) => { const deg = (52 + i * 137.5) % 360, a = deg * Math.PI / 180, r = best.length > 1 ? 22 + i / (best.length - 1) * 21 : 30; return html`<a class="blip ${TONE[s.verdict]}" href="#/supplier/${s.id}" aria-label="${s.name}, ${s.verdictName}" style="left:${(50 + r * Math.sin(a)).toFixed(1)}%;top:${(50 - r * Math.cos(a)).toFixed(1)}%;--hit:${Math.round(deg / 360 * TURN)}ms">${initials(s.name)}<span>${s.name}: ${s.incomplete ? 'brand list needed' : s.verdictName}${s.score != null && `, ${s.score}/100`}</span></a>`; });
  // The offset keeps the sweep moving smoothly when the page is redrawn
  return html`<div class="radar" style="--now:-${Date.now() % TURN}ms"><i class="sweep" aria-hidden="true"></i>${dots}<span class="me ${name?.trim() ? 'typed' : ''}" id="me" aria-hidden="true">${centre(name)}</span></div>`;
}
