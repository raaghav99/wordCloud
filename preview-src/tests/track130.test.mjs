// Preview 130 (EXPERIMENT X55 Magnet): Y / 🧲 button: a beam locks the nearest rival ahead (60 units) for up to 4 s: you are pulled towards it, it is dragged back; cooldown 14 s
import test from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame } from './helpers.mjs';
const t = process.env.PREVIEW === 'preview130' ? test : test.skip;
const place = (g, ahead) => g.page.evaluate(a => { const sr = window.__sr, p = sr.player; sr.ais[0].prog = p.prog + a / sr.track.spacing; sr.ais[0].lat = p.lat; sr.ais[1].prog = p.prog - 400 / sr.track.spacing; sr.ais[2].prog = p.prog - 420 / sr.track.spacing; }, ahead);

t('Y locks the nearest rival ahead: beam shown, 4 s at most, 14 s cooldown; nobody ahead = nothing; none in the countdown / online', async () => {
  const env = await startEnv(); const g = await openGame(env, { track: 1 });
  assert.equal(await g.page.evaluate(() => window.__sr.doMagnet()), false, 'countdown');
  await g.race(); await g.sim(1);
  await place(g, 300); await g.tick(2); assert.equal(await g.page.evaluate(() => window.__sr.doMagnet()), false, 'nobody within range');
  await place(g, 40); await g.tick(2);
  await g.page.keyboard.press('KeyY'); await g.tick(1);
  assert.equal(await g.ev(sr => sr.MAG.count), 1); assert.equal(await g.ev(sr => sr.MAG.beam.visible), true);
  assert.match(await g.ev(() => document.getElementById('magbtn').textContent), /🧲 \d\.\d s/);
  assert.equal(await g.page.evaluate(() => window.__sr.doMagnet()), false, 'already locked');
  await g.sim(5); assert.equal(await g.ev(sr => sr.MAG.t), 0, 'ended'); assert.equal(await g.ev(sr => sr.MAG.beam.visible), false);
  assert.equal(await g.page.evaluate(() => window.__sr.doMagnet()), false, 'cooldown');
  await g.page.evaluate(() => { window.__sr.mp.on = true; }); assert.equal(await g.ev(sr => sr.magReady()), false);
  await g.close(); await env.close();
});

t('the pull is real: standing still you gain speed towards the locked rival, and the rival is dragged back', async () => {
  const env = await startEnv(); const g = await openGame(env, { track: 1 }); await g.race(); await g.sim(1);
  await place(g, 40); await g.tick(2);
  const sp0 = await g.ev(sr => sr.ais[0].speed);
  await g.page.evaluate(() => window.__sr.doMagnet()); await g.sim(1);
  const v = await g.ev(sr => Math.hypot(sr.player.vx, sr.player.vz)); assert.ok(v > 8, 'pulled to ' + v);
  assert.ok(await g.ev(sr => sr.ais[0].speed) < sp0 * 0.95 || sp0 < 1, 'rival dragged back');
  await g.close(); await env.close();
});

t('the beam breaks near the rival with a slingshot counted in the results', async () => {
  const env = await startEnv(); const g = await openGame(env, { track: 1 }); await g.race(); await g.sim(1);
  await place(g, 12); await g.tick(2); await g.page.evaluate(() => window.__sr.doMagnet());
  await g.page.evaluate(() => { const sr = window.__sr, p = sr.player; sr.ais[0].prog = p.prog + 3 / sr.track.spacing; sr.ais[0].lat = p.lat; }); await g.tick(3);
  assert.equal(await g.ev(sr => sr.MAG.locked), 1, 'slingshot'); assert.equal(await g.ev(sr => sr.MAG.t), 0);
  await g.page.evaluate(() => window.__sr.resultsWith(0, 0));
  assert.match(await g.ev(() => document.getElementById('msg').textContent), /Magnet: 1 lock · 1 slingshot/);
  await g.close(); await env.close();
});

for (const [w, h] of [[640, 300], [740, 360], [844, 390]]) {
  t(`phone ${w}x${h}: round magbtn above NOS, clear of every other control, tap locks`, async () => {
    const env = await startEnv(); const g = await openGame(env, { track: 1, mobile: true, size: { width: w, height: h } }); await g.race(); await g.sim(1);
    await place(g, 40); await g.tick(3);
    const r = await g.page.evaluate(() => {
      const b = document.getElementById('magbtn'), R = e => { const q = e.getBoundingClientRect(); return { l: q.left, t: q.top, r: q.right, b: q.bottom }; };
      const me = R(b), hits = [...document.querySelectorAll('button[data-k], #speed, #mini, .hud')].filter(e => e !== b && e.offsetParent && !['nitro', 'heat'].includes(e.id)).filter(e => { const o = R(e); return me.l < o.r - 2 && me.r > o.l + 2 && me.t < o.b - 2 && me.b > o.t + 2; }).map(e => e.id || e.dataset.k);
      return { vis: getComputedStyle(b).display !== 'none', w: me.r - me.l, h: me.b - me.t, me, hits };
    });
    assert.ok(r.vis); assert.ok(Math.abs(r.w - 70) < 2 && Math.abs(r.h - 70) < 2, 'round ' + r.w + 'x' + r.h);
    assert.ok(r.me.l >= 0 && r.me.r <= w && r.me.t >= 0 && r.me.b <= h); assert.deepEqual(r.hits, []);
    await g.page.evaluate(() => document.getElementById('magbtn').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))); await g.tick(1);
    assert.equal(await g.ev(sr => sr.MAG.count), 1, 'tap locked');
    await g.close(); await env.close();
  });
}

t('finishing with the beam on: the beam and button disappear', async () => {
  const env = await startEnv(); const g = await openGame(env, { track: 1 }); await g.race(); await g.sim(1);
  await place(g, 40); await g.tick(2); await g.page.evaluate(() => window.__sr.doMagnet()); await g.tick(1);
  await g.page.evaluate(() => { window.__sr.state.mode = 'finished'; }); await g.tick(2);
  assert.equal(await g.ev(sr => sr.MAG.beam.visible), false); assert.equal(await g.ev(() => document.getElementById('magbtn').style.display), 'none');
  await g.close(); await env.close();
});
