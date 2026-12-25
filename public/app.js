// App shell: home page, routing and event wiring. Each feature lives in features/.
import { html, icon, $, main, dlg, api, toast, jobs, meta, suppliers, validations, wanted, TONE, tag, avatar, bar, date, refresh, route, go, ui, draft, formData, setMeta, setJobs } from './core.js';
import { centre, hero, now, radar, scenery } from './scene.js';
import { world } from './world.js';
import * as brands from './features/brands.js';
import * as screening from './features/screening.js';
import * as validation from './features/validation.js';
import * as history from './features/history.js';
import * as scoring from './features/scoring.js';
import * as waiting from './features/waiting.js';
import * as search from './features/search.js';

const features = [brands, screening, validation, history, scoring, waiting, search];
const panels = { screen: screening.panel, brands: brands.panel, validate: validation.panel };
const submit = Object.assign({}, ...features.map(f => f.submit)), actions = Object.assign({ close: () => dlg.close(), logout: async () => { await api('/logout', 'POST', {}); location.reload(); } }, ...features.map(f => f.actions));
submit.login = async f => { await api('/login', 'POST', formData(f)); location.reload(); };
// Shown until the server confirms a session. Signing in reloads the page.
function showLogin() {
  document.body.dataset.page = 'login'; $('#nav').innerHTML = ''; $('#banner').innerHTML = '';
  main.innerHTML = html`<section class="card login"><div class="hero" data-scene="sea" style="${now()}">${scenery('sea')}${radar()}<h2>Know your supplier before you spend a dollar</h2></div><form class="stack" data-form="login"><h1>Sign in</h1><p class="mute">Enter the username and password for this app.</p><label class="f">Username<input name="username" autocomplete="username" required></label><label class="f">Password<input name="password" type="password" autocomplete="current-password" required></label><p class="err" role="alert" hidden></p><button class="btn main">Sign in</button></form></section>`;
}
let seq = 0, shown = '';
// What each tab's radar shows
const scenes = {
  screen: () => ['sea', [...suppliers].sort((a, b) => (b.score ?? -1) - (a.score ?? -1)), draft.screen.name],
  brands: () => { const carried = new Set(suppliers.flatMap(s => s.brandNames.map(b => b.toLowerCase()))); return ['sky', wanted.map(w => ({ name: w.name, found: carried.has(w.name.toLowerCase()) })).sort((a, b) => b.found - a.found), '', brands.query()]; },
  validate: () => ['aurora', [...validations].sort((a, b) => (b.counts.pass || 0) - (a.counts.pass || 0)), draft.validate.name],
};

function home(tab) {
  const n = v => suppliers.filter(s => s.verdict === v).length, rated = suppliers.filter(s => s.credibility.evaluated), avg = rated.length ? (rated.reduce((a, s) => a + s.credibility.score, 0) / rated.length).toFixed(1) : '–';
  const stat = (k, ic, v, t, f) => html`<button class="stat" type="button" data-act="stat" data-v="${f}"><span class="tile ${k}">${icon(ic)}</span><span><b data-count>${v}</b><span>${t}</span></span></button>`;
  const opt = (id, ic, k, t, p) => html`<a class="option" href="#/${id}" ${tab === id ? 'aria-current=page' : ''}><span class="tile ${k}">${icon(ic)}</span><span><h3>${t}</h3><p>${p}</p></span></a>`;
  const recent = [...suppliers].sort((a, b) => b.scannedAt.localeCompare(a.scannedAt)).slice(0, 4), stages = Object.entries(meta.stages);
  return html`${hero(...scenes[tab]())}
  <section class="stats" aria-label="Totals">${stat('', 'package', suppliers.length, 'Suppliers screened', '')}${stat('k-green', 'circle-check', n('go'), 'Go', 'go')}${stat('k-amber', 'alert', n('conditional'), 'Conditional', 'conditional')}${stat('k-red', 'ban', n('nogo'), 'No-Go', 'nogo')}${stat('k-violet', 'gauge', avg, 'Average credibility /10', 'cred')}</section>
  <div class="desk"><section class="options" aria-label="Main options">${opt('screen', 'scan-search', '', 'Screen supplier', 'Score a whole portfolio')}${opt('brands', 'tags', 'k-violet', 'Add portfolio brands', 'Import your wanted list')}${opt('validate', 'shield-check', 'k-green', 'Validate supplier', 'Check it is legitimate')}</section>
  <div class="desk-body">${panels[tab]()}</div></div>
  <div class="trio"><section class="card"><div class="row between"><h2>Latest verdicts</h2>${recent.length ? html`<a class="small" href="#/history">View all</a>` : ''}</div>${recent.length ? html`<ul class="recent">${recent.map(s => html`<li><a href="#/supplier/${s.id}">${avatar(s.name)}<span class="grow"><strong>${s.name}</strong><small>${s.region}, ${date(s.scannedAt)}</small></span>${tag(s.incomplete ? 'Brand list needed' : s.verdictName, TONE[s.verdict])}</a></li>`)}</ul>` : html`<p class="mute" style="margin-top:12px">Screen a supplier and its verdict will be listed here.</p>`}</section>
  <section class="card"><h2>Pipeline</h2><ul class="flow">${stages.map(([k, v]) => { const c = suppliers.filter(s => s.stage === k).length; return html`<li><div class="row between small"><span>${v}</span><strong>${c}</strong></div>${bar(suppliers.length ? c / suppliers.length * 100 : 0, 'good')}</li>`; })}</ul></section>
  <section class="card"><h2>Fancy a quick round?</h2><div class="toys"><button class="toy" type="button" data-act="play" data-g="ttt"><svg viewBox="0 0 100 84" aria-hidden="true" fill="none" stroke-width="6" stroke-linecap="round"><path d="M38 10v64M62 10v64M18 30h64M18 54h64" stroke="#7c3aed" stroke-opacity=".3" stroke-width="4"/><path d="m22 12 9 9m0-9-9 9m24 17 9 9m0-9-9 9m24 17 9 9m0-9-9 9" stroke="#e8590c"/><circle cx="74" cy="17" r="6" stroke="#7c3aed"/><circle cx="26" cy="67" r="6" stroke="#7c3aed"/></svg>Tic-Tac-Toe</button><button class="toy" type="button" data-act="play" data-g="dino"><svg viewBox="0 0 100 84" aria-hidden="true"><path d="M4 74h92" stroke="#c97a05" stroke-width="3" stroke-linecap="round" stroke-dasharray="22 7"/><path d="M34 8h26v18H46v6h9v5h-9v15H38v10h-7V52h-6v10h-7V48l-8-9V28l8 7h10l6-7z" fill="#e8590c"/><path d="M50 13h4v4h-4z" fill="#fff"/><path d="M72 52h7v22h-7zM81 60h7v14h-7z" fill="#0c8a5e"/></svg>Dino Runner</button></div></section></div>`;
}


// ---------- render
async function render() {
  if (!meta) return showLogin(); // no session yet: show the sign-in form, not the pages
  const my = ++seq, [page, id, tab] = route(); let out, place = { screen: 'sea', brands: 'sky', validate: 'aurora' }[page];
  try {
    if (panels[page]) out = home(page); else if (page === 'history') out = history.historyView(); else if (page === 'validations') out = validation.validationsView(); else if (page === 'scoring') out = scoring.scoringView();
    else if (page === 'supplier') out = screening.supplierView(await api('/suppliers/' + id), tab); else if (page === 'validation') out = validation.validationView(await api('/validations/' + id));
    else if (page === 'waiting') { const j = jobs.find(x => x.id === id) || await api('/jobs/' + id); if (j.status !== 'running') { go(j.status === 'done' ? waiting.reportHash(j) : '#/screen'); return; } out = waiting.waitingView(j); place = j.type === 'scan' ? 'sea' : 'aurora'; } else { go('#/screen'); return; }
  } catch (e) { out = html`<div class="card empty"><h2>This page could not be opened</h2><p>${e.message}</p><a class="btn" href="#/history">Go to history</a></div>`; }
  if (my !== seq) return; waiting.endGame();
  // Entrance motion plays when you arrive at a page, not each time you switch a tab inside it
  const key = page + (id || ''); document.body.classList.toggle('arrive', key !== shown && !(panels[page] && panels[shown])); shown = key; document.body.dataset.page = panels[page] ? 'home' : page; main.innerHTML = out; world(place);
  const nav = (h, ic, n, on, c = '', count = 0) => html`<a class="nav ${c}" href="#/${h}" ${on.includes(page) ? 'aria-current=page' : ''}>${icon(ic)}<span>${n}</span>${count ? html`<b>${count}</b>` : ''}</a>`;
  $('#nav').innerHTML = html`<p class="navh">Start</p>${nav('screen', 'scan-search', 'Screen', ['screen', 'waiting'])}${nav('brands', 'tags', 'Brands', ['brands'], 'sub', wanted.length)}${nav('validate', 'shield-check', 'Validate', ['validate'], 'sub')}<p class="navh">Reports</p>${nav('history', 'history', 'History', ['history', 'supplier'], '', suppliers.length)}${nav('validations', 'clipboard-check', 'Validations', ['validations', 'validation'], '', validations.length)}<p class="navh">Set up</p>${nav('scoring', 'sliders', 'Scoring', ['scoring'])}<button class="nav out" type="button" data-act="logout">${icon('log-out')}<span>Sign out</span></button>`;
  const h = new Date().getHours(); $('#crumb').innerHTML = panels[page] ? html`Good ${h < 12 ? 'morning' : h < 17 ? 'afternoon' : 'evening'} <span>${new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}</span>` : html`${{ history: 'History', supplier: 'Screening report', validations: 'Validations', validation: 'Validation report', scoring: 'Scoring', waiting: 'Waiting room' }[page]}`;
  if (document.body.classList.contains('arrive')) countUp();
  if (page === 'waiting') waiting.mountGame(); waiting.banner();
}
// Totals count up once when you arrive on the home page
function countUp() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  for (const el of document.querySelectorAll('[data-count]')) { const end = parseFloat(el.textContent), dp = el.textContent.includes('.') ? 1 : 0; if (!end) continue; const t0 = performance.now(), f = t => { const p = Math.min(1, Math.max(0, (t - t0) / 700)); el.textContent = (end * (1 - (1 - p) ** 3)).toFixed(dp); if (p < 1 && el.isConnected) requestAnimationFrame(f); }; requestAnimationFrame(f); }
}
let lastPage = '';
addEventListener('hashchange', async () => { const [p, id] = route(), k = p + (id || ''); const same = k === lastPage || (panels[p] && panels[lastPage]); lastPage = k; if (dlg.open) dlg.close(); const y = scrollY; await render(); scrollTo(0, same ? y : 0); if (!same) main.focus({ preventScroll: true }); });

ui.render = render;

// ---------- events
document.addEventListener('submit', async e => { const f = e.target, h = submit[f.dataset.form]; if (!h) return; e.preventDefault(); const err = $('.err', f), b = [...f.querySelectorAll('button')]; if (err) err.hidden = true; b.forEach(x => { x.disabled = true; }); try { await h(f, e.submitter); } catch (x) { if (err) { err.textContent = x.message; err.hidden = false; } else toast(x.message); } b.forEach(x => { x.disabled = false; }); });
document.addEventListener('click', async e => { const b = e.target.closest('[data-act]'); if (!b || !actions[b.dataset.act]) return; try { await actions[b.dataset.act](b.dataset); } catch (x) { toast(x.message); } });
document.addEventListener('input', e => {
  const t = e.target;
  if (t.dataset.in === 'brandQ') { brands.input.brandQ(t.value); const p = t.selectionStart; render().then(() => { const n = $('[data-in=brandQ]'); n.focus(); n.setSelectionRange(p, p); }); }
  else if (t.dataset.in === 'find') search.input.find(t.value); else if (t.dataset.hist) history.input.hist(t.dataset.hist, t.value); else if (t.dataset.vhist) validation.input.vhist(t.dataset.vhist, t.value);
  else { const f = t.closest('form[data-form=screen],form[data-form=validate]'); if (f) draft[f.dataset.form] = { ...formData(f), useAi: f.useAi?.checked }; if (t.name === 'name' && $('#me')) { $('#me').innerHTML = centre(t.value, $('#me').dataset.kind); $('#me').classList.toggle('typed', !!t.value.trim()); } }
});
document.addEventListener('change', async e => { const id = e.target.dataset.stage; if (!id) return; try { await api(`/suppliers/${id}/stage`, 'POST', { stage: e.target.value }); await refresh(); if (route()[0] === 'history') render(); toast('Pipeline stage updated'); } catch (x) { toast(x.message); } });
for (const ev of ['dragover', 'dragleave', 'drop']) document.addEventListener(ev, e => { const d = e.target.closest?.('.drop'); if (!d) return; e.preventDefault(); d.classList.toggle('over', ev === 'dragover'); if (ev === 'drop' && e.dataTransfer.files.length) $('#file').files = e.dataTransfer.files; });
addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k' && meta) { e.preventDefault(); if (dlg.open && dlg.dataset.kind === 'find') dlg.close(); else if (!dlg.open) search.open(); } });
const dark = () => (document.documentElement.dataset.theme || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')) === 'dark', themeIcon = () => { $('#theme').innerHTML = icon(dark() ? 'sun' : 'moon'); };
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', themeIcon);
$('#theme').addEventListener('click', () => { const t = dark() ? 'light' : 'dark'; document.documentElement.dataset.theme = t; try { localStorage.setItem('theme', t); } catch { /* storage off */ } themeIcon(); });

try { if (!(await api('/session')).signedIn) throw new Error('Please sign in'); const [m, j] = await Promise.all([api('/meta'), api('/jobs'), refresh()]); setMeta(m); setJobs(j); jobs.filter(j => j.status !== 'running').forEach(j => waiting.markSeen(j.id)); lastPage = route().slice(0, 2).join(''); themeIcon(); await render(); waiting.poll(); }
catch (e) { if (e.message === 'Please sign in') showLogin(); else main.innerHTML = html`<div class="card empty"><h2>The app could not load</h2><p>${e.message}</p></div>`; }
