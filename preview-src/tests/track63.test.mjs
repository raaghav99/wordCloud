// Preview 63: a single-player race pauses when the tab is hidden; the tab title shows position + lap during a race.
import test from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame } from './helpers.mjs';

test('tab title shows position and lap, and resets outside a race', async () => {
  const env = await startEnv();
  const g = await openGame(env, { track: 1, size: { width: 640, height: 340 } }); await g.race(); await g.sim(1);
  const t = await g.ev(() => document.title);
  assert.match(t, /^P[1-4] · Lap 1\/3 · /);
  await g.ev(sr => { sr.state.mode = 'menu'; }); await g.sim(0.2);
  assert.equal(await g.ev(sr => document.title === sr.BASE_TITLE), true);
  await g.close(); await env.close();
});

test('hiding the tab pauses a single-player race, and not in the menu', async () => {
  const env = await startEnv();
  const g = await openGame(env, { track: 1, size: { width: 640, height: 340 } }); await g.race();
  await g.ev(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); });
  assert.equal(await g.ev(sr => sr.isPaused()), true);
  await g.ev(sr => sr.togglePause(false));
  await g.ev(sr => { sr.state.mode = 'menu'; }); 
  await g.ev(() => document.dispatchEvent(new Event('visibilitychange')));
  assert.equal(await g.ev(sr => sr.isPaused()), false, 'menu is never paused');
  await g.close(); await env.close();
});
