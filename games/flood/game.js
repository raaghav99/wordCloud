const CFG = { s: [10, 6, 20], m: [14, 6, 25], l: [18, 6, 32] }, COL = ['#ff4d6d', '#4dd2ff', '#ffd23f', '#6dff8a', '#b18cff', '#ff9a4d'];
const S = { n: 10, c: 6, g: [], left: 20, max: 20, over: false, mode: 's', moves: 0 };
function startGame(m) { const [n, c, lim] = CFG[m]; S.mode = m; S.n = n; S.c = c; S.max = S.left = lim; S.moves = 0; S.over = false; S.g = Array.from({ length: n * n }, () => Math.floor(G.rnd() * c)); }
function region() { const n = S.n, seen = new Set([0]), st = [0], col = S.g[0]; while (st.length) { const i = st.pop(), x = i % n, y = (i / n) | 0; for (const [a, b] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) { if (a < 0 || b < 0 || a >= n || b >= n) continue; const j = b * n + a; if (!seen.has(j) && S.g[j] === col) { seen.add(j); st.push(j); } } } return seen; }
function won() { return new Set(S.g).size === 1; }
function pick(c) { if (S.over || c === S.g[0]) return false; const r = region(); r.forEach(i => { S.g[i] = c; }); const r2 = region(); r2.forEach(i => { S.g[i] = c; }); S.left--; S.moves++; beep(300 + c * 80, 0.07, 'triangle', 0.1);
  if (won()) { S.over = true; const b = G.best(S.mode, S.left); setTimeout(() => G.end('Flooded!', `<p>Done in <b>${S.moves}</b> moves (${S.left} to spare)</p><p class="rec">${b.isNew ? 'New best!' : 'Best spare: ' + b.best}</p>`), 500); }
  else if (S.left <= 0) { S.over = true; setTimeout(() => G.end('Out of moves', `<p>${S.g.filter(v => v === S.g[0]).length} of ${S.g.length} squares captured</p><p class="rec">${G.rec(false)}</p>`), 500); } return true; }
const BX = i => W / 2 - 3 * 96 + i * 96 + 8, BY = H - 78;
window.__game_def = {
  start: startGame, get S() { return S; }, pick, won,
  update() { },
  onKey(c) { const m = /^Digit([1-6])$/.exec(c); if (m) pick(+m[1] - 1); },
  onPointer(t, x, y) { if (t !== 'down') return; for (let i = 0; i < 6; i++) if (x >= BX(i) && x <= BX(i) + 80 && y >= BY && y <= BY + 56) pick(i); },
  draw(g) { g.fillStyle = '#17202a'; g.fillRect(0, 0, W, H); if (!S.g.length) return; const n = S.n, sz = 380, c = sz / n, x0 = W / 2 - sz / 2, y0 = 64;
    S.g.forEach((v, i) => { g.fillStyle = COL[v]; g.fillRect(x0 + (i % n) * c, y0 + ((i / n) | 0) * c, c + 0.5, c + 0.5); }); g.strokeStyle = '#fff'; g.lineWidth = 3; g.strokeRect(x0, y0, c, c);
    for (let i = 0; i < 6; i++) { g.fillStyle = COL[i]; g.globalAlpha = i === S.g[0] ? 0.35 : 1; g.beginPath(); g.roundRect(BX(i), BY, 80, 56, 12); g.fill(); g.globalAlpha = 1; g.fillStyle = '#0008'; g.font = '900 22px system-ui'; g.textAlign = 'center'; g.fillText(i + 1, BX(i) + 40, BY + 36); }
    g.fillStyle = '#fff'; g.font = '800 26px system-ui'; g.textAlign = 'center'; g.fillText(`Moves left: ${S.left}`, W / 2, 40); },
  menu() { },
};
