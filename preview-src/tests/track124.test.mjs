// Preview 124 (EXPERIMENT X57 Oil drop): O / 🛢 button drops an oil slick behind you; a rival driving into it spins out
import test from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame } from './helpers.mjs';
const t = process.env.PREVIEW === 'preview124' ? test : test.skip;

t('O drops a slick behind you (max 3, 12 s, 8 s cooldown); none in the countdown or online', async () => {
  const env = await startEnv(); const g = await openGame(env, { track: 1 });
  assert.equal(await g.page.evaluate(() => window.__sr.doOil()), false, 'countdown');
  await g.race(); await g.sim(1);
  await g.page.keyboard.press('KeyO'); await g.tick(1);
  assert.equal(await g.ev(sr => sr.OIL.drops), 1);
  const d = await g.ev(sr => { const s = sr.OIL.slicks[0], P = sr.player; return { behind: (s.x - P.x) * Math.cos(P.h) + (s.z - P.z) * -Math.sin(P.h), vis: s.mesh.visible, op: s.mesh.material.opacity }; });
  assert.ok(d.behind < -1, 'behind you ' + d.behind); assert.ok(d.vis && d.op > 0.8);
  assert.equal(await g.page.evaluate(() => window.__sr.doOil()), false, 'cooldown');
  assert.match(await g.ev(() => document.getElementById('oilbtn').textContent), /🛢 \d+ s/);
  await g.sim(9); assert.equal(await g.page.evaluate(() => window.__sr.doOil()), true);
  await g.sim(9); await g.page.evaluate(() => window.__sr.doOil()); await g.sim(9); await g.page.evaluate(() => window.__sr.doOil());
  assert.ok(await g.ev(sr => sr.OIL.slicks.length) <= 3, 'max 3');
  await g.page.evaluate(() => { window.__sr.mp.on = true; });
  assert.equal(await g.ev(sr => sr.oilReady()), false, 'online: never');
  await g.close(); await env.close();
});

t('a rival that drives into the slick spins out once; a rival elsewhere does not; the slick fades; results line', async () => {
  const env = await startEnv(); const g = await openGame(env, { track: 1 }); await g.race(); await g.sim(1);
  await g.page.evaluate(() => window.__sr.doOil());
  await g.ev(sr => { const s = sr.OIL.slicks[0]; sr.ais[0].x = s.x; sr.ais[0].z = s.z; sr.ais[0].stun = 0; sr.ais[1].stun = 0; });
  await g.page.evaluate(() => window.__sr.oilTick(0.016));
  const r = await g.ev(sr => ({ hits: sr.OIL.hits, stun0: sr.ais[0].stun, stun1: sr.ais[1].stun }));
  assert.equal(r.hits, 1); assert.ok(r.stun0 > 1, 'stunned ' + r.stun0);
  await g.page.evaluate(() => window.__sr.oilTick(0.016)); assert.equal(await g.ev(sr => sr.OIL.hits), 1, 'once per pass');
  await g.page.evaluate(() => window.__sr.resultsWith(0, 0));
  assert.match(await g.ev(() => document.getElementById('msg').textContent), /Oil: 1 slick · 1 rival spin-out/);
  await g.page.evaluate(() => { window.__sr.oilTick(13); });
  assert.equal(await g.ev(sr => sr.OIL.slicks[0].mesh.visible), false, 'faded');
  await g.close(); await env.close();
});

for (const [w, h] of [[640, 300], [740, 360], [844, 390]]) {
  t(`phone ${w}x${h}: round oilbtn above NOS, clear of every other control, tap drops oil`, async () => {
    const env = await startEnv(); const g = await openGame(env, { track: 1, mobile: true, size: { width: w, height: h } }); await g.race(); await g.sim(1); await g.tick(2);
    const r = await g.page.evaluate(() => {
      const b = document.getElementById('oilbtn'), R = e => { const q = e.getBoundingClientRect(); return { l: q.left, t: q.top, r: q.right, b: q.bottom }; };
      const me = R(b), hits = [...document.querySelectorAll('button[data-k], #speed, #mini, .hud')].filter(e => e !== b && e.offsetParent && !['nitro', 'heat'].includes(e.id)).filter(e => { const o = R(e); return me.l < o.r - 2 && me.r > o.l + 2 && me.t < o.b - 2 && me.b > o.t + 2; }).map(e => e.id || e.dataset.k);
      return { vis: getComputedStyle(b).display !== 'none', w: me.r - me.l, h: me.b - me.t, me, hits };
    });
    assert.ok(r.vis); assert.ok(Math.abs(r.w - 70) < 2 && Math.abs(r.h - 70) < 2, 'round ' + r.w + 'x' + r.h);
    assert.ok(r.me.l >= 0 && r.me.r <= w && r.me.t >= 0 && r.me.b <= h); assert.deepEqual(r.hits, []);
    await g.page.evaluate(() => document.getElementById('oilbtn').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))); await g.tick(1);
    assert.equal(await g.ev(sr => sr.OIL.drops), 1, 'tap dropped oil');
    await g.close(); await env.close();
  });
}
