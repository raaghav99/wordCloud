import { test } from 'node:test'; import assert from 'node:assert/strict';
import { P, piece, layout, stepSim, anyMoving, predict, clonePieces } from '../previews/preview3/physics.js?v=302';
import { seeded } from './seeded.mjs';
const shot = (ps, x, a, v) => { const s = piece(19, 's', x, -P.BASE_Y); s.vx = Math.cos(a) * v; s.vy = Math.sin(a) * v; ps.push(s); return s; };
const roll = (ps, each) => { const out = []; let n = 0; while (anyMoving(ps) && n < 240 * 20) { out.push(...stepSim(ps, 1)); n++; each?.(); } return { out, t: n / 240 }; };
test('full power on an empty board travels 220 to 300 cm', () => {
  const ps = [], s = shot(ps, 0, Math.PI / 2 + 0.2, P.MAX_V); let d = 0, x = s.x, y = s.y; roll(ps, () => { d += Math.hypot(s.x - x, s.y - y); x = s.x; y = s.y; }); assert.ok(d > 220 && d < 300, `${d} cm`);
});
test('2,000 full-power breaks: 20 to 35% pocket a coin, median at most 3.5 s, nothing leaves the frame', () => {
  const r = seeded(7), T = []; let hit = 0;
  for (let i = 0; i < 2000; i++) { const ps = layout(), x = (r() - 0.5) * 20; shot(ps, x, Math.atan2(P.BASE_Y, -x) + (r() - 0.5) * 0.12, P.MAX_V); const q = roll(ps); T.push(q.t); if (q.out.some(p => p.kind !== 's')) hit++; for (const p of ps) assert.ok(Math.abs(p.x) <= P.HALF && Math.abs(p.y) <= P.HALF); }
  T.sort((a, b) => a - b); assert.ok(hit / 2000 > 0.2 && hit / 2000 < 0.35, `${hit / 20}%`); assert.ok(T[1000] <= 3.5, `${T[1000]} s`);
});
test('the same shot gives the same result', () => { const go = () => { const ps = layout(); shot(ps, 3, 1.63, 280); roll(ps); return ps.map(p => [p.x, p.y, p.inPlay]); }; assert.deepEqual(go(), go()); });
test('the aim guide names the coin the real shot hits first, also at full power', () => {
  const r = seeded(3); let n = 0;
  for (let i = 0; i < 300; i++) {
    const ps = []; for (let k = 0; k < 6; k++) { const c = piece(k, 'w', (r() - 0.5) * 60, r() * 50 - 20); if (ps.every(p => Math.hypot(p.x - c.x, p.y - c.y) > 4)) ps.push(c); }
    const x = (r() - 0.5) * 50, a = 0.4 + r() * 2.3, g = predict(ps, x, -P.BASE_Y, Math.cos(a), Math.sin(a), 90); if (!g.coin || g.pts.length > 2) continue;
    const off = Math.abs((g.coin.x - x) * Math.sin(a) - (g.coin.y + P.BASE_Y) * Math.cos(a)); if (off > 3.2) continue;   // a graze is within one step of a miss
    const was = clonePieces(ps); shot(ps, x, a, P.MAX_V); let first = null; for (let k = 0; k < 400 && !first; k++) { stepSim(ps, 1); first = was.find((w, j) => ps[j].vx || ps[j].vy); } assert.equal(first?.id, g.coin.id); n++;
  } assert.ok(n > 80, `${n} shots checked`);
});
