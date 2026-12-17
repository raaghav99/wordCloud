// Preview 90 (ideas 104, 115): a ping when the nitro bar is full again (only after it was used); the pause card names rain / dusk.
import test from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame } from './helpers.mjs';

test('nitro refill ping fires once, only racing, never at the start', async () => {
  const env = await startEnv();
  const g = await openGame(env, { track: 1, size: { width: 1280, height: 720 } }); await g.race();
  const r = await g.ev(() => { window.__sr.state.mode = 'racing'; window.__sr.player.started = true; const f = window.__sr.nitroPing; f(1); const o = []; o.push(f(1)); o.push(f(0.4)); o.push(f(0.8)); o.push(f(1)); o.push(f(1)); return o; });
  assert.deepEqual(r, [false, false, false, true, false]);
  const r2 = await g.ev(() => { const sr = window.__sr; sr.nitroPing(0.2); sr.state.mode = 'countdown'; const a = sr.nitroPing(1); return a; });
  assert.equal(r2, false);
  await g.close(); await env.close();
});

test('pause card shows the weather icon in rain', async () => {
  const env = await startEnv();
  const g = await openGame(env, { track: 1, size: { width: 1280, height: 720 } }); await g.race();
  const t = await g.ev(() => { window.__sr.track.weather = 'rain'; return window.__sr.pauseInfo(); });
  assert.match(t, /🌧/);
  const c = await g.ev(() => { window.__sr.track.weather = 'clear'; return window.__sr.pauseInfo(); });
  assert.doesNotMatch(c, /🌧|🌇/);
  await g.close(); await env.close();
});
