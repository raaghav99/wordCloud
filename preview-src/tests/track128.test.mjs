// Preview 128 (EXPERIMENT X62 Shield): U / 🛡 button: 8 s golden bubble; the next hit by a rival bounces back at the rival (you: no knock, no damage); cooldown 15 s
import test from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame } from './helpers.mjs';
const t = process.env.PREVIEW === 'preview128' ? test : test.skip;

t('U raises the shield (8 s, bubble mesh, 15 s cooldown); expires by itself; none in the countdown / online', async () => {
  const env = await startEnv(); const g = await openGame(env, { track: 1 });
  assert.equal(await g.page.evaluate(() => window.__sr.doShield()), false, 'countdown');
  await g.race(); await g.sim(1);
  await g.page.keyboard.press('KeyU'); await g.tick(1);
  assert.ok(await g.ev(sr => sr.SHIELD.t) > 6);
  assert.match(await g.ev(() => document.getElementById('shieldbtn').textContent), /🛡 \d s/);
  assert.equal(await g.page.evaluate(() => window.__sr.doShield()), false, 'already on');
  await g.sim(9); assert.equal(await g.ev(sr => sr.SHIELD.t), 0, 'expired');
  assert.equal(await g.page.evaluate(() => window.__sr.doShield()), false, 'cooldown');
  await g.sim(10); assert.equal(await g.page.evaluate(() => window.__sr.doShield()), true);
  await g.page.evaluate(() => { window.__sr.mp.on = true; }); await g.tick(2);
  assert.equal(await g.ev(sr => sr.SHIELD.t), 0, 'online: off at once');
  await g.close(); await env.close();
});

t('with the shield the contact bounces back: you keep your velocity, the rival is thrown away; without it you are knocked; the shield is used up by the first hit', async () => {
  const env = await startEnv(); const g = await openGame(env, { track: 1 }); await g.race(); await g.sim(1);
  const hit = () => g.ev(sr => { const P = sr.player; P.vx = 30; P.vz = 0; const r = sr.carContact(P.x + 1.2, P.z, 0, 0, 1, 1); return { r: r && { shield: !!r.shield, power: r.power }, vx: P.vx }; });
  const plain = await hit(); assert.equal(plain.r.shield, false); assert.ok(plain.vx < 30, 'knocked ' + plain.vx);
  await g.page.evaluate(() => window.__sr.doShield());
  const s = await hit(); assert.equal(s.r.shield, true); assert.equal(s.vx, 30, 'no knock for you'); assert.ok(s.r.power > 5, 'hard hit for the rival');
  assert.equal(await g.ev(sr => sr.SHIELD.t), 0, 'used up'); assert.equal(await g.ev(sr => sr.SHIELD.reflected), 1);
  await g.page.evaluate(() => window.__sr.resultsWith(0, 0));
  assert.match(await g.ev(() => document.getElementById('msg').textContent), /Shield: 1 use · 1 hit bounced back/);
  await g.close(); await env.close();
});

t('in a real touch the rival is stunned and you take no damage', async () => {
  const env = await startEnv(); const g = await openGame(env, { track: 1 }); await g.race(); await g.page.keyboard.down('ArrowUp'); await g.sim(3);
  await g.page.evaluate(() => window.__sr.doShield());
  await g.page.evaluate(() => { const sr = window.__sr, p = sr.player; sr.ais[0].prog = p.prog + 1.5 / sr.track.spacing; sr.ais[0].lat = p.lat; sr.ais[0].stun = 0; }); await g.tick(3);
  assert.equal(await g.ev(sr => sr.SHIELD.reflected), 1, 'bounced');
  assert.ok(await g.ev(sr => sr.ais[0].stun) > 0.5 || await g.ev(sr => Math.abs(sr.ais[0].vlat)) > 3, 'rival thrown');
  assert.equal(await g.ev(sr => sr.player.damage), 0, 'no damage');
  await g.close(); await env.close();
});

for (const [w, h] of [[640, 300], [740, 360], [844, 390]]) {
  t(`phone ${w}x${h}: round shieldbtn above NOS, clear of every other control, tap raises the shield`, async () => {
    const env = await startEnv(); const g = await openGame(env, { track: 1, mobile: true, size: { width: w, height: h } }); await g.race(); await g.sim(1); await g.tick(2);
    const r = await g.page.evaluate(() => {
      const b = document.getElementById('shieldbtn'), R = e => { const q = e.getBoundingClientRect(); return { l: q.left, t: q.top, r: q.right, b: q.bottom }; };
      const me = R(b), hits = [...document.querySelectorAll('button[data-k], #speed, #mini, .hud')].filter(e => e !== b && e.offsetParent && !['nitro', 'heat'].includes(e.id)).filter(e => { const o = R(e); return me.l < o.r - 2 && me.r > o.l + 2 && me.t < o.b - 2 && me.b > o.t + 2; }).map(e => e.id || e.dataset.k);
      return { vis: getComputedStyle(b).display !== 'none', w: me.r - me.l, h: me.b - me.t, me, hits };
    });
    assert.ok(r.vis); assert.ok(Math.abs(r.w - 70) < 2 && Math.abs(r.h - 70) < 2, 'round ' + r.w + 'x' + r.h);
    assert.ok(r.me.l >= 0 && r.me.r <= w && r.me.t >= 0 && r.me.b <= h); assert.deepEqual(r.hits, []);
    await g.page.evaluate(() => document.getElementById('shieldbtn').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))); await g.tick(1);
    assert.equal(await g.ev(sr => sr.SHIELD.count), 1, 'tap raised it');
    await g.close(); await env.close();
  });
}

t('finishing with the shield up: bubble and button disappear', async () => {
  const env = await startEnv(); const g = await openGame(env, { track: 1 }); await g.race(); await g.sim(1);
  await g.page.evaluate(() => window.__sr.doShield()); await g.tick(1);
  await g.page.evaluate(() => { window.__sr.state.mode = 'finished'; }); await g.tick(2);
  assert.equal(await g.ev(sr => sr.SHIELD.t), 0); assert.equal(await g.ev(() => document.getElementById('shieldbtn').style.display), 'none');
  await g.close(); await env.close();
});
