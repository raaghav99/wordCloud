const S = { sh: [], rocks: [], bl: [], score: [0, 0], mode: 'easy', over: false, pause: 0, msg: '', fx: [], t: 0, tp: null };
const wrap = o => { o.x = (o.x + W) % W; o.y = (o.y + H) % H; };
function ship(x, y, a, c, bot) { return { x, y, vx: 0, vy: 0, a, c, bot, alive: true, cd: 0, inv: 1.5, rot: 0, thr: false, fire: false }; }
function roundStart() { S.sh = [ship(160, H / 2, 0, '#ff8a4d', false), ship(W - 160, H / 2, Math.PI, '#4dd2ff', S.mode !== '2p')]; S.rocks = []; S.bl = []; S.fx = []; for (let i = 0; i < 6; i++) { const a = G.rnd() * 6.28, y = 60 + G.rnd() * (H - 120), x = W / 2 + (G.rnd() - 0.5) * 200; S.rocks.push({ x, y, vx: Math.cos(a) * 40, vy: Math.sin(a) * 40, r: i < 3 ? 34 : 22 }); } S.pause = 1; S.msg = ''; }
function startGame(m) { S.mode = m; S.score = [0, 0]; S.over = false; S.tp = null; roundStart(); }
function shoot(s) { if (!s.alive || s.cd > 0) return; s.cd = 0.35; S.bl.push({ x: s.x + Math.cos(s.a) * 18, y: s.y + Math.sin(s.a) * 18, vx: s.vx + Math.cos(s.a) * 480, vy: s.vy + Math.sin(s.a) * 480, t: 1.3, o: S.sh.indexOf(s) }); beep(700, 0.06, 'square', 0.07); }
function kill(i) { const s = S.sh[i]; if (!s.alive || s.inv > 0) return; s.alive = false; for (let k = 0; k < 14; k++) S.fx.push({ x: s.x, y: s.y, vx: (G.rnd() - 0.5) * 240, vy: (G.rnd() - 0.5) * 240, t: 0 }); beep(110, 0.4, 'sawtooth', 0.2, -40);
  const o = 1 - i; if (S.sh[o].alive || true) { if (S.sh[o].alive) { S.score[o]++; S.pause = 1.8; S.msg = (o === 0 ? (S.mode === '2p' ? 'Player 1' : 'You') : (S.mode === '2p' ? 'Player 2' : 'Bot')) + ' scores!'; } else { S.pause = 1.8; S.msg = 'Both down!'; } }
  if (S.score[o] >= 3 && S.sh[o].alive) { S.over = true; setTimeout(() => { if (S.mode === '2p') G.end('Player ' + (o + 1) + ' wins!', `<p>${S.score[0]} – ${S.score[1]}</p><p class="rec">${G.rec(true)}</p>`); else G.end(o === 0 ? 'You win!' : 'Bot wins', `<p>${S.score[0]} – ${S.score[1]}</p><p class="rec">${G.rec(o === 0)}</p>`); }, 900); } }
function split(r) { S.fx.push({ x: r.x, y: r.y, vx: 0, vy: 0, t: 0.3 }); if (r.r > 24) for (let k = 0; k < 2; k++) { const a = G.rnd() * 6.28; S.rocks.push({ x: r.x, y: r.y, vx: Math.cos(a) * 70, vy: Math.sin(a) * 70, r: 18 }); } beep(200, 0.1, 'triangle', 0.1); }
function ai(s, o, dt) { const lv = S.mode === 'hard' ? 1 : 0.5; let dx = o.x - s.x, dy = o.y - s.y; if (Math.abs(dx) > W / 2) dx -= Math.sign(dx) * W; if (Math.abs(dy) > H / 2) dy -= Math.sign(dy) * H;
  let ta = Math.atan2(dy, dx), avoid = null; for (const r of S.rocks) { let rx = r.x - s.x, ry = r.y - s.y; if (Math.abs(rx) > W / 2) rx -= Math.sign(rx) * W; if (Math.abs(ry) > H / 2) ry -= Math.sign(ry) * H; if (Math.hypot(rx, ry) < r.r + 70) avoid = Math.atan2(-ry, -rx); }
  if (avoid !== null) ta = avoid; let d = ta - s.a; d = Math.atan2(Math.sin(d), Math.cos(d)); s.rot = Math.abs(d) < 0.05 ? 0 : Math.sign(d); const dist = Math.hypot(dx, dy); s.thr = avoid !== null ? Math.abs(d) < 0.8 : dist > 220 * (2 - lv) && Math.abs(d) < 0.6 && Math.hypot(s.vx, s.vy) < 150;
  s.fire = avoid === null && Math.abs(d) < 0.12 / lv + 0.04 && dist < 420 && G.rnd() < dt * 6 * lv; }
window.__game_def = {
  start: startGame, get S() { return S; }, shoot, kill,
  update(dt) { S.t += dt; S.fx.forEach(f => { f.t += dt; f.x += f.vx * dt; f.y += f.vy * dt; }); S.fx = S.fx.filter(f => f.t < 0.8); if (S.over) return; if (S.pause > 0 && S.sh.some(s => !s.alive)) { S.pause -= dt; if (S.pause <= 0) roundStart(); return; } if (S.pause > 0) { S.pause -= dt; }
    const K = G.keys, [a, b] = S.sh; a.rot = (K.KeyD ? 1 : 0) - (K.KeyA ? 1 : 0); a.thr = !!K.KeyW; a.fire = !!K.Space; if (S.tp) { a.rot = S.tp.rot; a.thr = S.tp.thr; a.fire = S.tp.fire; }
    if (S.mode === '2p') { b.rot = (K.ArrowRight ? 1 : 0) - (K.ArrowLeft ? 1 : 0); b.thr = !!K.ArrowUp; b.fire = !!K.Enter; } else if (b.alive && a.alive) ai(b, a, dt);
    for (const s of S.sh) { if (!s.alive) continue; s.a += s.rot * 3.6 * dt; if (s.thr) { s.vx += Math.cos(s.a) * 260 * dt; s.vy += Math.sin(s.a) * 260 * dt; } const sp = Math.hypot(s.vx, s.vy); if (sp > 300) { s.vx *= 300 / sp; s.vy *= 300 / sp; } s.vx *= Math.pow(0.7, dt); s.vy *= Math.pow(0.7, dt); s.x += s.vx * dt; s.y += s.vy * dt; wrap(s); s.cd -= dt; s.inv -= dt; if (s.fire && S.pause <= 0) shoot(s); }
    for (const r of S.rocks) { r.x += r.vx * dt; r.y += r.vy * dt; wrap(r); }
    for (const q of S.bl) { q.x += q.vx * dt; q.y += q.vy * dt; wrap(q); q.t -= dt; }
    for (const q of S.bl) { for (const r of S.rocks) if (!r.dead && Math.hypot(q.x - r.x, q.y - r.y) < r.r) { r.dead = true; q.t = 0; split(r); } if (q.t > 0) S.sh.forEach((s, i) => { if (s.alive && i !== q.o && Math.hypot(q.x - s.x, q.y - s.y) < 14) { q.t = 0; kill(i); } }); }
    S.rocks = S.rocks.filter(r => !r.dead); S.bl = S.bl.filter(q => q.t > 0);
    S.sh.forEach((s, i) => { if (s.alive && s.inv <= 0) for (const r of S.rocks) if (Math.hypot(s.x - r.x, s.y - r.y) < r.r + 10) { kill(i); break; } });
    while (S.rocks.length < 4) { const e = G.rnd() < 0.5; S.rocks.push({ x: e ? 0 : G.rnd() * W, y: e ? G.rnd() * H : 0, vx: (G.rnd() - 0.5) * 80, vy: (G.rnd() - 0.5) * 80, r: 30 }); } },
  onKey() { },
  onPointer(t, x, y) { if (t === 'down') { if (x > W - 220) S.tp = { ...(S.tp || { rot: 0, thr: false }), fire: true, fid: 1 }; else S.tp = { ...(S.tp || {}), x0: x, y0: y, rot: 0, thr: false, fire: S.tp ? S.tp.fire : false }; } else if (t === 'move' && S.tp && S.tp.x0 !== undefined && x < W - 220) { const dx = x - S.tp.x0, dy = y - S.tp.y0; S.tp.rot = Math.abs(dx) > 14 ? Math.sign(dx) : 0; S.tp.thr = dy < -14; } else if (t === 'up') { S.tp = null; } },
  draw(g) { g.fillStyle = '#05060f'; g.fillRect(0, 0, W, H); if (!S.sh.length) return;
    g.strokeStyle = '#9fb3d9'; g.lineWidth = 2; for (const r of S.rocks) { g.beginPath(); for (let k = 0; k < 9; k++) { const a = k / 9 * 6.283, rr = r.r * (0.85 + 0.15 * Math.sin(k * 5 + r.r)); g.lineTo(r.x + Math.cos(a) * rr, r.y + Math.sin(a) * rr); } g.closePath(); g.stroke(); }
    for (const q of S.bl) { g.fillStyle = S.sh[q.o].c; g.beginPath(); g.arc(q.x, q.y, 3, 0, 7); g.fill(); }
    for (const s of S.sh) { if (!s.alive) continue; if (s.inv > 0 && Math.floor(S.t * 10) % 2) continue; g.save(); g.translate(s.x, s.y); g.rotate(s.a); g.strokeStyle = s.c; g.lineWidth = 3; g.beginPath(); g.moveTo(16, 0); g.lineTo(-12, -10); g.lineTo(-6, 0); g.lineTo(-12, 10); g.closePath(); g.stroke(); if (s.thr) { g.strokeStyle = '#ffd23f'; g.beginPath(); g.moveTo(-8, -4); g.lineTo(-20, 0); g.lineTo(-8, 4); g.stroke(); } g.restore(); }
    for (const f of S.fx) { g.fillStyle = `rgba(255,200,100,${1 - f.t / 0.8})`; g.fillRect(f.x, f.y, 3, 3); }
    g.fillStyle = '#fff'; g.font = '900 36px system-ui'; g.textAlign = 'center'; g.fillText(`${S.score[0]}  –  ${S.score[1]}`, W / 2, 42); if (S.msg) { g.fillStyle = '#ffd23f'; g.font = '900 30px system-ui'; g.fillText(S.msg, W / 2, H - 30); } },
  menu() { },
};
