// Preview 97 (manual-play fixes after 96): the grid tip sits under the start lights, not on them; the phone countdown no longer prints the track name behind the Tilt pill; cancelling the share sheet is not an error.
import test from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame } from './helpers.mjs';

for (const [w, h] of [[640, 300], [844, 390]]) {
  test(`grid tip is below the start lights at ${w}x${h}`, async () => {
    const env = await startEnv();
    const g = await openGame(env, { track: 1, mobile: true, size: { width: w, height: h } });
    await g.sim(1.5);
    const r = await g.ev(() => { const q = s => { const e = document.querySelector(s); return e ? e.getBoundingClientRect() : null; }; const w = q('#warn'), l = q('#lights'), big = q('#msg .big'), hlp = document.querySelector('#msg .hlp'); return { warnT: w.top, warnB: w.bottom, lightsB: l ? l.bottom : 0, bigT: big ? big.top : 1e9, hlp: hlp ? getComputedStyle(hlp).display : 'none', small: (document.querySelector('#msg .small') || {}).textContent || '' }; });
    assert.ok(r.warnT >= r.lightsB - 1, `tip top ${r.warnT} vs lights bottom ${r.lightsB}`);
    assert.ok(r.warnB <= r.bigT + 2, `tip bottom ${r.warnB} vs number top ${r.bigT}`);
    assert.equal(r.hlp, 'none');
    await g.close(); await env.close();
  });
}

test('desktop countdown still shows the track name', async () => {
  const env = await startEnv();
  const g = await openGame(env, { track: 1, size: { width: 1280, height: 720 } });
  await g.sim(1.5);
  assert.match(await g.ev(() => document.getElementById('msg').textContent), /Green Valley/);
  await g.close(); await env.close();
});

test('cancelling the share sheet leaves the button as it was', async () => {
  const env = await startEnv();
  const g = await openGame(env, { track: 1, mobile: true, size: { width: 640, height: 300 } }); await g.race();
  await g.ev(() => { Object.defineProperty(navigator, 'share', { configurable: true, value: () => Promise.reject(Object.assign(new Error('cancel'), { name: 'AbortError' })) }); window.__sr.player.finishT = 100; window.__sr.showLocalResults(); });
  await g.page.click('#copybtn'); await g.tick(2);
  assert.equal(await g.ev(() => document.getElementById('copybtn').textContent), '📋');
  await g.ev(() => { Object.defineProperty(navigator, 'share', { configurable: true, value: () => Promise.reject(new Error('boom')) }); });
  await g.page.click('#copybtn'); await g.tick(2);
  assert.equal(await g.ev(() => document.getElementById('copybtn').textContent), '✗');
  await g.close(); await env.close();
});
