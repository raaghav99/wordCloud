const COLS = 7, ROWS = 6, COL = ['#ff4d5e', '#ffd23f'], CELL = 70, OX = (W - COLS * CELL) / 2, OY = 100;
const L = {   // pure rules (tested)
  empty: () => Array.from({ length: ROWS }, () => Array(COLS).fill(-1)),
  drop(b, c, p) { if (c < 0 || c >= COLS) return -1; for (let r = ROWS - 1; r >= 0; r--) if (b[r][c] < 0) { b[r][c] = p; return r; } return -1; },
  win(b) { const D = [[0, 1], [1, 0], [1, 1], [1, -1]]; for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) { const p = b[r][c]; if (p < 0) continue; for (const [dr, dc] of D) { const line = [[r, c]]; for (let k = 1; k < 4; k++) { const rr = r + dr * k, cc = c + dc * k; if (rr < 0 || rr >= ROWS || cc < 0 || cc >= COLS || b[rr][cc] !== p) break; line.push([rr, cc]); } if (line.length === 4) return { p, line }; } } return null; },
  full: b => b[0].every(v => v >= 0),
  score(b, me) { let s = 0; const opp = 1 - me; for (let r = 0; r < ROWS; r++) s += (b[r][3] === me ? 3 : b[r][3] === opp ? -3 : 0); const D = [[0, 1], [1, 0], [1, 1], [1, -1]];
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) for (const [dr, dc] of D) { let m = 0, o = 0, ok = true; for (let k = 0; k < 4; k++) { const rr = r + dr * k, cc = c + dc * k; if (rr < 0 || rr >= ROWS || cc < 0 || cc >= COLS) { ok = false; break; } const v = b[rr][cc]; if (v === me) m++; else if (v === opp) o++; } if (!ok) continue; if (m && !o) s += m === 3 ? 6 : m === 2 ? 2 : 0; if (o && !m) s -= o === 3 ? 7 : o === 2 ? 2 : 0; } return s; },
  best(b, me, depth, rnd) { const order = [3, 2, 4, 1, 5, 0, 6]; let bestC = -1, bestV = -1e9; const cands = [];
    const mm = (bb, d, a, be, turn) => { const w = L.win(bb); if (w) return w.p === me ? 1000 + d : -1000 - d; if (d === 0 || L.full(bb)) return L.score(bb, me);
      if (turn === me) { let v = -1e9; for (const c of order) { const r = L.drop(bb, c, turn); if (r < 0) continue; v = Math.max(v, mm(bb, d - 1, a, be, 1 - turn)); bb[r][c] = -1; a = Math.max(a, v); if (a >= be) break; } return v; }
      let v = 1e9; for (const c of order) { const r = L.drop(bb, c, turn); if (r < 0) continue; v = Math.min(v, mm(bb, d - 1, a, be, 1 - turn)); bb[r][c] = -1; be = Math.min(be, v); if (a >= be) break; } return v; };
    for (const c of order) { const r = L.drop(b, c, me); if (r < 0) continue; const v = mm(b, depth - 1, -1e9, 1e9, 1 - me) + (rnd ? rnd() * 0.5 : 0); b[r][c] = -1; cands.push([c, v]); if (v > bestV) { bestV = v; bestC = c; } } return bestC; },
};
const S = { b: null, turn: 0, cur: 3, anim: null, win: null, over: false, aiT: 0, cpu: 0, hover: -1 };
function startGame(m) { S.b = L.empty(); S.turn = 0; S.cur = 3; S.anim = null; S.win = null; S.over = false; S.cpu = m === 'easy' ? 2 : m === 'hard' ? 6 : 0; S.aiT = 0.6; S.mode = m; S.t = 0; }
function play(c) { if (S.anim || S.over) return; const r = L.drop(S.b, c, S.turn); if (r < 0) { beep(150, 0.12, 'sawtooth'); return; } S.b[r][c] = -1; S.anim = { c, r, y: OY - CELL / 2, v: 0, p: S.turn }; }
function landed() { const a = S.anim; S.b[a.r][a.c] = a.p; S.anim = null; beep(a.p ? 380 : 300, 0.1, 'triangle', 0.14); const w = L.win(S.b);
  if (w) { S.win = w; S.over = true; const won = S.mode === '2p' || w.p === 0; beep(won ? 880 : 180, 0.4, 'square', 0.14); setTimeout(() => G.end(S.mode === '2p' ? (w.p ? 'Yellow wins!' : 'Red wins!') : (w.p === 0 ? 'You win!' : 'Computer wins'), S.mode === '2p' ? '' : `<p class="rec">${G.rec(w.p === 0)}</p>`), 1100); }
  else if (L.full(S.b)) { S.over = true; setTimeout(() => G.end('Draw!', ''), 700); } else { S.turn = 1 - S.turn; S.aiT = 0.55; } }
window.__game_def = {
  start: startGame, logic: L, get S() { return S; },
  update(dt) { S.t += dt; if (S.anim) { const a = S.anim; a.v += 2600 * dt; a.y += a.v * dt; const ty = OY + a.r * CELL + CELL / 2; if (a.y >= ty) { a.y = ty; landed(); } return; }
    if (!S.over && S.cpu && S.turn === 1) { S.aiT -= dt; if (S.aiT <= 0) { const c = L.best(S.b, 1, S.cpu, G.rnd); play(c); } } },
  onKey(code) { if (S.over || S.anim || (S.cpu && S.turn === 1)) return; if (code === 'ArrowLeft' || code === 'KeyA') S.cur = Math.max(0, S.cur - 1); else if (code === 'ArrowRight' || code === 'KeyD') S.cur = Math.min(COLS - 1, S.cur + 1); else if (code === 'Space' || code === 'Enter' || code === 'ArrowDown') play(S.cur); },
  onPointer(t, x, y) { const c = Math.floor((x - OX) / CELL); if (c < 0 || c >= COLS) return; if (S.cpu && S.turn === 1) return; S.cur = c; if (t === 'down') play(c); },
  draw(g) { if (!S.b) return; g.fillStyle = '#0c1736'; g.fillRect(0, 0, W, H);
    g.fillStyle = '#fff'; g.font = '800 24px system-ui'; g.textAlign = 'center'; const who = S.over ? '' : (S.mode === '2p' ? (S.turn ? 'Yellow' : 'Red') + "'s turn" : S.turn ? 'Computer thinking…' : 'Your turn (red)'); g.fillText(who, W / 2, 30);
    if (!S.over && !S.anim && !(S.cpu && S.turn === 1)) { g.fillStyle = COL[S.turn]; g.globalAlpha = 0.85; g.beginPath(); g.arc(OX + S.cur * CELL + CELL / 2, OY - CELL / 2 + 16, 24, 0, 7); g.fill(); g.globalAlpha = 1; }
    if (S.anim) { g.fillStyle = COL[S.anim.p]; g.beginPath(); g.arc(OX + S.anim.c * CELL + CELL / 2, S.anim.y, 28, 0, 7); g.fill(); }
    g.fillStyle = '#2a52d0'; g.beginPath(); g.roundRect(OX - 10, OY - 6, COLS * CELL + 20, ROWS * CELL + 16, 18); g.fill();
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) { const v = S.b[r][c], x = OX + c * CELL + CELL / 2, y = OY + r * CELL + CELL / 2; g.fillStyle = v < 0 ? '#0c1736' : COL[v]; g.beginPath(); g.arc(x, y, 28, 0, 7); g.fill(); if (v >= 0) { g.fillStyle = '#ffffff30'; g.beginPath(); g.arc(x - 8, y - 8, 9, 0, 7); g.fill(); } }
    if (S.win) { g.strokeStyle = '#fff'; g.lineWidth = 6 + Math.sin(S.t * 10) * 2; for (const [r, c] of S.win.line) { g.beginPath(); g.arc(OX + c * CELL + CELL / 2, OY + r * CELL + CELL / 2, 31, 0, 7); g.stroke(); } } },
  menu() { },
};
