// Preview 80: a "▲ / ▼ Nth place" toast when you change position (cooldown 2.5 s, never over another warning).
import test from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame } from './helpers.mjs';

test('place change toast', async () => {
  const env = await startEnv();
  const g = await openGame(env, { track: 1, size: { width: 640, height: 300 } }); await g.race();
  await g.sim(2); await g.ev(sr => { sr.player.started = true; });
  assert.equal(await g.ev(sr => sr.placeToast(4)), false, 'first sample only records');
  assert.equal(await g.ev(sr => sr.placeToast(4)), false, 'same place');
  assert.equal(await g.ev(sr => sr.placeToast(3)), true, 'gained a place');
  await g.tick(2);
  assert.match(await g.ev(() => document.getElementById('warn').textContent), /▲ 3rd place/);
  assert.equal(await g.ev(sr => sr.placeToast(2)), false, 'cooldown');
  await g.sim(3);
  assert.equal(await g.ev(sr => sr.placeToast(9)), true, 'lost a place after the cooldown (the game itself reports the real rank every frame)');
  await g.tick(2);
  assert.match(await g.ev(() => document.getElementById('warn').textContent), /▼ 9th place/);
  await g.ev(sr => sr.resetRace(sr.track.idx));
  await g.sim(3.4);
  assert.equal(await g.ev(sr => sr.placeToast(2)), false, 'restart clears the memory');
  await g.close(); await env.close();
});
