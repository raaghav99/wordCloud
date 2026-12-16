// Preview 44: Minimal HUD switch (☰ panel) hides the timing tower; saved.
import test from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame } from './helpers.mjs';

test('minimal HUD hides the timing tower, keeps position and speed, and is saved', async () => {
  const env = await startEnv();
  const g = await openGame(env, { track: 1, size: { width: 640, height: 340 } }); await g.race(); await g.tick(2);
  const vis = () => g.ev(() => ({ hst: getComputedStyle(document.querySelector('#info .hst')).display, pos: getComputedStyle(document.querySelector('#info .hpos')).display, speed: document.getElementById('speed').textContent }));
  assert.notEqual((await vis()).hst, 'none');
  await g.page.click('#hamb'); await g.page.click('#morebtn'); await g.page.click('#hudbtn'); await g.tick(2);
  const v = await vis(); assert.equal(v.hst, 'none'); assert.notEqual(v.pos, 'none'); assert.match(v.speed, /km\/h/);
  assert.equal((await g.ev(() => JSON.parse(localStorage.getItem('sr:settings')))).minhud, true);
  await g.page.click('#hamb'); await g.page.click('#hudbtn'); await g.tick(2);
  assert.notEqual((await vis()).hst, 'none', 'back to the full HUD');
  await g.close(); await env.close();
});
