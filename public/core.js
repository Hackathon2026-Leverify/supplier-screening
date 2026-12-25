// Shared by every feature: safe HTML templates, API calls, app state, dialogs
import { ICONS } from './icons.js';

// ---------- helpers: html`` escapes every value unless it is already html``
export class Safe { constructor(s) { this.s = s; } toString() { return this.s; } }
export const escq = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const val = v => v == null || v === false ? '' : Array.isArray(v) ? v.map(val).join('') : v instanceof Safe ? v.s : escq(v);
export const html = (s, ...v) => new Safe(s.reduce((a, x, i) => a + x + (i < v.length ? val(v[i]) : ''), ''));
export const $ = (s, r = document) => r.querySelector(s), main = $('#main'), dlg = $('#dlg');
export async function api(path, method = 'GET', body) {
  let r; try { r = await fetch('/api' + path, { method, headers: body ? { 'content-type': 'application/json' } : {}, body: body && JSON.stringify(body) }); } catch { throw new Error('The app server is not responding. Check that it is still running.'); }
  if (r.status === 401 && path !== '/login') location.reload(); // session ended: the page shows the sign-in form
  const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || 'Request failed'); return j;
}
let toastT; export const toast = m => { $('#toast').innerHTML = html`<div>${m}</div>`; clearTimeout(toastT); toastT = setTimeout(() => { $('#toast').innerHTML = ''; }, 4200); };
export const src = (u, t = 'Source') => /^https?:\/\//i.test(u || '') ? html`<a href="${u}" target="_blank" rel="noopener noreferrer">${t}</a>` : '';
export const date = d => d ? new Date(d).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' }) : '';
export const TONE = { go: 'good', conditional: 'warn', caution: 'warn', nogo: 'bad', ok: 'good', check: 'warn', no: 'bad', easy: 'good', difficult: 'bad', avoid: 'bad', strong: 'good', adequate: 'good', weak: 'warn', redflag: 'bad', unverified: 'none', pass: 'good', fail: 'bad', na: 'none' };
export const tag = (t, tone = 'none') => html`<span class="tag ${tone}">${t}</span>`;
export const icon = n => new Safe(`<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${ICONS[n] || ICONS.package}</svg>`);
export const catTag = (c, tone = 'none') => html`<span class="tag ${tone}">${icon(c.icon)}${c.name}</span>`;
export const initials = n => { const w = String(n).trim().split(/\s+/); return (w.length > 1 ? [...w[0]][0] + [...w[1]][0] : [...w[0]].slice(0, 2).join('')).toUpperCase(); };
export const avatar = n => html`<span class="avatar a${[...n].reduce((a, c) => a + c.codePointAt(0), 0) % 6}" aria-hidden="true">${initials(n)}</span>`;
export const ring = (v, tone, max = 100, size = 58) => html`<span class="ring ${tone}" style="--p:${(v ?? 0) / max * 100};--s:${size}px">${v ?? '–'}</span>`;
export const bar = (pct, tone) => html`<div class="bar ${tone}"><i style="width:${Math.min(100, Math.max(0, pct))}%"></i></div>`;
export const scoreTone = s => s >= meta.settings.thresholds.brandOk ? 'good' : s >= meta.settings.thresholds.brandMin ? 'warn' : 'bad';
export const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;


// ---------- state (importers read these live; only this file reassigns them)
export let meta, suppliers = [], validations = [], wanted = [], jobs = [];
export const ui = { render: async () => {} }, draft = { screen: {}, validate: {} };
export const setMeta = m => { meta = m; }, setJobs = j => { jobs = j; };
export const refresh = async () => { [suppliers, validations, wanted] = await Promise.all([api('/suppliers'), api('/validations'), api('/wanted')]); };
export const route = () => (location.hash.replace(/^#\//, '') || 'screen').split('/');
export const go = h => { if (location.hash === h) ui.render(); else location.hash = h; };
export const formData = f => Object.fromEntries(new FormData(f));
export const aiNote = () => meta.ai.ready ? html`<p class="small mute">Groq research is connected and adds sourced web checks to each run. It uses your Groq account's limits.</p>` : html`<p class="small mute">Running on public lookups. Connect Groq for deeper research on the <a href="#/scoring">Scoring &amp; credibility</a> tab.</p>`;
export const aiBox = d => meta.ai.ready ? html`<label class="check"><input type="checkbox" name="useAi" ${d.useAi === false ? '' : 'checked'}> Include Groq research</label>` : '';

export function ask(kind, body) { dlg.dataset.kind = kind; dlg.innerHTML = body; if (!dlg.open) dlg.showModal(); }
export const overrideForm = (title, form, cur, opts, on, auto) => html`<form class="stack" data-form="${form}"><h2>${title}</h2><p class="small mute">Automatic result: ${auto}. Yours takes its place and is kept when you re-run.</p><label class="f">Result<select name="value">${opts.map(([v, n]) => html`<option value="${v}" ${v === cur ? 'selected' : ''}>${n}</option>`)}</select></label><label class="f">What do you know? <small>shown as the evidence</small><textarea name="note" maxlength="500" placeholder="Net 30 terms confirmed by phone"></textarea></label><p class="err" role="alert" hidden></p><div class="row"><button class="btn main">Save</button>${on && html`<button class="btn" name="clear" value="1">Use automatic result</button>`}<button class="btn ghost" type="button" data-act="close">Cancel</button></div></form>`;
