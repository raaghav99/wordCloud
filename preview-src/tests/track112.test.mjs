// Preview 112 (idea 163): results consistency line for 3+ laps within 0.8 s
import test from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame } from './helpers.mjs';

test('consistency line only for 3+ laps within 0.8 s', async () => {
  const env = await startEnv();
  const g = await openGame(env, { track: 1 });
  await g.race();
  const c = ts => g.page.evaluate(ts => { window.__sr.player.laps = ts.map(t => ({ t })); return window.__sr.consistency(); }, ts);
  assert.match(await c([60, 60.4, 60.7]), /Consistent: laps within 0\.70 s/);
  assert.equal(await c([60, 61.5, 60.2]), '');
  assert.equal(await c([60, 60.1]), '');
  assert.equal(await c([]), '');
  await g.close(); await env.close();
});
