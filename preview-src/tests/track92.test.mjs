// Preview 92 (ideas 107, 118): a toast the first time you beat your saved top speed in a race (only with an existing record); resetRace loads the record.
import test from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame } from './helpers.mjs';

test('new top speed toast: once per race, only above a saved record', async () => {
  const env = await startEnv();
  const g = await openGame(env, { track: 1, size: { width: 1280, height: 720 } }); await g.race(); await g.sim(5);   // the grid tip is gone
  const r = await g.ev(() => { const sr = window.__sr; sr.player.started = true; const o = [];
    sr.setTopRec(0); sr.player.topSpd = 60; o.push(sr.topToast());          // no record yet: no toast
    sr.setTopRec(180); sr.player.topSpd = 50; o.push(sr.topToast());         // exactly at the record: no
    sr.player.topSpd = 52; o.push(sr.topToast());                              // beaten: yes (after any warning has expired)
    sr.player.topSpd = 55; o.push(sr.topToast());                              // only once per race
    return o; });
  assert.deepEqual(r.slice(0, 2), [false, false]);
  assert.equal(r[2], true);
  assert.equal(r[3], false);
  await g.close(); await env.close();
});

test('resetRace loads the saved record from the profile and re-arms the toast', async () => {
  const env = await startEnv();
  const g = await openGame(env, { track: 1, size: { width: 1280, height: 720 } }); await g.race();
  await g.ev(() => { window.__sr.store.set('profile', { races: 1, wins: 0, podiums: 0, top: 150 }); window.__sr.resetRace(window.__sr.track.idx); window.__sr.player.started = true; window.__sr.player.topSpd = 45; });   // 162 km/h > 150 + 2
  await g.sim(3.6); await g.tick(2);   // the grid tip (3.4 s) expires; the toast fires as soon as it may
  assert.match(await g.ev(() => document.getElementById('warn').textContent), /New top speed/);
  await g.close(); await env.close();
});
