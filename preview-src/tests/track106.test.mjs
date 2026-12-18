// Preview 106 (ideas 165, 172, 177): the Local race button shows the difficulty; the results hint and the pause hint name Esc / H.
import test from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame } from './helpers.mjs';

test('start menu: Local race shows the difficulty and follows a change', async () => {
  const env = await startEnv();
  const g = await openGame(env, { track: 1, menu: true, size: { width: 1280, height: 720 } });
  assert.match(await g.ev(() => document.getElementById('mlocal').textContent), /vs AI · Medium/);
  await g.ev(() => { window.__sr.settings.diff = 'hard'; window.__sr.openMenu(); });
  assert.match(await g.ev(() => document.getElementById('mlocal').textContent), /vs AI · Hard/);
  await g.close(); await env.close();
});

test('results hint names Esc: menu; pause hint names H help; both fit a phone', async () => {
  const env = await startEnv();
  const g = await openGame(env, { track: 1, size: { width: 1280, height: 720 } }); await g.race(); await g.sim(3);
  await g.ev(() => { window.__sr.player.finishT = 100; window.__sr.showLocalResults(); });
  assert.match(await g.ev(() => document.getElementById('msg').textContent), /R: retry · Esc: menu/);
  await g.close();
  const m = await openGame(env, { track: 1, mobile: true, size: { width: 640, height: 300 } }); await m.race(); await m.sim(3);
  await m.ev(() => window.__sr.togglePause(true));
  const r = await m.ev(() => { const b = document.querySelector('#pausebox'), q = b.getBoundingClientRect(); return { t: b.textContent, top: q.top, bottom: q.bottom, h: innerHeight }; });
  assert.match(r.t, /H help/); assert.ok(r.top >= 0 && r.bottom <= r.h, `pause card inside the screen (${r.top}..${r.bottom} of ${r.h})`);
  await m.close(); await env.close();
});
