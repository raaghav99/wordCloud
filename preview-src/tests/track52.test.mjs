// Preview 52: overall volume steps (full / medium / low) in the Options row; saved; applied to the master gain.
import test from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame } from './helpers.mjs';

test('volume steps change the master level and are saved', async () => {
  const env = await startEnv();
  const g = await openGame(env, { track: 1, size: { width: 640, height: 340 } }); await g.page.mouse.click(5, 5); await g.race();
  const vol = () => g.ev(async () => (await import('/audio.js?v=208')).getVolume());
  assert.equal(await vol(), 1);
  await g.page.click('#hamb'); await g.page.click('#morebtn'); await g.page.click('#volbtn');
  assert.equal(await vol(), 0.55); assert.equal((await g.ev(() => JSON.parse(localStorage.getItem('sr:settings')))).vol, 'mid');
  await g.page.click('#hamb'); await g.page.click('#volbtn'); assert.equal(await vol(), 0.3);
  await g.page.click('#hamb'); await g.page.click('#volbtn'); assert.equal(await vol(), 1, 'cycles back to full');
  assert.match(await g.ev(() => document.getElementById('volbtn').textContent), /full/);
  await g.close(); await env.close();
});
