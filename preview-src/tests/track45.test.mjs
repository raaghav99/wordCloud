// Preview 45: profile stats (races / wins / podiums) saved after local races and shown on the start menu.
import test from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame } from './helpers.mjs';

test('profile counts a race once, wins and podiums, and shows on the start menu', async () => {
  const env = await startEnv();
  const g = await openGame(env, { track: 1, size: { width: 640, height: 340 } });
  await g.ev(sr => { sr.recordProfile(1); sr.recordProfile(1); });   // same race twice: counted once
  const p1 = await g.ev(() => JSON.parse(localStorage.getItem('sr:profile'))); assert.deepEqual(p1, { races: 1, wins: 1, podiums: 1 });
  await g.race(); await g.ev(sr => { sr.state.mode = 'finished'; }); await g.page.keyboard.press('KeyR'); await g.tick(2);   // a new race
  await g.ev(sr => sr.recordProfile(4));
  assert.deepEqual(await g.ev(() => JSON.parse(localStorage.getItem('sr:profile'))), { races: 2, wins: 1, podiums: 1 }, 'a 4th place is a race only');
  const m = await openGame(env, { track: 1, menu: true, size: { width: 740, height: 250 }, seed: { 'sr:profile': { races: 5, wins: 2, podiums: 4 } } });
  assert.equal(await m.ev(() => document.getElementById('mstats').textContent), 'Races 5 · Wins 2 · Podiums 4');
  await m.close(); await g.close(); await env.close();
});
