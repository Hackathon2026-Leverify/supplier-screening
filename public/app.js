// App shell: home page, routing and event wiring. Each feature lives in features/.
import { html, icon, $, main, dlg, api, toast, jobs, meta, suppliers, refresh, route, go, ui, draft, formData, setMeta, setJobs } from './core.js';
import { portScene } from './scene.js';
import * as brands from './features/brands.js';
import * as screening from './features/screening.js';
import * as validation from './features/validation.js';
import * as history from './features/history.js';
import * as scoring from './features/scoring.js';
import * as waiting from './features/waiting.js';

const features = [brands, screening, validation, history, scoring, waiting];
const panels = { screen: screening.panel, brands: brands.panel, validate: validation.panel };
const submit = Object.assign({}, ...features.map(f => f.submit)), actions = Object.assign({ close: () => dlg.close(), logout: async () => { await api('/logout', 'POST', {}); location.reload(); } }, ...features.map(f => f.actions));
submit.login = async f => { await api('/login', 'POST', formData(f)); location.reload(); };
// Shown until the server confirms a session. Signing in reloads the page.
function showLogin() {
  document.body.dataset.page = 'login'; $('#nav').innerHTML = ''; $('#banner').innerHTML = '';
  main.innerHTML = html`<section class="card login"><h1>Sign in</h1><p class="mute">Enter the username and password for this app.</p><form class="stack" data-form="login"><label class="f">Username<input name="username" autocomplete="username" required></label><label class="f">Password<input name="password" type="password" autocomplete="current-password" required></label><p class="err" role="alert" hidden></p><button class="btn main">Sign in</button></form></section>`;
}
let seq = 0, shown = '';

function home(tab) {
  const n = v => suppliers.filter(s => s.verdict === v).length, rated = suppliers.filter(s => s.credibility.evaluated), avg = rated.length ? (rated.reduce((a, s) => a + s.credibility.score, 0) / rated.length).toFixed(1) : '–';
  const stat = (c, v, t, f) => html`<button class="stat ${c}" type="button" data-act="stat" data-v="${f}"><b>${v}</b><span>${t}</span></button>`;
  const opt = (id, ic, t, p) => html`<a class="option" href="#/${id}" ${tab === id ? 'aria-current=page' : ''}>${icon(ic)}<span><h3>${t}</h3><p>${p}</p></span></a>`;
  return html`<section class="hero">${portScene()}<div class="pitch"><h1>Know your supplier before you spend a dollar</h1><p>Screen any portfolio against Amazon US wholesale criteria, and check that the company behind it is real.</p></div>
  <section class="stats" aria-label="Totals">${stat('s1', suppliers.length, 'Suppliers screened', '')}${stat('s2', n('go'), 'Go', 'go')}${stat('s3', n('conditional'), 'Conditional', 'conditional')}${stat('s4', n('nogo'), 'No-Go', 'nogo')}${stat('s5', avg, 'Average credibility /10', 'cred')}</section></section>
  <div class="desk"><section class="options" aria-label="Main options">${opt('screen', 'scan-search', 'Screen supplier', 'Score a whole portfolio')}${opt('brands', 'tags', 'Add portfolio brands', 'Import your wanted list')}${opt('validate', 'shield-check', 'Validate supplier', 'Check it is legitimate')}</section>
  <div class="desk-body">${panels[tab]()}</div></div>
  ${!waiting.running().length && html`<section class="playstrip"><strong>Fancy a quick round?</strong><span class="mute">Play any time.</span><span class="row"><button class="btn sm" type="button" data-act="play" data-g="ttt">Tic-Tac-Toe</button><button class="btn sm" type="button" data-act="play" data-g="dino">Dino Runner</button></span></section>`}`;
}


// ---------- render
async function render() {
  if (!meta) return showLogin(); // no session yet: show the sign-in form, not the pages
  const my = ++seq, [page, id, tab] = route(); let out;
  try {
    if (panels[page]) out = home(page); else if (page === 'history') out = history.historyView(); else if (page === 'validations') out = validation.validationsView(); else if (page === 'scoring') out = scoring.scoringView();
    else if (page === 'supplier') out = screening.supplierView(await api('/suppliers/' + id), tab); else if (page === 'validation') out = validation.validationView(await api('/validations/' + id));
    else if (page === 'waiting') { const j = jobs.find(x => x.id === id) || await api('/jobs/' + id); if (j.status !== 'running') { go(j.status === 'done' ? waiting.reportHash(j) : '#/screen'); return; } out = waiting.waitingView(j); } else { go('#/screen'); return; }
  } catch (e) { out = html`<div class="card empty"><h2>This page could not be opened</h2><p>${e.message}</p><a class="btn" href="#/history">Go to history</a></div>`; }
  if (my !== seq) return; waiting.endGame();
  // Entrance motion plays when you arrive at a page, not each time you switch a tab inside it
  const key = page + (id || ''); document.body.classList.toggle('arrive', key !== shown && !(panels[page] && panels[shown])); shown = key; document.body.dataset.page = panels[page] ? 'home' : page; main.innerHTML = out;
  $('#nav').innerHTML = html`${[['screen', 'Home', ['screen', 'brands', 'validate', 'waiting']], ['history', 'History', ['history', 'supplier']], ['validations', 'Validations', ['validations', 'validation']], ['scoring', 'Scoring & credibility', ['scoring']]].map(([h, n, on]) => html`<a class="pill" href="#/${h}" ${on.includes(page) ? 'aria-current=page' : ''}>${n}</a>`)}<button class="pill" type="button" data-act="logout">Sign out</button>`;
  if (page === 'waiting') waiting.mountGame(); waiting.banner();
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
  else if (t.dataset.hist) history.input.hist(t.dataset.hist, t.value); else if (t.dataset.vhist) validation.input.vhist(t.dataset.vhist, t.value);
  else { const f = t.closest('form[data-form=screen],form[data-form=validate]'); if (f) draft[f.dataset.form] = { ...formData(f), useAi: f.useAi?.checked }; }
});
document.addEventListener('change', async e => { const id = e.target.dataset.stage; if (!id) return; try { await api(`/suppliers/${id}/stage`, 'POST', { stage: e.target.value }); await refresh(); if (route()[0] === 'history') render(); toast('Pipeline stage updated'); } catch (x) { toast(x.message); } });
for (const ev of ['dragover', 'dragleave', 'drop']) document.addEventListener(ev, e => { const d = e.target.closest?.('.drop'); if (!d) return; e.preventDefault(); d.classList.toggle('over', ev === 'dragover'); if (ev === 'drop' && e.dataTransfer.files.length) $('#file').files = e.dataTransfer.files; });
const dark = () => (document.documentElement.dataset.theme || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')) === 'dark', themeIcon = () => { $('#theme').innerHTML = icon(dark() ? 'sun' : 'moon'); };
$('#theme').addEventListener('click', () => { const t = dark() ? 'light' : 'dark'; document.documentElement.dataset.theme = t; try { localStorage.setItem('theme', t); } catch { /* storage off */ } themeIcon(); });

try { if (!(await api('/session')).signedIn) throw new Error('Please sign in'); const [m, j] = await Promise.all([api('/meta'), api('/jobs'), refresh()]); setMeta(m); setJobs(j); jobs.filter(j => j.status !== 'running').forEach(j => waiting.markSeen(j.id)); lastPage = route().slice(0, 2).join(''); themeIcon(); await render(); waiting.poll(); }
catch (e) { if (e.message === 'Please sign in') showLogin(); else main.innerHTML = html`<div class="card empty"><h2>The app could not load</h2><p>${e.message}</p></div>`; }
