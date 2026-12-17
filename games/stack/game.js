const BH = 34, BW0 = 260, CX = W / 2;
const S = { blocks: [], cur: null, dir: 1, speed: 220, score: 0, perfect: 0, debris: [], cam: 0, camT: 0, t: 0, over: false, flash: 0 };
const hue = i => (200 + i * 9) % 360;
function startGame() { S.blocks = [{ x: CX, w: BW0, i: 0 }]; S.score = 0; S.perfect = 0; S.debris = []; S.cam = 0; S.camT = 0; S.speed = 220; S.over = false; S.t = 0; S.flash = 0; spawn(); }
function spawn() { const top = S.blocks[S.blocks.length - 1]; S.cur = { x: S.blocks.length % 2 ? 120 : W - 120, w: top.w, i: S.blocks.length }; S.dir = S.blocks.length % 2 ? 1 : -1; }
function drop() {
  if (S.over) return; const top = S.blocks[S.blocks.length - 1], c = S.cur, d = c.x - top.x, ov = top.w - Math.abs(d);
  if (ov <= 0) { S.over = true; S.debris.push({ x: c.x, y: 0, w: c.w, vy: 0, vx: 0, i: c.i, h: hue(c.i), lvl: c.i }); beep(120, 0.4, 'sawtooth', 0.15, -60); const b = G.best('h', S.score); setTimeout(() => G.end('Tower fell!', `<p><b>${S.score}</b> blocks</p><p class="rec">${b.isNew ? 'New best!' : 'Best: ' + b.best}</p>`), 900); S.cur = null; return; }
  if (Math.abs(d) < 5) { S.perfect++; S.flash = 1; c.x = top.x; beep(520 + Math.min(S.perfect, 8) * 60, 0.12, 'triangle', 0.16); if (S.perfect >= 3) c.w = Math.min(BW0, c.w + 12); }
  else { S.perfect = 0; const cut = c.w - ov, cx2 = d > 0 ? c.x + c.w / 2 - cut / 2 : c.x - c.w / 2 + cut / 2; S.debris.push({ x: cx2, y: 0, w: cut, vy: 0, vx: d > 0 ? 60 : -60, i: c.i, h: hue(c.i), lvl: c.i }); c.w = ov; c.x = top.x + d / 2; beep(300, 0.08, 'square', 0.1); }
  S.blocks.push({ x: c.x, w: c.w, i: c.i }); S.score++; S.speed = Math.min(520, 220 + S.score * 7); S.camT = Math.max(0, (S.blocks.length - 8)) * BH; spawn();
}
window.__game_def = {
  start: startGame, get S() { return S; }, drop,
  update(dt) { S.t += dt; S.flash = Math.max(0, S.flash - dt * 3); S.cam += (S.camT - S.cam) * Math.min(1, dt * 5);
    if (S.cur && !S.over) { S.cur.x += S.dir * S.speed * dt; const hw = S.cur.w / 2; if (S.cur.x + hw > W - 20) { S.cur.x = W - 20 - hw; S.dir = -1; } if (S.cur.x - hw < 20) { S.cur.x = 20 + hw; S.dir = 1; } }
    for (const d of S.debris) { d.vy += 1500 * dt; d.y += d.vy * dt; d.x += d.vx * dt; } S.debris = S.debris.filter(d => d.y < 900); },
  onKey(c) { if (c === 'Space' || c === 'Enter' || c === 'ArrowDown') drop(); },
  onPointer(t) { if (t === 'down') drop(); },
  draw(g) { const grd = g.createLinearGradient(0, 0, 0, H); grd.addColorStop(0, '#1b2a55'); grd.addColorStop(1, '#0b1226'); g.fillStyle = grd; g.fillRect(0, 0, W, H);
    const base = H - 70 + S.cam, box = (x, lvl, w, h) => { g.fillStyle = `hsl(${h},70%,58%)`; g.fillRect(x - w / 2, base - lvl * BH - BH, w, BH - 2); g.fillStyle = '#ffffff30'; g.fillRect(x - w / 2, base - lvl * BH - BH, w, 6); };
    g.fillStyle = '#0006'; g.fillRect(0, base, W, 80);
    for (const b of S.blocks) box(b.x, b.i, b.w, hue(b.i)); if (S.cur) box(S.cur.x, S.cur.i, S.cur.w, hue(S.cur.i));
    for (const d of S.debris) { g.fillStyle = `hsl(${d.h},70%,50%)`; g.fillRect(d.x - d.w / 2, base - d.lvl * BH - BH + d.y, d.w, BH - 2); }
    if (S.flash > 0) { g.strokeStyle = `rgba(255,255,255,${S.flash})`; g.lineWidth = 4; const t = S.blocks[S.blocks.length - 1]; g.strokeRect(t.x - t.w / 2 - 3, base - t.i * BH - BH - 3, t.w + 6, BH + 4); }
    g.fillStyle = '#fff'; g.textAlign = 'center'; g.font = '900 64px system-ui'; g.fillText(S.score, W / 2, 80); g.font = '700 18px system-ui'; g.fillStyle = '#ffd23f'; if (S.perfect > 1) g.fillText('PERFECT x' + S.perfect, W / 2, 108); const b = G.getBest('h'); g.fillStyle = '#fff9'; g.textAlign = 'left'; g.font = '700 16px system-ui'; g.fillText(b ? 'Best ' + b : '', 20, 30); },
  menu() { const b = G.getBest('h'); document.getElementById('bestline').textContent = b ? 'Best tower: ' + b : ''; },
};
