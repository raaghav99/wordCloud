// Preview 117 (EXPERIMENT X52 Blast): key B / the 💥 button throws nearby rivals away; 12 s cooldown
import test from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame } from './helpers.mjs';
const t = process.env.PREVIEW === 'preview117' ? test : test.skip;

const near = g => g.page.evaluate(() => { const sr = window.__sr, a = sr.ais ? sr.ais[0] : null; return !!a; });

t('B throws a rival in range away: stun, slower, pushed sideways; a rival far away is not touched; cooldown 12 s', async () => {
  const env = await startEnv();
  const g = await openGame(env, { track: 1 });
  await g.race(); await g.sim(1);
  const place = d => g.page.evaluate(d => { const sr = window.__sr, p = sr.player; const sp = sr.track.spacing; sr.ais.forEach((a, k) => { a.prog = p.prog + (k === 0 ? d : 300) / sp; a.lat = p.lat; a.stun = 0; a.speed = 40; a.vlat = 0; }); }, d);
  await place(10); await g.tick(2);
  assert.equal(await g.ev(() => document.getElementById('blastbtn').dataset.ready), '1', 'button shows with a rival in range');
  await g.page.keyboard.press('KeyB'); await g.tick(1);
  const r = await g.ev(sr => ({ stun: sr.ais[0].stun, speed: sr.ais[0].speed, vlat: Math.abs(sr.ais[0].vlat), far: sr.ais[1].stun, n: sr.BLAST.count }));
  assert.ok(r.stun > 1, 'stunned'); assert.ok(r.speed < 25, 'slowed'); assert.ok(r.vlat > 10, 'thrown sideways'); assert.equal(r.far, 0, 'far rival untouched'); assert.equal(r.n, 1);
  await place(10); await g.tick(2);
  assert.equal(await g.ev(sr => sr.blastReady()), false, 'cooling down');
  assert.equal(await g.page.evaluate(() => window.__sr.doBlast()), false);
  await g.sim(12);
  await place(10); await g.tick(2);
  assert.equal(await g.page.evaluate(() => window.__sr.doBlast()), true, 'ready again after 12 s');
  await g.close(); await env.close();
});

t('no blast with nobody in range, none in the countdown, none online, count shows on the results', async () => {
  const env = await startEnv();
  const g = await openGame(env, { track: 1 });
  assert.equal(await g.page.evaluate(() => window.__sr.doBlast()), false, 'countdown');
  await g.race(); await g.sim(1);
  await g.page.evaluate(() => { const sr = window.__sr, p = sr.player; sr.ais.forEach(a => { a.prog = p.prog + 300 / sr.track.spacing; }); }); await g.tick(2);
  assert.equal(await g.page.evaluate(() => window.__sr.doBlast()), false, 'nobody near');
  await g.page.evaluate(() => { const sr = window.__sr, p = sr.player; sr.ais[0].prog = p.prog + 8 / sr.track.spacing; sr.ais[0].lat = p.lat; }); await g.tick(2);
  assert.equal(await g.page.evaluate(() => window.__sr.doBlast()), true);
  await g.page.evaluate(() => window.__sr.resultsWith(0, 0));
  assert.match(await g.ev(() => document.getElementById('msg').textContent), /💥 Blasts 1/);
  await g.page.evaluate(() => { window.__sr.mp.on = true; });
  assert.equal(await g.ev(sr => sr.blastReady()), false, 'online: never');
  await g.close(); await env.close();
});
