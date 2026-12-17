const MR = 34, PR = 20, GOAL = 190, WIN = 7, M = 24;
const S = { p: null, m: [null, null], score: [0, 0], mode: 'easy', serve: 0, pause: 0, over: false, tgt: [null, null], touch: {}, t: 0, msg: '', trail: [] };
function resetPuck(dir) { S.p = { x: W / 2, y: H / 2, vx: 0, vy: 0 }; S.m[0] = { x: 120, y: H / 2, vx: 0, vy: 0 }; S.m[1] = { x: W - 120, y: H / 2, vx: 0, vy: 0 }; S.tgt = [{ x: 120, y: H / 2 }, { x: W - 120, y: H / 2 }]; S.serve = dir; S.pause = 0.9; S.trail = []; }
function startGame(m) { S.mode = m; S.score = [0, 0]; S.over = false; S.t = 0; S.msg = ''; S.touch = {}; resetPuck(Math.random() < 0.5 ? 0 : 1); }
function moveMallet(i, dt) { const mm = S.m[i], t = S.tgt[i]; const minX = i ? W / 2 + MR : M + MR, maxX = i ? W - M - MR : W / 2 - MR; const tx = Math.max(minX, Math.min(maxX, t.x)), ty = Math.max(M + MR, Math.min(H - M - MR, t.y)); const dx = tx - mm.x, dy = ty - mm.y, d = Math.hypot(dx, dy), sp = Math.min(d / dt, 1500); const nx = d > 0.001 ? dx / d : 0, ny = d > 0.001 ? dy / d : 0; mm.vx = nx * sp; mm.vy = ny * sp; mm.x += mm.vx * dt; mm.y += mm.vy * dt; }
function bot(dt) { const hard = S.mode === 'hard', p = S.p, mm = S.m[1], t = S.tgt[1], k = Math.min(1, dt * (hard ? 12 : 6.5)); let tx = W - 120, ty = H / 2 + (p.y - H / 2) * 0.5;
  const slow = Math.hypot(p.vx, p.vy) < (hard ? 230 : 150), lo = M + PR, hi = H - M - PR, r = hi - lo;
  if (p.x > W / 2 - 20 && slow) { if (mm.x > p.x + 25 && Math.abs(mm.y - p.y) < (hard ? 36 : 48)) { tx = p.x - 90; ty = p.y + (H / 2 - p.y) * 0.18; } else { tx = Math.min(W - M - MR, p.x + 58); ty = p.y; } }
  else if (p.vx > 20 && p.x > W / 2 - 120) { const tt = (W - 115 - p.x) / p.vx; let y = p.y + p.vy * tt * (hard ? 1 : 0.8); const u = (((y - lo) % (2 * r)) + 2 * r) % (2 * r); y = lo + (u > r ? 2 * r - u : u); tx = W - 115; ty = y; }
  t.x += (tx - t.x) * k; t.y += (ty - t.y) * k; }
function collideMallet(i) { const mm = S.m[i], p = S.p, dx = p.x - mm.x, dy = p.y - mm.y, d = Math.hypot(dx, dy), md = MR + PR; if (d < md && d > 0.001) { const nx = dx / d, ny = dy / d; p.x = mm.x + nx * md; p.y = mm.y + ny * md; const rvx = p.vx - mm.vx, rvy = p.vy - mm.vy, vn = rvx * nx + rvy * ny; if (vn < 0) { p.vx -= 1.9 * vn * nx; p.vy -= 1.9 * vn * ny; } const sp = Math.hypot(p.vx, p.vy); if (sp > 1500) { p.vx *= 1500 / sp; p.vy *= 1500 / sp; } if (sp > 80) beep(220 + Math.min(500, sp / 3), 0.05, 'triangle', 0.1); } }
function goal(side) { S.score[side]++; beep(side === 0 && S.mode !== '2p' ? 880 : 200, 0.3, 'square', 0.14); S.msg = S.mode === '2p' ? ['Left', 'Right'][side] + ' scores!' : side === 0 ? 'GOAL!' : 'Bot scores'; if (S.score[side] >= WIN) { S.over = true; const won = side === 0 || S.mode === '2p'; setTimeout(() => G.end(S.mode === '2p' ? (side ? 'Right player wins!' : 'Left player wins!') : (side === 0 ? 'You win!' : 'Bot wins'), `<p><b>${S.score[0]} – ${S.score[1]}</b></p>` + (S.mode === '2p' ? '' : `<p class="rec">${G.rec(side === 0)}</p>`)), 800); } else resetPuck(1 - side); }
window.__game_def = {
  start: startGame, get S() { return S; },
  update(dt) { S.t += dt; if (S.pause > 0) { S.pause -= dt; S.msg = S.pause > 0 ? S.msg : ''; if (S.pause > 0) { const K = G.keys; } }
    const K = G.keys, sp = 700 * dt; if (S.mode !== 'bot') { } if (K.KeyW || K.KeyS || K.KeyA || K.KeyD) { S.tgt[0].x += ((K.KeyD ? 1 : 0) - (K.KeyA ? 1 : 0)) * sp; S.tgt[0].y += ((K.KeyS ? 1 : 0) - (K.KeyW ? 1 : 0)) * sp; }
    if (S.mode === '2p') { if (K.ArrowUp || K.ArrowDown || K.ArrowLeft || K.ArrowRight) { S.tgt[1].x += ((K.ArrowRight ? 1 : 0) - (K.ArrowLeft ? 1 : 0)) * sp; S.tgt[1].y += ((K.ArrowDown ? 1 : 0) - (K.ArrowUp ? 1 : 0)) * sp; } } else bot(dt);
    moveMallet(0, dt); moveMallet(1, dt); if (S.pause > 0 || S.over) return;
    const p = S.p, sub = 4; for (let s = 0; s < sub; s++) { const h = dt / sub; p.x += p.vx * h; p.y += p.vy * h; collideMallet(0); collideMallet(1);
      if (p.y < M + PR) { p.y = M + PR; p.vy = Math.abs(p.vy) * 0.92; } if (p.y > H - M - PR) { p.y = H - M - PR; p.vy = -Math.abs(p.vy) * 0.92; }
      const inGoal = Math.abs(p.y - H / 2) < GOAL / 2 - 6;
      if (p.x < M + PR) { if (inGoal && p.x < M - PR / 2) { goal(1); return; } if (!inGoal) { p.x = M + PR; p.vx = Math.abs(p.vx) * 0.92; } }
      if (p.x > W - M - PR) { if (inGoal && p.x > W - M + PR / 2) { goal(0); return; } if (!inGoal) { p.x = W - M - PR; p.vx = -Math.abs(p.vx) * 0.92; } } }
    const f = Math.max(0, 1 - 0.45 * dt); p.vx *= f; p.vy *= f; S.trail.push({ x: p.x, y: p.y }); if (S.trail.length > 10) S.trail.shift(); },
  onPointer(t, x, y, id) { if (t === 'down') { const side = S.mode === '2p' ? (x < W / 2 ? 0 : 1) : 0; S.touch[id] = side; } if (t === 'down' || t === 'move') { const side = S.touch[id]; if (side == null) { if (S.mode !== '2p') S.tgt[0] = { x, y }; return; } S.tgt[side] = { x, y }; } if (t === 'up') delete S.touch[id]; },
  draw(g) { g.fillStyle = '#0d3b52'; g.fillRect(0, 0, W, H); g.strokeStyle = '#ffffff55'; g.lineWidth = 4; g.strokeRect(M, M, W - 2 * M, H - 2 * M); g.beginPath(); g.moveTo(W / 2, M); g.lineTo(W / 2, H - M); g.stroke(); g.beginPath(); g.arc(W / 2, H / 2, 70, 0, 7); g.stroke();
    g.fillStyle = '#05222f'; g.fillRect(M - 14, H / 2 - GOAL / 2, 16, GOAL); g.fillRect(W - M - 2, H / 2 - GOAL / 2, 16, GOAL); g.strokeStyle = '#ffd23f88'; g.lineWidth = 4; g.beginPath(); g.moveTo(M, H / 2 - GOAL / 2); g.lineTo(M, H / 2 + GOAL / 2); g.moveTo(W - M, H / 2 - GOAL / 2); g.lineTo(W - M, H / 2 + GOAL / 2); g.stroke();
    if (!S.p) return; S.trail.forEach((q, i) => { g.fillStyle = `rgba(255,255,255,${i / 40})`; g.beginPath(); g.arc(q.x, q.y, PR * 0.7, 0, 7); g.fill(); });
    g.fillStyle = '#fff'; g.beginPath(); g.arc(S.p.x, S.p.y, PR, 0, 7); g.fill(); g.fillStyle = '#222'; g.beginPath(); g.arc(S.p.x, S.p.y, PR * 0.55, 0, 7); g.fill();
    [['#ff4d6d', S.m[0]], ['#2ec4ff', S.m[1]]].forEach(([c, m]) => { g.fillStyle = c; g.beginPath(); g.arc(m.x, m.y, MR, 0, 7); g.fill(); g.fillStyle = '#0004'; g.beginPath(); g.arc(m.x, m.y, MR * 0.6, 0, 7); g.fill(); g.fillStyle = '#fff5'; g.beginPath(); g.arc(m.x - 8, m.y - 8, 8, 0, 7); g.fill(); });
    g.font = '900 46px system-ui'; g.textAlign = 'center'; g.fillStyle = '#ff4d6d'; g.fillText(S.score[0], W / 2 - 120, 80); g.fillStyle = '#2ec4ff'; g.fillText(S.score[1], W / 2 + 120, 80); if (S.msg && S.pause > 0) { g.fillStyle = '#fff'; g.font = '900 34px system-ui'; g.fillText(S.msg, W / 2, H / 2 - 100); } },
  menu() { },
};
