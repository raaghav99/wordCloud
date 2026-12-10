// AI opponents: their cars must move smoothly (regression: cars jumped back one track segment whenever they crossed a sample -> flicker).
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame, noErrors } from './helpers.mjs';

let env, g;
before(async () => { env = await startEnv(); g = await openGame(env, { track: 1 }); });
after(async () => { await g.close(); await env.close(); });

test('AI car positions advance smoothly frame to frame on every track (no backward jumps)', async () => {
  for (const t of [0, 1, 2]) {
    await g.reset({ track: t });
    await g.race();
    const r = await g.ev(sr => {
      const out = { backJumps: 0, maxStep: 0, maxTurn: 0, frames: 0 };
      const prev = sr.ais.map(a => ({ x: a.mesh.position.x, z: a.mesh.position.z, h: a.mesh.rotation.y }));
      for (let f = 0; f < 400; f++) {
        window.__tick(1, 50);
        sr.ais.forEach((a, k) => {
          const dx = a.mesh.position.x - prev[k].x, dz = a.mesh.position.z - prev[k].z, step = Math.hypot(dx, dz);
          // heading of the car in world space (rotation.y = atan2(-tz, tx) -> forward = (cos h, -sin h))
          const fx = Math.cos(a.mesh.rotation.y), fz = -Math.sin(a.mesh.rotation.y);
          if (dx * fx + dz * fz < -0.05) out.backJumps++;
          out.maxStep = Math.max(out.maxStep, step);
          let dh = a.mesh.rotation.y - prev[k].h; dh = Math.atan2(Math.sin(dh), Math.cos(dh)); out.maxTurn = Math.max(out.maxTurn, Math.abs(dh));
          prev[k] = { x: a.mesh.position.x, z: a.mesh.position.z, h: a.mesh.rotation.y };
        });
        out.frames++;
      }
      return out;
    });
    assert.equal(r.backJumps, 0, `track ${t}: AI car moved backwards ${r.backJumps} times`);
    assert.ok(r.maxStep < 4, `track ${t}: AI car jumped ${r.maxStep.toFixed(2)} units in one 50 ms frame`);
    assert.ok(r.maxTurn < 0.5, `track ${t}: AI heading jumped ${r.maxTurn.toFixed(2)} rad in one frame`);
  }
  noErrors(g, assert);
});

test('AI cars really drive: after GO every one of them covers ground', async () => {
  await g.reset({ track: 0 }); await g.race();
  const p0 = await g.ev(sr => sr.ais.map(a => a.prog));
  await g.sim(5);
  const p1 = await g.ev(sr => sr.ais.map(a => a.prog));
  p1.forEach((p, k) => assert.ok(p - p0[k] > 20, `AI ${k} only moved ${(p - p0[k]).toFixed(1)} samples in 5 s`));
});

test('shadow light follows the player in whole shadow-map texels (no shimmering car shadows)', async () => {
  await g.reset({ track: 0 }); await g.race();
  const r = await g.ev(sr => {
    const seen = new Set(); let moves = 0;
    const o = sr.track.sunOffset, n = Math.hypot(o.x, o.y, o.z), L = [o.x / n, o.y / n, o.z / n];
    const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], nrm = v => { const m = Math.hypot(...v); return v.map(x => x / m); }, dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    const R = nrm(cross([0, 1, 0], L)), U = nrm(cross(L, R));   // light-space axes: the shadow map only cares about these two coordinates
    for (let k = 0; k < 400; k++) {
      sr.player.x += 0.01; sr.player.vx = 0; sr.player.vz = 0; sr.player.vf = 0; window.__tick(1, 16); moves++;
      const p = sr.sun.target.position, v = [p.x, p.y, p.z]; seen.add(dot(v, R).toFixed(3) + ',' + dot(v, U).toFixed(3));
    }
    return { moves, distinct: seen.size, texel: (sr.sun.shadow.camera.right - sr.sun.shadow.camera.left) / sr.sun.shadow.mapSize.x, bias: sr.sun.shadow.bias };
  });
  assert.ok(r.distinct < r.moves / 3, `light target moved smoothly (${r.distinct} distinct of ${r.moves}) - it must snap to texels (${r.texel.toFixed(3)})`);
  assert.ok(r.bias < 0, 'shadow bias should be set');
  noErrors(g, assert);
});
