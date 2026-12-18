const LV = [
 ["######", "#@ $.#", "######"],
 ["####  ", "# .#  ", "#  ###", "#*@  #", "#  $ #", "#  ###", "####  "],
 ["######", "#    #", "# #@ #", "# $* #", "# .  #", "#   ##", "#####"],
 ["  ####", "###  ####", "#     $ #", "# #  #$ #", "# . .#@ #", "#########"],
 ["#######", "#     #", "# .$. #", "## #$##", "#  @  #", "#  $  #", "#  .  #", "#######"],
 ["  #####", "###   #", "# $ # ##", "# #  . #", "#    # #", "## #   #", "#@  ###", "#####"],
];
const S = { li: 0, w: 0, h: 0, walls: new Set(), goals: new Set(), boxes: new Set(), p: [0, 0], moves: 0, total: 0, hist: [], over: false, flash: 0, sw: null };
const K = (x, y) => x + ',' + y;
function load(i) { S.li = i; const L = LV[i]; S.h = L.length; S.w = Math.max(...L.map(r => r.length)); S.walls = new Set(); S.goals = new Set(); S.boxes = new Set(); S.hist = []; S.moves = 0; L.forEach((r, y) => [...r].forEach((c, x) => { if (c === '#') S.walls.add(K(x, y)); if ('.*+'.includes(c)) S.goals.add(K(x, y)); if ('$*'.includes(c)) S.boxes.add(K(x, y)); if ('@+'.includes(c)) S.p = [x, y]; })); S.flash = 1; }
function startGame() { S.total = 0; S.over = false; load(0); }
const solved = () => [...S.goals].every(g => S.boxes.has(g));
function move(dx, dy) { if (S.over || S.flash > 0.5) return false; const nx = S.p[0] + dx, ny = S.p[1] + dy, k = K(nx, ny); if (S.walls.has(k)) return false; let pushed = null; if (S.boxes.has(k)) { const t = K(nx + dx, ny + dy); if (S.walls.has(t) || S.boxes.has(t)) return false; S.boxes.delete(k); S.boxes.add(t); pushed = [k, t]; }
  S.hist.push({ p: S.p.slice(), pushed }); S.p = [nx, ny]; S.moves++; beep(pushed ? 200 : 330, 0.04, 'square', 0.07);
  if (solved()) { S.total += S.moves; beep(880, 0.3, 'triangle', 0.15); if (S.li + 1 >= LV.length) { S.over = true; const b = G.best('all', -S.total); setTimeout(() => G.end('All levels solved!', `<p>Total moves: <b>${S.total}</b></p><p class="rec">${b.isNew ? 'New best!' : 'Best: ' + (-b.best) + ' moves'}</p>`), 600); } else setTimeout(() => load(S.li + 1), 500); } return true; }
function undo() { const h = S.hist.pop(); if (!h || S.over) return; S.p = h.p; if (h.pushed) { S.boxes.delete(h.pushed[1]); S.boxes.add(h.pushed[0]); } S.moves--; beep(250, 0.04, 'sine', 0.06); }
const CS = () => Math.min(64, Math.floor(400 / Math.max(S.h, 1)), Math.floor(800 / Math.max(S.w, 1)));
window.__game_def = {
  start: startGame, get S() { return S; }, move, undo, LV, load,
  update(dt) { S.flash = Math.max(0, S.flash - dt * 2); },
  onKey(c) { const m = { ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0], ArrowUp: [0, -1], KeyW: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1] }[c]; if (m) move(m[0], m[1]); else if (c === 'KeyZ' || c === 'Backspace' || c === 'KeyU') undo(); },
  onPointer(t, x, y) { if (t === 'down') { if (x > W - 150 && y > H - 70) { undo(); S.sw = null; return; } if (x < 150 && y > H - 70) { const n = S.li; S.total += 0; load(n); S.sw = null; return; } S.sw = { x, y }; } else if (t === 'up' && S.sw) { const dx = x - S.sw.x, dy = y - S.sw.y; S.sw = null; if (Math.hypot(dx, dy) < 24) return; if (Math.abs(dx) > Math.abs(dy)) move(dx > 0 ? 1 : -1, 0); else move(0, dy > 0 ? 1 : -1); } },
  draw(g) { g.fillStyle = '#262220'; g.fillRect(0, 0, W, H); if (!S.h) return; const c = CS(), ox = W / 2 - S.w * c / 2, oy = 70 + (400 - S.h * c) / 2;
    for (let y = 0; y < S.h; y++) for (let x = 0; x < S.w; x++) { const k = K(x, y), px = ox + x * c, py = oy + y * c; if (S.walls.has(k)) { g.fillStyle = '#6a5a4a'; g.fillRect(px, py, c, c); g.fillStyle = '#8a7765'; g.fillRect(px + 2, py + 2, c - 4, c / 2 - 2); } else if ((LV[S.li][y] || '')[x] !== undefined && (LV[S.li][y][x] !== ' ' || insideFloor(x, y))) { g.fillStyle = (x + y) % 2 ? '#3a342f' : '#403934'; g.fillRect(px, py, c, c); if (S.goals.has(k)) { g.fillStyle = '#ffd23f'; g.beginPath(); g.arc(px + c / 2, py + c / 2, c * 0.16, 0, 7); g.fill(); } } }
    for (const k of S.boxes) { const [x, y] = k.split(',').map(Number), on = S.goals.has(k); g.fillStyle = on ? '#4fb36b' : '#c8873a'; g.beginPath(); g.roundRect(ox + x * c + 4, oy + y * c + 4, c - 8, c - 8, 6); g.fill(); g.strokeStyle = on ? '#2d7a46' : '#8a5a22'; g.lineWidth = 3; g.strokeRect(ox + x * c + 10, oy + y * c + 10, c - 20, c - 20); }
    g.fillStyle = '#4dd2ff'; g.beginPath(); g.arc(ox + S.p[0] * c + c / 2, oy + S.p[1] * c + c / 2, c * 0.33, 0, 7); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(ox + S.p[0] * c + c / 2 - 5, oy + S.p[1] * c + c / 2 - 3, 4, 0, 7); g.arc(ox + S.p[0] * c + c / 2 + 5, oy + S.p[1] * c + c / 2 - 3, 4, 0, 7); g.fill();
    g.fillStyle = '#fff'; g.font = '800 22px system-ui'; g.textAlign = 'left'; g.fillText(`Level ${S.li + 1}/${LV.length}`, 24, 38); g.textAlign = 'center'; g.fillText('Moves ' + S.moves, W / 2, 38); g.textAlign = 'right'; g.fillText('Total ' + (S.total + S.moves), W - 90, 38);
    g.fillStyle = '#ffffff22'; g.beginPath(); g.roundRect(W - 140, H - 62, 120, 44, 10); g.fill(); g.roundRect(20, H - 62, 120, 44, 10); g.fill(); g.fillStyle = '#fff'; g.font = '800 18px system-ui'; g.textAlign = 'center'; g.fillText('↶ undo (Z)', W - 80, H - 34); g.fillText('⟲ restart', 80, H - 34); if (S.flash > 0) { g.globalAlpha = S.flash; g.fillStyle = '#ffd23f'; g.font = '900 44px system-ui'; g.fillText('Level ' + (S.li + 1), W / 2, H - 30); g.globalAlpha = 1; } },
  menu() { },
};
function insideFloor(x, y) { const row = LV[S.li][y]; if (!row) return false; let l = false, r = false; for (let i = 0; i < x; i++) if (row[i] === '#') l = true; for (let i = x + 1; i < row.length; i++) if (row[i] === '#') r = true; return l && r; }
