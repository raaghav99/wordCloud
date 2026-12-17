// Preview 56: the pause menu shows lap, position and race time.
import test from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame } from './helpers.mjs';

test('pause menu shows lap / position / time', async () => {
  const env = await startEnv();
  const g = await openGame(env, { track: 1, size: { width: 640, height: 340 } }); await g.race(); await g.sim(2);
  await g.ev(sr => sr.togglePause(true));
  const t = await g.ev(() => document.getElementById('pinfo').textContent);
  assert.match(t, /^Lap 1\/3 · P[1-4] · \d:\d\d\.\d{3}$/);
  const box = await g.ev(() => { const r = document.querySelector('#pausebox > div').getBoundingClientRect(); return { h: r.height, vh: innerHeight }; });
  assert.ok(box.h < box.vh - 10, 'card fits a short screen');
  await g.close(); await env.close();
});
