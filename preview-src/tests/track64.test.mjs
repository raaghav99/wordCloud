// Preview 64: the pause menu names the track + difficulty and has a Music on/off button (saved).
import test from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame } from './helpers.mjs';

test('pause menu: track, difficulty, music toggle', async () => {
  const env = await startEnv();
  const g = await openGame(env, { track: 1, size: { width: 640, height: 300 } }); await g.race(); await g.sim(1);
  await g.ev(sr => sr.togglePause(true));
  const t = await g.ev(() => document.getElementById('pinfo').textContent);
  assert.match(t, /Green Valley/i); assert.match(t, /Easy|Medium|Hard/i); assert.match(t, /Lap 1\/3/);
  assert.equal(await g.ev(() => document.getElementById('pmusic').textContent), '🎵 Music: on');
  await g.page.click('#pmusic');
  assert.equal(await g.ev(() => document.getElementById('pmusic').textContent), '🎵 Music: off');
  assert.equal((await g.ev(() => JSON.parse(localStorage.getItem('sr:settings')))).music, false);
  const box = await g.ev(() => { const r = document.querySelector('#pausebox > div').getBoundingClientRect(); return { top: r.top, bottom: r.bottom, vh: innerHeight }; });
  assert.ok(box.top >= 0 && box.bottom <= box.vh, 'fits at 640x300: ' + JSON.stringify(box));
  await g.close(); await env.close();
});
