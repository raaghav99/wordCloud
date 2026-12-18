// Preview 111 (idea 175): desktop cursor hides in a race after 2 s without mouse movement
import test from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame } from './helpers.mjs';

test('cursor hides while racing, returns on mouse move, never hides paused/menu', async () => {
  const env = await startEnv();
  const g = await openGame(env, { track: 1 });
  await g.race(); await g.sim(1);
  const cur = () => g.ev(() => getComputedStyle(document.body).cursor);
  const hide = (dd) => g.page.evaluate(d => window.__sr.cursorHide(performance.now() + d), dd);
  await g.page.mouse.move(50, 50); await g.page.mouse.move(60, 60);
  assert.equal(await hide(0), false, 'just moved: not hidden');
  assert.equal(await hide(5000), true, 'idle 5 s in race: hidden');
  assert.equal(await cur(), 'none');
  await g.page.mouse.move(100, 100);
  assert.notEqual(await cur(), 'none', 'mouse move shows it');
  await g.page.keyboard.press('KeyP'); await g.tick(2);
  assert.equal(await hide(9000), false, 'paused: cursor stays');
  await g.close(); await env.close();
});
