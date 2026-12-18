// Preview 37: pause menu (single player): P / Esc / the ⏸ button; the world stands still; Resume and Restart work; not online.
import test from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame } from './helpers.mjs';

test('pause freezes the race, resume continues, restart starts a new race, a new race closes the menu', async () => {
  const env = await startEnv();
  const g = await openGame(env, { track: 1, size: { width: 640, height: 340 } }); await g.race();
  await g.down('ArrowUp'); await g.sim(2);
  await g.page.keyboard.press('KeyP'); await g.tick(2);
  assert.equal(await g.ev(sr => sr.isPaused()), true);
  assert.equal(await g.ev(() => getComputedStyle(document.getElementById('pausebox')).display), 'flex');
  const t0 = await g.ev(sr => [sr.state.raceTime, sr.player.x, sr.player.z]); await g.sim(3);
  const t1 = await g.ev(sr => [sr.state.raceTime, sr.player.x, sr.player.z]);
  assert.deepEqual(t1, t0, 'nothing moves while paused');
  await g.page.keyboard.press('Escape'); await g.tick(2);
  assert.equal(await g.ev(sr => sr.isPaused()), false);
  await g.sim(1); assert.ok((await g.ev(sr => sr.state.raceTime)) > t0[0], 'racing continues after Resume');
  await g.page.keyboard.press('KeyP'); await g.tick(1); await g.page.click('#prestart'); await g.page.click('#prestart'); await g.tick(2);
  assert.equal(await g.ev(sr => sr.isPaused()), false); assert.equal(await g.ev(sr => sr.state.mode), 'countdown', 'restart = a fresh countdown');
  // the ☰ button, and pause is refused while finished
  await g.page.click('#hamb'); await g.page.click('#pausebtn'); assert.equal(await g.ev(sr => sr.isPaused()), true);
  await g.page.click('#presume'); assert.equal(await g.ev(sr => sr.isPaused()), false);
  await g.ev(sr => { sr.state.mode = 'finished'; }); assert.equal(await g.ev(sr => sr.togglePause(true)), false);
  await g.close(); await env.close();
});
