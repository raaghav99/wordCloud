// Preview 91 (ideas 105, 108): results show the best single drift; the start menu shows your top-speed record.
import test from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame } from './helpers.mjs';

test('results: best drift appears next to the drift total', async () => {
  const env = await startEnv();
  const g = await openGame(env, { track: 1, size: { width: 1280, height: 720 } }); await g.race();
  await g.ev(() => { const p = window.__sr.player; p.finishT = 100; p.driftTotal = 300; p.bestDrift = 120; window.__sr.showLocalResults(); });
  assert.match(await g.ev(() => document.getElementById('msg').textContent), /Drift 300 \(best 120\)/);
  await g.ev(() => { const p = window.__sr.player; p.driftTotal = 90; p.bestDrift = 90; window.__sr.showLocalResults(); });
  assert.doesNotMatch(await g.ev(() => document.getElementById('msg').textContent), /best 90/);
  await g.close(); await env.close();
});

test('top-speed record is kept (km/h), shown in the chosen unit, only ever goes up', async () => {
  const env = await startEnv();
  const g = await openGame(env, { track: 1, size: { width: 1280, height: 720 } }); await g.race();
  await g.ev(() => { window.__sr.player.topSpd = 50; window.__sr.recordProfile(2); });
  assert.match(await g.ev(() => document.getElementById('mstats').textContent), /Races 1 · Wins 0 · Podiums 1 · Top 180 km\/h/);
  assert.equal(await g.ev(() => window.__sr.store.get('profile', null).top), 180);
  await g.ev(() => { window.__sr.player.topSpd = 30; window.__sr.recordProfile(3); });   // same raceNo: ignored; a slower race never lowers it either way
  assert.equal(await g.ev(() => window.__sr.store.get('profile', null).top), 180);
  await g.ev(() => { window.__sr.settings.unit = 'mph'; window.__sr.showProfile(); });
  assert.match(await g.ev(() => document.getElementById('mstats').textContent), /Top 112 mph/);
  await g.close(); await env.close();
});
