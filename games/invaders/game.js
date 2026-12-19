const COLS = 10, ROWS = 5;
const S = { ships: [], inv: [], bl: [], eb: [], dir: 1, sp: 40, wave: 1, lives: 3, score: 0, mode: 'solo', over: false, t: 0, fx: [], eT: 1, tp: null, drop: 0, ufo: null };
function wave() { S.inv = []; for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) S.inv.push({ x: 150 + c * 62, y: 70 + r * 44, r, alive: true }); S.dir = 1; S.sp = 30 + S.wave * 6; S.eb = []; S.bl = []; S.eT = 1; }
function startGame(m) { S.mode = m; S.ships = m === 'coop' ? [{ x: W / 3, cd: 0, inv: 0, c: '#6dff8a' }, { x: 2 * W / 3, cd: 0, inv: 0, c: '#4dd2ff' }] : [{ x: W / 2, cd: 0, inv: 0, c: '#6dff8a' }]; S.wave = 1; S.lives = m === 'coop' ? 5 : 3; S.score = 0; S.over = false; S.t = 0; S.fx = []; S.tp = null; S.ufo = null; wave(); }
function fire(i) { const s = S.ships[i]; if (!s || s.cd > 0 || S.over) return; s.cd = 0.4; S.bl.push({ x: s.x, y: H - 60, o: i }); beep(800, 0.05, 'square', 0.08); }
function hitShip(i) { const s = S.ships[i]; if (s.inv > 0) return; s.inv = 1.5; S.lives--; S.fx.push({ x: s.x, y: H - 40, t: 0 }); beep(100, 0.4, 'sawtooth', 0.2, -40); if (S.lives <= 0) { S.over = true; const b = G.best(S.mode, S.score); setTimeout(() => G.end('Earth has fallen', `<p>Score <b>${S.score}</b> · wave ${S.wave}</p><p class="rec">${b.isNew ? 'New best!' : 'Best: ' + b.best}</p>`), 700); } }
window.__game_def = {
  start: startGame, get S() { return S; }, fire, hitShip,
  update(dt) { S.t += dt; S.fx.forEach(f => f.t += dt); S.fx = S.fx.filter(f => f.t < 0.8); if (S.over) return; const K = G.keys;
    S.ships.forEach((s, i) => { s.cd -= dt; s.inv -= dt; let d = 0, f = false; if (i === 0) { d = (K.KeyD || (S.mode === 'solo' && K.ArrowRight) ? 1 : 0) - (K.KeyA || (S.mode === 'solo' && K.ArrowLeft) ? 1 : 0); f = K.Space || (S.mode === 'solo' && K.Enter); } else { d = (K.ArrowRight ? 1 : 0) - (K.ArrowLeft ? 1 : 0); f = K.Enter; } s.x += d * 330 * dt; if (i === 0 && S.tp) { s.x += Math.max(-420 * dt, Math.min(420 * dt, S.tp.x - s.x)); f = true; } s.x = Math.max(24, Math.min(W - 24, s.x)); if (f) fire(i); });
    const alive = S.inv.filter(v => v.alive), sp = S.sp * (1 + (1 - alive.length / (COLS * ROWS)) * 2.2); let edge = false; for (const v of alive) { v.x += S.dir * sp * dt; if (v.x < 30 || v.x > W - 30) edge = true; } if (edge) { S.dir = -S.dir; for (const v of alive) { v.y += 20; v.x += S.dir * 4; } }
    S.eT -= dt; if (S.eT <= 0 && alive.length) { S.eT = Math.max(0.35, 1.1 - S.wave * 0.06) * (0.6 + Math.random() * 0.8); const cols = {}; for (const v of alive) { const c = Math.round((v.x - 150) / 62); if (!cols[c] || v.y > cols[c].y) cols[c] = v; } const ks = Object.values(cols), v = ks[Math.floor(Math.random() * ks.length)]; S.eb.push({ x: v.x, y: v.y + 12 }); }
    for (const b of S.bl) { b.y -= 560 * dt; for (const v of alive) if (v.alive && Math.abs(b.x - v.x) < 20 && Math.abs(b.y - v.y) < 16) { v.alive = false; b.y = -99; S.score += 10 + (ROWS - v.r) * 5; S.fx.push({ x: v.x, y: v.y, t: 0 }); beep(300 + v.r * 80, 0.08, 'triangle', 0.1); } if (S.ufo && Math.abs(b.x - S.ufo.x) < 26 && Math.abs(b.y - 40) < 14) { S.score += 100; S.ufo = null; b.y = -99; beep(1000, 0.3, 'triangle', 0.15); } } S.bl = S.bl.filter(b => b.y > -20);
    for (const b of S.eb) { b.y += 240 * dt; S.ships.forEach((s, i) => { if (b.y > H - 56 && b.y < H - 26 && Math.abs(b.x - s.x) < 22) { b.y = 999; hitShip(i); } }); } S.eb = S.eb.filter(b => b.y < H);
    if (!S.ufo && Math.random() < dt * 0.05) S.ufo = { x: -30, d: 1 }; if (S.ufo) { S.ufo.x += 160 * dt; if (S.ufo.x > W + 30) S.ufo = null; }
    if (alive.some(v => v.y > H - 90)) { S.lives = 0; S.ships.forEach((s, i) => { s.inv = 0; }); hitShip(0); S.lives = 0; }
    if (!alive.filter(v => v.alive).length && !S.over) { S.wave++; S.score += 50; wave(); } },
  onKey() { },
  onPointer(t, x) { if (t === 'down' || t === 'move') S.tp = { x }; else S.tp = null; },
  draw(g) { g.fillStyle = '#05050f'; g.fillRect(0, 0, W, H); for (let i = 0; i < 50; i++) { g.fillStyle = '#ffffff22'; g.fillRect((i * 193) % W, (i * 71 + S.t * 8 * (1 + i % 3)) % H, 2, 2); } if (!S.ships.length) return;
    const CC = ['#ff4d6d', '#ff9a4d', '#ffd23f', '#6dff8a', '#4dd2ff']; for (const v of S.inv) { if (!v.alive) continue; g.fillStyle = CC[v.r]; const w = Math.floor(S.t * 2) % 2; g.beginPath(); g.roundRect(v.x - 16, v.y - 10, 32, 20, 5); g.fill(); g.fillStyle = '#000'; g.fillRect(v.x - 8, v.y - 4, 5, 5); g.fillRect(v.x + 3, v.y - 4, 5, 5); g.fillStyle = CC[v.r]; g.fillRect(v.x - 18, v.y + (w ? 6 : 2), 6, 6); g.fillRect(v.x + 12, v.y + (w ? 6 : 2), 6, 6); }
    if (S.ufo) { g.fillStyle = '#ff4dd2'; g.beginPath(); g.ellipse(S.ufo.x, 40, 24, 10, 0, 0, 7); g.fill(); }
    g.fillStyle = '#fff'; for (const b of S.bl) g.fillRect(b.x - 2, b.y - 10, 4, 14); g.fillStyle = '#ff6b6b'; for (const b of S.eb) g.fillRect(b.x - 2, b.y - 8, 4, 14);
    S.ships.forEach(s => { if (s.inv > 0 && Math.floor(S.t * 12) % 2) return; g.fillStyle = s.c; g.beginPath(); g.moveTo(s.x, H - 70); g.lineTo(s.x + 22, H - 32); g.lineTo(s.x - 22, H - 32); g.closePath(); g.fill(); });
    for (const f of S.fx) { g.strokeStyle = `rgba(255,200,100,${1 - f.t / 0.8})`; g.lineWidth = 3; g.beginPath(); g.arc(f.x, f.y, 6 + f.t * 40, 0, 7); g.stroke(); }
    g.fillStyle = '#fff'; g.font = '800 20px system-ui'; g.textAlign = 'left'; g.fillText('Score ' + S.score, 24, 30); g.textAlign = 'center'; g.fillText('Wave ' + S.wave, W / 2, 30); g.textAlign = 'right'; g.fillText('♥'.repeat(Math.max(0, S.lives)), W - 150, 30); },
  menu() { },
};
