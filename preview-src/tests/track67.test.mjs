// Preview 67: controller-connected toast; gamepad rumble goes along with the phone vibration (only if haptics are on).
import test from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame } from './helpers.mjs';

test('controller toast and rumble', async () => {
  const env = await startEnv();
  const g = await openGame(env, { track: 1, size: { width: 640, height: 340 } }); await g.race();
  await g.ev(() => { window.__fx = []; const pad = { buttons: [], axes: [], vibrationActuator: { playEffect: (t, o) => { window.__fx.push(o); return Promise.resolve(); } } }; navigator.getGamepads = () => [pad]; });
  await g.ev(sr => sr.rumble([30, 40, 30]));
  const fx = await g.ev(() => window.__fx);
  assert.equal(fx.length, 1); assert.ok(fx[0].duration >= 60 && fx[0].duration <= 300, JSON.stringify(fx));
  await g.ev(sr => { sr.settings.haptics = false; });
  await g.ev(() => window.__fx.splice(0)); await g.ev(sr => sr.buzz([30, 40, 30]));
  assert.equal(await g.ev(() => window.__fx.length), 0, 'haptics off: no rumble');
  await g.ev(() => window.dispatchEvent(new Event('gamepadconnected'))); await g.tick(2);
  assert.match(await g.ev(() => document.getElementById('warn').textContent), /Controller connected/);
  await g.close(); await env.close();
});
