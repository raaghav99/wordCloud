const CW = 40, CH = 22, CS = 24, OY = 6, DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]];
const S = { snakes: [], apples: [], walls: null, round: 1, wins: [0, 0], t: 0, tick: 0, acc: 0, shrink: 0, over: false, mode: 'bot', pause: 0, msg: '', score: 0, sw: null };
const key = (x, y) => y * CW + x;
function newRound() { S.walls = new Uint8Array(CW * CH); S.t = 0; S.shrink = 0; S.apples = []; S.pause = 0.8;
  S.snakes = [{ body: [[6, 11], [5, 11], [4, 11]], dir: 0, nd: 0, alive: true, grow: 0, id: 0 }]; if (S.mode !== 'solo') S.snakes.push({ body: [[33, 10], [34, 10], [35, 10]], dir: 2, nd: 2, alive: true, grow: 0, id: 1, bot: S.mode === 'bot' }); for (let i = 0; i < (S.mode === 'solo' ? 2 : 3); i++) addApple(); }
function occ(x, y) { if (S.walls[key(x, y)]) return true; for (const s of S.snakes) for (const [bx, by] of s.body) if (bx === x && by === y) return true; return false; }
function addApple() { for (let n = 0; n < 200; n++) { const x = Math.floor(G.rnd() * CW), y = Math.floor(G.rnd() * CH); if (!occ(x, y) && !S.apples.some(a => a[0] === x && a[1] === y)) { S.apples.push([x, y]); return; } } }
function startGame(m) { S.mode = m; S.wins = [0, 0]; S.round = 1; S.over = false; S.score = 0; newRound(); }
function free(x, y, ignoreTail) { if (x < 0 || y < 0 || x >= CW || y >= CH || S.walls[key(x, y)]) return false; for (const s of S.snakes) { if (!s.alive) continue; const n = s.body.length; for (let i = 0; i < n - (ignoreTail ? 1 : 0); i++) if (s.body[i][0] === x && s.body[i][1] === y) return false; } return true; }
function botDir(s) { const [hx, hy] = s.body[0]; const opts = []; for (let d = 0; d < 4; d++) { if ((d + 2) % 4 === s.dir) continue; const nx = hx + DIRS[d][0], ny = hy + DIRS[d][1]; if (free(nx, ny, true)) opts.push(d); } if (!opts.length) return s.dir;
  // BFS distance to the nearest apple from each option, prefer open space
  const score = d => { const sx = hx + DIRS[d][0], sy = hy + DIRS[d][1]; const dist = new Int16Array(CW * CH).fill(-1); const q = [[sx, sy]]; dist[key(sx, sy)] = 0; let best = 999, area = 0; const ap = new Set(S.apples.map(a => key(a[0], a[1])));
    for (let qi = 0; qi < q.length && qi < 500; qi++) { const [x, y] = q[qi]; area++; if (ap.has(key(x, y)) && dist[key(x, y)] < best) best = dist[key(x, y)]; for (const [dx, dy] of DIRS) { const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= CW || ny >= CH || dist[key(nx, ny)] >= 0 || !free(nx, ny, false)) continue; dist[key(nx, ny)] = dist[key(x, y)] + 1; q.push([nx, ny]); } } return (area < s.body.length + 3 ? -1000 : 0) + Math.min(area, 120) * 0.3 - best + (d === s.dir ? 0.5 : 0); };
  let bd = opts[0], bs = -1e9; for (const d of opts) { const v = score(d); if (v > bs) { bs = v; bd = d; } } return bd; }
function advance() {
  for (const s of S.snakes) if (s.alive) { if (s.bot) s.nd = botDir(s); s.dir = s.nd; }
  const heads = S.snakes.map(s => s.alive ? [s.body[0][0] + DIRS[s.dir][0], s.body[0][1] + DIRS[s.dir][1]] : null);
  S.snakes.forEach((s, i) => { if (!s.alive) return; const [x, y] = heads[i]; s.body.unshift([x, y]); const ai = S.apples.findIndex(a => a[0] === x && a[1] === y); if (ai >= 0) { S.apples.splice(ai, 1); s.grow += 2; addApple(); if (s.id === 0) S.score++; beep(660, 0.06, 'triangle', 0.12); } if (s.grow > 0) s.grow--; else s.body.pop(); });
  const dead = [];
  S.snakes.forEach((s, i) => { if (!s.alive) return; const [x, y] = s.body[0]; let d = x < 0 || y < 0 || x >= CW || y >= CH || S.walls[key(x, y)] === 1; if (!d) for (const o of S.snakes) { if (!o.alive) continue; for (let k = (o === s ? 1 : 0); k < o.body.length; k++) { if (o.body[k][0] === x && o.body[k][1] === y && !(o === s && k === 0)) { if (o !== s && k === 0) { /* head-on: both die */ } d = true; } } } if (d) dead.push(s); });
  for (const s of dead) { s.alive = false; beep(110, 0.35, 'sawtooth', 0.16, -40); }
  const alive = S.snakes.filter(s => s.alive);
  if (S.mode === 'solo' ? !alive.length : alive.length <= 1) roundEnd(alive[0]);
}
function roundEnd(w) { S.pause = 99; if (S.mode === 'solo') { S.over = true; const b = G.best('solo', S.score); setTimeout(() => G.end('Game over', `<p><b>${S.score}</b> apples</p><p class="rec">${b.isNew ? 'New best!' : 'Best: ' + b.best}</p>`), 600); return; }
  if (w) S.wins[w.id]++; S.msg = w ? (S.mode === 'bot' ? (w.id ? 'Bot takes the round' : 'You take the round') : ['Green', 'Orange'][w.id] + ' takes the round') : 'Draw round';
  if (S.wins[0] >= 2 || S.wins[1] >= 2) { S.over = true; const won = S.wins[0] >= 2; setTimeout(() => G.end(S.mode === 'bot' ? (won ? 'You win!' : 'Bot wins') : (won ? 'Green wins!' : 'Orange wins!'), `<p><b>${S.wins[0]} – ${S.wins[1]}</b></p>` + (S.mode === 'bot' ? `<p class="rec">${G.rec(won)}</p>` : '')), 900); return; }
  setTimeout(() => { if (!S.over) { S.round++; newRound(); } }, 1400); }
function turn(s, d) { if (s && s.alive && (d + 2) % 4 !== s.dir) s.nd = d; }
window.__game_def = {
  start: startGame, get S() { return S; }, advance,
  update(dt) { if (S.over) return; if (S.pause > 0) { if (S.pause < 90) S.pause -= dt; return; } S.t += dt; if (S.t > 25) { const ring = Math.floor((S.t - 25) / 5); while (S.shrink < ring && S.shrink < 6) { const r = S.shrink; for (let x = 0; x < CW; x++) for (let y = 0; y < CH; y++) if (x === r || y === r || x === CW - 1 - r || y === CH - 1 - r) S.walls[key(x, y)] = 1; S.shrink++; S.apples = S.apples.filter(a => !S.walls[key(a[0], a[1])]); while (S.apples.length < 2) addApple(); G.toast('The arena shrinks!', 900); } }
    S.acc += dt; const step = Math.max(0.065, 0.11 - S.t * 0.0007); while (S.acc >= step && !S.over && S.pause <= 0) { S.acc -= step; advance(); } },
  onKey(c) { const [a, b] = S.snakes; const m1 = { KeyD: 0, KeyS: 1, KeyA: 2, KeyW: 3 }, m2 = { ArrowRight: 0, ArrowDown: 1, ArrowLeft: 2, ArrowUp: 3 }; if (c in m1) turn(a, m1[c]); if (c in m2) { if (S.mode === '2p') turn(b, m2[c]); else turn(a, m2[c]); } },
  onPointer(t, x, y) { if (t === 'down') S.sw = { x, y }; else if (t === 'up' && S.sw) { const dx = x - S.sw.x, dy = y - S.sw.y; if (Math.hypot(dx, dy) > 24) turn(S.snakes[0], Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 0 : 2) : (dy > 0 ? 1 : 3)); S.sw = null; } else if (t === 'move' && S.sw) { const dx = x - S.sw.x, dy = y - S.sw.y; if (Math.hypot(dx, dy) > 30) { turn(S.snakes[0], Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 0 : 2) : (dy > 0 ? 1 : 3)); S.sw = { x, y }; } } },
  draw(g) { g.fillStyle = '#0c2216'; g.fillRect(0, 0, W, H); if (!S.walls) return; for (let y = 0; y < CH; y++) for (let x = 0; x < CW; x++) { g.fillStyle = (x + y) % 2 ? '#123a24' : '#10331f'; g.fillRect(x * CS, OY + y * CS, CS, CS); if (S.walls[key(x, y)]) { g.fillStyle = '#5a4630'; g.fillRect(x * CS, OY + y * CS, CS, CS); g.fillStyle = '#7a6040'; g.fillRect(x * CS, OY + y * CS, CS, 4); } }
    for (const [x, y] of S.apples) { g.fillStyle = '#ff4d4d'; g.beginPath(); g.arc(x * CS + CS / 2, OY + y * CS + CS / 2 + 1, CS * 0.36, 0, 7); g.fill(); g.fillStyle = '#6bf178'; g.fillRect(x * CS + CS / 2, OY + y * CS + 2, 3, 6); }
    S.snakes.forEach(s => { s.body.forEach(([x, y], i) => { g.globalAlpha = s.alive ? 1 : 0.3; g.fillStyle = s.id ? (i ? '#f08a00' : '#ffb74a') : (i ? '#2ec46a' : '#6bf178'); g.beginPath(); g.roundRect(x * CS + 1, OY + y * CS + 1, CS - 2, CS - 2, i ? 6 : 9); g.fill(); if (!i) { g.fillStyle = '#000'; g.fillRect(x * CS + 6, OY + y * CS + 7, 3, 3); g.fillRect(x * CS + 15, OY + y * CS + 7, 3, 3); } }); g.globalAlpha = 1; });
    g.fillStyle = '#fff'; g.font = '800 17px system-ui'; g.textAlign = 'left'; g.fillText(S.mode === 'solo' ? 'Apples ' + S.score : `Round ${S.round} · Green ${S.wins[0]} – ${S.wins[1]} Orange`, 12, 20); if (S.t > 20 && S.t < 25 && S.pause <= 0) { g.textAlign = 'center'; g.fillStyle = '#ffd23f'; g.fillText('Arena shrinks in ' + Math.ceil(25 - S.t), W / 2, 20); }
    if (S.pause > 0 && S.pause < 90) { g.textAlign = 'center'; g.fillStyle = '#fff'; g.font = '900 34px system-ui'; g.fillText('Round ' + S.round, W / 2, H / 2); } else if (S.pause >= 90 && S.msg) { g.textAlign = 'center'; g.fillStyle = '#fff'; g.font = '900 32px system-ui'; g.fillText(S.msg, W / 2, H / 2); } },
  menu() { const b = G.getBest('solo'); document.getElementById('bestline').textContent = b ? 'Best solo: ' + b + ' apples' : ''; },
};
