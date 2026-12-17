const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]], CS = 60, OX = W / 2 - 240, OY = 50;
const WT = [[100, -20, 10, 5, 5, 10, -20, 100], [-20, -50, -2, -2, -2, -2, -50, -20], [10, -2, 1, 1, 1, 1, -2, 10], [5, -2, 1, 0, 0, 1, -2, 5], [5, -2, 1, 0, 0, 1, -2, 5], [10, -2, 1, 1, 1, 1, -2, 10], [-20, -50, -2, -2, -2, -2, -50, -20], [100, -20, 10, 5, 5, 10, -20, 100]];
const S = { b: [], turn: 1, mode: 'easy', over: false, t: 0, bt: 0, msg: '', last: -1, anim: [] };
function newBoard() { const b = Array(64).fill(0); b[27] = b[36] = -1; b[28] = b[35] = 1; return b; }
function flips(b, i, p) { if (b[i]) return []; const x = i % 8, y = (i / 8) | 0, out = []; for (const [dx, dy] of DIRS) { const l = []; let a = x + dx, c = y + dy; while (a >= 0 && c >= 0 && a < 8 && c < 8 && b[c * 8 + a] === -p) { l.push(c * 8 + a); a += dx; c += dy; } if (l.length && a >= 0 && c >= 0 && a < 8 && c < 8 && b[c * 8 + a] === p) out.push(...l); } return out; }
const moves = (b, p) => { const m = []; for (let i = 0; i < 64; i++) if (flips(b, i, p).length) m.push(i); return m; };
function play(b, i, p) { const f = flips(b, i, p); f.forEach(j => { b[j] = p; }); b[i] = p; return f; }
function botMove(b, p, hard) { const m = moves(b, p); if (!m.length) return -1; if (!hard) { let best = m[0], bs = -1e9; for (const i of m) { const s = flips(b, i, p).length * 2 + WT[(i / 8) | 0][i % 8] * 0.3 + Math.random() * 6; if (s > bs) { bs = s; best = i; } } return best; }
  const ev = (bb) => { let s = 0; for (let i = 0; i < 64; i++) s += bb[i] * p * WT[(i / 8) | 0][i % 8]; s += (moves(bb, p).length - moves(bb, -p).length) * 6; return s; }; let best = m[0], bs = -1e9;
  for (const i of m) { const b2 = b.slice(); play(b2, i, p); const r = moves(b2, -p); let worst = 1e9; if (!r.length) worst = ev(b2) + 30; else for (const j of r) { const b3 = b2.slice(); play(b3, j, -p); worst = Math.min(worst, ev(b3)); } if (worst > bs) { bs = worst; best = i; } } return best; }
const count = (b, p) => b.filter(v => v === p).length;
function startGame(m) { S.mode = m; S.b = newBoard(); S.turn = 1; S.over = false; S.t = 0; S.bt = 0.6; S.msg = ''; S.last = -1; }
function place(i) { if (S.over) return false; const f = flips(S.b, i, S.turn); if (!f.length) return false; play(S.b, i, S.turn); S.last = i; f.forEach(j => S.anim.push({ i: j, t: 0 })); beep(S.turn === 1 ? 300 : 400, 0.06, 'square', 0.1); next(); return true; }
function next() { S.turn = -S.turn; S.bt = 0.7; S.msg = ''; if (!moves(S.b, S.turn).length) { if (!moves(S.b, -S.turn).length) return finish(); S.msg = (S.turn === 1 ? 'Black' : 'White') + ' must pass'; S.turn = -S.turn; } }
function finish() { S.over = true; const a = count(S.b, 1), c = count(S.b, -1), w = a === c ? 0 : a > c ? 1 : -1; setTimeout(() => { const two = S.mode === '2p'; G.end(w === 0 ? 'Draw!' : two ? (w === 1 ? 'Black wins!' : 'White wins!') : (w === 1 ? 'You win!' : 'Bot wins'), `<p>Black ${a} – ${c} White</p><p class="rec">${G.rec(two ? w !== 0 : w === 1)}</p>`); }, 800); }
const botTurn = () => S.mode !== '2p' && S.turn === -1;
window.__game_def = {
  start: startGame, get S() { return S; }, flips, moves, play, place, botMove,
  update(dt) { S.t += dt; S.anim.forEach(a => a.t += dt); S.anim = S.anim.filter(a => a.t < 0.35); if (S.over) return; if (botTurn()) { S.bt -= dt; if (S.bt <= 0) { const m = botMove(S.b, -1, S.mode === 'hard'); if (m >= 0) place(m); } } },
  onKey() { },
  onPointer(t, x, y) { if (t !== 'down' || botTurn()) return; const cx = Math.floor((x - OX) / CS), cy = Math.floor((y - OY) / CS); if (cx >= 0 && cy >= 0 && cx < 8 && cy < 8) place(cy * 8 + cx); },
  draw(g) { g.fillStyle = '#0f3a2a'; g.fillRect(0, 0, W, H); if (!S.b.length) return; g.fillStyle = '#1a6b44'; g.fillRect(OX, OY, 480, 480); g.strokeStyle = '#0b4a2e'; g.lineWidth = 2; for (let i = 0; i <= 8; i++) { g.beginPath(); g.moveTo(OX + i * CS, OY); g.lineTo(OX + i * CS, OY + 480); g.moveTo(OX, OY + i * CS); g.lineTo(OX + 480, OY + i * CS); g.stroke(); }
    const mv = !S.over && !botTurn() ? moves(S.b, S.turn) : [];
    for (let i = 0; i < 64; i++) { const x = OX + (i % 8) * CS + CS / 2, y = OY + ((i / 8) | 0) * CS + CS / 2, v = S.b[i]; if (v) { const an = S.anim.find(a => a.i === i); const sx = an ? Math.abs(Math.cos(an.t / 0.35 * Math.PI)) : 1; g.save(); g.translate(x, y); g.scale(sx, 1); g.fillStyle = '#0005'; g.beginPath(); g.arc(2, 3, 24, 0, 7); g.fill(); g.fillStyle = (an && an.t < 0.175 ? -v : v) === 1 ? '#111' : '#f2f2f2'; g.beginPath(); g.arc(0, 0, 24, 0, 7); g.fill(); g.restore(); } else if (mv.includes(i)) { g.fillStyle = S.turn === 1 ? '#00000055' : '#ffffff77'; g.beginPath(); g.arc(x, y, 8, 0, 7); g.fill(); } }
    if (S.last >= 0) { g.strokeStyle = '#ffd23f'; g.lineWidth = 3; g.strokeRect(OX + (S.last % 8) * CS + 4, OY + ((S.last / 8) | 0) * CS + 4, CS - 8, CS - 8); }
    g.font = '900 30px system-ui'; g.textAlign = 'left'; g.fillStyle = '#fff'; g.fillText('● ' + count(S.b, 1), 30, 90); g.fillStyle = '#ddd'; g.fillText('○ ' + count(S.b, -1), 30, 130); g.font = '800 22px system-ui'; g.fillStyle = '#ffd23f'; g.fillText(S.over ? 'Game over' : (S.mode === '2p' ? (S.turn === 1 ? 'Black to move' : 'White to move') : (S.turn === 1 ? 'Your move' : 'Bot thinking…')), 30, 200); if (S.msg) { g.fillStyle = '#fff'; g.fillText(S.msg, 30, 240); } },
  menu() { },
};
