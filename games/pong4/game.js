const A = 440, AX = (W - A) / 2, AY = (H - A) / 2, PL = 90, PT = 12, LIVES = 5, CO = ['#4db8ff', '#ff5a5a', '#4dd96a', '#ffd23f'];
// sides: 0 bottom (human), 1 top, 2 left, 3 right. p = paddle centre offset along side, -1..1
const S = { ps: [], lives: [], b: null, mode: 'bots', over: false, t: 0, serve: 0, bs: 0, hits: 0, msg: '' };
function startGame(m) { S.mode = m; S.ps = [0, 0, 0, 0]; S.lives = [LIVES, LIVES, LIVES, LIVES]; S.over = false; S.t = 0; S.hits = 0; serve(); }
function serve() { const ang = G.rnd() * Math.PI * 2; S.bs = 260; S.b = { x: W / 2, y: H / 2, vx: Math.cos(ang) * S.bs, vy: Math.sin(ang) * S.bs, w: 0.8 }; if (Math.abs(S.b.vx) < 60 && Math.abs(S.b.vy) < 60) S.b.vx = 200; S.last = -1; }
const alive = i => S.lives[i] > 0;
function human(i) { return i === 0 || (S.mode === '2p' && i === 1); }
function lose(i) { S.lives[i]--; beep(150, 0.3, 'sawtooth', 0.15); const left = [0, 1, 2, 3].filter(alive); if (left.length <= 1 || !alive(0) && S.mode !== '2p' || S.mode === '2p' && !alive(0) && !alive(1)) { finish(left); return; } serve(); S.b.w = 0.8; }
function finish(left) { S.over = true; S.b = null; const win = S.mode === '2p' ? (left.length === 1 && left[0] <= 1) : (left.length === 1 && left[0] === 0); setTimeout(() => { const w = left.length === 1 ? left[0] : -1; G.end(S.mode === '2p' ? (w === 0 ? 'Player 1 wins!' : w === 1 ? 'Player 2 wins!' : 'The bots win') : win ? 'You win!' : 'Eliminated', S.mode === '2p' ? '' : `<p class="rec">${G.rec(win)}</p>`); }, 800); }
window.__game_def = {
  start: startGame, get S() { return S; }, lose,
  update(dt) { if (S.over) return; S.t += dt; const K = G.keys, sp = 2.2;
    if (alive(0)) { if (K.KeyA || K.ArrowLeft) S.ps[0] -= sp * dt; if (K.KeyD || K.ArrowRight) S.ps[0] += sp * dt; if (S.pt != null) S.ps[0] += Math.max(-sp * dt, Math.min(sp * dt, S.pt - S.ps[0])); }
    if (S.mode === '2p' && alive(1)) { if (K.KeyJ) S.ps[1] -= sp * dt; if (K.KeyL) S.ps[1] += sp * dt; }
    const b = S.b; const hard = S.mode === 'hard';
    for (let i = 0; i < 4; i++) { if (human(i) || !alive(i)) continue; let tgt = 0; if (b) { tgt = i === 1 ? (b.x - W / 2) / (A / 2) : i === 2 ? (b.y - H / 2) / (A / 2) : (b.y - H / 2) / (A / 2); } const bs = hard ? 1.9 : 1.35; tgt += Math.sin(S.t * 0.9 + i) * (hard ? 0.05 : 0.2); S.ps[i] += Math.max(-bs * dt, Math.min(bs * dt, tgt - S.ps[i])); }
    const lim = 1 - PL / A; for (let i = 0; i < 4; i++) S.ps[i] = Math.max(-lim, Math.min(lim, S.ps[i]));
    if (!b) return; if (S.t < 0.8 && S.hits === 0) { b.x += 0; }
    b.x += b.vx * dt; b.y += b.vy * dt; const R = 9, L = AX, Rr = AX + A, T = AY, B = AY + A;
    // each side: either a paddle (alive) or a wall (dead); otherwise ball exits -> life lost
    const side = (i, dist, inward) => { if (alive(i)) { const c = S.ps[i] * A / 2 + (i < 2 ? W / 2 : H / 2), along = i < 2 ? b.x : b.y; if (Math.abs(along - c) <= PL / 2 + R) { return 'hit'; } return 'miss'; } return 'wall'; };
    const refl = (i) => { S.hits++; const off = (i < 2 ? b.x - (S.ps[i] * A / 2 + W / 2) : b.y - (S.ps[i] * A / 2 + H / 2)) / (PL / 2); S.bs = Math.min(640, S.bs * 1.04 + 4); const sgn = i === 0 ? -1 : i === 1 ? 1 : i === 2 ? 1 : -1; const a = off * 0.9; if (i < 2) { b.vy = sgn * Math.cos(a) * S.bs; b.vx = Math.sin(a) * S.bs; } else { b.vx = sgn * Math.cos(a) * S.bs; b.vy = Math.sin(a) * S.bs; } beep(420 + i * 60, 0.05, 'square', 0.1); };
    if (b.y + R >= B && b.vy > 0) { const r = side(0); if (r === 'hit') { b.y = B - R; refl(0); } else if (r === 'wall') { b.y = B - R; b.vy = -Math.abs(b.vy); } else if (b.y > B + 40) { lose(0); return; } }
    if (b.y - R <= T && b.vy < 0) { const r = side(1); if (r === 'hit') { b.y = T + R; refl(1); } else if (r === 'wall') { b.y = T + R; b.vy = Math.abs(b.vy); } else if (b.y < T - 40) { lose(1); return; } }
    if (b.x - R <= L && b.vx < 0) { const r = side(2); if (r === 'hit') { b.x = L + R; refl(2); } else if (r === 'wall') { b.x = L + R; b.vx = Math.abs(b.vx); } else if (b.x < L - 40) { lose(2); return; } }
    if (b.x + R >= Rr && b.vx > 0) { const r = side(3); if (r === 'hit') { b.x = Rr - R; refl(3); } else if (r === 'wall') { b.x = Rr - R; b.vx = -Math.abs(b.vx); } else if (b.x > Rr + 40) { lose(3); return; } } },
  onKey(c) { },
  onPointer(t, x, y) { if (t === 'down' || t === 'move') { if (t === 'move' && !G.pointerDown && false) return; S.pt = Math.max(-1, Math.min(1, (x - W / 2) / (A / 2))); } if (t === 'up') S.pt = null; },
  draw(g) { g.fillStyle = '#101820'; g.fillRect(0, 0, W, H); g.fillStyle = '#18242f'; g.fillRect(AX, AY, A, A); g.strokeStyle = '#ffffff20'; g.strokeRect(AX, AY, A, A);
    for (let i = 0; i < 4; i++) { const al = alive(i) ? 1 : 0; const c = S.ps[i] * A / 2; g.fillStyle = CO[i]; g.globalAlpha = al ? 1 : 0.35; if (i === 0) g.fillRect(W / 2 + c - PL / 2, AY + A - (al ? PT : 4), al ? PL : A, al ? PT : 4); if (i === 1) g.fillRect(al ? W / 2 + c - PL / 2 : AX, AY - (al ? 0 : 0), al ? PL : A, al ? PT : 4); if (i === 2) g.fillRect(AX, al ? H / 2 + c - PL / 2 : AY, al ? PT : 4, al ? PL : A); if (i === 3) g.fillRect(AX + A - (al ? PT : 4), al ? H / 2 + c - PL / 2 : AY, al ? PT : 4, al ? PL : A); g.globalAlpha = 1; }
    if (S.b) { g.fillStyle = '#fff'; g.beginPath(); g.arc(S.b.x, S.b.y, 9, 0, 7); g.fill(); }
    g.font = '900 22px system-ui'; g.textAlign = 'center'; const lab = (i, x, y) => { g.fillStyle = CO[i]; g.fillText((S.mode === '2p' ? ['P1', 'P2', 'Bot', 'Bot'] : ['You', 'Bot', 'Bot', 'Bot'])[i] + '  ' + '♥'.repeat(Math.max(0, S.lives[i])), x, y); }; lab(0, W / 2, H - 14); lab(1, W / 2, 28); g.save(); g.translate(AX - 28, H / 2); g.rotate(-Math.PI / 2); lab(2, 0, 0); g.restore(); g.save(); g.translate(AX + A + 34, H / 2); g.rotate(Math.PI / 2); lab(3, 0, 0); g.restore(); }
};
