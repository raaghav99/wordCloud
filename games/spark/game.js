const COL = ['#ff4d6d', '#4dd2ff', '#ffd23f', '#6dff8a'], FR = [262, 330, 392, 523];
const PAD = [[W / 2 - 185, H / 2 - 185], [W / 2 + 5, H / 2 - 185], [W / 2 - 185, H / 2 + 5], [W / 2 + 5, H / 2 + 5]], PS = 180;
const S = { seq: [], ph: 'show', i: 0, t: 0, lit: -1, litT: 0, mode: 'classic', player: 0, score: 0, over: false, msg: '', wrong: 0, fail: 0 };
function startGame(m) { S.mode = m; S.seq = []; S.score = 0; S.over = false; S.player = 0; S.fail = 0; nextRound(); }
function nextRound() { S.seq.push(Math.floor(G.rnd() * 4)); S.ph = 'show'; S.i = 0; S.t = 0.7; S.lit = -1; S.msg = S.mode === '2p' ? 'Watch…' : 'Watch…'; }
function flash(p, d) { S.lit = p; S.litT = d; beep(FR[p], d * 0.9, 'sine', 0.18); }
function press(p) {
  if (S.over || S.ph !== 'in') return; flash(p, 0.25); S.t = 0;
  if (p !== S.seq[S.i]) { fail(); return; }
  S.i++; if (S.i >= S.seq.length) { S.score = S.seq.length; if (S.mode === '2p') S.player = 1 - S.player; S.ph = 'show'; S.i = 0; S.t = 0.9; S.seq.push(Math.floor(G.rnd() * 4)); S.msg = 'Nice!'; }
}
function fail() { S.ph = 'fail'; S.over = true; beep(110, 0.5, 'sawtooth', 0.2, -40); S.fail = 1; const sc = S.seq.length - 1;
  setTimeout(() => { if (S.mode === '2p') G.end('Player ' + (2 - S.player) + ' wins!', `<p>Player ${S.player + 1} slipped at length ${S.seq.length}</p><p class="rec">${G.rec(true)}</p>`); else { const b = G.best(S.mode, sc); G.end('Sequence broken', `<p>Longest: <b>${sc}</b></p><p class="rec">${b.isNew ? 'New best!' : 'Best: ' + b.best}</p>`); } }, 900); }
window.__game_def = {
  start: startGame, get S() { return S; }, press,
  update(dt) { if (S.litT > 0) { S.litT -= dt; if (S.litT <= 0) S.lit = -1; } if (S.over) return; const sp = S.mode === 'fast' ? 0.55 : 1;
    if (S.ph === 'show') { S.t -= dt; if (S.t <= 0) { if (S.i < S.seq.length) { flash(S.seq[S.i], 0.45 * sp); S.i++; S.t = 0.7 * sp; } else { S.ph = 'in'; S.i = 0; S.t = 0; S.msg = S.mode === '2p' ? `Player ${S.player + 1}: repeat it!` : 'Your turn!'; } } }
    else if (S.ph === 'in') { S.t += dt; if (S.t > 8) fail(); } },
  onKey(c) { const m = { Digit1: 0, Digit2: 1, Digit3: 2, Digit4: 3, KeyQ: 0, KeyW: 1, KeyA: 2, KeyS: 3 }[c]; if (m !== undefined) press(m); },
  onPointer(t, x, y) { if (t !== 'down') return; for (let p = 0; p < 4; p++) if (x >= PAD[p][0] && x <= PAD[p][0] + PS && y >= PAD[p][1] && y <= PAD[p][1] + PS) press(p); },
  draw(g) { g.fillStyle = '#0d1020'; g.fillRect(0, 0, W, H);
    for (let p = 0; p < 4; p++) { const on = S.lit === p; g.fillStyle = on ? COL[p] : COL[p] + '44'; g.beginPath(); g.roundRect(PAD[p][0], PAD[p][1], PS, PS, 28); g.fill(); if (on) { g.shadowColor = COL[p]; g.shadowBlur = 40; g.fill(); g.shadowBlur = 0; } g.fillStyle = '#fff6'; g.font = '800 26px system-ui'; g.textAlign = 'center'; g.fillText(p + 1, PAD[p][0] + PS / 2, PAD[p][1] + PS / 2 + 9); }
    g.fillStyle = '#fff'; g.font = '900 30px system-ui'; g.textAlign = 'center'; g.fillText(S.msg, W / 2, 36); g.font = '800 22px system-ui'; g.textAlign = 'left'; g.fillStyle = '#ffd23f'; g.fillText('Length ' + S.seq.length, 24, 70); },
  menu() { const b = G.getBest('classic'); document.getElementById('bestline').textContent = b ? 'Best classic: ' + b : ''; },
};
