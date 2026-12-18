// Preview 127 (EXPERIMENT X58 Freeze ray): K / ❄ button: the nearest rival ahead (within 70) is frozen 1.8 s; cooldown 10 s
import test from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame } from './helpers.mjs';
const t = process.env.PREVIEW === 'preview127' ? test : test.skip;
const place = (g, ahead) => g.page.evaluate(a => { const sr = window.__sr, p = sr.player; sr.ais[0].prog = p.prog + a / sr.track.spacing; sr.ais[0].lat = p.lat; sr.ais[1].prog = p.prog - 400 / sr.track.spacing; sr.ais[2].prog = p.prog - 420 / sr.track.spacing; }, ahead);

t('K freezes the nearest rival ahead: ice block, crawls, ends after 1.8 s, cooldown 10 s; nobody ahead = nothing; none in the countdown / online', async () => {
  const env = await startEnv(); const g = await openGame(env, { track: 1 });
  assert.equal(await g.page.evaluate(() => window.__sr.doFreeze()), false, 'countdown');
  await g.race(); await g.sim(1);
  await g.page.evaluate(() => { const sr = window.__sr, p = sr.player; sr.ais.forEach(a => { a.prog = p.prog - 300 / sr.track.spacing; }); }); await g.tick(2);
  assert.equal(await g.page.evaluate(() => window.__sr.doFreeze()), false, 'nobody ahead');
  await place(g, 30); await g.tick(2);
  await g.page.keyboard.press('KeyK'); await g.tick(1);
  assert.equal(await g.ev(sr => sr.FREEZE.count), 1);
  assert.ok(await g.ev(sr => sr.ais[0].frozen) > 1, 'frozen');
  assert.equal(await g.ev(sr => sr.FREEZE.ice.some(i => i.visible)), true, 'ice block');
  const sp = await g.ev(sr => sr.ais[0].speed); assert.ok(sp < 25, 'crawls ' + sp);
  await g.sim(2.5); assert.equal(await g.ev(sr => sr.ais[0].frozen), 0, 'thawed'); assert.equal(await g.ev(sr => sr.FREEZE.ice.some(i => i.visible)), false);
  assert.equal(await g.page.evaluate(() => window.__sr.doFreeze()), false, 'cooldown');
  assert.match(await g.ev(() => document.getElementById('freezebtn').textContent), /❄ \d+ s/);
  await g.page.evaluate(() => { window.__sr.mp.on = true; });
  assert.equal(await g.ev(sr => sr.freezeReady()), false);
  await g.close(); await env.close();
});

t('a rival BEHIND you or far ahead is not a target; the results line counts frozen rivals', async () => {
  const env = await startEnv(); const g = await openGame(env, { track: 1 }); await g.race(); await g.sim(1);
  await place(g, 200); await g.tick(2); assert.equal(await g.ev(sr => sr.freezeTarget()), null, 'too far');
  await place(g, -20); await g.tick(2); assert.equal(await g.ev(sr => sr.freezeTarget()), null, 'behind');
  await place(g, 25); await g.tick(2); assert.ok(await g.ev(sr => sr.freezeTarget()), 'ahead');
  await g.page.evaluate(() => window.__sr.doFreeze()); await g.tick(1);
  await g.page.evaluate(() => window.__sr.resultsWith(0, 0));
  assert.match(await g.ev(() => document.getElementById('msg').textContent), /Freeze ray: 1 rival frozen/);
  await g.close(); await env.close();
});

for (const [w, h] of [[640, 300], [740, 360], [844, 390]]) {
  t(`phone ${w}x${h}: round freezebtn above NOS, clear of every other control, tap freezes`, async () => {
    const env = await startEnv(); const g = await openGame(env, { track: 1, mobile: true, size: { width: w, height: h } }); await g.race(); await g.sim(1);
    await place(g, 25); await g.tick(3);
    const r = await g.page.evaluate(() => {
      const b = document.getElementById('freezebtn'), R = e => { const q = e.getBoundingClientRect(); return { l: q.left, t: q.top, r: q.right, b: q.bottom }; };
      const me = R(b), hits = [...document.querySelectorAll('button[data-k], #speed, #mini, .hud')].filter(e => e !== b && e.offsetParent && !['nitro', 'heat'].includes(e.id)).filter(e => { const o = R(e); return me.l < o.r - 2 && me.r > o.l + 2 && me.t < o.b - 2 && me.b > o.t + 2; }).map(e => e.id || e.dataset.k);
      return { vis: getComputedStyle(b).display !== 'none', w: me.r - me.l, h: me.b - me.t, me, hits };
    });
    assert.ok(r.vis); assert.ok(Math.abs(r.w - 70) < 2 && Math.abs(r.h - 70) < 2, 'round ' + r.w + 'x' + r.h);
    assert.ok(r.me.l >= 0 && r.me.r <= w && r.me.t >= 0 && r.me.b <= h); assert.deepEqual(r.hits, []);
    await g.page.evaluate(() => document.getElementById('freezebtn').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))); await g.tick(1);
    assert.equal(await g.ev(sr => sr.FREEZE.count), 1, 'tap froze');
    await g.close(); await env.close();
  });
}

t('finishing while a rival is frozen: the ice block disappears (nothing floats over the results)', async () => {
  const env = await startEnv(); const g = await openGame(env, { track: 1 }); await g.race(); await g.sim(1);
  await place(g, 25); await g.tick(2); await g.page.evaluate(() => window.__sr.doFreeze()); await g.tick(1);
  await g.page.evaluate(() => { window.__sr.state.mode = 'finished'; }); await g.tick(2);
  assert.equal(await g.ev(sr => sr.FREEZE.ice.some(i => i.visible)), false);
  assert.equal(await g.ev(() => document.getElementById('freezebtn').style.display), 'none');
  await g.close(); await env.close();
});
