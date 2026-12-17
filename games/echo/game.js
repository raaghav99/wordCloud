const PH = 90, PW = 14, PX = 30, MAXB = 5;
const S = { y: [H / 2, H / 2], balls: [], echo: [], score: [0, 0], mode: 'easy', over: false, pause: 0, tp: [null, null], t: 0, msg: '' };
function serve(dir) { S.balls = [{ x: W / 2, y: H / 2, vx: 330 * dir, vy: (G.rnd() - 0.5) * 240, echo: false, tr: [] }]; S.echo = []; S.pause = 0.9; }
function startGame(m) { S.mode = m; S.score = [0, 0]; S.over = false; S.y = [H / 2, H / 2]; S.t = 0; S.tp = [null, null]; serve(G.rnd() < 0.5 ? 1 : -1); }
function point(w) { S.score[w]++; beep(w === 0 ? 700 : 300, 0.2, 'triangle', 0.14); if (S.score[w] >= 7) { S.over = true; setTimeout(() => { if (S.mode === '2p') G.end('Player ' + (w + 1) + ' wins!', `<p>${S.score[0]} – ${S.score[1]}</p><p class="rec">${G.rec(true)}</p>`); else G.end(w === 0 ? 'You win!' : 'Bot wins', `<p>${S.score[0]} – ${S.score[1]}</p><p class="rec">${G.rec(w === 0)}</p>`); }, 700); } }
function hit(b, side) { const p = S.y[side], rel = (b.y - p) / (PH / 2); const sp = Math.min(760, Math.hypot(b.vx, b.vy) * 1.05 + 8), ang = rel * 0.9; b.vx = (side === 0 ? 1 : -1) * Math.cos(ang) * sp; b.vy = Math.sin(ang) * sp; b.x = side === 0 ? PX + PW + 8 : W - PX - PW - 8; beep(side ? 420 : 520, 0.06, 'square', 0.1);
  if (S.balls.length + S.echo.length < MAXB) S.echo.push({ t: 1.4, side, vx: b.vx, vy: b.vy }); }
window.__game_def = {
  start: startGame, get S() { return S; }, hit,
  update(dt) { S.t += dt; if (S.over) return; const K = G.keys, sp = 420 * dt;
    let d0 = (K.KeyS || (S.mode !== '2p' && K.ArrowDown) ? 1 : 0) - (K.KeyW || (S.mode !== '2p' && K.ArrowUp) ? 1 : 0); S.y[0] += d0 * sp; if (S.tp[0] !== null) S.y[0] += Math.max(-sp, Math.min(sp, S.tp[0] - S.y[0]));
    if (S.mode === '2p') { S.y[1] += ((K.ArrowDown ? 1 : 0) - (K.ArrowUp ? 1 : 0)) * sp; if (S.tp[1] !== null) S.y[1] += Math.max(-sp, Math.min(sp, S.tp[1] - S.y[1])); }
    else { let tgt = H / 2, bx = -1; for (const b of S.balls) if (b.vx > 0 && b.x > bx) { bx = b.x; tgt = b.y; } const lvl = S.mode === 'hard' ? 380 : 230, err = S.mode === 'hard' ? 6 : 28; const dd = tgt + Math.sin(S.t * 1.7) * err - S.y[1]; S.y[1] += Math.max(-lvl * dt, Math.min(lvl * dt, dd)); }
    S.y = S.y.map(v => Math.max(PH / 2, Math.min(H - PH / 2, v)));
    if (S.pause > 0) { S.pause -= dt; return; }
    for (const e of S.echo) e.t -= dt; for (const e of S.echo.filter(e => e.t <= 0)) { if (S.balls.length < MAXB) S.balls.push({ x: e.side === 0 ? PX + PW + 8 : W - PX - PW - 8, y: S.y[e.side], vx: e.vx, vy: e.vy, echo: true, tr: [] }); beep(900, 0.05, 'sine', 0.08); } S.echo = S.echo.filter(e => e.t > 0);
    for (const b of S.balls) { b.x += b.vx * dt; b.y += b.vy * dt; b.tr.push([b.x, b.y]); if (b.tr.length > 8) b.tr.shift(); if (b.y < 8) { b.y = 8; b.vy = Math.abs(b.vy); } if (b.y > H - 8) { b.y = H - 8; b.vy = -Math.abs(b.vy); }
      if (b.vx < 0 && b.x < PX + PW + 8 && b.x > PX - 4 && Math.abs(b.y - S.y[0]) < PH / 2 + 8) hit(b, 0); else if (b.vx > 0 && b.x > W - PX - PW - 8 && b.x < W - PX + 4 && Math.abs(b.y - S.y[1]) < PH / 2 + 8) hit(b, 1);
      if (b.x < -10) { b.dead = true; point(1); } else if (b.x > W + 10) { b.dead = true; point(0); } }
    S.balls = S.balls.filter(b => !b.dead); if (!S.balls.length && !S.over) serve(S.score[0] + S.score[1] & 1 ? 1 : -1); },
  onKey() { },
  onPointer(t, x, y, id) { const side = x < W / 2 ? 0 : 1; if (t === 'down' || t === 'move') { if (S.mode === '2p') S.tp[side] = y; else S.tp[0] = y; } else if (t === 'up') S.tp = [null, null]; },
  draw(g) { g.fillStyle = '#0b0b1a'; g.fillRect(0, 0, W, H); g.fillStyle = '#ffffff18'; for (let y = 10; y < H; y += 28) g.fillRect(W / 2 - 2, y, 4, 14);
    for (const e of S.echo) { const x = e.side === 0 ? PX + PW + 8 : W - PX - PW - 8; g.strokeStyle = `rgba(180,140,255,${0.4 + 0.4 * Math.sin(S.t * 20)})`; g.lineWidth = 2; g.beginPath(); g.arc(x, S.y[e.side], 10 + e.t * 12, 0, 7); g.stroke(); }
    g.fillStyle = '#ff8a4d'; g.fillRect(PX, S.y[0] - PH / 2, PW, PH); g.fillStyle = '#4dd2ff'; g.fillRect(W - PX - PW, S.y[1] - PH / 2, PW, PH);
    for (const b of S.balls) { b.tr.forEach((p, i) => { g.fillStyle = (b.echo ? 'rgba(180,140,255,' : 'rgba(255,255,255,') + i / 20 + ')'; g.beginPath(); g.arc(p[0], p[1], 7, 0, 7); g.fill(); }); g.fillStyle = b.echo ? '#b18cff' : '#fff'; g.beginPath(); g.arc(b.x, b.y, 8, 0, 7); g.fill(); }
    g.fillStyle = '#fff'; g.font = '900 54px system-ui'; g.textAlign = 'center'; g.fillText(S.score[0], W / 2 - 70, 70); g.fillText(S.score[1], W / 2 + 70, 70); },
  menu() { },
};
