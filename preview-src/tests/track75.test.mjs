// Preview 75: pause menu shows the saved best lap and has a 🏠 Menu button; the card still fits 640x300.
import test from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame } from './helpers.mjs';

test('pause: best lap, hold-R hint, Menu button', async () => {
  const env = await startEnv();
  const g = await openGame(env, { track: 1, size: { width: 640, height: 300 } }); await g.race(); await g.sim(1);
  await g.ev(sr => sr.store.set('best:' + sr.track.idx, 63.2));
  await g.ev(sr => sr.togglePause(true));
  assert.match(await g.ev(() => document.getElementById('pinfo').textContent), /best 1:03\.200/);
  assert.match(await g.ev(() => document.querySelector('#pausebox').textContent), /hold R in a race/);
  const box = await g.ev(() => { const r = document.querySelector('#pausebox > div').getBoundingClientRect(); return { top: r.top, bottom: r.bottom, vh: innerHeight }; });
  assert.ok(box.top >= 0 && box.bottom <= box.vh, 'fits at 640x300: ' + JSON.stringify(box));
  await g.page.click('#pmenu');
  assert.equal(await g.ev(sr => sr.state.mode), 'menu');
  assert.equal(await g.ev(sr => sr.isPaused()), false);
  await g.close(); await env.close();
});
