// Preview 60 (perf): updateCamera reuses one vector (no per-frame allocation); the camera still follows, bumper and finish-orbit still work.
import test from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame } from './helpers.mjs';

test('camera follows behind, bumper sits on the nose, finish orbit moves', async () => {
  const env = await startEnv();
  const g = await openGame(env, { track: 1, size: { width: 640, height: 340 } }); await g.race(); await g.sim(1);
  const d = () => g.ev(sr => Math.hypot(sr.camera.position.x - sr.player.x, sr.camera.position.z - sr.player.z));
  const chase = await d(); assert.ok(chase > 4 && chase < 12, 'chase distance ' + chase);
  await g.ev(sr => { sr.settings.cam = 'bumper'; }); await g.sim(0.5);
  const b = await d(); assert.ok(b < 3, 'bumper distance ' + b);
  await g.ev(sr => { sr.settings.cam = 'chase'; sr.state.mode = 'finished'; });
  const p1 = await g.ev(sr => [sr.camera.position.x, sr.camera.position.z]); await g.sim(1);
  const p2 = await g.ev(sr => [sr.camera.position.x, sr.camera.position.z]);
  assert.ok(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) > 0.05, 'orbit moves');
  await g.close(); await env.close();
});
