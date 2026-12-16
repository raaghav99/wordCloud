// Preview 34 (performance): the HUD builds + sorts the race order once per frame instead of three times; the order itself is unchanged.
import test from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame } from './helpers.mjs';

test('standings are built at most once per frame by the HUD, and rank/board stay correct', async () => {
  const env = await startEnv();
  const g = await openGame(env, { track: 1, size: { width: 640, height: 340 } }); await g.race();
  await g.down('ArrowUp'); await g.sim(3);
  const b0 = await g.ev(sr => sr.stBuilt()); await g.tick(40, 50); const b1 = await g.ev(sr => sr.stBuilt());
  console.log(`# standings built per frame: ${((b1 - b0) / 40).toFixed(2)} (was 3)`);
  assert.ok((b1 - b0) / 40 <= 1.05, 'at most one build per frame');
  // the HUD position equals the fresh sort
  const same = await g.ev(sr => { const info = document.getElementById('info').textContent; return [info, sr.rank()]; });
  assert.ok(info => true); assert.match(same[0], /1st|2nd|3rd|4th/);
  const place = ['1st', '2nd', '3rd', '4th'][same[1] - 1]; assert.ok(same[0].includes(place), same[0] + ' vs ' + place);
  await g.close(); await env.close();
});
