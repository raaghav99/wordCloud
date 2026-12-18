const PW = 78;
const S = { x: W / 2, y: 0, vx: 0, vy: 0, plats: [], cam: 0, top: 0, over: false, mode: 'normal', t: 0, tp: null, face: 1, nextY: 0 };
const JUMP = 640, GRAV = 1500;
function addPlat(y) { const h = Math.max(0, -y) / 100, r = G.rnd(); let kind = 'n'; if (S.mode === 'hard' || h > 40) { if (r < 0.2) kind = 'm'; else if (r < 0.4) kind = 'b'; } else if (h > 15) { if (r < 0.15) kind = 'm'; else if (r < 0.28) kind = 'b'; } const sp = G.rnd() < 0.07 && kind === 'n'; S.plats.push({ x: 40 + G.rnd() * (W - 80), y, k: kind, d: G.rnd() < 0.5 ? 1 : -1, gone: 0, sp }); }
function gap() { const h = Math.max(0, -S.nextY) / 100; return Math.min(S.mode === 'hard' ? 130 : 118, 60 + h * 1.2 + (S.mode === 'hard' ? 20 : 0)) * (0.7 + G.rnd() * 0.3); }
function startGame(m) { S.mode = m; S.plats = []; S.x = W / 2; S.y = H - 80; S.vx = 0; S.vy = -JUMP; S.cam = 0; S.top = 0; S.over = false; S.t = 0; S.tp = null; S.plats.push({ x: W / 2, y: H - 40, k: 'n', d: 1, gone: 0, sp: false }); S.nextY = H - 40; while (S.nextY > -H) { S.nextY -= gap(); addPlat(S.nextY); } }
window.__game_def = {
  start: startGame, get S() { return S; }, gap, JUMP, GRAV,
  update(dt) { S.t += dt; if (S.over) return; const K = G.keys; let d = (K.ArrowRight || K.KeyD ? 1 : 0) - (K.ArrowLeft || K.KeyA ? 1 : 0); if (S.tp) d = S.tp.x < W / 2 ? -1 : 1; S.vx += (d * 380 - S.vx) * Math.min(1, 10 * dt); if (d) S.face = d; S.x += S.vx * dt; if (S.x < -20) S.x = W + 20; if (S.x > W + 20) S.x = -20;
    const py = S.y; S.vy += GRAV * dt; S.y += S.vy * dt;
    if (S.vy > 0) for (const p of S.plats) { if (p.gone) continue; if (py + 18 <= p.y + 4 && S.y + 18 >= p.y && Math.abs(S.x - p.x) < PW / 2 + 12) { if (p.k === 'b') { p.gone = 0.01; beep(200, 0.1, 'sawtooth', 0.1); continue; } S.vy = -(p.sp ? JUMP * 1.6 : JUMP); beep(p.sp ? 900 : 500, 0.08, 'triangle', 0.1); break; } }
    for (const p of S.plats) { if (p.k === 'm') { p.x += p.d * 80 * dt; if (p.x < 40 || p.x > W - 40) p.d = -p.d; } if (p.gone) { p.gone += dt * 3; } }
    S.top = Math.max(S.top, -S.y); if (S.y < S.cam + H * 0.4) S.cam = S.y - H * 0.4; while (S.nextY > S.cam - 80) { S.nextY -= gap(); addPlat(S.nextY); } S.plats = S.plats.filter(p => p.y < S.cam + H + 60 && p.gone < 1.5);
    if (S.y > S.cam + H + 40) { S.over = true; beep(100, 0.5, 'sawtooth', 0.2, -40); const sc = Math.floor(S.top / 10), b = G.best(S.mode, sc); setTimeout(() => G.end('You fell!', `<p>Height <b>${sc}</b> m</p><p class="rec">${b.isNew ? 'New best!' : 'Best: ' + b.best + ' m'}</p>`), 600); } },
  onKey() { },
  onPointer(t, x) { if (t === 'down' || t === 'move') S.tp = { x }; else S.tp = null; },
  draw(g) { const sky = g.createLinearGradient(0, 0, 0, H); sky.addColorStop(0, '#8fd3ff'); sky.addColorStop(1, '#e6f7ff'); g.fillStyle = sky; g.fillRect(0, 0, W, H); const cy = S.cam;
    for (const p of S.plats) { const y = p.y - cy; if (p.k === 'b') { g.fillStyle = '#b5835a'; g.globalAlpha = p.gone ? Math.max(0, 1 - p.gone) : 1; g.beginPath(); g.roundRect(p.x - PW / 2, y + (p.gone ? p.gone * 40 : 0), PW, 12, 5); g.fill(); g.globalAlpha = 1; } else { g.fillStyle = p.k === 'm' ? '#6aa0ff' : '#5fc95f'; g.beginPath(); g.roundRect(p.x - PW / 2, y, PW, 12, 5); g.fill(); g.fillStyle = '#0003'; g.fillRect(p.x - PW / 2 + 4, y + 8, PW - 8, 3); if (p.sp) { g.fillStyle = '#ffd23f'; g.fillRect(p.x - 10, y - 10, 20, 10); g.fillStyle = '#b8860b'; g.fillRect(p.x - 12, y - 3, 24, 4); } } }
    const sy = S.y - cy; g.save(); g.translate(S.x, sy); g.scale(S.vy < 0 ? 0.9 : 1, S.vy < 0 ? 1.12 : 0.95); g.fillStyle = '#ff9a4d'; g.beginPath(); g.ellipse(0, -4, 18, 20, 0, 0, 7); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(S.face * 6, -12, 6, 0, 7); g.fill(); g.fillStyle = '#000'; g.beginPath(); g.arc(S.face * 8, -12, 2.5, 0, 7); g.fill(); g.restore();
    if (S.x < 30 || S.x > W - 30) { g.save(); g.translate(S.x < 30 ? S.x + W : S.x - W, sy); g.fillStyle = '#ff9a4d'; g.beginPath(); g.ellipse(0, -4, 18, 20, 0, 0, 7); g.fill(); g.restore(); }
    g.fillStyle = '#123'; g.font = '900 34px system-ui'; g.textAlign = 'left'; g.fillText(Math.floor(S.top / 10) + ' m', 24, 44); },
  menu() { },
};
