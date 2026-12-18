// Preview 114 (idea 168): pause-card Restart needs a second tap within 3 s; R key still instant
import test from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame } from './helpers.mjs';

test('Restart button: first tap arms, second restarts, late second re-arms', async () => {
  const env = await startEnv();
  const g = await openGame(env, { track: 1 });
  await g.race(); await g.sim(2);
  const t0 = await g.ev(sr => sr.state.raceTime);
  await g.page.keyboard.press('KeyP'); await g.tick(1);
  const txt = () => g.ev(() => document.getElementById('prestart').textContent);
  const tap = d => g.page.evaluate(d => window.__sr.restartTap(performance.now() + d), d);
  assert.equal(await tap(0), false);
  assert.match(await txt(), /Tap again/);
  assert.equal(await g.ev(sr => sr.state.mode), 'racing', 'still in the race');
  assert.equal(await tap(4000), false, 'too late: arms again');
  assert.equal(await tap(4500), true, 'second quick tap restarts');
  assert.match(await txt(), /Restart race/);
  await g.tick(2);
  assert.ok(await g.ev(sr => sr.state.raceTime) < t0, 'race was reset');
  await g.close(); await env.close();
});

test('R key in the pause card restarts at once', async () => {
  const env = await startEnv();
  const g = await openGame(env, { track: 1 });
  await g.race(); await g.sim(2);
  await g.page.keyboard.press('KeyP'); await g.tick(1);
  await g.page.keyboard.press('KeyR'); await g.tick(2);
  assert.ok(await g.ev(sr => sr.state.mode) === 'countdown' || await g.ev(sr => sr.state.raceTime) < 1);
  await g.close(); await env.close();
});
