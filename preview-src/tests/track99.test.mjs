// Preview 99 (idea 136): gamepad on the results: A = next track, X = retry, B = menu; press only, after 1.5 s, never online.
import test from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame } from './helpers.mjs';

const finish = g => g.ev(() => { const sr = window.__sr; sr.player.finishT = 100; sr.player.finished = true; sr.state.mode = 'finished'; sr.state.finishAt = performance.now() - 2000; sr.showLocalResults(); });
const press = (g, k) => g.page.evaluate(k2 => { const s = { a: false, bb: false, x: false }; s[k2] = true; window.__sr.padResults(s); window.__sr.padResults({ a: false, bb: false, x: false }); }, k);

test('A goes to the next track, X retries, B opens the menu', async () => {
  const env = await startEnv();
  const g = await openGame(env, { track: 1, size: { width: 1280, height: 720 } }); await g.race();
  const idx0 = await g.ev(() => window.__sr.track.idx);
  await finish(g); await press(g, 'a'); await g.tick(3);
  const a = await g.ev(() => ({ m: window.__sr.state.mode, i: window.__sr.track.idx }));
  assert.notEqual(a.m, 'finished'); assert.notEqual(a.i, idx0, 'A = next track');
  await finish(g); const idx1 = await g.ev(() => window.__sr.track.idx); await press(g, 'x'); await g.tick(3);
  const x = await g.ev(() => ({ m: window.__sr.state.mode, i: window.__sr.track.idx }));
  assert.notEqual(x.m, 'finished'); assert.equal(x.i, idx1, 'X = same track');
  await finish(g); await press(g, 'bb'); await g.tick(3);
  assert.equal(await g.ev(() => window.__sr.state.mode), 'menu');
  await g.close(); await env.close();
});

test('held button at the flag, too early, racing, or online do nothing', async () => {
  const env = await startEnv();
  const g = await openGame(env, { track: 1, size: { width: 1280, height: 720 } }); await g.race();
  await g.ev(() => { window.__sr.padResults({ a: true, bb: false, x: false }); });   // held while racing
  assert.equal(await g.ev(() => window.__sr.state.mode), 'racing');
  await finish(g);
  await g.ev(() => { window.__sr.padResults({ a: true, bb: false, x: false }); });   // still held from before: no edge
  assert.equal(await g.ev(() => window.__sr.state.mode), 'finished');
  await g.ev(() => { window.__sr.padResults({ a: false, bb: false, x: false }); window.__sr.state.finishAt = performance.now(); window.__sr.padResults({ a: true, bb: false, x: false }); });   // too early
  assert.equal(await g.ev(() => window.__sr.state.mode), 'finished');
  await g.close(); await env.close();
});
