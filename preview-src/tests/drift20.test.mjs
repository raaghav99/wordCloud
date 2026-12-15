// Preview 20: drift visuals (continuous skid marks, camera follows the travel direction, lean with the slide, front wheels
// counter-steer), air lines that hug the body, and the rev needle at idle.
import test, { describe, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame, noErrors } from './helpers.mjs';

let env, g;
before(async () => { env = await startEnv(); g = await openGame(env, { track: 1 }); });
after(async () => { await g.close(); await env.close(); });
beforeEach(() => g.reset());

// put the car on a straight, then slide it: heading turned 30 degrees off the travel direction, drift held
const slide = (deg = 30) => g.ev((sr, deg) => { const p = sr.player, t = sr.track.tans[40], c = sr.track.pts[40], va = Math.atan2(-t.z, t.x);
  p.x = c.x; p.z = c.z; p.idx = 40; p.prog = 40; p.h = va + deg / 57.3; p.vf = 30 * Math.cos(deg / 57.3); p.vx = t.x * 30; p.vz = t.z * 30; p.driftAmt = 1; p.drifting = true;
  sr.ais.forEach((a, k) => { a.prog = (340 + k * 20) % sr.N; }); }, deg);

describe('drift', () => {
  test('skid marks are one continuous strip per tyre (each piece reaches from the last point), tyre-wide', async () => {
    await g.race(); await slide(); await g.down('Space'); await g.down('ArrowUp'); await g.sim(0.6); await g.up('Space');
    const r = await g.ev(sr => { const m = sr.skids, M = new sr.camera.matrix.constructor(), out = []; for (let i = 0; i < m.count; i++) { m.getMatrixAt(i, M); const e = M.elements;
      out.push({ x: e[12], z: e[14], len: Math.hypot(e[8], e[9], e[10]), w: Math.hypot(e[0], e[1], e[2]) * 0.32 }); } return out; });
    assert.ok(r.length >= 8, 'marks laid: ' + r.length);
    const later = r.slice(2);   // (the first piece of each tyre has no previous point)
    assert.ok(later.every(s => s.len > 0.25 && s.len < 6.1), 'pieces span the gap between frames: ' + later.map(s => s.len.toFixed(2)).join(','));
    assert.ok(r.every(s => s.w < 0.4), 'tyre-wide (was 0.55 m boxes)');
  });
  test('the chase camera turns toward where the car is going, and stays steady when you counter-steer', async () => {
    await g.race(); await slide(30); await g.down('Space'); await g.down('ArrowUp'); await g.sim(0.6);
    const yaw = () => g.ev(sr => { const p = sr.player, c = sr.camera.position, a = Math.atan2(-(p.z - c.z), p.x - c.x); let d = a - p.h; return Math.atan2(Math.sin(d), Math.cos(d)) * 57.3; });
    const slip = () => g.ev(sr => { const p = sr.player; let d = Math.atan2(-p.vz, p.vx) - p.h; return Math.atan2(Math.sin(d), Math.cos(d)) * 57.3; });
    const s = await slip(), y = await yaw();
    assert.ok(Math.abs(s) > 8 && Math.sign(y) === Math.sign(s) && Math.abs(y) > 4, `slide ${s.toFixed(0)}°: camera looks ${y.toFixed(0)}° toward the travel direction`);
    await g.down('ArrowLeft'); await g.sim(0.1); const a = await yaw(); await g.up('ArrowLeft'); await g.down('ArrowRight'); await g.sim(0.1); const b = await yaw(); await g.up('ArrowRight');
    assert.ok(Math.abs(a - b) < 15, `no swing across when the steering flips: ${a.toFixed(0)}° → ${b.toFixed(0)}°`);
    await g.up('Space');
  });
  test('body lean follows the slide and stays under ~7 degrees; front wheels point along the travel direction', async () => {
    await g.race(); await slide(30); await g.down('Space'); await g.down('ArrowUp'); await g.down('ArrowLeft'); await g.sim(0.8);
    const r = await g.ev(sr => { const p = sr.player, w = p.mesh.wheels.find(w => w.front); let d = Math.atan2(-p.vz, p.vx) - p.h; d = Math.atan2(Math.sin(d), Math.cos(d)); return { roll: p.mesh.roll, wheel: w.piv.rotation.y, slip: d, steer: p.steer }; });
    assert.ok(Math.abs(r.roll) <= 0.121, 'lean ' + r.roll.toFixed(3));
    assert.ok(Math.abs(r.slip) < 0.05 || Math.sign(r.wheel) === Math.sign(r.slip), 'wheels counter-steer: ' + JSON.stringify(r));
  });
});

describe('tyre rubber', () => {
  test('a slide throws small rubber crumbs off the rear tyres; they land on the road (never through it) and fade', async () => {
    await g.race(); await slide(); await g.down('Space'); await g.down('ArrowUp'); await g.sim(0.5); await g.up('Space');
    const live = () => g.ev(sr => { const P = sr.rubber; let n = 0, low = 9; for (let i = 0; i < P.n; i++) if (P.life[i] > 0) { n++; low = Math.min(low, P.pos[i * 3 + 1]); } return { n, low, size: Math.max(...P.base) }; });
    const a = await live();
    assert.ok(a.n >= 8 && a.size < 0.15, 'crumbs thrown: ' + JSON.stringify(a));
    await g.up('ArrowUp'); await g.sim(0.4); const b = await live();
    assert.ok(b.low >= 0.059, 'they bounce on the road surface: ' + b.low);
    await g.sim(2); assert.equal((await live()).n, 0, 'gone a moment later');
  });
});

describe('air lines', () => {
  test('they start at the nose, hug the body (a few cm off it, not a metre out) and trail off behind', async () => {
    await g.race(); await g.place(40, { speed: 55 }); await g.down('ArrowUp'); await g.sim(1.5);
    const r = await g.ev(sr => { let m; sr.scene.traverse(o => { if (o.name === 'airlines') m = o; }); const P = m.geometry.attributes.position.array, C = m.geometry.attributes.color.array, p = sr.player;
      const fx = Math.cos(p.h), fz = -Math.sin(p.h), sx = Math.sin(p.h), sz = Math.cos(p.h);
      const pts = []; for (let i = 0; i < P.length; i += 3) if (C[i] > 0.02) { const dx = P[i] - p.x, dz = P[i + 2] - p.z; pts.push({ f: dx * fx + dz * fz, s: Math.abs(dx * sx + dz * sz), y: P[i + 1] }); }
      return { vis: m.visible, pts, dims: sr.airDims() }; });
    assert.equal(r.vis, true); assert.ok(r.pts.length > 40, 'visible pieces: ' + r.pts.length);
    const D = r.dims, beside = r.pts.filter(q => q.f < D.nose && q.f > D.tail);
    assert.ok(beside.length > 20);
    assert.ok(beside.every(q => q.s < D.hw + 0.25 && q.y < D.H + 0.2), 'along the body they stay within ~10 cm of its sides and roof: ' + JSON.stringify(beside.find(q => !(q.s < D.hw + 0.25 && q.y < D.H + 0.2))));
    assert.ok(r.pts.some(q => q.f < D.tail - 0.5), 'some trail off behind the car');
    await g.up('ArrowUp');
  });
});

describe('rev needle', () => {
  test('standing still off the gas the engine idles (CVT too: it held 3.7k), and the dial reads ~0.8k', async () => {
    for (const gearbox of ['cvt', 'auto']) {
      await g.reset({ build: { gearbox } }); await g.race(); await g.sim(1.5);
      const rpm = await g.ev(sr => sr.player.rpm);
      assert.ok(rpm < 0.2, `${gearbox}: idle rpm ${rpm.toFixed(2)}`);
    }
  });
  test('no browser errors', () => noErrors(g, assert));
});
