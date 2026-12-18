// Preview 118 (EXPERIMENT X53 Tunnel Rush): key X / the ⚡ button: faster than nitro for 3.5 s, cars in the way are flung, the road cracks, debris flies; 18 s cooldown
import test from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame } from './helpers.mjs';
const t = process.env.PREVIEW === 'preview118' ? test : test.skip;
const kmh = g => g.ev(sr => Math.hypot(sr.player.vx, sr.player.vz) * 3.6);

t('X starts a rush: much faster than normal, ends after 3.5 s, 18 s cooldown, button shows', async () => {
  const env = await startEnv();
  const g = await openGame(env, { track: 1 });
  await g.race(); await g.page.keyboard.down('ArrowUp'); await g.sim(2);
  const before = await kmh(g);
  assert.equal(await g.ev(() => document.getElementById('rushbtn').dataset.ready), '1');
  await g.page.keyboard.press('KeyX'); await g.tick(1);
  assert.ok(await g.ev(sr => sr.RUSH.t) > 2.5, 'rushing');
  await g.sim(1.5);
  const during = await kmh(g);
  assert.ok(during > before + 60, `rush ${during} vs before ${before}`);
  assert.ok(await g.ev(() => /s$/.test(document.getElementById('rushbtn').textContent)), 'timer pill');
  await g.sim(3);
  assert.equal(await g.ev(sr => sr.RUSH.t) <= 0, true, 'rush over');
  assert.equal(await g.ev(sr => sr.rushReady()), false, 'cooling down');
  await g.sim(18);
  assert.equal(await g.ev(sr => sr.rushReady()), true, 'ready after the cooldown');
  await g.close(); await env.close();
});

t('a rival in the way is flung aside, the road cracks (skid marks), chunks and no damage to you', async () => {
  const env = await startEnv();
  const g = await openGame(env, { track: 1 });
  await g.race(); await g.sim(1);
  const skid0 = await g.ev(sr => sr.skids.count), dmg0 = await g.ev(sr => sr.player.damage);
  await g.page.evaluate(() => { const sr = window.__sr, p = sr.player; sr.ais[0].prog = p.prog + 3 / sr.track.spacing; sr.ais[0].lat = p.lat + 1; sr.ais[0].stun = 0; }); await g.tick(1);
  await g.page.evaluate(() => window.__sr.doRush()); await g.tick(2); const flung1 = await g.ev(sr => sr.RUSH.flung); await g.sim(0.8);
  const r = await g.ev(sr => ({ flung: sr.RUSH.flung, stun: sr.ais[0].stun, vlat: Math.abs(sr.ais[0].vlat), chunks: sr.debris.length, skids: sr.skids.count, dmg: sr.player.damage }));
  assert.ok(flung1 >= 1, 'flung'); assert.ok(r.chunks > 0, 'chunks'); assert.ok(r.skids > skid0 + 10, 'cracks'); assert.equal(r.dmg, dmg0, 'no damage');
  await g.close(); await env.close();
});

t('no rush in the countdown, online, and the count shows on the results', async () => {
  const env = await startEnv();
  const g = await openGame(env, { track: 1 });
  assert.equal(await g.page.evaluate(() => window.__sr.doRush()), false, 'countdown');
  await g.race(); await g.sim(1);
  assert.equal(await g.page.evaluate(() => window.__sr.doRush()), true);
  await g.page.evaluate(() => window.__sr.resultsWith(0, 0));
  assert.match(await g.ev(() => document.getElementById('msg').textContent), /⚡ Rushes 1/);
  await g.page.evaluate(() => { window.__sr.mp.on = true; });
  assert.equal(await g.ev(sr => sr.rushReady()), false, 'online: never');
  await g.close(); await env.close();
});
