// Preview 78: results show wall hits, or "Perfect race" with no hits and no off-road time.
import test from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame } from './helpers.mjs';

test('hits counted on wall contact and shown on the results', async () => {
  const env = await startEnv();
  const g = await openGame(env, { track: 1, size: { width: 640, height: 300 } }); await g.race();
  assert.equal(await g.ev(sr => sr.player.hits), 0);
  await g.ev(sr => { const p = sr.player, t = sr.track.tans[p.idx || 0]; sr.player.started = true; });
  // drive straight into the barrier: steer hard to the left and hold gas
  await g.down('ArrowUp'); await g.down('ArrowLeft'); await g.sim(8); await g.up('ArrowLeft'); await g.up('ArrowUp');
  const hits = await g.ev(sr => sr.player.hits);
  assert.ok(hits >= 1, 'a wall hit was counted: ' + hits);
  await g.ev(sr => { sr.player.finishT = 150; sr.player.best = 50; sr.player.laps = [{ t: 50, clean: true }]; sr.showLocalResults(); });
  assert.match(await g.ev(() => document.getElementById('msg').textContent), new RegExp('Hits ' + hits));
  await g.close(); await env.close();
});

test('a clean race is called perfect; restart clears the counter', async () => {
  const env = await startEnv();
  const g = await openGame(env, { track: 1, size: { width: 640, height: 300 } }); await g.race();
  await g.ev(sr => { sr.player.hits = 0; sr.player.offT = 0; sr.player.finishT = 150; sr.player.best = 50; sr.player.laps = [{ t: 50, clean: true }]; sr.showLocalResults(); });
  assert.match(await g.ev(() => document.getElementById('msg').textContent), /Perfect race/);
  await g.ev(sr => { sr.player.hits = 5; sr.resetRace(sr.track.idx); });
  assert.equal(await g.ev(sr => sr.player.hits), 0);
  await g.close(); await env.close();
});
