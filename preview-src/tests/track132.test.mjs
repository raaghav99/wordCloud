// Preview 132 (CONCEPT "Powers"): all 11 single-player powers in ONE preview; per-power on/off panel (pause card), testing mode, announcement, phone layout. Offline only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame } from './helpers.mjs';
const t = process.env.PREVIEW === 'preview132' ? test : test.skip;
const near = () => { const sr = window.__sr, p = sr.player; sr.ais[0].prog = p.prog + 12 / sr.track.spacing; sr.ais[0].lat = 0; };

t('all 11 powers are on by default and each one fires from its key (rivals placed for blast / freeze / magnet)', async () => {
  const env = await startEnv(); const g = await openGame(env, { track: 1 }); await g.race(); await g.page.keyboard.down('ArrowUp'); await g.sim(3);
  assert.equal(await g.ev(sr => sr.POWERS.filter(p => sr.powerOn(p.id)).length), 11);
  await g.page.evaluate(near); await g.tick(2);
  for (const k of ['KeyO', 'KeyV', 'KeyJ', 'KeyK', 'KeyU', 'KeyY', 'KeyL', 'KeyB']) { await g.page.keyboard.press(k); await g.tick(1); await g.page.evaluate(near); }
  const c = await g.ev(sr => ({ oil: sr.OIL.drops, slow: sr.SLOW.count, hop: sr.HOP.count, fr: sr.FREEZE.count, sh: sr.SHIELD.count, mag: sr.MAG.count, dc: sr.DECOY.count, bl: sr.BLAST.count }));
  assert.deepEqual(c, { oil: 1, slow: 1, hop: 1, fr: 1, sh: 1, mag: 1, dc: 1, bl: 1 }, JSON.stringify(c));
  await g.sim(20); await g.page.keyboard.press('KeyX'); await g.tick(1); await g.page.keyboard.press('KeyZ'); await g.tick(1);
  assert.equal(await g.ev(sr => sr.RUSH.count), 1); assert.equal(await g.ev(sr => sr.SHADOW.count), 1);
  await g.close(); await env.close();
});

t('pause card has ⚡ Powers: unticking Oil switches only Oil off, it is remembered, and everything else still works', async () => {
  const env = await startEnv(); const g = await openGame(env, { track: 1 }); await g.race(); await g.sim(2);
  await g.page.keyboard.press('KeyP'); await g.tick(1);
  await g.page.click('#ppowers'); await g.tick(1);
  assert.equal(await g.ev(() => getComputedStyle(document.getElementById('powerpanel')).display), 'flex');
  assert.equal(await g.ev(() => document.querySelectorAll('#powerpanel input[data-p]').length), 11);
  await g.page.uncheck('#powerpanel input[data-p="oil"]'); await g.page.click('#pclose'); await g.page.keyboard.press('KeyP'); await g.tick(1);
  await g.page.keyboard.down('ArrowUp'); await g.sim(2);
  assert.equal(await g.ev(sr => sr.powerOn('oil')), false); assert.equal(await g.ev(sr => sr.powerOn('hop')), true);
  assert.equal(await g.page.evaluate(() => window.__sr.doOil()), false); assert.equal(await g.page.evaluate(() => window.__sr.doHop()), true);
  assert.equal(JSON.parse(await g.ev(() => localStorage.getItem('sr:powers'))).oil, false);
  await g.close(); await env.close();
});

t('TESTING MODE: every power on whatever the ticks say, and no cooldowns (hop twice in a row); the race start announces the active powers', async () => {
  const env = await startEnv(); const g = await openGame(env, { track: 1 }); await g.race(); await g.page.keyboard.down('ArrowUp');
  await g.page.evaluate(() => { const sr = window.__sr; for (const p of sr.POWERS) sr.PW.on[p.id] = false; sr.PW.test = true; });
  assert.equal(await g.ev(sr => sr.POWERS.filter(p => sr.powerOn(p.id)).length), 11);
  await g.sim(3); assert.equal(await g.ev(sr => sr.PW.announced), true, 'announced');
  assert.equal(await g.page.evaluate(() => window.__sr.doHop()), true); await g.sim(2);
  assert.equal(await g.page.evaluate(() => window.__sr.doHop()), true, 'no cooldown');
  await g.page.evaluate(() => { window.__sr.mp.on = true; }); assert.equal(await g.ev(sr => sr.powerOn('hop')), false, 'online never');
  await g.close(); await env.close();
});

for (const [w, h] of [[640, 300], [740, 360], [844, 390]]) {
  t(`phone ${w}x${h}: with every power ready, all round buttons are on screen, clear of each other and of every control; a tap fires`, async () => {
    const env = await startEnv(); const g = await openGame(env, { track: 1, mobile: true, size: { width: w, height: h } }); await g.race();
    await g.page.evaluate(() => { const sr = window.__sr; sr.PW.test = true; });
    await g.sim(1); await g.page.evaluate(near); await g.tick(3);
    const r = await g.page.evaluate(() => {
      const R = e => { const q = e.getBoundingClientRect(); return { l: q.left, t: q.top, r: q.right, b: q.bottom }; };
      const bs = [...document.querySelectorAll('#powerbar button')].filter(b => getComputedStyle(b).display !== 'none');
      const ov = (a, o) => a.l < o.r - 2 && a.r > o.l + 2 && a.t < o.b - 2 && a.b > o.t + 2;
      const bad = [];
      for (const b of bs) { const me = R(b); if (me.l < 0 || me.r > innerWidth || me.t < 0 || me.b > innerHeight) bad.push('off:' + b.id);
        for (const e of document.querySelectorAll('button[data-k], #speed, #mini, .hud')) if (e.offsetParent && !['nitro', 'heat'].includes(e.id) && ov(me, R(e))) bad.push(b.id + '×' + (e.id || e.className));
        for (const o of bs) if (o !== b && ov(me, R(o))) bad.push(b.id + '×' + o.id); }
      return { n: bs.length, bad, ids: bs.map(b => b.id) };
    });
    assert.ok(r.n >= 8, 'visible buttons ' + r.ids); assert.deepEqual(r.bad, []);
    await g.page.evaluate(() => document.getElementById('hopbtn').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))); await g.tick(1);
    assert.equal(await g.ev(sr => sr.HOP.count), 1, 'tap fired');
    await g.close(); await env.close();
  });
}

t('the pause card ⚡ Powers panel fits a phone screen (640x300) and its Done button is tappable', async () => {
  const env = await startEnv(); const g = await openGame(env, { track: 1, mobile: true, size: { width: 640, height: 300 } }); await g.race(); await g.sim(1);
  await g.page.keyboard.press('KeyP'); await g.tick(1); await g.page.click('#ppowers'); await g.tick(1);
  const r = await g.page.evaluate(() => { const q = document.querySelector('#powerpanel > div').getBoundingClientRect(), d = document.getElementById('pclose').getBoundingClientRect(); return { b: q.bottom, h: innerHeight, db: d.bottom, w: q.right - q.left, W: innerWidth }; });
  assert.ok(r.b <= r.h + 1 && r.db <= r.h + 1 && r.w <= r.W, JSON.stringify(r));
  await g.close(); await env.close();
});

t('finishing a race clears shadow / clones / oil and hides every power button', async () => {
  const env = await startEnv(); const g = await openGame(env, { track: 1 }); await g.race(); await g.sim(1);
  await g.page.evaluate(() => { const sr = window.__sr; sr.doShadow(); sr.doDecoy(); sr.doShield(); }); await g.tick(1);
  await g.page.evaluate(() => { window.__sr.state.mode = 'finished'; }); await g.tick(2);
  assert.equal(await g.ev(sr => sr.DECOY.cars.length + sr.SHADOW.zs.length), 0);
  assert.deepEqual(await g.ev(() => [...document.querySelectorAll('#powerbar button')].filter(b => b.style.display !== 'none').map(b => b.id)), []);
  await g.close(); await env.close();
});
