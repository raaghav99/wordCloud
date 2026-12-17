// Preview 94 (ideas 121, 124, 130): average speed on results; double buzz when the final lap starts (not over a record-lap buzz); "⏸ Paused" tab title.
import test from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame } from './helpers.mjs';

test('results show the average speed next to the top speed', async () => {
  const env = await startEnv();
  const g = await openGame(env, { track: 1, size: { width: 1280, height: 720 } }); await g.race();
  await g.ev(() => { const p = window.__sr.player; p.finishT = 100; p.dist = 2500; p.topSpd = 50; window.__sr.showLocalResults(); });   // 25 m/s = 90 km/h
  assert.match(await g.ev(() => document.getElementById('msg').textContent), /Top 180 \(avg 90\) km\/h/);
  await g.ev(() => { window.__sr.player.dist = 0; window.__sr.showLocalResults(); });
  assert.match(await g.ev(() => document.getElementById('msg').textContent), /Top 180 km\/h/);
  await g.close(); await env.close();
});

test('final lap: one double buzz, but a record lap keeps its own pattern', async () => {
  const env = await startEnv();
  const g = await openGame(env, { track: 1, mobile: true, size: { width: 740, height: 360 } }); await g.race();
  const r = await g.ev(() => { window.__v = []; Object.defineProperty(navigator, 'vibrate', { configurable: true, value: p => { window.__v.push(p); return true; } });
    window.__sr.lapBanner(2, 60, null, false, true, true); const a = window.__v.slice(); window.__v.length = 0;
    window.__sr.lapBanner(2, 60, null, false, true, false); const b = window.__v.slice(); window.__v.length = 0;
    window.__sr.lapBanner(2, 60, -1, true, true, true); const c = window.__v.slice(); return { a, b, c }; });
  assert.deepEqual(r.a, [[40, 50, 40]]);
  assert.deepEqual(r.b, []);
  assert.deepEqual(r.c, []);
  await g.close(); await env.close();
});

test('tab title says Paused while the pause card is open', async () => {
  const env = await startEnv();
  const g = await openGame(env, { track: 1, size: { width: 1280, height: 720 } }); await g.race();
  await g.page.keyboard.press('KeyP'); await g.tick(3);
  assert.match(await g.page.title(), /^⏸ Paused · /);
  await g.page.keyboard.press('KeyP'); await g.tick(3);
  assert.doesNotMatch(await g.page.title(), /Paused/);
  await g.close(); await env.close();
});
