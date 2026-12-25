import { html, icon, $, dlg, TONE, tag, avatar, plural, suppliers, validations, wanted, go, ask } from '../core.js';

// Quick search (Ctrl K) across suppliers, validations, wanted brands and pages
const PAGES = [['screen', 'scan-search', 'Screen a supplier', 'Score a whole portfolio'], ['validate', 'shield-check', 'Validate a supplier', 'Run the 16 checks'], ['brands', 'tags', 'Add portfolio brands', 'Import your wanted list'], ['history', 'history', 'History and pipeline', 'Every screened supplier'], ['validations', 'clipboard-check', 'Validations', 'Every legitimacy report'], ['scoring', 'sliders', 'Scoring and credibility', 'Weights, backup and Groq']];
const hit = (href, pic, title, sub, end = '') => html`<a href="${href}" data-act="close">${pic}<span>${title}<small>${sub}</small></span>${end}</a>`;
function hits(q) {
  q = q.trim().toLowerCase(); const has = (...t) => t.join(' ').toLowerCase().includes(q), out = [];
  if (q) {
    for (const s of suppliers.filter(s => has(s.name, s.url))) out.push(hit(`#/supplier/${s.id}`, avatar(s.name), s.name, `Screening, ${s.region}`, tag(s.incomplete ? 'Brand list needed' : s.verdictName, TONE[s.verdict])));
    for (const v of validations.filter(v => has(v.name, v.url))) out.push(hit(`#/validation/${v.id}`, avatar(v.name), v.name, 'Validation report', tag(v.verdictName, TONE[v.verdict])));
    for (const w of wanted.filter(w => has(w.name)).slice(0, 8)) { const at = suppliers.filter(s => s.brandNames.some(b => b.toLowerCase() === w.name.toLowerCase())); out.push(hit(at.length ? `#/supplier/${at[0].id}/brands` : '#/brands', html`<span class="tile k-violet">${icon('tags')}</span>`, w.name, at.length ? `Wanted brand, carried by ${at.slice(0, 3).map(s => s.name).join(', ')}` : 'Wanted brand, not found at a screened supplier yet')); }
  }
  for (const [h, i, t, p] of PAGES.filter(x => has(x[2], x[3]))) out.push(hit('#/' + h, html`<span class="tile">${icon(i)}</span>`, t, p));
  return out.length ? out.slice(0, 14) : html`<p class="mute">Nothing matches “${q}”. You have ${plural(suppliers.length, 'screened supplier')} and ${plural(wanted.length, 'wanted brand')}.</p>`;
}
export const open = (q = '') => { ask('find', html`<form data-form="find" role="search"><input data-in="find" type="search" aria-label="Search suppliers, brands and pages" placeholder="Search suppliers, brands and pages" autocomplete="off" value="${q}" style="margin:0"></form><div class="hits" id="hits">${hits(q)}</div>`); $('input', dlg).focus(); };
export const input = { find: v => { $('#hits').innerHTML = html`${hits(v)}`; } };
export const submit = { find: async () => { const a = $('#hits a'); if (a) { dlg.close(); go(a.getAttribute('href')); } } };
export const actions = { find: () => open(), star: d => open(d.name) };
// Arrow keys move between the box and the results
dlg.addEventListener('keydown', e => { if (dlg.dataset.kind !== 'find' || !['ArrowDown', 'ArrowUp'].includes(e.key)) return; e.preventDefault(); const l = [$('input', dlg), ...dlg.querySelectorAll('#hits a')], i = l.indexOf(document.activeElement); l[(i + (e.key === 'ArrowDown' ? 1 : -1) + l.length) % l.length].focus(); });
