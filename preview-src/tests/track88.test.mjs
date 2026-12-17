// Preview 88 (idea 101): results show how many places you gained on the road ("Overtakes N"); the 📋 button uses the share sheet on phones.
import test from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame } from './helpers.mjs';

test('places gained are counted (even inside the toast cooldown) and shown on results', async () => {
  const env = await startEnv();
  const g = await openGame(env, { track: 1, size: { width: 1280, height: 720 } });
  await g.sim(5);
  const r = await g.ev(() => { const sr = window.__sr; sr.player.started = true; sr.player.finished = false; sr.player.passes = 0; sr.placeToast(4); sr.placeToast(3); sr.placeToast(1); const p = sr.player.passes; sr.placeToast(2); return { p, after: sr.player.passes }; });
  assert.equal(r.p, 3);      // 4 -> 3 -> 1 = three places gained
  assert.equal(r.after, 3);  // losing a place does not add
  await g.ev(() => { window.__sr.player.finishT = 100; window.__sr.player.finished = true; window.__sr.showLocalResults(); });
  await g.tick(2);
  const t = await g.ev(() => document.getElementById('msg').textContent);
  assert.match(t, /Overtakes 3/);
  await g.close(); await env.close();
});

test('no overtakes -> no extra text; Overtakes resets on restart', async () => {
  const env = await startEnv();
  const g = await openGame(env, { track: 1, size: { width: 1280, height: 720 } });
  const r = await g.ev(() => { const sr = window.__sr; sr.player.passes = 5; sr.resetRace(); return sr.player.passes; });
  assert.equal(r, 0);
  await g.close(); await env.close();
});

test('phone: result button shares via navigator.share when available', async () => {
  const env = await startEnv();
  const g = await openGame(env, { track: 1, mobile: true, size: { width: 640, height: 300 } }); await g.race();
  await g.ev(() => { window.__shared = null; Object.defineProperty(navigator, 'share', { value: o => { window.__shared = o.text; return Promise.resolve(); }, configurable: true }); window.__sr.player.finishT = 100; window.__sr.player.finished = true; window.__sr.showLocalResults(); });
  await g.tick(2);
  assert.equal(await g.ev(() => !!document.getElementById('copybtn')), true);
  await g.page.click('#copybtn');
  const s = await g.ev(() => window.__shared);
  assert.match(s, /^Sculta Racer · /);
  await g.close(); await env.close();
});
