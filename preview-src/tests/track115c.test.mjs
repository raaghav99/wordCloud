// preview 115 (owner: these UX changes go into 115 itself): owner 2026-12-19: ☰ pauses an offline race; Menu panel scrolls on phones; main > Garage & Settings > Race (garage reachable before the race starts).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame } from './helpers.mjs';
const t = process.env.PREVIEW === 'preview115' ? test : test.skip;
const env = await startEnv();
t('opening the ☰ menu during a race vs the AI pauses it; closing resumes', async () => {
  const g = await openGame(env, { track: 1, size: { width: 740, height: 360 }, mobile: true });
  try {
    await g.race(); await g.ev(sr => sr.resetRace(0)); await g.sim(6);
    const pos = () => g.ev(sr => [Math.round(sr.state.raceTime * 100), sr.state.mode]);
    await g.page.tap('#hamb'); await g.tick(2);
    const a = await pos(); await g.sim(3); const b = await pos();
    assert.deepEqual(a, b, 'frozen while the menu is open');
    await g.page.tap('#hamb'); await g.tick(2); await g.sim(3);
    const c = await pos();
    assert.ok(c[0] > b[0], 'clock runs again after closing');
  } finally { await g.close(); }
});
t('Local race > Garage & Settings: garage opens, saving returns to the settings page, the race has NOT started', async () => {
  const g = await openGame(env, { track: 1, size: { width: 844, height: 390 }, mobile: true, menu: true });
  try {
    await g.ev(() => document.getElementById('mlocal').click());
    assert.match(await g.ev(() => document.getElementById('msettings').querySelector('h1').textContent), /Garage/);
    assert.match(await g.ev(() => document.getElementById('mplay').textContent), /Race/);
    await g.ev(() => document.getElementById('mgarage').click()); await g.tick(2);
    assert.equal(await g.ev(() => document.body.classList.contains('garage')), true, 'garage open');
    assert.equal(await g.ev(sr => sr.state.mode), 'menu', 'still no race');
    assert.match(await g.ev(() => document.getElementById('gdone').textContent), /back to settings/);
    await g.ev(() => document.getElementById('gdone').click()); await g.tick(2);
    assert.equal(await g.ev(() => document.getElementById('msettings').style.display !== 'none' && document.getElementById('menu').style.display !== 'none'), true, 'back on settings');
    assert.equal(await g.ev(sr => sr.state.mode), 'menu', 'race not started');
    await g.ev(() => document.getElementById('mplay').click()); await g.tick(3);
    assert.notEqual(await g.ev(sr => sr.state.mode), 'menu', 'Race starts it');
  } finally { await g.close(); }
});
t('phone 640x300: the ☰ panel and the Garage & Settings page can scroll', async () => {
  const g = await openGame(env, { track: 1, size: { width: 640, height: 300 }, mobile: true });
  try {
    await g.race(); await g.ev(sr => sr.resetRace(0)); await g.sim(2);
    await g.page.tap('#hamb'); await g.tick(2);
    const r = await g.ev(() => { const e = document.getElementById('tracks'); const cs = getComputedStyle(e); const b = e.getBoundingClientRect(); return [e.scrollHeight > e.clientHeight, cs.overflowY, e.clientHeight <= innerHeight, [e.scrollHeight, e.clientHeight, cs.touchAction, Math.round(b.left), Math.round(b.top), Math.round(b.right), Math.round(b.bottom)]]; });
    const lay = await g.ev(() => { const bs = [...document.querySelectorAll('#tracks button')].filter(b => b.offsetParent).map(b => b.getBoundingClientRect()); const p = document.getElementById('tracks').getBoundingClientRect(); return { full: p.left <= 1 && p.top <= 1 && p.right >= innerWidth - 1 && p.bottom >= innerHeight - 1, sameRow: bs.length > 1 && Math.abs(bs[0].top - bs[1].top) < 4, n: bs.length }; });
    assert.equal(lay.full, true, 'full screen'); assert.equal(lay.sameRow, true, 'buttons side by side: ' + JSON.stringify(lay));
    assert.equal(r[1], 'auto'); assert.equal(r[2], true, 'panel fits the screen'); assert.ok(r[3][6] <= 300, 'panel bottom inside the screen ' + r[3][6]);
    if (r[0]) {
      const cdp = await g.page.context().newCDPSession(g.page);
      const pt = y => [{ x: 60, y, id: 1 }];
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pt(250) });
      for (let y = 250; y >= 100; y -= 10) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pt(y) }); await new Promise(r => setTimeout(r, 16)); }
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await new Promise(r => setTimeout(r, 300));
      assert.ok(await g.ev(() => document.getElementById('tracks').scrollTop) > 0, 'scrolled by touch ' + JSON.stringify(r[3]));
    }
  } finally { await g.close(); await env.close(); }
});
