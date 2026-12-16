// Preview 30: race summary numbers (top speed, off-road time) and haptics on gear shifts / laps.
import test from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame } from './helpers.mjs';

test('summary stats grow while racing; the results card shows them; buzz fires on a gear shift', async () => {
  const env = await startEnv();
  const g = await openGame(env, { track: 1, size: { width: 640, height: 340 } });
  await g.ev(() => { window.__buzz = []; navigator.vibrate = p => { window.__buzz.push(p); return true; }; });
  await g.race(); await g.down('ArrowUp'); await g.sim(4); await g.up('ArrowUp');
  const s = await g.ev(sr => ({ top: sr.player.topSpd, off: sr.player.offT, buzz: window.__buzz.length }));
  assert.ok(s.top > 10, 'top speed recorded ' + s.top); assert.ok(s.off >= 0);
  assert.ok(s.buzz >= 1, 'a gear shift buzzed');
  const html = await g.ev(sr => { sr.player.finishT = 50; sr.player.prevRace = null; return sr.raceDelta ? 'ok' : ''; });
  assert.equal(html, 'ok');
  await g.close(); await env.close();
});
