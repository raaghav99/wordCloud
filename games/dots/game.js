const N = 5, SP = 84, OX = W / 2 - N * SP / 2, OY = 60;
const S = { h: [], v: [], box: [], turn: 0, sc: [0, 0], mode: 'easy', over: false, bt: 0, last: null };
const hI = (r, c) => r * N + c, vI = (r, c) => r * (N + 1) + c;
function startGame(m) { S.mode = m; S.h = Array((N + 1) * N).fill(false); S.v = Array(N * (N + 1)).fill(false); S.box = Array(N * N).fill(-1); S.turn = 0; S.sc = [0, 0]; S.over = false; S.bt = 0.6; S.last = null; }
const sides = (h, v, r, c) => (h[hI(r, c)] ? 1 : 0) + (h[hI(r + 1, c)] ? 1 : 0) + (v[vI(r, c)] ? 1 : 0) + (v[vI(r, c + 1)] ? 1 : 0);
const allEdges = (h, v) => { const e = []; h.forEach((x, i) => { if (!x) e.push(['h', (i / N) | 0, i % N]); }); v.forEach((x, i) => { if (!x) e.push(['v', (i / (N + 1)) | 0, i % (N + 1)]); }); return e; };
const adj = ([t, r, c]) => t === 'h' ? [[r - 1, c], [r, c]] : [[r, c - 1], [r, c]];
function botPick(hard) { const e = allEdges(S.h, S.v); if (!e.length) return null; const gain = ed => adj(ed).filter(([r, c]) => r >= 0 && c >= 0 && r < N && c < N && sides(S.h, S.v, r, c) === 3).length; const take = e.filter(ed => gain(ed) > 0);
  if (take.length && (hard || Math.random() < 0.75)) return take[Math.floor(Math.random() * take.length)]; const safe = e.filter(ed => adj(ed).every(([r, c]) => r < 0 || c < 0 || r >= N || c >= N || sides(S.h, S.v, r, c) < 2)); if (safe.length && (hard || Math.random() < 0.6)) return safe[Math.floor(Math.random() * safe.length)];
  if (hard) { let best = e[0], bs = 1e9; for (const ed of e) { const s = adj(ed).filter(([r, c]) => r >= 0 && c >= 0 && r < N && c < N && sides(S.h, S.v, r, c) === 2).length; if (s < bs) { bs = s; best = ed; } } return best; } return e[Math.floor(Math.random() * e.length)]; }
function draw1(t, r, c) { if (S.over) return false; const arr = t === 'h' ? S.h : S.v, i = t === 'h' ? hI(r, c) : vI(r, c); if (arr[i]) return false; arr[i] = true; S.last = [t, r, c]; let got = 0; for (const [br, bc] of adj([t, r, c])) if (br >= 0 && bc >= 0 && br < N && bc < N && S.box[br * N + bc] < 0 && sides(S.h, S.v, br, bc) === 4) { S.box[br * N + bc] = S.turn; S.sc[S.turn]++; got++; } beep(got ? 700 : 300, 0.06, got ? 'triangle' : 'square', 0.1);
  if (S.sc[0] + S.sc[1] === N * N) { S.over = true; const a = S.sc[0], b = S.sc[1], two = S.mode === '2p'; setTimeout(() => G.end(a === b ? 'Draw!' : two ? (a > b ? 'Player 1 wins!' : 'Player 2 wins!') : (a > b ? 'You win!' : 'Bot wins'), `<p>${a} – ${b} boxes</p><p class="rec">${G.rec(a !== b && (two || a > b))}</p>`), 800); return true; } if (!got) S.turn = 1 - S.turn; S.bt = 0.5; return true; }
const botTurn = () => S.mode !== '2p' && S.turn === 1;
function hit(x, y) { let best = null, bd = 22; for (let r = 0; r <= N; r++) for (let c = 0; c < N; c++) { const d = Math.hypot(x - (OX + c * SP + SP / 2), y - (OY + r * SP)); if (d < bd && !S.h[hI(r, c)]) { bd = d; best = ['h', r, c]; } } for (let r = 0; r < N; r++) for (let c = 0; c <= N; c++) { const d = Math.hypot(x - (OX + c * SP), y - (OY + r * SP + SP / 2)); if (d < bd && !S.v[vI(r, c)]) { bd = d; best = ['v', r, c]; } } return best; }
window.__game_def = {
  start: startGame, get S() { return S; }, draw1, botPick, sides, hit,
  update(dt) { if (S.over) return; if (botTurn()) { S.bt -= dt; if (S.bt <= 0) { const m = botPick(S.mode === 'hard'); if (m) draw1(...m); } } },
  onKey() { },
  onPointer(t, x, y) { if (t !== 'down' || botTurn()) return; const m = hit(x, y); if (m) draw1(...m); },
  draw(g) { g.fillStyle = '#14212e'; g.fillRect(0, 0, W, H); if (!S.h.length) return; const COL = ['#ff6b8a', '#4dd2ff'];
    S.box.forEach((o, i) => { if (o < 0) return; g.fillStyle = COL[o] + '55'; g.fillRect(OX + (i % N) * SP + 4, OY + ((i / N) | 0) * SP + 4, SP - 8, SP - 8); g.fillStyle = COL[o]; g.font = '900 34px system-ui'; g.textAlign = 'center'; g.fillText(o === 0 ? (S.mode === '2p' ? '1' : 'Y') : (S.mode === '2p' ? '2' : 'B'), OX + (i % N) * SP + SP / 2, OY + ((i / N) | 0) * SP + SP / 2 + 12); });
    g.lineCap = 'round'; const ln = (t, r, c, on) => { const x1 = OX + c * SP, y1 = OY + r * SP, x2 = t === 'h' ? x1 + SP : x1, y2 = t === 'h' ? y1 : y1 + SP; g.strokeStyle = on ? '#fff' : '#ffffff1c'; g.lineWidth = on ? 7 : 3; g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke(); };
    for (let r = 0; r <= N; r++) for (let c = 0; c < N; c++) ln('h', r, c, S.h[hI(r, c)]); for (let r = 0; r < N; r++) for (let c = 0; c <= N; c++) ln('v', r, c, S.v[vI(r, c)]);
    if (S.last) { const [t, r, c] = S.last, x1 = OX + c * SP, y1 = OY + r * SP; g.strokeStyle = '#ffd23f'; g.lineWidth = 7; g.beginPath(); g.moveTo(x1, y1); g.lineTo(t === 'h' ? x1 + SP : x1, t === 'h' ? y1 : y1 + SP); g.stroke(); }
    g.fillStyle = '#fff'; for (let r = 0; r <= N; r++) for (let c = 0; c <= N; c++) { g.beginPath(); g.arc(OX + c * SP, OY + r * SP, 7, 0, 7); g.fill(); }
    g.font = '900 30px system-ui'; g.textAlign = 'left'; g.fillStyle = COL[0]; g.fillText((S.mode === '2p' ? 'P1 ' : 'You ') + S.sc[0], 24, 80); g.fillStyle = COL[1]; g.fillText((S.mode === '2p' ? 'P2 ' : 'Bot ') + S.sc[1], 24, 120); g.fillStyle = '#ffd23f'; g.font = '800 20px system-ui'; g.fillText(S.over ? 'Game over' : (S.mode === '2p' ? 'Player ' + (S.turn + 1) + ' to move' : S.turn === 0 ? 'Your move' : 'Bot thinking…'), 24, 170); },
  menu() { },
};
