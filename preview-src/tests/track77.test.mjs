// Preview 77: a haptic tick on each countdown number and a double buzz on GO (follows the Vibration setting).
import test from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame } from './helpers.mjs';

test('countdown haptics', async () => {
  const env = await startEnv();
  const g = await openGame(env, { track: 1, mobile: true, size: { width: 640, height: 300 } });
  await g.ev(() => { window.__b = []; navigator.vibrate = p => { window.__b.push(JSON.stringify(p)); return true; }; });
  await g.sim(3.4);
  const b = await g.ev(() => window.__b);
  assert.ok(b.filter(x => x === '15').length >= 2, 'ticks: ' + b);
  assert.ok(b.includes('[40,30,40]'), 'GO double: ' + b);
  await g.ev(sr => { sr.settings.haptics = false; window.__b.length = 0; sr.resetRace(sr.track.idx); });
  await g.sim(3.4);
  assert.equal(await g.ev(() => window.__b.length), 0, 'haptics off: silent');
  await g.close(); await env.close();
});
