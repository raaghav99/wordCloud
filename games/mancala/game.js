const S = { p: [], turn: 0, mode: 'easy', over: false, bt: 0, msg: '', anim: null, last: -1 };
const initB = () => { const b = Array(14).fill(4); b[6] = b[13] = 0; return b; };
const own = (i, pl) => pl === 0 ? i >= 0 && i <= 5 : i >= 7 && i <= 12;
const store = pl => pl === 0 ? 6 : 13;
function sow(b, i, pl) { let n = b[i], pos = i; b[i] = 0; const skip = pl === 0 ? 13 : 6; const path = []; while (n > 0) { pos = (pos + 1) % 14; if (pos === skip) continue; b[pos]++; n--; path.push(pos); } let extra = pos === store(pl), cap = 0;
  if (!extra && own(pos, pl) && b[pos] === 1 && b[12 - pos] > 0) { cap = b[12 - pos] + 1; b[store(pl)] += cap; b[pos] = 0; b[12 - pos] = 0; }
  const side = pl === 0 ? [0, 1, 2, 3, 4, 5] : [7, 8, 9, 10, 11, 12], oth = pl === 0 ? [7, 8, 9, 10, 11, 12] : [0, 1, 2, 3, 4, 5]; let ended = false;
  if (side.every(k => !b[k]) || oth.every(k => !b[k])) { for (const k of side) { b[store(pl)] += b[k]; b[k] = 0; } for (const k of oth) { b[store(1 - pl)] += b[k]; b[k] = 0; } ended = true; }
  return { extra: extra && !ended, cap, ended, path }; }
const legal = (b, pl) => (pl === 0 ? [0, 1, 2, 3, 4, 5] : [7, 8, 9, 10, 11, 12]).filter(i => b[i] > 0);
function minimax(b, pl, d, me, a, bt) { const ms = legal(b, pl); if (d === 0 || !ms.length) return b[store(me)] - b[store(1 - me)]; if (pl === me) { let best = -1e9; for (const i of ms) { const b2 = b.slice(), r = sow(b2, i, pl); best = Math.max(best, r.ended ? b2[store(me)] - b2[store(1 - me)] : minimax(b2, r.extra ? pl : 1 - pl, d - 1, me, a, bt)); a = Math.max(a, best); if (a >= bt) break; } return best; } let best = 1e9; for (const i of ms) { const b2 = b.slice(), r = sow(b2, i, pl); best = Math.min(best, r.ended ? b2[store(me)] - b2[store(1 - me)] : minimax(b2, r.extra ? pl : 1 - pl, d - 1, me, a, bt)); bt = Math.min(bt, best); if (a >= bt) break; } return best; }
function botPick(b, pl, hard) { const ms = legal(b, pl); if (!ms.length) return -1; if (!hard) { let best = ms[0], bs = -1; for (const i of ms) { const b2 = b.slice(), r = sow(b2, i, pl), s = (r.extra ? 5 : 0) + r.cap + Math.random() * 3; if (s > bs) { bs = s; best = i; } } return best; } let best = ms[0], bs = -1e9; for (const i of ms) { const b2 = b.slice(), r = sow(b2, i, pl), s = (r.ended ? b2[store(pl)] - b2[store(1 - pl)] : minimax(b2, r.extra ? pl : 1 - pl, 7, pl, -1e9, 1e9)) + Math.random() * 0.01; if (s > bs) { bs = s; best = i; } } return best; }
function startGame(m) { S.mode = m; S.p = initB(); S.turn = 0; S.over = false; S.bt = 0.7; S.msg = ''; S.last = -1; }
function play(i) { if (S.over || !own(i, S.turn) || !S.p[i]) return false; const r = sow(S.p, i, S.turn); S.last = i; beep(300 + r.path.length * 25, 0.1, 'triangle', 0.12); S.msg = r.cap ? 'Capture! +' + r.cap : r.extra ? 'Extra turn!' : '';
  if (r.ended) { S.over = true; const a = S.p[6], c = S.p[13], two = S.mode === '2p'; setTimeout(() => G.end(a === c ? 'Draw!' : two ? (a > c ? 'Player 1 wins!' : 'Player 2 wins!') : (a > c ? 'You win!' : 'Bot wins'), `<p>${a} – ${c}</p><p class="rec">${G.rec(a !== c && (two || a > c))}</p>`), 800); return true; }
  if (!r.extra) S.turn = 1 - S.turn; S.bt = 0.8; return true; }
const botTurn = () => S.mode !== '2p' && S.turn === 1;
const pitPos = i => i <= 5 ? [W / 2 - 250 + i * 100, 350] : i >= 7 && i <= 12 ? [W / 2 + 250 - (i - 7) * 100, 190] : i === 6 ? [W / 2 + 330, 270] : [W / 2 - 330, 270];
window.__game_def = {
  start: startGame, get S() { return S; }, sow, legal, botPick, play,
  update(dt) { if (S.over) return; if (botTurn()) { S.bt -= dt; if (S.bt <= 0) { const m = botPick(S.p, 1, S.mode === 'hard'); if (m >= 0) play(m); } } },
  onKey() { },
  onPointer(t, x, y) { if (t !== 'down' || botTurn()) return; for (let i = 0; i < 14; i++) { if (i === 6 || i === 13) continue; const [px, py] = pitPos(i); if (Math.hypot(x - px, y - py) < 46) play(i); } },
  draw(g) { g.fillStyle = '#3a2412'; g.fillRect(0, 0, W, H); if (!S.p.length) return; g.fillStyle = '#6b4222'; g.beginPath(); g.roundRect(W / 2 - 400, 120, 800, 300, 40); g.fill();
    for (let i = 0; i < 14; i++) { const [x, y] = pitPos(i), st = i === 6 || i === 13; g.fillStyle = '#2a170a'; g.beginPath(); if (st) g.ellipse(x, y, 44, 110, 0, 0, 7); else g.arc(x, y, 44, 0, 7); g.fill(); if (i === S.last) { g.strokeStyle = '#ffd23f'; g.lineWidth = 3; g.stroke(); }
      if (!S.over && !st && own(i, S.turn) && S.p[i] && !botTurn()) { g.strokeStyle = '#6dff8a'; g.lineWidth = 3; g.beginPath(); g.arc(x, y, 48, 0, 7); g.stroke(); }
      const n = S.p[i]; for (let k = 0; k < n; k++) { const a = k * 2.4, r = 6 + Math.sqrt(k) * 7, sx = x + Math.cos(a) * r * (st ? 1.2 : 1), sy = y + Math.sin(a) * r * (st ? 3 : 1); g.fillStyle = `hsl(${(k * 47 + i * 20) % 360},65%,60%)`; g.beginPath(); g.arc(sx, sy, 7, 0, 7); g.fill(); }
      g.fillStyle = '#fff'; g.font = '800 20px system-ui'; g.textAlign = 'center'; g.fillText(n, x, st ? y + 150 : (i <= 5 ? y + 70 : y - 56)); }
    g.fillStyle = '#ffd23f'; g.font = '800 24px system-ui'; g.fillText(S.over ? 'Game over' : (S.mode === '2p' ? (S.turn === 0 ? 'Player 1 (bottom)' : 'Player 2 (top)') : (S.turn === 0 ? 'Your move' : 'Bot thinking…')) + (S.msg ? '  ·  ' + S.msg : ''), W / 2, 70); },
  menu() { },
};
