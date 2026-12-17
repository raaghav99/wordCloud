// Preview 82: the start menu lists your saved best lap for each track.
import test from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame } from './helpers.mjs';

test('best laps on the start menu', async () => {
  const env = await startEnv();
  const g = await openGame(env, { track: 1, size: { width: 640, height: 300 }, menu: true });
  assert.equal(await g.ev(sr => sr.bestLapsLine()), '', 'nothing saved yet');
  await g.ev(sr => { sr.store.set('best:0', 63.2); sr.store.set('best:3', 101.5); sr.showProfile(); });
  assert.equal(await g.ev(() => document.getElementById('mstats').textContent), 'Best laps: Green Valley 1:03.200 · Eifel Ring 1:41.500');
  await g.ev(sr => { sr.store.set('profile', { races: 5, wins: 2, podiums: 4 }); sr.showProfile(); });
  assert.match(await g.ev(() => document.getElementById('mstats').textContent), /^Races 5 · Wins 2 · Podiums 4  \|  Best laps: Green Valley/);
  await g.close(); await env.close();
});
