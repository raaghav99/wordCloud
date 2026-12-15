// Preview 21/22: two light trails from the rear wing tips at speed (22: soft white air lines whose opacity grows with speed, never above half).
import test, { describe, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame, noErrors } from './helpers.mjs';

let env, g;
before(async () => { env = await startEnv(); g = await openGame(env, { track: 1 }); });
after(async () => { await g.close(); await env.close(); });
beforeEach(() => g.reset());

const state = () => g.ev(sr => { let m; sr.scene.traverse(o => { if (o.name === 'vortices') m = o; }); const al = m ? m.geometry.attributes.aA.array : [];
  return { vis: !!m && m.visible, pts: sr.VTX.pts.map(p => p.length), maxA: Math.max(0, ...al), blend: m && m.material.blending }; });

describe('wing-tip vortices', () => {
  test('none when crawling; two trails from the wing tips at high speed, a clear light streak', async () => {
    await g.race(); await g.place(40, { speed: 6 }); await g.sim(0.6);
    let s = await state(); assert.equal(s.pts[0] + s.pts[1], 0, 'slow: nothing');
    await g.place(40, { speed: 55 }); await g.sim(1.0); s = await state();
    assert.equal(s.vis, true); assert.ok(s.pts[0] >= 2 && s.pts[1] >= 2, 'both tips: ' + s.pts);
    assert.ok(s.maxA > 0.15 && s.maxA <= 0.5, 'visible, never above half opacity: ' + s.maxA); assert.equal(s.blend, 1, 'normal blending: shows on the road in daylight');
    await g.up('ArrowUp');
  });
  test('opacity grows in proportion to speed, capped at half', async () => {
    const at = async v => { await g.reset(); await g.race(); await g.place(40, { speed: v }); await g.rail(0.8, ['vf']); return (await state()).maxA; };
    const a = await at(20), b = await at(40), c = await at(90);
    assert.ok(a > 0.03 && b > a * 1.5 && c > b && c <= 0.5, `72 km/h ${a.toFixed(2)}, 144 km/h ${b.toFixed(2)}, 320 km/h ${c.toFixed(2)}`);
  });
  test('the trail starts at the rear wing tips, a car-width apart, and only a very short line (~0.1 s, a few metres)', async () => {
    await g.race(); await g.place(40, { speed: 55 }); await g.down('ArrowUp'); await g.sim(1.5);
    const r = await g.ev(sr => { const p = sr.player, fx = Math.cos(p.h), fz = -Math.sin(p.h), sx = Math.sin(p.h), sz = Math.cos(p.h), D = sr.airDims();
      return { D, heads: sr.VTX.pts.map(P => { const q = P[0], dx = q.x - p.x, dz = q.z - p.z; return { f: dx * fx + dz * fz, s: dx * sx + dz * sz, y: q.y }; }), maxAge: Math.max(...sr.VTX.pts.flat().map(q => q.age)) }; });
    for (const h of r.heads) { assert.ok(h.f < r.D.tail + 1.5 && h.f > r.D.tail - 3.5, 'behind the tail: ' + JSON.stringify(h)); assert.ok(Math.abs(h.s) > r.D.hw * 0.6 && Math.abs(h.s) < r.D.hw + 0.4, 'at a tip'); }
    assert.ok(Math.sign(r.heads[0].s) !== Math.sign(r.heads[1].s), 'one each side');
    assert.ok(r.maxAge <= 0.14, 'very short: the last ~0.12 s of path only: ' + r.maxAge);
    await g.up('ArrowUp');
  });
  test('a new race (or a respawn far away) starts with no trail', async () => {
    await g.race(); await g.place(40, { speed: 55 }); await g.down('ArrowUp'); await g.sim(0.8); await g.up('ArrowUp');
    await g.reset(); assert.deepEqual((await state()).pts, [0, 0]);
  });
  test('no browser errors', () => noErrors(g, assert));
});
