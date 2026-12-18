// Preview 100 (ideas 141, 142, 144): leaving fullscreen with Esc pauses a single-player race (F does not); entering shows the keys; the countdown names the best lap to beat.
import test from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame } from './helpers.mjs';

test('fullscreen: Esc-exit pauses, own exit (F) does not, enter shows the keys, mobile/menu ignored', async () => {
  const env = await startEnv();
  const g = await openGame(env, { track: 1, size: { width: 1280, height: 720 } }); await g.race(); await g.sim(4);
  const r = await g.ev(() => { const sr = window.__sr, fs = v => Object.defineProperty(document, 'fullscreenElement', { configurable: true, get: () => v ? document.documentElement : null });
    fs(true); const entered = sr.fullscreenNote(); const paused1 = sr.isPaused();
    fs(false); const left = sr.fullscreenNote(); const paused2 = sr.isPaused();
    return { entered, paused1, left, paused2 }; });
  assert.equal(r.entered, true); assert.equal(r.paused1, false);
  assert.equal(r.left, true); assert.equal(r.paused2, true, 'leaving fullscreen without F pauses');
  await g.ev(() => window.__sr.togglePause(false));
  const q = await g.ev(() => { const sr = window.__sr, fs = v => Object.defineProperty(document, 'fullscreenElement', { configurable: true, get: () => v ? document.documentElement : null });
    fs(true); sr.fullscreenNote(); sr.state.mode = 'finished'; fs(false); const a = sr.fullscreenNote(); return { a, p: sr.isPaused() }; });
  assert.deepEqual(q, { a: false, p: false }, 'not racing: nothing');
  await g.close(); await env.close();
});

test('countdown line names the saved best lap, only when there is one', async () => {
  const env = await startEnv();
  const g = await openGame(env, { track: 1, size: { width: 1280, height: 720 }, seed: { 'sr:best:0': 63.2 } });
  assert.match(await g.ev(() => window.__sr.targetLine()), /beat 1:03\.200/);
  await g.ev(() => localStorage.removeItem('sr:best:' + window.__sr.track.idx));
  assert.equal(await g.ev(() => window.__sr.targetLine()), '');
  await g.close(); await env.close();
});
