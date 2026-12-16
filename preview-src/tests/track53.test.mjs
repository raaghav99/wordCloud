// Preview 53: rivals have different SHAPES on the minimap (colour-blind friendly); the player stays a round dot.
import test from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame } from './helpers.mjs';

test('minimap dots: three rivals draw three different shapes', async () => {
  const env = await startEnv();
  const g = await openGame(env, { track: 1, size: { width: 800, height: 450 } }); await g.race(); await g.tick(2);
  // force a draw: the 30 Hz throttle uses performance.now (fake): advance it
  await g.sim(0.2);
  const r = await g.ev(sr => {
    const c = document.getElementById('mini').getContext('2d'), n = { rect: 0, moveTo: 0, arc: 0 }, orig = {};
    for (const k of Object.keys(n)) { orig[k] = c[k]; c[k] = function (...a) { n[k]++; return orig[k].apply(this, a); }; }
    sr.setHudCache(false); sr.drawMini(); sr.setHudCache(true);
    for (const k of Object.keys(n)) c[k] = orig[k];
    return n;
  });
  assert.equal(r.rect, 1, 'a square rival: ' + JSON.stringify(r));
  assert.equal(r.moveTo, 2, 'a triangle and a diamond: ' + JSON.stringify(r));
  assert.ok(r.arc >= 1, 'the round player dot: ' + JSON.stringify(r));
  await g.close(); await env.close();
});
