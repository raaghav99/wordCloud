// Preview 89 (ideas 103, 119, 106, 120): N = next track and Esc = menu on results; Resume focused on pause; tab title on the results.
import test from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame } from './helpers.mjs';

const finish = g => g.ev(() => { const sr = window.__sr; sr.player.finishT = 100; sr.player.finished = true; sr.state.mode = 'finished'; sr.state.finishAt = performance.now(); sr.showLocalResults(); });

test('results: title shows the finish, N goes to the next track', async () => {
  const env = await startEnv();
  const g = await openGame(env, { track: 1, size: { width: 1280, height: 720 } }); await g.race();
  await finish(g); await g.tick(3);
  assert.match(await g.page.title(), /^🏁 P\d · Race done · /);
  const before = await g.ev(() => window.__sr.track.idx);
  await g.page.keyboard.press('KeyN'); await g.tick(3);
  const after = await g.ev(() => ({ mode: window.__sr.state.mode, idx: window.__sr.track.idx }));
  assert.notEqual(after.mode, 'finished');
  assert.notEqual(after.idx, before);
  await g.close(); await env.close();
});

test('results: Esc returns to the start menu', async () => {
  const env = await startEnv();
  const g = await openGame(env, { track: 1, size: { width: 1280, height: 720 } }); await g.race();
  await finish(g); await g.tick(3);
  await g.page.keyboard.press('Escape'); await g.tick(3);
  assert.equal(await g.ev(() => window.__sr.state.mode), 'menu');
  await g.close(); await env.close();
});

test('pause card: Resume has keyboard focus; Enter resumes once', async () => {
  const env = await startEnv();
  const g = await openGame(env, { track: 1, size: { width: 1280, height: 720 } }); await g.race();
  await g.page.keyboard.press('KeyP'); await g.tick(2);
  assert.equal(await g.ev(() => document.activeElement && document.activeElement.id), 'presume');
  await g.page.keyboard.press('Enter'); await g.tick(2);
  assert.equal(await g.ev(() => window.__sr.isPaused()), false);
  await g.close(); await env.close();
});
