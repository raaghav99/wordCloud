// Preview 40 (performance): HUD panel HTML only rebuilt when it changes; minimap dots at 30 Hz. Same look, measured.
import test from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame } from './helpers.mjs';

test('HUD + minimap cost per frame drops, and the panel/minimap content is identical', async () => {
  const env = await startEnv();
  const g = await openGame(env, { track: 1, size: { width: 640, height: 340 } }); await g.race(); await g.down('ArrowUp'); await g.sim(4);
  const bench = on => g.ev((sr, on) => {
    sr.setHudCache(on); const N = 4000; sr.updateHud(0.016); const t0 = Date.now();   // (performance.now is the fake clock; Date.now is real)
    for (let i = 0; i < N; i++) sr.updateHud(0.016);
    return (Date.now() - t0) / N;
  }, on);
  const off = await bench(false), on = await bench(true);
  console.log(`# updateHud per call: ${off.toFixed(3)} ms (rebuild every frame) -> ${on.toFixed(3)} ms (cached)`);
  assert.ok(on < off, `cached must be cheaper: ${on} vs ${off}`);
  // the minimap redraws at most every 30 ms: two calls in the same instant draw once
  const draws = await g.ev(sr => { sr.setHudCache(true); const c = document.getElementById('mini').getContext('2d'), o = c.drawImage; let n = 0; c.drawImage = function (...a) { n++; return o.apply(this, a); }; sr.drawMini(); sr.drawMini(); sr.drawMini(); c.drawImage = o; return n; });
  assert.ok(draws <= 1, 'throttled: ' + draws);
  // identical panel text with and without the cache
  const html = async v => { await g.ev((sr, v) => { sr.setHudCache(v); }, v); await g.tick(3); return g.ev(() => document.getElementById('info').innerHTML.replace(/<i id="hT">[^<]*<\/i>|<i id="hL">[^<]*<\/i>|<i id="hG"[^>]*>[^<]*<\/i>/g, '')); };
  assert.equal(await html(true), await html(false), 'same panel HTML');
  // a change still shows: a lap-count / drift-total change rebuilds
  await g.ev(sr => { sr.setHudCache(true); sr.player.driftTotal = 4321; }); await g.tick(2);
  assert.match(await g.ev(() => document.getElementById('info').textContent), /Drift 4321/);
  await g.close(); await env.close();
});
