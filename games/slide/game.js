const S = { n: 3, t: [], moves: 0, time: 0, run: false, over: false, anim: null };
function solved() { return S.t.every((v, i) => v === (i + 1) % (S.n * S.n)); }
function startGame(m) { S.n = +m; const n = S.n; S.t = Array.from({ length: n * n }, (_, i) => (i + 1) % (n * n)); let last = -1; for (let k = 0; k < n * n * 40 || solved(); k++) { const z = S.t.indexOf(0), x = z % n, y = (z / n) | 0, o = []; if (x > 0) o.push(z - 1); if (x < n - 1) o.push(z + 1); if (y > 0) o.push(z - n); if (y < n - 1) o.push(z + n); const c = o.filter(v => v !== last), p = c[Math.floor(G.rnd() * c.length)]; last = z; S.t[z] = S.t[p]; S.t[p] = 0; } S.moves = 0; S.time = 0; S.run = false; S.over = false; }
function tryMove(i) { if (S.over) return false; const n = S.n, z = S.t.indexOf(0), x = i % n, y = (i / n) | 0, zx = z % n, zy = (z / n) | 0; if (S.t[i] === 0 || (x !== zx && y !== zy)) return false;
  const dx = Math.sign(zx - x), dy = Math.sign(zy - y); let c = z; while (c !== i) { const p = c - (dx + dy * n); S.t[c] = S.t[p]; c = p; } S.t[i] = 0; S.moves++; S.run = true; beep(300 + S.moves % 6 * 30, 0.05, 'square', 0.08);
  if (solved()) { S.over = true; S.run = false; beep(880, 0.3, 'triangle', 0.15); const sc = S.moves * 1 + Math.round(S.time); const b = G.best('n' + n, -sc); setTimeout(() => G.end('Solved!', `<p><b>${S.moves}</b> moves in <b>${S.time.toFixed(1)}</b> s</p><p class="rec">${b.isNew ? 'New best!' : 'Best score: ' + (-b.best)}</p>`), 600); } return true; }
const geo = () => { const n = S.n, sz = Math.min(440, 460), c = sz / n; return { x0: W / 2 - sz / 2, y0: 70, sz, c }; };
window.__game_def = {
  start: startGame, get S() { return S; }, tryMove,
  update(dt) { if (S.run) S.time += dt; },
  onKey(k) { if (S.over) return; const n = S.n, z = S.t.indexOf(0), x = z % n, y = (z / n) | 0; const m = { ArrowLeft: [x + 1, y], ArrowRight: [x - 1, y], ArrowUp: [x, y + 1], ArrowDown: [x, y - 1], KeyA: [x + 1, y], KeyD: [x - 1, y], KeyW: [x, y + 1], KeyS: [x, y - 1] }[k]; if (m && m[0] >= 0 && m[0] < n && m[1] >= 0 && m[1] < n) tryMove(m[1] * n + m[0]); },
  onPointer(t, px, py) { if (t !== 'down') return; const q = geo(), x = Math.floor((px - q.x0) / q.c), y = Math.floor((py - q.y0) / q.c); if (x >= 0 && y >= 0 && x < S.n && y < S.n) tryMove(y * S.n + x); },
  draw(g) { g.fillStyle = '#14202e'; g.fillRect(0, 0, W, H); if (!S.t.length) return; const q = geo(), n = S.n;
    g.fillStyle = '#0b121b'; g.beginPath(); g.roundRect(q.x0 - 10, q.y0 - 10, q.sz + 20, q.sz + 20, 16); g.fill();
    S.t.forEach((v, i) => { if (!v) return; const x = q.x0 + (i % n) * q.c, y = q.y0 + ((i / n) | 0) * q.c, ok = v === (i + 1) % (n * n); g.fillStyle = ok ? '#2fae6b' : `hsl(${200 + v * 7},60%,48%)`; g.beginPath(); g.roundRect(x + 3, y + 3, q.c - 6, q.c - 6, 10); g.fill(); g.fillStyle = '#fff'; g.font = `900 ${q.c * 0.42}px system-ui`; g.textAlign = 'center'; g.fillText(v, x + q.c / 2, y + q.c / 2 + q.c * 0.15); });
    g.fillStyle = '#fff'; g.font = '800 24px system-ui'; g.textAlign = 'left'; g.fillText('Moves ' + S.moves, 30, 50); g.textAlign = 'right'; g.fillText(S.time.toFixed(1) + ' s', W - 30, 50); },
  menu() { },
};
