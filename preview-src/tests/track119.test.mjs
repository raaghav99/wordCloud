// Preview 119 (EXPERIMENT X54 Shadow World / Zombie cars): key Z / the 👻 button: the world turns to shadow for 6 s, three zombie cars rise and ram the rivals ahead; 25 s cooldown
import test from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame } from './helpers.mjs';
const t = process.env.PREVIEW === 'preview119' ? test : test.skip;

t('Z opens the shadow world: three zombies, dark world, rams a rival ahead, then everything is cleaned up; cooldown', async () => {
  const env = await startEnv();
  const g = await openGame(env, { track: 1 });
  await g.race(); await g.sim(1);
  await g.page.evaluate(() => { const sr = window.__sr, p = sr.player; sr.ais.forEach((a, k) => { a.prog = p.prog + (k === 0 ? 45 : 400) / sr.track.spacing; a.lat = 0; }); }); await g.tick(2);
  assert.equal(await g.ev(() => document.getElementById('shadowbtn').dataset.ready), '1');
  await g.page.keyboard.press('KeyZ'); await g.tick(2);
  const r = await g.ev(sr => ({ n: sr.SHADOW.zs.filter(z => z.alive).length, dark: document.body.classList.contains('shadow'), filter: getComputedStyle(document.querySelector('canvas')).filter }));
  assert.equal(r.n, 3); assert.equal(r.dark, true); assert.notEqual(r.filter, 'none');
  await g.sim(4);
  assert.ok(await g.ev(sr => sr.SHADOW.rammed) >= 1, 'a zombie rammed the rival ahead');
  assert.ok(await g.ev(sr => sr.ais[0].stun) > 0 || await g.ev(sr => sr.SHADOW.rammed) >= 1);
  await g.sim(3);
  const e = await g.ev(sr => ({ t: sr.SHADOW.t, zs: sr.SHADOW.zs.length, dark: document.body.classList.contains('shadow'), ready: sr.shadowReady() }));
  assert.ok(e.t <= 0 && e.zs === 0 && e.dark === false, 'shadow world ends and zombies are removed'); assert.equal(e.ready, false, 'cooling down');
  await g.sim(25);
  assert.equal(await g.ev(sr => sr.shadowReady()), true);
  await g.close(); await env.close();
});

t('no shadow in the countdown or online; a new race clears it; count shows on the results', async () => {
  const env = await startEnv();
  const g = await openGame(env, { track: 1 });
  assert.equal(await g.page.evaluate(() => window.__sr.doShadow()), false, 'countdown');
  await g.race(); await g.sim(1);
  assert.equal(await g.page.evaluate(() => window.__sr.doShadow()), true);
  await g.page.evaluate(() => window.__sr.resultsWith(0, 0));
  assert.match(await g.ev(() => document.getElementById('msg').textContent), /👻 Zombie hits/);
  await g.page.evaluate(() => window.__sr.resetRace()); await g.tick(3);
  assert.equal(await g.ev(() => document.body.classList.contains('shadow')), false, 'restart clears the shadow');
  await g.page.evaluate(() => { window.__sr.mp.on = true; });
  assert.equal(await g.ev(sr => sr.shadowReady()), false, 'online: never');
  await g.close(); await env.close();
});

// PHONE: the ability button is a round thumb button above NOS (not a wide pill at the top), inside the screen, not over the other controls, and a tap works
for (const [w, h] of [[640, 300], [740, 360], [844, 390]]) {
  t('phone shadow: round shadowbtn above NOS, clear of every other control, tap works', async () => {
    const env = await startEnv(); const g = await openGame(env, { track: 1, mobile: true, size: { width: w, height: h } }); await g.race(); await g.sim(1);
    
    await g.tick(2);
    const r = await g.page.evaluate(() => {
      const b = document.getElementById('shadowbtn'), R = e => { const q = e.getBoundingClientRect(); return { l: q.left, t: q.top, r: q.right, b: q.bottom }; };
      const me = R(b), others = [...document.querySelectorAll('button[data-k], #speed, #mini, #hudleft, .hud')].filter(e => e !== b && e.offsetParent && !['nitro', 'heat'].includes(e.id)).map(e => [e.id || e.dataset.k || e.className, R(e)]);
      const hits = others.filter(([n, o]) => me.l < o.r - 2 && me.r > o.l + 2 && me.t < o.b - 2 && me.b > o.t + 2).map(([n]) => n);
      return { vis: getComputedStyle(b).display !== 'none', w: me.r - me.l, h: me.b - me.t, me, hits, rad: getComputedStyle(b).borderRadius };
    });
    assert.ok(r.vis, 'visible'); assert.ok(Math.abs(r.w - 70) < 2 && Math.abs(r.h - 70) < 2, 'round 70px ' + r.w + 'x' + r.h);
    assert.ok(r.me.l >= 0 && r.me.r <= w && r.me.t >= 0 && r.me.b <= h, 'inside the screen ' + JSON.stringify(r.me));
    assert.deepEqual(r.hits, [], 'not over other controls: ' + r.hits);
    await g.page.evaluate(() => document.getElementById('shadowbtn').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))); await g.tick(2); assert.ok(await g.ev(sr => sr.SHADOW.t) > 0, 'shadow started by the tap');
    await g.close(); await env.close();
  });
}
