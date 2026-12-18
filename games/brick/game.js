const BW = 84, BH = 26, COLS = 11, OXB = (W - COLS * BW) / 2 + 0, TOP = 70, PY = H - 40;
const PAT = [
 r => r < 4, (r, c) => (r + c) % 2 === 0 && r < 5, (r, c) => r < 5 && (c < 2 || c > 8 || r % 2 === 0), (r, c) => r < 6 && Math.abs(c - 5) <= 5 - r, (r, c) => r < 6 && (c + r) % 3 !== 0];
const HUE = [0, 30, 55, 130, 200, 270];
const S = { br: [], balls: [], px: W / 2, pw: 130, lives: 3, score: 0, lv: 0, caps: [], stuck: true, over: false, mode: 'classic', wide: 0, tx: null, fx: [] };
function build(l) { S.br = []; for (let r = 0; r < 6; r++) for (let c = 0; c < COLS; c++) if (PAT[l % PAT.length](r, c)) S.br.push({ x: OXB + c * BW, y: TOP + r * (BH + 4), h: HUE[r], hp: 1 }); S.caps = []; S.wide = 0; S.pw = 130; resetBall(); }
function resetBall() { S.balls = [{ x: S.px, y: PY - 14, vx: 0, vy: 0 }]; S.stuck = true; }
function startGame(m) { S.mode = m; S.lives = 3; S.score = 0; S.lv = 0; S.over = false; S.px = W / 2; S.fx = []; build(0); }
function launch() { if (!S.stuck) return; const sp = S.mode === 'fast' ? 520 : 400; S.balls[0].vx = (Math.random() - 0.5) * 160; S.balls[0].vy = -sp; S.stuck = false; }
function lose() { S.lives--; beep(120, 0.4, 'sawtooth', 0.18, -40); if (S.lives <= 0) { S.over = true; const b = G.best(S.mode, S.score); setTimeout(() => G.end('Game over', `<p>Score <b>${S.score}</b> · level ${S.lv + 1}</p><p class="rec">${b.isNew ? 'New best!' : 'Best: ' + b.best}</p>`), 600); } else { S.caps = []; S.wide = 0; S.pw = 130; resetBall(); } }
window.__game_def = {
  start: startGame, get S() { return S; }, launch,
  update(dt) { if (S.over) return; const K = G.keys, sp = 620 * dt; if (K.ArrowLeft || K.KeyA) S.px -= sp; if (K.ArrowRight || K.KeyD) S.px += sp; if (S.tx !== null) S.px += Math.max(-sp * 2.5, Math.min(sp * 2.5, S.tx - S.px)); S.px = Math.max(S.pw / 2, Math.min(W - S.pw / 2, S.px)); if (S.wide > 0) { S.wide -= dt; if (S.wide <= 0) S.pw = 130; }
    if (K.Space) launch(); if (S.stuck) { S.balls[0].x = S.px; S.balls[0].y = PY - 14; }
    for (const b of S.balls) { if (S.stuck) break; b.x += b.vx * dt; b.y += b.vy * dt; if (b.x < 8) { b.x = 8; b.vx = Math.abs(b.vx); } if (b.x > W - 8) { b.x = W - 8; b.vx = -Math.abs(b.vx); } if (b.y < 8) { b.y = 8; b.vy = Math.abs(b.vy); }
      if (b.vy > 0 && b.y > PY - 16 && b.y < PY + 6 && Math.abs(b.x - S.px) < S.pw / 2 + 8) { const rel = (b.x - S.px) / (S.pw / 2), sp0 = Math.min(780, Math.hypot(b.vx, b.vy) + 6); b.vx = rel * sp0 * 0.8; b.vy = -Math.sqrt(Math.max(sp0 * sp0 - b.vx * b.vx, 4e4)); b.y = PY - 16; beep(440, 0.04, 'square', 0.08); }
      for (const r of S.br) { if (r.dead) continue; if (b.x + 7 > r.x && b.x - 7 < r.x + BW - 2 && b.y + 7 > r.y && b.y - 7 < r.y + BH) { r.dead = true; S.score += 10; const ox = Math.min(b.x + 7 - r.x, r.x + BW - b.x + 7), oy = Math.min(b.y + 7 - r.y, r.y + BH - b.y + 7); if (ox < oy) b.vx = -b.vx; else b.vy = -b.vy; beep(600 + (r.y % 5) * 60, 0.05, 'triangle', 0.1); if (Math.random() < 0.12) S.caps.push({ x: r.x + BW / 2, y: r.y, k: Math.random() < 0.5 ? 'W' : 'M' }); break; } } }
    S.br = S.br.filter(r => !r.dead); S.balls = S.balls.filter(b => b.y < H + 20); if (!S.balls.length && !S.stuck) lose();
    for (const c of S.caps) { c.y += 150 * dt; if (c.y > PY - 12 && c.y < PY + 12 && Math.abs(c.x - S.px) < S.pw / 2 + 12) { c.dead = true; beep(900, 0.1, 'triangle', 0.12); if (c.k === 'W') { S.pw = 200; S.wide = 12; } else if (S.balls.length < 6) { const b = S.balls[0]; for (const a of [-0.5, 0.5]) { const sp = Math.hypot(b.vx, b.vy), an = Math.atan2(b.vy, b.vx) + a; S.balls.push({ x: b.x, y: b.y, vx: Math.cos(an) * sp, vy: Math.sin(an) * sp }); } } } } S.caps = S.caps.filter(c => !c.dead && c.y < H + 20);
    if (!S.br.length && !S.over) { S.lv++; if (S.lv >= 5) { S.over = true; S.score += S.lives * 100; const b = G.best(S.mode, S.score); setTimeout(() => G.end('All levels cleared!', `<p>Score <b>${S.score}</b></p><p class="rec">${b.isNew ? 'New best!' : 'Best: ' + b.best}</p>`), 500); } else build(S.lv); } },
  onKey(c) { if (c === 'ArrowUp') launch(); },
  onPointer(t, x) { if (t === 'down') { S.tx = x; launch(); } else if (t === 'move') S.tx = x; else if (t === 'up') S.tx = null; },
  draw(g) { g.fillStyle = '#10152b'; g.fillRect(0, 0, W, H); if (!S.balls.length) return; for (const r of S.br) { g.fillStyle = `hsl(${r.h},75%,55%)`; g.beginPath(); g.roundRect(r.x, r.y, BW - 2, BH, 5); g.fill(); }
    g.fillStyle = '#fff'; g.beginPath(); g.roundRect(S.px - S.pw / 2, PY - 6, S.pw, 12, 6); g.fill(); for (const b of S.balls) { g.beginPath(); g.arc(b.x, b.y, 7, 0, 7); g.fill(); }
    for (const c of S.caps) { g.fillStyle = c.k === 'W' ? '#6dff8a' : '#ffd23f'; g.beginPath(); g.roundRect(c.x - 14, c.y - 9, 28, 18, 8); g.fill(); g.fillStyle = '#000'; g.font = '900 14px system-ui'; g.textAlign = 'center'; g.fillText(c.k, c.x, c.y + 5); }
    g.fillStyle = '#fff'; g.font = '800 22px system-ui'; g.textAlign = 'left'; g.fillText('Score ' + S.score, 24, 36); g.textAlign = 'center'; g.fillText('Level ' + (S.lv + 1), W / 2, 36); g.textAlign = 'right'; g.fillText('♥'.repeat(S.lives), W - 140, 36); if (S.stuck) { g.fillStyle = '#ffd23f'; g.textAlign = 'center'; g.fillText('Tap / Space to launch', W / 2, H - 80); } },
  menu() { },
};
