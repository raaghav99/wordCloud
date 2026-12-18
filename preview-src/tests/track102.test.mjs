// Preview 102 (ideas 146, 150, 156): win streak on the start menu; a light buzz when you pass a rival; engine health on the pause card.
import test from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame } from './helpers.mjs';

test('win streak: counts wins in a row (shown from 2), a non-win resets it', async () => {
  const env = await startEnv();
  const g = await openGame(env, { track: 1, size: { width: 1280, height: 720 } }); await g.race();
  const wins = await g.ev(async () => { const sr = window.__sr, o = []; sr.player.finishT = 100;
    for (const place of [1, 1, 1, 3]) { sr.state.mode = 'racing'; sr.resetRace(sr.track.idx); sr.player.finishT = 100; sr.recordProfile(place); o.push(sr.store.get('streak', 0)); if (place === 3) o.push('races' + sr.store.get('profile', null).races); o.push(document.getElementById('mstats').textContent.includes('Streak')); }
    return o; });
  assert.deepEqual(wins, [1, false, 2, true, 3, true, 0, 'races4', false]);
  await g.close(); await env.close();
});

test('passing a rival gives a short buzz', async () => {
  const env = await startEnv();
  const g = await openGame(env, { track: 1, mobile: true, size: { width: 740, height: 360 } }); await g.race(); await g.sim(4);
  const v = await g.ev(() => { window.__v = []; Object.defineProperty(navigator, 'vibrate', { configurable: true, value: p => { window.__v.push(p); return true; } });
    const sr = window.__sr; sr.player.started = true; sr.player.finished = false; sr.placeToast(4); sr.placeToast(3); return window.__v.slice(); });
  assert.deepEqual(v, [12]);
  await g.close(); await env.close();
});

test('pause card shows engine health only when damaged', async () => {
  const env = await startEnv();
  const g = await openGame(env, { track: 1, size: { width: 1280, height: 720 } }); await g.race(); await g.sim(4);
  const r = await g.ev(() => { const sr = window.__sr; sr.player.damage = 0; const a = sr.pauseInfo(); sr.player.damage = 0.25; return { a, b: sr.pauseInfo() }; });
  assert.doesNotMatch(r.a, /🔧/); assert.match(r.b, /🔧 75%/);
  await g.close(); await env.close();
});
