// Preview 47: steering response Soft / Normal / Sharp (☰ panel, saved): the wheel reaches full lock slower or faster.
import test from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame } from './helpers.mjs';

test('steering sensitivity changes how fast the wheel turns, and is saved', async () => {
  const env = await startEnv();
  const g = await openGame(env, { track: 1, size: { width: 640, height: 340 } }); await g.race(); await g.down('ArrowUp'); await g.sim(2);
  const lock = async mode => {
    await g.ev((sr, m) => { sr.settings.steer = m; sr.player.steer = 0; }, mode);
    await g.down('ArrowLeft'); await g.tick(2, 16); const s = await g.ev(sr => Math.abs(sr.player.steer)); await g.up('ArrowLeft'); await g.sim(0.6);
    return s;
  };
  const soft = await lock('soft'), normal = await lock('normal'), sharp = await lock('sharp');
  console.log(`# steer after 2 frames: soft ${soft.toFixed(3)} normal ${normal.toFixed(3)} sharp ${sharp.toFixed(3)}`);
  assert.ok(soft < normal && normal < sharp, 'soft < normal < sharp');
  await g.ev(sr => { sr.settings.steer = 'normal'; });
  await g.page.click('#hamb'); await g.page.click('#morebtn'); await g.page.click('#steerbtn');
  assert.equal((await g.ev(() => JSON.parse(localStorage.getItem('sr:settings')))).steer, 'sharp', 'normal -> sharp, saved');
  assert.match(await g.ev(() => document.getElementById('steerbtn').textContent), /sharp/);
  await g.close(); await env.close();
});
