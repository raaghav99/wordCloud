const FY = 70, CY = H - 70, PX = 220;
const S = { y: CY - 18, vy: 0, dir: 1, obs: [], orbs: [], t: 0, dist: 0, sp: 340, score: 0, over: false, nx: 0, mode: 'normal', trail: [], gr: true };
function startGame(m) { S.mode = m; S.y = CY - 18; S.vy = 0; S.dir = 1; S.obs = []; S.orbs = []; S.t = 0; S.dist = 0; S.sp = m === 'hard' ? 430 : 340; S.score = 0; S.over = false; S.nx = 600; S.trail = []; }
function flip() { if (S.over || !S.gr) return; S.dir = -S.dir; S.gr = false; S.vy = S.dir * 120; beep(S.dir > 0 ? 300 : 420, 0.08, 'square', 0.1); }
function spawn() { const x = S.nx, top = G.rnd() < 0.5, k = G.rnd();
  if (k < 0.55) { const w = 36 + G.rnd() * 30; S.obs.push({ x, w, h: 34 + G.rnd() * 24, top, spike: true }); }
  else if (k < 0.85) { S.obs.push({ x, w: 60, h: 60 + G.rnd() * 40, top, spike: false }); if (G.rnd() < 0.5) S.orbs.push({ x: x + 30, y: top ? CY - 40 : FY + 40 }); }
  else { S.orbs.push({ x, y: top ? FY + 30 : CY - 30 }, { x: x + 40, y: top ? FY + 30 : CY - 30 }); }
  S.nx += (S.mode === 'hard' ? 260 : 330) + G.rnd() * 240 + S.sp * 0.25; }
function die() { S.over = true; beep(100, 0.5, 'sawtooth', 0.2, -40); const sc = Math.floor(S.score); const b = G.best(S.mode, sc); setTimeout(() => G.end('Crashed!', `<p><b>${sc}</b> points</p><p class="rec">${b.isNew ? 'New best!' : 'Best: ' + b.best}</p>`), 700); }
window.__game_def = {
  start: startGame, get S() { return S; }, flip,
  update(dt) { if (S.over) return; S.t += dt; S.sp = Math.min(760, S.sp + dt * 7); const dx = S.sp * dt; S.dist += dx; S.score += dx * 0.05;
    S.vy += S.dir * 2600 * dt; S.y += S.vy * dt; const r = 16; if (S.y > CY - r) { S.y = CY - r; S.vy = 0; if (S.dir > 0) S.gr = true; } if (S.y < FY + r) { S.y = FY + r; S.vy = 0; if (S.dir < 0) S.gr = true; }
    while (S.nx - S.dist < W + 100) spawn(); S.trail.push([S.dist, S.y]); if (S.trail.length > 14) S.trail.shift();
    for (const o of S.obs) { const ox = o.x - S.dist + PX, oy0 = o.top ? FY : CY - o.h, oy1 = o.top ? FY + o.h : CY; const w = o.spike ? o.w * 0.6 : o.w, xx = ox + (o.w - w) / 2; if (PX + r - 3 > xx && PX - r + 3 < xx + w && S.y + r - 3 > oy0 && S.y - r + 3 < oy1) { die(); return; } }
    for (const o of S.orbs) if (!o.got && Math.hypot(o.x - S.dist + PX - PX, o.y - S.y) < 26) { o.got = true; S.score += 10; beep(880, 0.07, 'triangle', 0.12); }
    S.obs = S.obs.filter(o => o.x - S.dist > -150); S.orbs = S.orbs.filter(o => !o.got && o.x - S.dist > -50); },
  onKey(c) { if (c === 'Space' || c === 'ArrowUp' || c === 'ArrowDown' || c === 'KeyW') flip(); },
  onPointer(t) { if (t === 'down') flip(); },
  draw(g) { g.fillStyle = '#10081f'; g.fillRect(0, 0, W, H); for (let i = 0; i < 40; i++) { const x = ((i * 137 - S.dist * (0.1 + (i % 3) * 0.05)) % W + W) % W; g.fillStyle = '#ffffff22'; g.fillRect(x, (i * 71) % H, 2, 2); }
    g.fillStyle = '#2b1b55'; g.fillRect(0, 0, W, FY); g.fillRect(0, CY, W, H - CY); g.fillStyle = '#9b6bff'; g.fillRect(0, FY - 3, W, 3); g.fillRect(0, CY, W, 3);
    for (const o of S.obs) { const x = o.x - S.dist + PX; g.fillStyle = o.spike ? '#ff4d6d' : '#4dd2ff'; if (o.spike) { g.beginPath(); if (o.top) { g.moveTo(x, FY); g.lineTo(x + o.w, FY); g.lineTo(x + o.w / 2, FY + o.h); } else { g.moveTo(x, CY); g.lineTo(x + o.w, CY); g.lineTo(x + o.w / 2, CY - o.h); } g.fill(); } else g.fillRect(x, o.top ? FY : CY - o.h, o.w, o.h); }
    for (const o of S.orbs) { g.fillStyle = '#ffd23f'; g.beginPath(); g.arc(o.x - S.dist, o.y, 9, 0, 7); g.fill(); }
    S.trail.forEach(([d, y], i) => { g.fillStyle = `rgba(109,255,138,${i / 40})`; g.fillRect(PX - (S.dist - d), y - 8, 8, 16); });
    g.fillStyle = '#6dff8a'; g.beginPath(); g.roundRect(PX - 16, S.y - 16, 32, 32, 8); g.fill(); g.fillStyle = '#10081f'; g.fillRect(PX + 2, S.y - 6, 6, 6);
    g.fillStyle = '#fff'; g.font = '900 34px system-ui'; g.textAlign = 'center'; g.fillText(Math.floor(S.score), W / 2, 44); const b = G.getBest(S.mode); if (b) { g.font = '700 16px system-ui'; g.fillStyle = '#fff9'; g.fillText('Best ' + b, W / 2, H - 24); } },
  menu() { const b = G.getBest('normal'); document.getElementById('bestline').textContent = b ? 'Best normal: ' + b : ''; },
};
