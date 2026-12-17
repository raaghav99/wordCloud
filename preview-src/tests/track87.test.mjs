// Preview 87 (manual-play fixes): the idle menu wakes on resize/rotate; the phone countdown no longer overlaps (tip clear of the number, help line hidden).
import test from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame } from './helpers.mjs';

test('idle start menu wakes when the screen is resized or rotated', async () => {
  const env = await startEnv();
  const g = await openGame(env, { track: 1, size: { width: 800, height: 450 }, menu: true });
  const r = await g.ev(() => { const sr = window.__sr; const t0 = performance.now(); const before = sr.menuIdle(t0 + 61000); window.dispatchEvent(new Event('orientationchange')); return { before, mode: sr.state.mode }; });
  assert.equal(r.mode, 'menu');
  assert.equal(r.before, true);
  const after = await g.ev(() => window.__sr.menuIdle(performance.now() + 100));
  assert.equal(after, false);
  await g.close(); await env.close();
});

test('phone countdown at 640x300: tip above the number, help line hidden', async () => {
  const env = await startEnv();
  const g = await openGame(env, { track: 1, mobile: true, size: { width: 640, height: 300 } });
  await g.sim(1.5);
  const r = await g.ev(() => { const w = document.getElementById('warn').getBoundingClientRect(); const h = document.querySelector('#msg .hlp'); const big = document.querySelector('#msg .big'); return { warnB: w.bottom, bigT: big ? big.getBoundingClientRect().top : null, hlp: h ? getComputedStyle(h).display : 'none' }; });
  assert.equal(r.hlp, 'none');
  assert.ok(r.bigT === null || r.warnB <= r.bigT + 2, `tip bottom ${r.warnB} vs number top ${r.bigT}`);
  await g.close(); await env.close();
});
