// Two small games. Each mount returns a stop() that removes every listener and timer.
const LINES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
export const winner = b => { for (const l of LINES) if (b[l[0]] && l.every(i => b[i] === b[l[0]])) return { who: b[l[0]], line: l }; return b.every(Boolean) ? { who: 'draw', line: [] } : null; };
export function bestMove(b, me = 'O', turn = me) {
  const you = me === 'O' ? 'X' : 'O', w = winner(b); if (w) return { s: w.who === me ? 10 : w.who === 'draw' ? 0 : -10 };
  let best = null; b.forEach((c, i) => { if (c) return; const n = [...b]; n[i] = turn; const s = bestMove(n, me, turn === me ? you : me).s * 0.9; if (!best || (turn === me ? s > best.s : s < best.s)) best = { s, i }; }); return best;
}
const mem = { get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage off */ } } };

export function ticTacToe(el) {
  let b = Array(9).fill(null), lock = false, t = null; const tally = mem.get('ttt', { you: 0, me: 0, draw: 0 });
  el.innerHTML = `<p style="text-align:center;margin-bottom:12px" role="status" class="msg"></p><div class="ttt">${b.map((_, i) => `<button type="button" data-i="${i}" aria-label="Square ${i + 1}, empty"></button>`).join('')}</div><p class="tally" style="margin:16px 0 12px"></p><p style="text-align:center"><button type="button" class="btn sm again">New round</button></p>`;
  const cells = [...el.querySelectorAll('.ttt button')], msg = el.querySelector('.msg');
  const draw = () => {
    const w = winner(b);
    cells.forEach((c, i) => { c.textContent = b[i] || ''; c.className = `${b[i] === 'O' ? 'o' : ''} ${w?.line.includes(i) ? 'win' : ''}`; c.setAttribute('aria-label', `Square ${i + 1}, ${b[i] ? b[i] === 'X' ? 'yours' : 'assistant' : 'empty'}`); });
    el.querySelector('.tally').innerHTML = `<span>You ${tally.you}</span><span>Draws ${tally.draw}</span><span>Assistant ${tally.me}</span>`;
    msg.textContent = w ? w.who === 'X' ? 'You win this one!' : w.who === 'O' ? 'The assistant takes it.' : 'A draw.' : lock ? 'Assistant is thinking…' : 'Your move. You play X.'; return w;
  };
  const end = w => { tally[w.who === 'X' ? 'you' : w.who === 'O' ? 'me' : 'draw']++; mem.set('ttt', tally); lock = true; draw(); };
  const play = i => {
    if (lock || b[i]) return; b[i] = 'X'; let w = winner(b); if (w) return end(w); lock = true; draw();
    // One move in four is random, so the assistant can be beaten
    t = setTimeout(() => { const free = b.map((c, i) => c ? -1 : i).filter(i => i >= 0); b[Math.random() < 0.25 ? free[Math.floor(Math.random() * free.length)] : bestMove(b).i] = 'O'; lock = false; w = winner(b); w ? end(w) : draw(); }, 380);
  };
  const click = e => { const c = e.target.closest('[data-i]'); if (c) play(+c.dataset.i); else if (e.target.closest('.again')) { clearTimeout(t); b = Array(9).fill(null); lock = false; draw(); } };
  el.addEventListener('click', click); draw(); return () => { clearTimeout(t); el.removeEventListener('click', click); };
}

export function dinoRunner(el) {
  el.innerHTML = '<canvas id="dino" width="720" height="260" tabindex="0" role="img" aria-label="Dino Runner game. Press space or tap to jump."></canvas><p class="small mute" style="text-align:center;margin-top:10px">Space, up arrow or tap to jump</p>';
  const cv = el.firstChild, x = cv.getContext('2d'), G = 214; let raf = 0, last = 0, st, best = mem.get('dino', 0);
  const reset = s => { st = { on: s, over: false, y: 0, v: 0, d: 0, sp: 330, ob: [], gap: 0.9 }; };
  const jump = () => { if (!st.on) reset(true); else if (st.y === 0) st.v = 690; };
  let ink = '#777';
  const frame = t => {
    raf = requestAnimationFrame(frame); const dt = Math.min(0.034, (t - last) / 1000 || 0); last = t;
    if (st.on) {
      st.d += dt * st.sp; st.sp += dt * 7; st.y = Math.max(0, st.y + st.v * dt); st.v = st.y > 0 ? st.v - 1900 * dt : 0;
      st.gap -= dt; if (st.gap < 0) { const h = 26 + Math.random() * 26; st.ob.push({ x: 740, w: 18 + Math.random() * 20, h, c: ['#1b6fb0', '#0b7a55', '#c4321f', '#d99a10'][Math.floor(Math.random() * 4)] }); st.gap = 0.85 + Math.random() * 0.9; }
      for (const o of st.ob) o.x -= st.sp * dt; st.ob = st.ob.filter(o => o.x > -50);
      if (st.ob.some(o => o.x < 92 && o.x + o.w > 62 && st.y < o.h - 5)) { st.on = false; st.over = true; const s = Math.floor(st.d / 12); if (s > best) { best = s; mem.set('dino', s); } }
    }
    ink = getComputedStyle(cv).color; x.clearRect(0, 0, 720, 260); x.fillStyle = ink; x.globalAlpha = .35; x.fillRect(0, G, 720, 2); for (let i = 0; i < 9; i++) x.fillRect(((i * 97 - st.d) % 873 + 873) % 873 - 40, G + 10 + (i % 3) * 8, 24, 2); x.globalAlpha = 1;
    const y = G - st.y, run = st.on && st.y === 0 && Math.floor(st.d / 28) % 2; x.fillStyle = '#f26a1b';
    x.fillRect(58, y - 34, 26, 22); x.fillRect(72, y - 50, 26, 19); x.fillRect(46, y - 30, 14, 9); x.fillRect(60, y - 12, 7, run ? 8 : 12); x.fillRect(74, y - 12, 7, run ? 12 : 8); x.fillStyle = '#fff'; x.fillRect(86, y - 46, 5, 5);
    for (const o of st.ob) { x.fillStyle = o.c; x.fillRect(o.x, G - o.h, o.w, o.h); x.fillStyle = '#0003'; for (let i = 4; i < o.w - 2; i += 6) x.fillRect(o.x + i, G - o.h + 3, 2, o.h - 6); } // crates to jump
    x.fillStyle = ink; x.font = '600 18px Archivo, sans-serif'; x.textAlign = 'right'; x.fillText(`${Math.floor(st.d / 12)}   best ${best}`, 700, 32);
    if (!st.on) { x.textAlign = 'center'; x.font = '700 24px Archivo, sans-serif'; x.fillText(st.over ? 'Ouch. Tap to run again' : 'Tap or press space to run', 360, 110); }
  };
  const key = e => { if (!['Space', 'ArrowUp'].includes(e.code) || /^(INPUT|TEXTAREA|SELECT|BUTTON|A|SUMMARY)$/.test(e.target.tagName)) return; e.preventDefault(); jump(); }, tap = e => { e.preventDefault(); cv.focus({ preventScroll: true }); jump(); };
  document.addEventListener('keydown', key); cv.addEventListener('pointerdown', tap); reset(false); raf = requestAnimationFrame(frame);
  return () => { cancelAnimationFrame(raf); document.removeEventListener('keydown', key); };
}

export function confetti() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const c = document.getElementById('confetti'), x = c.getContext('2d'); c.width = innerWidth; c.height = innerHeight; c.style.display = 'block';
  const C = ['#1b6fb0', '#0b7a55', '#c4321f', '#f4b223', '#f26a1b'], P = Array.from({ length: 150 }, () => ({ x: innerWidth / 2 + (Math.random() - .5) * 260, y: innerHeight * .28, vx: (Math.random() - .5) * 900, vy: -Math.random() * 720 - 60, r: Math.random() * 6, s: 5 + Math.random() * 7, c: C[Math.floor(Math.random() * 5)] }));
  const t0 = performance.now(); let l = t0; const f = t => { const d = Math.min(.034, (t - l) / 1000); l = t; x.clearRect(0, 0, c.width, c.height); for (const p of P) { p.vy += 1050 * d; p.vx *= .985; p.x += p.vx * d; p.y += p.vy * d; p.r += d * 7; x.save(); x.translate(p.x, p.y); x.rotate(p.r); x.fillStyle = p.c; x.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2); x.restore(); } if (t - t0 < 2800) requestAnimationFrame(f); else c.style.display = 'none'; }; requestAnimationFrame(f);
}
