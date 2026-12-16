// Preview 49: HUD size Large (☰ panel): the left panel, speedometer and map are 1.25x bigger; saved.
import test from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame } from './helpers.mjs';

test('large HUD scales the panel, speedometer and map, and is saved', async () => {
  const env = await startEnv();
  const g = await openGame(env, { track: 1, size: { width: 800, height: 450 } }); await g.race(); await g.tick(2);
  const w = () => g.ev(() => ['info', 'speed', 'mini'].map(id => document.getElementById(id).getBoundingClientRect().width));
  const a = await w();
  await g.page.click('#hamb'); await g.page.click('#morebtn'); await g.page.click('#bigbtn'); await g.tick(2);
  const b = await w();
  for (let k = 0; k < 3; k++) assert.ok(b[k] > a[k] * 1.2 && b[k] < a[k] * 1.3, `element ${k}: ${a[k]} -> ${b[k]}`);
  assert.equal((await g.ev(() => JSON.parse(localStorage.getItem('sr:settings')))).big, true);
  await g.page.click('#hamb'); await g.page.click('#bigbtn'); await g.tick(2);
  assert.deepEqual(await w(), a, 'back to normal');
  await g.close(); await env.close();
});
