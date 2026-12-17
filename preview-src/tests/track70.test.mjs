// Preview 70: a 📋 button on the single-player results copies a one-line summary; the card still fits a short screen.
import test from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame } from './helpers.mjs';

test('copy result button', async () => {
  const env = await startEnv();
  const g = await openGame(env, { track: 1, size: { width: 640, height: 300 } }); await g.race();
  await g.ev(() => { window.__clip = null; Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async t => { window.__clip = t; } } }); });
  await g.ev(sr => { sr.player.finishT = 150; sr.player.best = 50; sr.player.laps = [{ t: 50, clean: true }]; sr.showLocalResults(); });
  assert.equal(await g.ev(() => !!document.getElementById('copybtn')), true);
  await g.page.click('#copybtn');
  assert.match(await g.ev(() => window.__clip), /^Sculta Racer · .+ · \d(st|nd|rd|th) place · Race 2:30\.000 · Best lap 0:50\.000 · (Easy|Medium|Hard)$/);
  assert.equal(await g.ev(() => document.getElementById('copybtn').textContent), '✓');
  const r = await g.ev(() => { const c = document.querySelector('#msg .card').getBoundingClientRect(); return { top: c.top, bottom: c.bottom, vh: innerHeight }; });
  assert.ok(r.top >= 0 && r.bottom <= r.vh + 1, 'card fits: ' + JSON.stringify(r));
  await g.close(); await env.close();
});
