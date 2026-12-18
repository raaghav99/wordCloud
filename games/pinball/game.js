const TL = 300, TR = 660, GRAV = 900, BR = 8, CX = 480;
const SEG = [[TL, 20, TL, 440], [TR, 170, TR, 520], [TL, 20, TR, 20], [TR, 170, 540, 20], [632, 170, 632, 520], [TL, 430, CX - 62, 486], [632, 430, CX + 62, 486], [TL, 440, TL, 520], [TL, 520, TR, 520]];
const BUMP = [[420, 150, 26], [540, 150, 26], [480, 230, 26], [400, 300, 20], [560, 300, 20]];
const S = { b: null, balls: 3, score: 0, fl: [{ a: 0.5, on: false }, { a: 0.5, on: false }], over: false, mode: 'normal', FL: 58, t: 0, msg: '', flash: [0, 0, 0, 0, 0] };
function newBall() { S.b = { x: 646, y: 500, vx: 0, vy: 0, lane: true }; }
function startGame(m) { S.ptr = {}; S.tl = S.tr = false; S.mode = m; S.FL = m === 'hard' ? 48 : 58; S.balls = m === 'hard' ? 2 : 3; S.score = 0; S.over = false; S.t = 0; S.fl[0].a = S.fl[1].a = 0.5; S.flash = [0, 0, 0, 0, 0]; newBall(); }
const REST = 0.5, UP = -0.45, OMEGA = 22;
function flipSeg(i) { const dir = i === 0 ? 1 : -1, px = CX + (i === 0 ? -62 : 62), py = 486, a = S.fl[i].a; return [px, py, px + dir * Math.cos(a) * S.FL, py + Math.sin(a) * S.FL, dir]; }
function hitSeg(b, x1, y1, x2, y2, e, wvx = 0, wvy = 0) { const dx = x2 - x1, dy = y2 - y1, L2 = dx * dx + dy * dy; let t = Math.max(0, Math.min(1, ((b.x - x1) * dx + (b.y - y1) * dy) / L2)); const cx = x1 + dx * t, cy = y1 + dy * t; let nx = b.x - cx, ny = b.y - cy; const d = Math.hypot(nx, ny); if (d >= BR + 3 || d === 0) return false; nx /= d; ny /= d; b.x = cx + nx * (BR + 3); b.y = cy + ny * (BR + 3); const rv = (b.vx - wvx) * nx + (b.vy - wvy) * ny; if (rv < 0) { b.vx -= (1 + e) * rv * nx; b.vy -= (1 + e) * rv * ny; } return true; }
window.__game_def = {
  start: startGame, get S() { return S; }, newBall,
  update(dt) { S.t += dt; for (let i = 0; i < 5; i++) S.flash[i] = Math.max(0, S.flash[i] - dt * 4); const K = G.keys; S.fl[0].on = !!(K.KeyZ || K.ArrowLeft || K.KeyA || S.tl); S.fl[1].on = !!(K.Slash || K.ArrowRight || K.KeyD || S.tr);
    for (let i = 0; i < 2; i++) { const f = S.fl[i], tgt = f.on ? UP : REST; f.prev = f.a; const da = Math.max(-OMEGA * dt, Math.min(OMEGA * dt, tgt - f.a)); f.a += da; f.w = da / dt; }
    if (S.over || !S.b) return; const b = S.b; if (b.lane && b.vy === 0 && b.y >= 500) { if (K.Space || S.launch) { b.vy = -1150; S.launch = false; beep(200, 0.2, 'sawtooth', 0.12); } else return; }
    const n = 4, h = dt / n; for (let k = 0; k < n; k++) { b.vy += GRAV * h; b.x += b.vx * h; b.y += b.vy * h; const sp = Math.hypot(b.vx, b.vy); if (sp > 1300) { b.vx *= 1300 / sp; b.vy *= 1300 / sp; }
      for (const s of SEG) { if (s === SEG[4] && b.x > 632 && b.y > 160) { } hitSeg(b, s[0], s[1], s[2], s[3], 0.45); } if (b.x > 640) b.lane = true; else if (b.y < 180) b.lane = false;
      BUMP.forEach(([x, y, r], i) => { const dx = b.x - x, dy = b.y - y, d = Math.hypot(dx, dy); if (d < r + BR) { const nx = dx / d, ny = dy / d; b.x = x + nx * (r + BR); b.y = y + ny * (r + BR); const v = Math.max(Math.hypot(b.vx, b.vy), 400); b.vx = nx * Math.min(900, v + 200); b.vy = ny * Math.min(900, v + 200); S.score += 100; S.flash[i] = 1; beep(500 + i * 80, 0.08, 'square', 0.1); } });
      for (let i = 0; i < 2; i++) { const [x1, y1, x2, y2, dir] = flipSeg(i), f = S.fl[i]; hitSeg(b, x1, y1, x2, y2, 0.35, 0, Math.cos(f.a) * f.w * Math.abs(b.x - x1)); } }
    if (b.y > H + 30) { S.balls--; beep(120, 0.4, 'sawtooth', 0.15); if (S.balls <= 0) { S.over = true; S.b = null; const bt = G.best(S.mode, S.score); setTimeout(() => G.end('Game over', `<p>Score <b>${S.score}</b></p><p class="rec">${bt.isNew ? 'New best!' : 'Best: ' + bt.best}</p>`), 600); } else newBall(); } },
  onKey(c) { if (c === 'Space') S.launch = true; },
  onPointer(t, x, y, id) { S.ptr = S.ptr || {}; if (t === 'down') { S.launch = true; S.ptr[id] = x < W / 2 ? 'l' : 'r'; } else if (t === 'up') delete S.ptr[id]; const v = Object.values(S.ptr); S.tl = v.includes('l'); S.tr = v.includes('r'); },
  draw(g) { g.fillStyle = '#150f2b'; g.fillRect(0, 0, W, H); g.fillStyle = '#1f1740'; g.beginPath(); g.rect(TL, 20, TR - TL, 500); g.fill(); g.strokeStyle = '#8a6bff'; g.lineWidth = 4; g.lineCap = 'round'; for (const s of SEG) { g.beginPath(); g.moveTo(s[0], s[1]); g.lineTo(s[2], s[3]); g.stroke(); }
    BUMP.forEach(([x, y, r], i) => { g.fillStyle = S.flash[i] > 0 ? '#fff' : '#ff4d8a'; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.strokeStyle = '#ffd23f'; g.lineWidth = 4; g.stroke(); });
    g.strokeStyle = '#4dd9ff'; g.lineWidth = 12; for (let i = 0; i < 2; i++) { const [x1, y1, x2, y2] = flipSeg(i); g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke(); }
    if (S.b) { g.fillStyle = '#fff'; g.beginPath(); g.arc(S.b.x, S.b.y, BR, 0, 7); g.fill(); }
    g.fillStyle = '#fff'; g.font = '900 30px system-ui'; g.textAlign = 'left'; g.fillText(S.score, 30, 50); g.font = '700 18px system-ui'; g.fillStyle = '#fff9'; g.fillText('Balls: ' + S.balls, 30, 78); if (S.b && S.b.lane && S.b.vy === 0) { g.textAlign = 'center'; g.fillStyle = '#ffd23f'; g.fillText('Space / tap to launch', 480, 350); } }
};
