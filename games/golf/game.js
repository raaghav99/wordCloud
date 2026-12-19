const LV = [
  { name: 'Warm-up', par: 1, tee: [110, 270], hole: [850, 270], pl: [] },
  { name: 'First pull', par: 2, tee: [100, 430], hole: [860, 110], pl: [[480, 270, 40, 1.5]] },
  { name: 'Two bodies', par: 2, tee: [100, 100], hole: [860, 440], pl: [[400, 300, 34, 1.2], [650, 200, 28, 1]] },
  { name: 'Slalom', par: 2, tee: [480, 490], hole: [480, 60], pl: [[300, 270, 40, 2], [660, 270, 40, 2]] },
  { name: 'The giant', par: 3, tee: [90, 270], hole: [870, 270], pl: [[480, 270, 70, 3], [480, 100, 22, 1], [480, 440, 22, 1]] },
  { name: 'Back home', par: 3, tee: [100, 480], hole: [100, 60], pl: [[300, 270, 45, 2.5], [600, 200, 30, 1.5], [800, 400, 40, 2]] },
  { name: 'Push away', par: 3, tee: [860, 480], hole: [100, 100], pl: [[300, 350, 40, 2], [640, 150, 30, -2.5], [520, 380, 24, -1.5]] },
  { name: 'Chaos', par: 4, tee: [80, 80], hole: [880, 460], pl: [[300, 200, 34, 2], [500, 340, 40, -2.5], [700, 180, 30, 2], [620, 440, 26, -1.5]] },
];
const BR = 8, HR = 16, MAXV = 620, DRAG = 0.15, GM = 80;
const SIM = {   // pure ball physics (tested)
  accel(lv, x, y) { let ax = 0, ay = 0; for (const [px, py, r, m] of lv.pl) { const dx = px - x, dy = py - y, d = Math.hypot(dx, dy) || 1, f = GM * m / ((d / 100) ** 2 + 0.3); ax += dx / d * f; ay += dy / d * f; } return [ax, ay]; },
  step(lv, b, dt) { const [ax, ay] = SIM.accel(lv, b.x, b.y); b.vx += ax * dt; b.vy += ay * dt; const dm = Math.max(0, 1 - DRAG * dt); b.vx *= dm; b.vy *= dm; b.x += b.vx * dt; b.y += b.vy * dt;
    if (b.x < BR) { b.x = BR; b.vx = Math.abs(b.vx) * 0.7; } if (b.x > W - BR) { b.x = W - BR; b.vx = -Math.abs(b.vx) * 0.7; } if (b.y < BR) { b.y = BR; b.vy = Math.abs(b.vy) * 0.7; } if (b.y > H - BR) { b.y = H - BR; b.vy = -Math.abs(b.vy) * 0.7; }
    for (const [px, py, r] of lv.pl) { const dx = b.x - px, dy = b.y - py, d = Math.hypot(dx, dy), m = r + BR; if (d < m) { const nx = dx / d, ny = dy / d, vn = b.vx * nx + b.vy * ny; b.x = px + nx * m; b.y = py + ny * m; if (vn < 0) { b.vx -= 1.6 * vn * nx; b.vy -= 1.6 * vn * ny; } } }
    const hd = Math.hypot(b.x - lv.hole[0], b.y - lv.hole[1]), sp = Math.hypot(b.vx, b.vy); if (hd < HR && sp < 330) return 'in'; return null; },
  shot(lv, tee, ang, pow, maxT = 8) { const b = { x: tee[0], y: tee[1], vx: Math.cos(ang) * pow, vy: Math.sin(ang) * pow }; for (let i = 0; i < maxT * 60; i++) { if (SIM.step(lv, b, 1 / 60) === 'in') return { in: true, t: i / 60 }; if (i > 30 && Math.hypot(b.vx, b.vy) < 10) break; } return { in: false, x: b.x, y: b.y }; },
};
const S = { li: 0, strokes: 0, total: 0, b: null, drag: null, moving: false, ft: 0, done: false, fx: [], results: [], t: 0, sunk: 0, parTotal: 0 };
function loadLevel(i) { S.li = i; const lv = LV[i]; S.b = { x: lv.tee[0], y: lv.tee[1], vx: 0, vy: 0 }; S.strokes = 0; S.moving = false; S.drag = null; S.sunk = 0; S.ft = 0; }
function startGame() { S.total = 0; S.parTotal = 0; S.results = []; S.done = false; S.fx = []; S.t = 0; loadLevel(0); }
function launch(dx, dy) { const l = Math.hypot(dx, dy); if (l < 12) return; const pow = Math.min(MAXV, l * 4.2); S.b.vx = dx / l * pow; S.b.vy = dy / l * pow; S.moving = true; S.ft = 0; S.strokes++; beep(260, 0.1, 'triangle', 0.14, 200); }
function holed() { const lv = LV[S.li]; S.sunk = 1; S.moving = false; S.b.vx = S.b.vy = 0; S.b.x = lv.hole[0]; S.b.y = lv.hole[1]; beep(660, 0.12, 'triangle', 0.16); setTimeout(() => beep(880, 0.2, 'triangle', 0.16), 120); S.total += S.strokes; S.parTotal += lv.par; S.results.push(S.strokes - lv.par); G.toast(S.strokes === 1 ? 'HOLE IN ONE!' : S.strokes < lv.par ? 'Birdie!' : S.strokes === lv.par ? 'Par' : '+' + (S.strokes - lv.par), 1500); S.fx.push({ t: 0 });
  setTimeout(() => { if (!G || S.done) return; if (S.li + 1 >= LV.length) { S.done = true; const diff = S.total - S.parTotal, b = G.best('total', S.total, false); G.end(diff <= 0 ? 'Space champion!' : diff <= 4 ? 'Nice round!' : 'Round complete', `<p><b>${S.total}</b> strokes (par ${S.parTotal}, ${diff > 0 ? '+' : ''}${diff})</p><p class="rec">${b.isNew ? 'New best!' : 'Best: ' + b.best}</p>`); } else loadLevel(S.li + 1); }, 1600); }
window.__game_def = {
  start: startGame, sim: SIM, LV, get S() { return S; },
  update(dt) { S.t += dt; for (const f of S.fx) f.t += dt; if (!S.moving || S.sunk) return; S.ft += dt; const lv = LV[S.li]; const sub = 2; for (let i = 0; i < sub; i++) { if (SIM.step(lv, S.b, dt / sub) === 'in') { holed(); return; } } if ((S.ft > 0.5 && Math.hypot(S.b.vx, S.b.vy) < 10) || S.ft > 9) { S.moving = false; S.b.vx = S.b.vy = 0; } },
  onPointer(t, x, y) { if (S.sunk) return; if (t === 'down' && !S.moving) S.drag = { x0: x, y0: y, x, y }; else if (t === 'move' && S.drag) { S.drag.x = x; S.drag.y = y; } else if (t === 'up' && S.drag) { const d = S.drag; S.drag = null; if (!S.moving) launch(d.x0 - d.x, d.y0 - d.y); } },
  draw(g) { if (!S.b) { g.fillStyle = '#060a1c'; g.fillRect(0, 0, W, H); return; } const lv = LV[S.li]; g.fillStyle = '#060a1c'; g.fillRect(0, 0, W, H); for (let i = 0; i < 60; i++) { g.fillStyle = `rgba(255,255,255,${0.2 + (i % 5) * 0.12})`; g.fillRect((i * 173) % W, (i * 97) % H, 2, 2); }
    for (const [px, py, r, m] of lv.pl) { const rep = m < 0, gr = g.createRadialGradient(px - r / 3, py - r / 3, r / 6, px, py, r); gr.addColorStop(0, rep ? '#ff9aa8' : '#9ad1ff'); gr.addColorStop(1, rep ? '#b3213b' : '#2a4f9a'); g.fillStyle = gr; g.beginPath(); g.arc(px, py, r, 0, 7); g.fill(); g.strokeStyle = rep ? '#ff4d6d44' : '#6aa8ff33'; g.lineWidth = 2; for (const k of [1.6, 2.4]) { g.beginPath(); g.arc(px, py, r * k + Math.sin(S.t * 2 + k) * 3, 0, 7); g.stroke(); } }
    g.fillStyle = '#000'; g.beginPath(); g.arc(lv.hole[0], lv.hole[1], HR, 0, 7); g.fill(); g.strokeStyle = '#ffd23f'; g.lineWidth = 3; g.beginPath(); g.arc(lv.hole[0], lv.hole[1], HR + 2 + Math.sin(S.t * 4), 0, 7); g.stroke(); g.fillStyle = '#ffd23f'; g.fillRect(lv.hole[0] + 2, lv.hole[1] - 34, 3, 34); g.fillStyle = '#ff4d6d'; g.fillRect(lv.hole[0] + 5, lv.hole[1] - 34, 16, 10);
    if (S.drag && !S.moving) { const d = S.drag, dx = d.x0 - d.x, dy = d.y0 - d.y, l = Math.hypot(dx, dy); if (l > 12) { const pow = Math.min(MAXV, l * 4.2), b = { x: S.b.x, y: S.b.y, vx: dx / l * pow, vy: dy / l * pow }; g.fillStyle = '#ffffffaa'; for (let i = 0; i < 90; i++) { if (SIM.step(lv, b, 1 / 60) === 'in') break; if (i % 5 === 0) { g.beginPath(); g.arc(b.x, b.y, 2.4, 0, 7); g.fill(); } } g.strokeStyle = '#ffd23f'; g.lineWidth = 3; g.beginPath(); g.moveTo(S.b.x, S.b.y); g.lineTo(S.b.x - dx * 0.5, S.b.y - dy * 0.5); g.stroke(); } }
    if (!S.sunk) { g.fillStyle = '#fff'; g.beginPath(); g.arc(S.b.x, S.b.y, BR, 0, 7); g.fill(); g.fillStyle = '#9aa'; g.beginPath(); g.arc(S.b.x - 2, S.b.y - 2, 3, 0, 7); g.fill(); }
    for (const f of S.fx) { g.strokeStyle = `rgba(255,210,63,${Math.max(0, 1 - f.t)})`; g.lineWidth = 4; g.beginPath(); g.arc(lv.hole[0], lv.hole[1], 10 + f.t * 120, 0, 7); g.stroke(); }
    g.fillStyle = '#fff'; g.font = '800 22px system-ui'; g.textAlign = 'left'; g.fillText(`Hole ${S.li + 1}/${LV.length} · ${lv.name}`, 20, 34); g.textAlign = 'right'; g.fillText(`Par ${lv.par} · Strokes ${S.strokes}`, W - 150, 34); g.textAlign = 'left'; g.font = '600 14px system-ui'; g.fillStyle = '#fff9'; g.fillText('Blue planets pull · red ones push', 130, H - 14); },
  menu() { const b = G.getBest('total'); document.getElementById('bestline').textContent = b ? 'Best round: ' + b + ' strokes' : ''; },
};
