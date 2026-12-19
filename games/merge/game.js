const S = { n: 4, g: [], score: 0, over: false, won: false, pop: [], sw: null, tmp: 0 };
function startGame(m) { S.n = +m; S.g = Array(S.n * S.n).fill(0); S.score = 0; S.over = false; S.won = false; S.pop = []; add(); add(); }
function add() { const e = []; S.g.forEach((v, i) => { if (!v) e.push(i); }); if (!e.length) return; const i = e[Math.floor(G.rnd() * e.length)]; S.g[i] = G.rnd() < 0.9 ? 2 : 4; S.pop[i] = 1; }
function line(a) { const v = a.filter(x => x); let gain = 0; for (let i = 0; i < v.length - 1; i++) if (v[i] === v[i + 1]) { v[i] *= 2; gain += v[i]; v.splice(i + 1, 1); } while (v.length < a.length) v.push(0); return [v, gain]; }
function move(d) { if (S.over) return false; const n = S.n; let moved = false, gain = 0;
  for (let k = 0; k < n; k++) { const idx = []; for (let j = 0; j < n; j++) idx.push(d === 0 ? k * n + j : d === 1 ? k * n + (n - 1 - j) : d === 2 ? j * n + k : (n - 1 - j) * n + k); const [nv, gn] = line(idx.map(i => S.g[i])); gain += gn; idx.forEach((ix, j) => { if (S.g[ix] !== nv[j]) moved = true; S.g[ix] = nv[j]; }); }
  if (!moved) return false; S.score += gain; add(); beep(gain ? 520 : 300, 0.06, 'triangle', 0.1); if (!S.won && S.g.some(v => v >= 2048)) { S.won = true; S.tmp = 2; }
  if (!can()) { S.over = true; const b = G.best('n' + n, S.score); setTimeout(() => G.end('No moves left', `<p>Score <b>${S.score}</b> · biggest tile <b>${Math.max(...S.g)}</b></p><p class="rec">${b.isNew ? 'New best!' : 'Best: ' + b.best}</p>`), 800); } return true; }
function can() { const n = S.n; if (S.g.includes(0)) return true; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const v = S.g[y * n + x]; if (x < n - 1 && S.g[y * n + x + 1] === v) return true; if (y < n - 1 && S.g[(y + 1) * n + x] === v) return true; } return false; }
const COL = { 2: '#eee4da', 4: '#ede0c8', 8: '#f2b179', 16: '#f59563', 32: '#f67c5f', 64: '#f65e3b', 128: '#edcf72', 256: '#edcc61', 512: '#edc850', 1024: '#edc53f', 2048: '#edc22e' };
window.__game_def = {
  start: startGame, get S() { return S; }, move, line, can,
  update(dt) { S.pop = S.pop.map(p => p ? Math.max(0, p - dt * 5) : 0); if (S.tmp > 0) S.tmp -= dt; },
  onKey(c) { const d = { ArrowLeft: 0, ArrowRight: 1, ArrowUp: 2, ArrowDown: 3, KeyA: 0, KeyD: 1, KeyW: 2, KeyS: 3 }[c]; if (d !== undefined) move(d); },
  onPointer(t, x, y) { if (t === 'down') S.sw = { x, y }; else if (t === 'up' && S.sw) { const dx = x - S.sw.x, dy = y - S.sw.y; S.sw = null; if (Math.hypot(dx, dy) > 30) move(Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 0 : 1) : (dy < 0 ? 2 : 3)); } },
  draw(g) { g.fillStyle = '#1c1a28'; g.fillRect(0, 0, W, H); if (!S.g.length) return; const n = S.n, sz = 440, c = sz / n, x0 = W / 2 - sz / 2, y0 = 80;
    g.fillStyle = '#3a3550'; g.beginPath(); g.roundRect(x0 - 8, y0 - 8, sz + 16, sz + 16, 14); g.fill();
    S.g.forEach((v, i) => { const x = x0 + (i % n) * c, y = y0 + ((i / n) | 0) * c, sc = 1 + (S.pop[i] || 0) * 0.15; g.save(); g.translate(x + c / 2, y + c / 2); g.scale(sc, sc); g.fillStyle = v ? (COL[v] || '#3c3a32') : '#4a4566'; g.beginPath(); g.roundRect(-c / 2 + 4, -c / 2 + 4, c - 8, c - 8, 10); g.fill(); if (v) { g.fillStyle = v <= 4 ? '#776e65' : '#fff'; g.font = `900 ${c * (v > 999 ? 0.3 : 0.4)}px system-ui`; g.textAlign = 'center'; g.fillText(v, 0, c * 0.14); } g.restore(); });
    g.fillStyle = '#fff'; g.font = '800 26px system-ui'; g.textAlign = 'left'; g.fillText('Score ' + S.score, 30, 50); const b = G.getBest('n' + n); g.textAlign = 'right'; g.fillStyle = '#fff9'; g.fillText('Best ' + Math.max(b || 0, S.score), W - 150, 50); if (S.tmp > 0) { g.fillStyle = '#ffd23f'; g.textAlign = 'center'; g.font = '900 40px system-ui'; g.fillText('2048! Keep going', W / 2, 60); } },
  menu() { },
};
