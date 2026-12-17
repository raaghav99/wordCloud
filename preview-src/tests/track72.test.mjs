// Preview 72: after two slow windows in the rain, a one-time hint suggests Clear weather.
import test from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame } from './helpers.mjs';

test('slow-frame hint: rain only, two windows, once', async () => {
  const env = await startEnv();
  const g = await openGame(env, { track: 1, size: { width: 640, height: 340 }, query: 'weather=rain' }); await g.race();
  const w = await g.ev(sr => sr.track.weather); 
  if (w !== 'rain') await g.ev(sr => { sr.track.weather = 'rain'; });
  assert.equal(await g.ev(sr => sr.slowHint(0.1)), false, 'one slow window is not enough');
  assert.equal(await g.ev(sr => sr.slowHint(0.016)), false, 'a good window resets');
  assert.equal(await g.ev(sr => sr.slowHint(0.1)), false);
  assert.equal(await g.ev(sr => sr.slowHint(0.1)), true, 'two in a row: hint');
  assert.equal(await g.ev(sr => sr.slowHint(0.1)), false, 'only once');
  await g.tick(2);
  assert.match(await g.ev(() => document.getElementById('warn').textContent), /Clear weather/);
  await g.close(); await env.close();
});

test('no hint in clear weather', async () => {
  const env = await startEnv();
  const g = await openGame(env, { track: 1, size: { width: 640, height: 340 } }); await g.race();
  await g.ev(sr => { sr.track.weather = 'clear'; });
  await g.ev(sr => { sr.slowHint(0.1); }); assert.equal(await g.ev(sr => sr.slowHint(0.1)), false);
  await g.close(); await env.close();
});
