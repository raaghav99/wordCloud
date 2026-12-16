// Preview 33: one short tip on the grid while the lights count down; it is gone once racing.
import test from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame } from './helpers.mjs';

test('a grid tip shows during the countdown and a different one the next race', async () => {
  const env = await startEnv();
  const g = await openGame(env, { track: 1, size: { width: 640, height: 340 } });
  await g.tick(2);
  const t1 = await g.ev(() => document.getElementById('warn').textContent);
  assert.match(t1, /^Tip: /);
  await g.sim(8);
  assert.equal(await g.ev(() => document.getElementById('warn').textContent), '', 'gone while racing');
  await g.ev(sr => sr.state.mode = 'finished'); await g.page.keyboard.press('KeyR'); await g.tick(2);
  const t2 = await g.ev(() => document.getElementById('warn').textContent);
  assert.match(t2, /^Tip: /); assert.notEqual(t2, t1, 'a different tip next race');
  await g.close(); await env.close();
});
