// Preview 101 (ideas 145, 147, 148): results name a next goal (round figure under your best lap) and a tip after 3+ wall hits; Retry shows its key on desktop only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame } from './helpers.mjs';

test('nextGoal: round figure under the saved best, tip only after 3+ hits', async () => {
  const env = await startEnv();
  const g = await openGame(env, { track: 1, size: { width: 1280, height: 720 }, seed: { 'sr:best:0': 63.2 } }); await g.race();
  const r = await g.ev(() => { const sr = window.__sr, o = []; sr.player.hits = 0; o.push(sr.nextGoal()); sr.player.hits = 3; o.push(sr.nextGoal());
    sr.player.hits = 0; sr.store.set('best:' + sr.track.idx, 63); o.push(sr.nextGoal()); sr.store.set('best:' + sr.track.idx, 62.75); o.push(sr.nextGoal()); localStorage.removeItem('sr:best:' + sr.track.idx); sr.player.hits = 0; o.push(sr.nextGoal()); return o; });
  assert.equal(r[0], ' · Goal: under 1:03.000');
  assert.equal(r[1], ' · Goal: under 1:03.000 · Tip: avoid walls');
  assert.equal(r[2], ' · Goal: under 1:02.500', 'exactly 1:03.000 needs a faster goal');
  assert.equal(r[3], ' · Goal: under 1:02.500');
  assert.equal(r[4], '');
  await g.close(); await env.close();
});

test('results: goal shows on the card; Retry shows (R) on desktop but not on a phone', async () => {
  const env = await startEnv();
  const g = await openGame(env, { track: 1, size: { width: 1280, height: 720 }, seed: { 'sr:best:0': 63.2 } }); await g.race();
  await g.ev(() => { window.__sr.player.finishT = 100; window.__sr.showLocalResults(); });
  assert.match(await g.ev(() => document.getElementById('msg').textContent), /Goal: under 1:03\.000/);
  assert.equal(await g.ev(() => document.getElementById('retry').textContent), '↻ Retry (R)');
  await g.close();
  const m = await openGame(env, { track: 1, mobile: true, size: { width: 740, height: 360 } }); await m.race();
  await m.ev(() => { window.__sr.player.finishT = 100; window.__sr.showLocalResults(); });
  assert.equal(await m.ev(() => document.getElementById('retry').textContent), '↻ Retry');
  await m.close(); await env.close();
});
