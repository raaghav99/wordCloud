// Preview 83: a stinger (arpeggio) plays on GO and on the finish (single player); not on the 3-2-1 beeps.
import test from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame } from './helpers.mjs';

test('stinger on GO and finish', async () => {
  const env = await startEnv();
  const g = await openGame(env, { track: 1, size: { width: 640, height: 300 } });
  await g.sim(2.0);
  assert.equal(await g.ev(sr => sr.stingerCount()), 0, 'countdown beeps are plain');
  await g.sim(1.4);
  assert.equal(await g.ev(sr => sr.state.mode), 'racing');
  assert.equal(await g.ev(sr => sr.stingerCount()), 1, 'GO: one stinger');
  await g.ev(sr => { sr.player.started = true; sr.player.lap = 2; sr.player.prog = sr.N * 3 - 1; sr.player.lapStart = sr.state.raceTime; });
  await g.down('ArrowUp'); await g.sim(3); await g.up('ArrowUp');
  assert.equal(await g.ev(sr => sr.state.mode), 'finished');
  assert.equal(await g.ev(sr => sr.stingerCount()), 2, 'finish: second stinger');
  await g.close(); await env.close();
});
