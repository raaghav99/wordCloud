// Preview 96 (ideas 129, 132): the pause card lists the laps so far and names the M mute key; it still fits a 640x300 phone.
import test from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame } from './helpers.mjs';

test('pause card: laps so far + M mute hint, fits 640x300', async () => {
  const env = await startEnv();
  const g = await openGame(env, { track: 1, mobile: true, size: { width: 640, height: 300 } }); await g.race(); await g.sim(4);
  await g.ev(() => { window.__sr.player.laps = [{ t: 62.1, clean: true }, { t: 59.3, clean: false }]; });
  await g.ev(() => window.__sr.togglePause(true));
  const r = await g.ev(() => { const b = document.querySelector('#pausebox'), q = b.getBoundingClientRect(); return { t: b.textContent, top: q.top, bottom: q.bottom, h: innerHeight }; });
  assert.match(r.t, /Laps 1:02\.100 · 0:59\.300/);
  assert.match(r.t, /M mute/);
  assert.ok(r.top >= 0 && r.bottom <= r.h, `card inside the screen (${r.top}..${r.bottom} of ${r.h})`);
  await g.ev(() => window.__sr.togglePause(false));
  await g.ev(() => { window.__sr.player.laps = []; window.__sr.togglePause(true); });
  assert.doesNotMatch(await g.ev(() => document.querySelector('#pausebox').textContent), /Laps /);
  await g.close(); await env.close();
});
