import { html, meta, $, main, dlg, api, toast, date, TONE, jobs, refresh, route, go, ui, draft, ask, setJobs } from '../core.js';
import { now, radar, scenery } from '../scene.js';
import { ticTacToe, dinoRunner, confetti } from '../games.js';

let tick = null, stopGame = null, game = 'ttt', finished = null, pending = null;
const seenJobs = new Set((() => { try { return JSON.parse(sessionStorage.getItem('seen')) || []; } catch { return []; } })());
const markSeen = id => { seenJobs.add(id); try { sessionStorage.setItem('seen', JSON.stringify([...seenJobs])); } catch { /* storage off */ } };
const running = () => jobs.filter(j => j.status === 'running');
export { running, markSeen };
export const endGame = () => { stopGame?.(); stopGame = null; };
// ---------- waiting room and jobs
const clock = ms => { const s = Math.max(0, Math.floor(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
const stageList = j => j.stages.map((s, i) => html`<li class="${i < j.stage ? 'done' : i === j.stage ? 'now' : ''}">${s}</li>`);
const at = j => Math.min(1, j.stage / Math.max(1, j.stages.length - 1)).toFixed(3); // fills the ring around the radar
export const waitingView = j => html`<section class="scan" data-scene="${j.type === 'scan' ? 'sea' : 'aurora'}" style="${now()}">${scenery(j.type === 'scan' ? 'sea' : 'aurora')}<div class="halo" id="bay" style="--at:${at(j)}">${radar({ kind: j.type === 'scan' ? 'sea' : 'aurora', name: j.name })}</div><div><h1>${j.type === 'scan' ? 'Screening' : 'Validating'} ${j.name}</h1><div class="timer" id="timer" role="timer">${clock(Date.now() - j.startedAt)}</div><p id="detail">${j.detail}</p></div></section><div class="wait"><section class="card stack"><h2>Progress</h2><ol class="stages" id="stages">${stageList(j)}</ol><p class="small">You can leave this page. The run carries on and the verdict will appear on any tab.</p><button class="btn sm danger" type="button" data-act="cancel" data-id="${j.id}">Cancel run</button></section><section class="card stack" id="games"><h2>Play while you wait</h2>${gameTabs()}<div id="game"></div></section></div>`;
const gameTabs = () => html`<div class="pills" role="group" aria-label="Choose a game">${[['ttt', 'Tic-Tac-Toe'], ['dino', 'Dino Runner']].map(([k, n]) => html`<button class="pill" type="button" data-act="game" data-g="${k}" aria-pressed="${game === k}">${n}</button>`)}</div>`;
export function mountGame(root = document) { stopGame?.(); const el = $('#game', root); if (!el) { stopGame = null; return; } el.replaceWith(Object.assign(document.createElement('div'), { id: 'game' })); stopGame = (game === 'ttt' ? ticTacToe : dinoRunner)($('#game', root)); }
function closeGames() { stopGame?.(); stopGame = null; if (dlg.open && dlg.dataset.kind === 'game') dlg.close(); }
export const reportHash = j => j.type === 'scan' ? `#/supplier/${j.result.id}` : `#/validation/${j.result.id}`;
export function banner() {
  const [page] = route(), r = running();
  $('#banner').innerHTML = finished ? finished.status === 'done' ? html`<div class="jobbar done ${finished.result.verdict === 'nogo' ? 'nogo' : finished.result.verdict !== 'go' ? 'warnv' : ''}"><strong>${finished.type === 'scan' ? 'Scan' : 'Validation'} complete — game over, verdict in!</strong><span>${finished.name}: ${finished.result.incomplete ? 'brand list needed' : finished.result.verdictName}</span><a class="btn sm" href="${reportHash(finished)}" data-act="dismiss">Open report</a><button class="btn sm" style="margin:0" type="button" data-act="dismiss">Dismiss</button></div>` : html`<div class="jobbar done nogo"><strong>The run for ${finished.name} stopped</strong><span>${finished.error}</span><button class="btn sm" type="button" data-act="dismiss">Dismiss</button></div>`
    : r.length && page !== 'waiting' ? r.map(j => html`<div class="jobbar"><i class="pulse"></i><strong>${j.type === 'scan' ? 'Screening' : 'Validating'} ${j.name}</strong><span>${j.stages[j.stage] || 'Finishing'}</span><a class="btn sm" href="#/waiting/${j.id}">Play while you wait</a></div>`).join('') : '';
}
export async function poll() {
  clearTimeout(tick); if (document.hidden && !running().length) { tick = setTimeout(poll, meta.poll.idle); return; } // nothing to watch in a background tab
  try { setJobs(await api('/jobs')); } catch { tick = setTimeout(poll, 4000); return; }
  for (const j of jobs) if (['done', 'error'].includes(j.status) && !seenJobs.has(j.id)) {
    markSeen(j.id); const [page, id] = route(), here = page === 'waiting' && id === j.id; closeGames(); finished = j; await refresh();
    if (j.status === 'done') { confetti(); if (here) { history.replaceState(null, '', reportHash(j)); await ui.render(); } else if (['history', 'validations'].includes(page)) ui.render(); else if (['supplier', 'validation'].includes(page) && id === j.result.id) ui.render(); }
    else if (here) { history.replaceState(null, '', j.type === 'scan' ? '#/screen' : '#/validate'); await ui.render(); }
  }
  const [page, id] = route(); if (page === 'waiting') { const j = jobs.find(x => x.id === id); if (j?.status === 'running' && $('#stages')) { $('#stages').innerHTML = html`${stageList(j)}`; $('#detail').textContent = j.detail; $('#bay')?.style.setProperty('--at', at(j)); } }
  banner(); tick = setTimeout(poll, running().length ? meta.poll.busy : meta.poll.idle);
}
setInterval(() => { const [p, id] = route(), j = p === 'waiting' && jobs.find(x => x.id === id); if (j?.status === 'running' && $('#timer')) $('#timer').textContent = clock(Date.now() - j.startedAt); }, 500);

export const startJob = async (kind, body) => { const r = await api(kind === 'screen' ? '/scan' : '/validate', 'POST', body); if (r.duplicate) return dupDialog(kind, r.duplicate, body); await launch(r.job); draft[kind] = {}; };
export async function launch(id) { finished = null; setJobs(await api('/jobs')); go('#/waiting/' + id); poll(); }
function dupDialog(kind, d, body) { pending = { kind, body }; ask('dup', html`<div class="stack"><h2>${d.name} is already ${kind === 'screen' ? 'screened' : 'validated'}</h2><p><span class="verdict ${TONE[d.verdict]}">${d.verdictName}</span></p><p>${kind === 'screen' ? `Credibility ${d.credibility.score}/10, screened ${date(d.scannedAt)}.` : `Last run ${date(d.ranAt)}.`} Running again replaces this result. ${kind === 'screen' ? 'Your overrides, pasted brands and pipeline stage are kept.' : 'Your overrides are kept.'}</p><div class="row"><a class="btn main" href="#/${kind === 'screen' ? 'supplier' : 'validation'}/${d.id}" data-act="close">Open saved result</a><button class="btn" type="button" data-act="force">Run again</button></div></div>`); }
dlg.addEventListener('close', () => { if (dlg.dataset.kind === 'game') { stopGame?.(); stopGame = null; } dlg.innerHTML = ''; if (route()[0] === 'waiting' && !stopGame) mountGame(); });
dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); });
export const actions = {
  dismiss: () => { finished = null; banner(); },
  force: async () => { dlg.close(); const { kind, body } = pending; await startJob(kind, { ...body, force: true }); },
  cancel: async d => { const j = jobs.find(x => x.id === d.id); await api('/jobs/' + d.id, 'DELETE'); setJobs(await api('/jobs')); go(j?.type === 'validate' ? '#/validate' : '#/screen'); toast('Run cancelled'); },
  game: d => { game = d.g; const root = dlg.open ? dlg : main; root.querySelectorAll('[data-act=game]').forEach(b => b.setAttribute('aria-pressed', b.dataset.g === game)); mountGame(root); $('#dino', root)?.focus({ preventScroll: true }); },
  play: d => { game = d.g; ask('game', html`<div class="stack"><div class="row between">${gameTabs()}<button class="btn sm" type="button" data-act="close">Close</button></div><div id="game"></div></div>`); mountGame(dlg); ($('#dino', dlg) || $('[data-g=ttt]', dlg)).focus(); },
};
