// Preview 117 (EXPERIMENT X52 Blast): key B / the 💥 button throws nearby rivals away; 12 s cooldown
import test from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame } from './helpers.mjs';
const t = process.env.PREVIEW === 'preview117' ? test : test.skip;

const near = g => g.page.evaluate(() => { const sr = window.__sr, a = sr.ais ? sr.ais[0] : null; return !!a; });

t('B throws a rival in range away: stun, slower, pushed sideways; a rival far away is not touched; cooldown 12 s', async () => {
  const env = await startEnv();
  const g = await openGame(env, { track: 1 });
  await g.race(); await g.sim(1);
  const place = d => g.page.evaluate(d => { const sr = window.__sr, p = sr.player; const sp = sr.track.spacing; sr.ais.forEach((a, k) => { a.prog = p.prog + (k === 0 ? d : 300) / sp; a.lat = p.lat; a.stun = 0; a.speed = 40; a.vlat = 0; }); }, d);
  await place(10); await g.tick(2);
  assert.equal(await g.ev(() => document.getElementById('blastbtn').dataset.ready), '1', 'button shows with a rival in range');
  await g.page.keyboard.press('KeyB'); await g.tick(1);
  const r = await g.ev(sr => ({ stun: sr.ais[0].stun, speed: sr.ais[0].speed, vlat: Math.abs(sr.ais[0].vlat), far: sr.ais[1].stun, n: sr.BLAST.count }));
  assert.ok(r.stun > 1, 'stunned'); assert.ok(r.speed < 25, 'slowed'); assert.ok(r.vlat > 10, 'thrown sideways'); assert.equal(r.far, 0, 'far rival untouched'); assert.equal(r.n, 1);
  await place(10); await g.tick(2);
  assert.equal(await g.ev(sr => sr.blastReady()), false, 'cooling down');
  assert.equal(await g.page.evaluate(() => window.__sr.doBlast()), false);
  await g.sim(12);
  await place(10); await g.tick(2);
  assert.equal(await g.page.evaluate(() => window.__sr.doBlast()), true, 'ready again after 12 s');
  await g.close(); await env.close();
});

t('no blast with nobody in range, none in the countdown, none online, count shows on the results', async () => {
  const env = await startEnv();
  const g = await openGame(env, { track: 1 });
  assert.equal(await g.page.evaluate(() => window.__sr.doBlast()), false, 'countdown');
  await g.race(); await g.sim(1);
  await g.page.evaluate(() => { const sr = window.__sr, p = sr.player; sr.ais.forEach(a => { a.prog = p.prog + 300 / sr.track.spacing; }); }); await g.tick(2);
  assert.equal(await g.page.evaluate(() => window.__sr.doBlast()), false, 'nobody near');
  await g.page.evaluate(() => { const sr = window.__sr, p = sr.player; sr.ais[0].prog = p.prog + 8 / sr.track.spacing; sr.ais[0].lat = p.lat; }); await g.tick(2);
  assert.equal(await g.page.evaluate(() => window.__sr.doBlast()), true);
  await g.page.evaluate(() => window.__sr.resultsWith(0, 0));
  assert.match(await g.ev(() => document.getElementById('msg').textContent), /💥 Blasts 1/);
  await g.page.evaluate(() => { window.__sr.mp.on = true; });
  assert.equal(await g.ev(sr => sr.blastReady()), false, 'online: never');
  await g.close(); await env.close();
});

// PHONE: the ability button is a round thumb button above NOS (not a wide pill at the top), inside the screen, not over the other controls, and a tap works
for (const [w, h] of [[640, 300], [740, 360], [844, 390]]) {
  t('phone blast: round blastbtn above NOS, clear of every other control, tap works', async () => {
    const env = await startEnv(); const g = await openGame(env, { track: 1, mobile: true, size: { width: w, height: h } }); await g.race(); await g.sim(1);
    await g.page.evaluate(() => { const sr = window.__sr, p = sr.player; sr.ais[0].prog = p.prog + 8 / sr.track.spacing; sr.ais[0].lat = p.lat; }); await g.tick(2);
    await g.tick(2);
    const r = await g.page.evaluate(() => {
      const b = document.getElementById('blastbtn'), R = e => { const q = e.getBoundingClientRect(); return { l: q.left, t: q.top, r: q.right, b: q.bottom }; };
      const me = R(b), others = [...document.querySelectorAll('button[data-k], #speed, #mini, #hudleft, .hud')].filter(e => e !== b && e.offsetParent && !['nitro', 'heat'].includes(e.id)).map(e => [e.id || e.dataset.k || e.className, R(e)]);
      const hits = others.filter(([n, o]) => me.l < o.r - 2 && me.r > o.l + 2 && me.t < o.b - 2 && me.b > o.t + 2).map(([n]) => n);
      return { vis: getComputedStyle(b).display !== 'none', w: me.r - me.l, h: me.b - me.t, me, hits, rad: getComputedStyle(b).borderRadius };
    });
    assert.ok(r.vis, 'visible'); assert.ok(Math.abs(r.w - 70) < 2 && Math.abs(r.h - 70) < 2, 'round 70px ' + r.w + 'x' + r.h);
    assert.ok(r.me.l >= 0 && r.me.r <= w && r.me.t >= 0 && r.me.b <= h, 'inside the screen ' + JSON.stringify(r.me));
    assert.deepEqual(r.hits, [], 'not over other controls: ' + r.hits);
    await g.page.evaluate(() => document.getElementById('blastbtn').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))); await g.tick(1); assert.equal(await g.ev(sr => sr.BLAST.count), 1, 'blast fired by the tap');
    await g.close(); await env.close();
  });
}
