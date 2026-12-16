// Preview 41: FINAL LAP banner on the last lap; "Stuck?" hint after 4 s without moving.
import test from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame } from './helpers.mjs';

test('final lap banner and stuck hint', async () => {
  const env = await startEnv();
  const g = await openGame(env, { track: 1, size: { width: 640, height: 340 } }); await g.race();
  await g.ev(sr => { sr.player.started = true; sr.player.vx = 0; sr.player.vz = 0; });
  await g.sim(5.5);
  assert.match(await g.ev(() => document.getElementById('warn').textContent), /Stuck\?/, 'stuck hint after 4 s');
  await g.ev(sr => sr.lapBanner(2, 61.2, -0.4, false, true, true)); await g.tick(2);
  assert.match(await g.ev(() => document.getElementById('lapban').textContent), /FINAL LAP/);
  await g.ev(sr => sr.lapBanner(1, 61.2, -0.4, false, true, false)); await g.tick(2);
  assert.doesNotMatch(await g.ev(() => document.getElementById('lapban').textContent), /FINAL LAP/);
  await g.close(); await env.close();
});
