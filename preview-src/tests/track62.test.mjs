// Preview 62: the start menu stops drawing after 60 s without input; any input wakes it; races never idle-skip.
import test from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame } from './helpers.mjs';

test('idle menu stops rendering and wakes on input', async () => {
  const env = await startEnv();
  const g = await openGame(env, { track: 1, size: { width: 640, height: 340 }, menu: true });
  assert.equal(await g.ev(sr => sr.state.mode), 'menu');
  await g.sim(5);
  assert.equal(await g.ev(sr => sr.idleSkipped()), 0, 'not idle yet');
  await g.sim(70);
  const n = await g.ev(sr => sr.idleSkipped()); assert.ok(n > 0, 'idle frames skipped: ' + n);
  await g.ev(() => window.dispatchEvent(new Event('pointerdown')));
  await g.sim(1);
  const n2 = await g.ev(sr => sr.idleSkipped()); await g.sim(1);
  assert.equal(await g.ev(sr => sr.idleSkipped()), n2, 'awake again: no more skipping');
  await g.close(); await env.close();
});

test('a race is never idle-skipped', async () => {
  const env = await startEnv();
  const g = await openGame(env, { track: 1, size: { width: 640, height: 340 } }); await g.race();
  assert.equal(await g.ev(sr => sr.menuIdle(performance.now() + 1e7)), false);
  await g.close(); await env.close();
});
