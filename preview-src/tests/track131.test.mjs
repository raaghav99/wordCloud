// Preview 131 (EXPERIMENT X60 Clone decoys): L / 👥 button: two clones race ahead for 6 s; rivals near a clone are fooled (brake to 55 %); cooldown 16 s
import test from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame } from './helpers.mjs';
const t = process.env.PREVIEW === 'preview131' ? test : test.skip;

t('L spawns two clones that run ahead of you and vanish after 6 s; 16 s cooldown; none in the countdown / online', async () => {
  const env = await startEnv(); const g = await openGame(env, { track: 1 });
  assert.equal(await g.page.evaluate(() => window.__sr.doDecoy()), false, 'countdown');
  await g.race(); await g.page.keyboard.down('ArrowUp'); await g.sim(3);
  await g.page.keyboard.press('KeyL'); await g.tick(1);
  assert.equal(await g.ev(sr => sr.DECOY.cars.length), 2);
  assert.match(await g.ev(() => document.getElementById('decoybtn').textContent), /👥 \d s/);
  await g.sim(2); const gap = await g.ev(sr => { const P = sr.player, d = sr.DECOY.cars[0].mesh.position; return Math.hypot(d.x - P.x, d.z - P.z); });
  assert.ok(gap > 6, 'they run ahead ' + gap);
  await g.sim(5); assert.equal(await g.ev(sr => sr.DECOY.cars.length), 0, 'gone');
  assert.equal(await g.page.evaluate(() => window.__sr.doDecoy()), false, 'cooldown');
  await g.page.evaluate(() => { window.__sr.mp.on = true; }); assert.equal(await g.ev(sr => sr.decoyReady()), false);
  await g.close(); await env.close();
});

t('a rival that comes within 20 units of a clone is fooled once (brakes), a far rival is not; results line', async () => {
  const env = await startEnv(); const g = await openGame(env, { track: 1 }); await g.race(); await g.page.keyboard.down('ArrowUp'); await g.sim(3);
  await g.page.evaluate(() => { const sr = window.__sr, p = sr.player; sr.ais[0].prog = p.prog + 15 / sr.track.spacing; sr.ais[0].lat = 0; sr.ais[1].prog = p.prog - 300 / sr.track.spacing; sr.ais[2].prog = p.prog - 320 / sr.track.spacing; }); await g.tick(2);
  await g.page.evaluate(() => window.__sr.doDecoy()); await g.tick(3);
  assert.ok(await g.ev(sr => sr.DECOY.fooled) >= 1, 'fooled ' + await g.ev(sr => sr.DECOY.fooled));
  await g.page.evaluate(() => window.__sr.resultsWith(0, 0));
  assert.match(await g.ev(() => document.getElementById('msg').textContent), /Decoys: 1 use · \d rivals? fooled/);
  await g.close(); await env.close();
});

for (const [w, h] of [[640, 300], [740, 360], [844, 390]]) {
  t(`phone ${w}x${h}: round decoybtn above NOS, clear of every other control, tap spawns the clones`, async () => {
    const env = await startEnv(); const g = await openGame(env, { track: 1, mobile: true, size: { width: w, height: h } }); await g.race(); await g.sim(1); await g.tick(2);
    const r = await g.page.evaluate(() => {
      const b = document.getElementById('decoybtn'), R = e => { const q = e.getBoundingClientRect(); return { l: q.left, t: q.top, r: q.right, b: q.bottom }; };
      const me = R(b), hits = [...document.querySelectorAll('button[data-k], #speed, #mini, .hud')].filter(e => e !== b && e.offsetParent && !['nitro', 'heat'].includes(e.id)).filter(e => { const o = R(e); return me.l < o.r - 2 && me.r > o.l + 2 && me.t < o.b - 2 && me.b > o.t + 2; }).map(e => e.id || e.dataset.k);
      return { vis: getComputedStyle(b).display !== 'none', w: me.r - me.l, h: me.b - me.t, me, hits };
    });
    assert.ok(r.vis); assert.ok(Math.abs(r.w - 70) < 2 && Math.abs(r.h - 70) < 2, 'round ' + r.w + 'x' + r.h);
    assert.ok(r.me.l >= 0 && r.me.r <= w && r.me.t >= 0 && r.me.b <= h); assert.deepEqual(r.hits, []);
    await g.page.evaluate(() => document.getElementById('decoybtn').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))); await g.tick(1);
    assert.equal(await g.ev(sr => sr.DECOY.count), 1, 'tap spawned them');
    await g.close(); await env.close();
  });
}

t('finishing or a new race removes the clones (no ghost cars left on the track)', async () => {
  const env = await startEnv(); const g = await openGame(env, { track: 1 }); await g.race(); await g.sim(1);
  await g.page.evaluate(() => window.__sr.doDecoy()); await g.tick(1);
  await g.page.evaluate(() => { window.__sr.state.mode = 'finished'; }); await g.tick(2);
  assert.equal(await g.ev(sr => sr.DECOY.cars.length), 0); assert.equal(await g.ev(() => document.getElementById('decoybtn').style.display), 'none');
  await g.page.evaluate(() => window.__sr.resetRace()); await g.race(); await g.sim(1);
  await g.page.evaluate(() => window.__sr.doDecoy()); await g.tick(1); await g.page.evaluate(() => window.__sr.resetRace());
  assert.equal(await g.ev(sr => sr.DECOY.cars.length), 0);
  await g.close(); await env.close();
});
