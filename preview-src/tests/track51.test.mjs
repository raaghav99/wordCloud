// Preview 51: gamepad support (Gamepad API): stick / d-pad steer, RT gas, LT brake, A drift, RB nitro, Start pause. Mocked pad.
import test from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame } from './helpers.mjs';

const setPad = (g, st) => g.ev((sr, st) => { window.__pad = st; navigator.getGamepads = () => (window.__pad ? [window.__pad] : []); }, st);
const pad = (axis0, pressed = []) => ({ connected: true, axes: [axis0, 0], buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: pressed.includes(i), value: pressed.includes(i) ? 1 : 0 })) });

test('gamepad drives the car and Start pauses', async () => {
  const env = await startEnv();
  const g = await openGame(env, { track: 1, size: { width: 640, height: 340 } }); await g.race();
  assert.equal(await g.ev(sr => sr.padState()), null, 'no pad: null (keyboard / touch untouched)');
  await setPad(g, pad(0, [7]));      // RT = gas
  await g.sim(3); const v = await g.ev(sr => Math.abs(sr.player.vf)); assert.ok(v > 8, 'RT drives: ' + v);
  await setPad(g, pad(-0.8, [7]));   // stick left
  const s = await g.ev(sr => sr.padState()); assert.equal(s.left, true); assert.equal(s.right, false);
  await g.sim(0.5); assert.ok((await g.ev(sr => sr.player.steer)) !== 0, 'the stick steers');
  assert.equal((await g.ev(sr => (window.__pad = null, sr.padState()))), null, 'unplugged');
  await setPad(g, pad(0, [9])); await g.tick(2);
  assert.equal(await g.ev(sr => sr.isPaused()), true, 'Start pauses');
  await setPad(g, pad(0, [])); await g.tick(2); await setPad(g, pad(0, [9])); await g.tick(2);
  assert.equal(await g.ev(sr => sr.isPaused()), false, 'Start again resumes (edge, not held)');
  await g.close(); await env.close();
});
