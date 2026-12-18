// Preview 126 (EXPERIMENT X61 Gravity hop): J / 🦘 button: the car hops over rivals (no contact in the air); cooldown 5 s
import test from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame } from './helpers.mjs';
const t = process.env.PREVIEW === 'preview126' ? test : test.skip;

t('J hops: the car really rises (mesh height) and lands after 0.9 s; cooldown 5 s; none in the countdown or online', async () => {
  const env = await startEnv(); const g = await openGame(env, { track: 1 });
  assert.equal(await g.page.evaluate(() => window.__sr.doHop()), false, 'countdown');
  await g.race(); await g.sim(1);
  await g.page.keyboard.press('KeyJ'); await g.tick(8);
  const y1 = await g.ev(sr => sr.player.mesh.position.y); assert.ok(y1 > 0.3, 'rises ' + y1);
  assert.equal(await g.page.evaluate(() => window.__sr.doHop()), false, 'no double hop');
  await g.sim(1.2); assert.equal(await g.ev(sr => sr.player.mesh.position.y), 0, 'landed');
  assert.match(await g.ev(() => document.getElementById('hopbtn').textContent), /🦘 \d+ s/);
  await g.sim(6); assert.equal(await g.page.evaluate(() => window.__sr.doHop()), true);
  await g.page.evaluate(() => { window.__sr.mp.on = true; });
  assert.equal(await g.ev(sr => sr.hopReady()), false); await g.tick(2); assert.equal(await g.ev(sr => sr.HOP.t), 0);
  await g.close(); await env.close();
});

t('in the air there is no contact with a rival; on the ground there is; jumped-over cars are counted in the results', async () => {
  const env = await startEnv(); const g = await openGame(env, { track: 1 }); await g.race(); await g.sim(1);
  const hit = () => g.ev(sr => !!sr.carContact(sr.player.x + 1, sr.player.z, 0, 0, 1, 1));
  assert.equal(await hit(), true);
  await g.page.evaluate(() => { const sr = window.__sr, p = sr.player; sr.ais[0].prog = p.prog + 2 / sr.track.spacing; sr.ais[0].lat = p.lat; }); await g.tick(2);
  await g.page.evaluate(() => window.__sr.doHop()); await g.tick(8);
  assert.equal(await hit(), false, 'airborne');
  await g.page.evaluate(() => { const sr = window.__sr, p = sr.player; sr.ais[0].prog = p.prog + 1 / sr.track.spacing; sr.ais[0].lat = p.lat; }); await g.tick(3);
  await g.sim(1.2);
  assert.equal(await hit(), true, 'back on the ground');
  assert.ok(await g.ev(sr => sr.HOP.jumped) >= 1, 'counted');
  await g.page.evaluate(() => window.__sr.resultsWith(0, 0));
  assert.match(await g.ev(() => document.getElementById('msg').textContent), /Hops: 1 · jumped over \d+ cars?/);
  await g.close(); await env.close();
});

for (const [w, h] of [[640, 300], [740, 360], [844, 390]]) {
  t(`phone ${w}x${h}: round hopbtn above NOS, clear of every other control, tap hops`, async () => {
    const env = await startEnv(); const g = await openGame(env, { track: 1, mobile: true, size: { width: w, height: h } }); await g.race(); await g.sim(1); await g.tick(2);
    const r = await g.page.evaluate(() => {
      const b = document.getElementById('hopbtn'), R = e => { const q = e.getBoundingClientRect(); return { l: q.left, t: q.top, r: q.right, b: q.bottom }; };
      const me = R(b), hits = [...document.querySelectorAll('button[data-k], #speed, #mini, .hud')].filter(e => e !== b && e.offsetParent && !['nitro', 'heat'].includes(e.id)).filter(e => { const o = R(e); return me.l < o.r - 2 && me.r > o.l + 2 && me.t < o.b - 2 && me.b > o.t + 2; }).map(e => e.id || e.dataset.k);
      return { vis: getComputedStyle(b).display !== 'none', w: me.r - me.l, h: me.b - me.t, me, hits };
    });
    assert.ok(r.vis); assert.ok(Math.abs(r.w - 70) < 2 && Math.abs(r.h - 70) < 2, 'round ' + r.w + 'x' + r.h);
    assert.ok(r.me.l >= 0 && r.me.r <= w && r.me.t >= 0 && r.me.b <= h); assert.deepEqual(r.hits, []);
    await g.page.evaluate(() => document.getElementById('hopbtn').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))); await g.tick(1);
    assert.equal(await g.ev(sr => sr.HOP.count), 1, 'tap hopped');
    await g.close(); await env.close();
  });
}

t('finishing mid-air: the car lands (no hovering over the results) and the button hides', async () => {
  const env = await startEnv(); const g = await openGame(env, { track: 1, mobile: true, size: { width: 640, height: 300 } }); await g.race(); await g.sim(1);
  await g.page.evaluate(() => window.__sr.doHop()); await g.tick(6);
  await g.page.evaluate(() => { window.__sr.state.mode = 'finished'; }); await g.tick(3);
  assert.equal(await g.ev(sr => sr.HOP.t), 0); assert.equal(await g.ev(sr => sr.player.mesh.position.y), 0);
  assert.equal(await g.ev(() => document.getElementById('hopbtn').style.display), 'none');
  await g.close(); await env.close();
});
