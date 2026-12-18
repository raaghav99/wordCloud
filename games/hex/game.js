const N = 9, R = 24, HW = R * Math.sqrt(3), HH = R * 1.5;
const S = { b: [], turn: 1, mode: 'easy', over: false, bt: 0, last: -1, path: [] };
const ox = 250, oy = 70;
const ctr = i => { const r = (i / N) | 0, c = i % N; return [ox + c * HW + r * HW / 2 + HW / 2, oy + r * HH + R]; };
const NB = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, -1], [-1, 1]];
function neigh(i) { const r = (i / N) | 0, c = i % N, o = []; for (const [dc, dr] of NB) { const a = c + dc, b = r + dr; if (a >= 0 && b >= 0 && a < N && b < N) o.push(b * N + a); } return o; }
function winPath(b, p) { const start = [], goal = i => p === 1 ? ((i / N) | 0) === N - 1 : i % N === N - 1; for (let k = 0; k < N; k++) { const i = p === 1 ? k : k * N; if (b[i] === p) start.push(i); } const prev = new Map(); const q = [...start]; start.forEach(s => prev.set(s, -1)); while (q.length) { const i = q.shift(); if (goal(i)) { const path = []; for (let c = i; c !== -1; c = prev.get(c)) path.push(c); return path; } for (const j of neigh(i)) if (b[j] === p && !prev.has(j)) { prev.set(j, i); q.push(j); } } return null; }
function dist(b, p) { const INF = 1e9, d = Array(N * N).fill(INF), q = []; const goal = i => p === 1 ? ((i / N) | 0) === N - 1 : i % N === N - 1; for (let k = 0; k < N; k++) { const i = p === 1 ? k : k * N; if (b[i] === -p) continue; d[i] = b[i] === p ? 0 : 1; q.push(i); }
  let best = INF; const pq = q.slice().sort((a, c) => d[a] - d[c]); while (pq.length) { pq.sort((a, c) => d[a] - d[c]); const i = pq.shift(); if (goal(i)) { best = Math.min(best, d[i]); break; } for (const j of neigh(i)) { if (b[j] === -p) continue; const nd = d[i] + (b[j] === p ? 0 : 1); if (nd < d[j]) { d[j] = nd; pq.push(j); } } } return best; }
function botPick(b, p, hard) { let best = -1, bs = -1e9; for (let i = 0; i < N * N; i++) { if (b[i]) continue; b[i] = p; const s = dist(b, -p) - dist(b, p) + (hard ? 0 : (Math.random() - 0.5) * 3) + (Math.random() * 0.2) - Math.abs(i % N - 4) * 0.02 - Math.abs(((i / N) | 0) - 4) * 0.02; b[i] = 0; if (s > bs) { bs = s; best = i; } } return best; }
function startGame(m) { S.mode = m; S.b = Array(N * N).fill(0); S.turn = 1; S.over = false; S.bt = 0.6; S.last = -1; S.path = []; }
function place(i) { if (S.over || S.b[i]) return false; S.b[i] = S.turn; S.last = i; beep(S.turn === 1 ? 300 : 400, 0.05, 'square', 0.1); const w = winPath(S.b, S.turn); if (w) { S.over = true; S.path = w; const two = S.mode === '2p', pw = S.turn; setTimeout(() => G.end(two ? (pw === 1 ? 'Red wins!' : 'Blue wins!') : (pw === 1 ? 'You win!' : 'Bot wins'), `<p>Connected in ${S.b.filter(v => v === pw).length} stones</p><p class="rec">${G.rec(two || pw === 1)}</p>`), 900); return true; } S.turn = -S.turn; S.bt = 0.5; return true; }
const botTurn = () => S.mode !== '2p' && S.turn === -1;
const hexPath = (g, x, y, r) => { g.beginPath(); for (let k = 0; k < 6; k++) { const a = Math.PI / 6 + k * Math.PI / 3 + Math.PI / 6; g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); } g.closePath(); };
window.__game_def = {
  start: startGame, get S() { return S; }, place, botPick, winPath, dist,
  update(dt) { if (S.over) return; if (botTurn()) { S.bt -= dt; if (S.bt <= 0) { const m = botPick(S.b, -1, S.mode === 'hard'); if (m >= 0) place(m); } } },
  onKey() { },
  onPointer(t, x, y) { if (t !== 'down' || botTurn()) return; let best = -1, bd = HW * 0.55; for (let i = 0; i < N * N; i++) { const [cx, cy] = ctr(i), d = Math.hypot(x - cx, y - cy); if (d < bd) { bd = d; best = i; } } if (best >= 0) place(best); },
  draw(g) { g.fillStyle = '#142030'; g.fillRect(0, 0, W, H); if (!S.b.length) return;
    g.lineWidth = 8; g.lineCap = 'round'; g.strokeStyle = '#e63946'; g.beginPath(); const tl = ctr(0), tr = ctr(N - 1), bl = ctr(N * (N - 1)), br = ctr(N * N - 1); g.moveTo(tl[0] - HW / 2, tl[1] - R); g.lineTo(tr[0] + HW / 2, tr[1] - R); g.moveTo(bl[0] - HW / 2, bl[1] + R); g.lineTo(br[0] + HW / 2, br[1] + R); g.stroke(); g.strokeStyle = '#4dd2ff'; g.beginPath(); g.moveTo(tl[0] - HW / 2 - 6, tl[1] - R / 2); g.lineTo(bl[0] - HW / 2 - 6, bl[1] + R / 2); g.moveTo(tr[0] + HW / 2 + 6, tr[1] - R / 2); g.lineTo(br[0] + HW / 2 + 6, br[1] + R / 2); g.stroke();
    for (let i = 0; i < N * N; i++) { const [x, y] = ctr(i), v = S.b[i]; hexPath(g, x, y, R - 1.5); g.fillStyle = v === 1 ? '#e63946' : v === -1 ? '#4dd2ff' : '#243b55'; g.fill(); g.strokeStyle = '#0b1522'; g.lineWidth = 2; g.stroke(); if (i === S.last) { g.fillStyle = '#fff'; g.beginPath(); g.arc(x, y, 4, 0, 7); g.fill(); } if (S.path.includes(i)) { g.strokeStyle = '#ffd23f'; g.lineWidth = 4; hexPath(g, x, y, R - 4); g.stroke(); } }
    g.fillStyle = '#ffd23f'; g.font = '800 20px system-ui'; g.textAlign = 'left'; g.fillText(S.over ? 'Game over' : (S.mode === '2p' ? (S.turn === 1 ? 'Red to move (top ↔ bottom)' : 'Blue to move (left ↔ right)') : (S.turn === 1 ? 'Your move: connect top to bottom' : 'Bot thinking…')), 24, 44); },
  menu() { },
};
