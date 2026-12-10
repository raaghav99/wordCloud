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
