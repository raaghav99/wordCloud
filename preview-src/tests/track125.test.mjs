// Preview 125 (EXPERIMENT X59 Time-slow bubble): V / ⏳ button: rivals within 35 units move at 40 % for 3.5 s; blue-grey world; cooldown 20 s
import test from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame } from './helpers.mjs';
const t = process.env.PREVIEW === 'preview125' ? test : test.skip;

t('V starts the bubble (3.5 s, 20 s cooldown, world filter + bubble mesh), none in the countdown / online', async () => {
  const env = await startEnv(); const g = await openGame(env, { track: 1 });
  assert.equal(await g.page.evaluate(() => window.__sr.doSlow()), false, 'countdown');
  await g.race(); await g.sim(1);
  await g.page.keyboard.press('KeyV'); await g.tick(1);
  assert.ok(await g.ev(sr => sr.SLOW.t) > 2.5);
  assert.equal(await g.ev(() => document.body.classList.contains('slowmo')), true);
  assert.match(await g.ev(() => document.getElementById('slowbtn').textContent), /⏳ \d\.\d s/);
  await g.sim(4); assert.equal(await g.ev(() => document.body.classList.contains('slowmo')), false, 'ends');
  assert.equal(await g.page.evaluate(() => window.__sr.doSlow()), false, 'cooldown');
  assert.match(await g.ev(() => document.getElementById('slowbtn').textContent), /⏳ \d+ s/);
  await g.sim(20); assert.equal(await g.page.evaluate(() => window.__sr.doSlow()), true);
  await g.page.evaluate(() => { window.__sr.mp.on = true; });
  await g.tick(2); assert.equal(await g.ev(sr => sr.SLOW.t), 0, 'online: stops at once');
  assert.equal(await g.ev(sr => sr.slowReady()), false);
  await g.close(); await env.close();
});

t('rivals inside the bubble are slowed to ~40 % and far ones are not; results line counts them', async () => {
  const env = await startEnv(); const g = await openGame(env, { track: 1 }); await g.race(); await g.page.keyboard.down('ArrowUp'); await g.sim(6);
  await g.page.evaluate(() => { const sr = window.__sr, p = sr.player; sr.ais[0].prog = p.prog + 10 / sr.track.spacing; sr.ais[0].lat = p.lat; sr.ais[1].prog = p.prog + 250 / sr.track.spacing; });
  await g.tick(2);
  await g.page.evaluate(() => window.__sr.doSlow()); await g.tick(1);
  const r = await g.ev(sr => ({ a: sr.slowK(sr.ais[0]), b: sr.slowK(sr.ais[1]) }));
  assert.equal(r.a, 0.4); assert.equal(r.b, 1);
  await g.sim(4); await g.page.evaluate(() => window.__sr.resultsWith(0, 0));
  assert.match(await g.ev(() => document.getElementById('msg').textContent), /Time slow: 1 use · \d rivals? caught/);
  await g.close(); await env.close();
});

t('the pace really drops: a rival you slow reaches a lower speed than one outside the bubble', async () => {
  const run = async slow => {
    const env = await startEnv(); const g = await openGame(env, { track: 1 }); await g.race(); await g.sim(8);
    if (slow) await g.page.evaluate(() => window.__sr.doSlow());
    await g.ev(sr => { sr.SLOW.r = 9999; });
    await g.sim(2.5); const v = await g.ev(sr => sr.ais[0].speed); await g.close(); await env.close(); return v;
  };
  const free = await run(false), slowed = await run(true);
  assert.ok(slowed < free * 0.75, `free ${free} slowed ${slowed}`);
});

for (const [w, h] of [[640, 300], [740, 360], [844, 390]]) {
  t(`phone ${w}x${h}: round slowbtn above NOS, clear of every other control, tap starts the bubble`, async () => {
    const env = await startEnv(); const g = await openGame(env, { track: 1, mobile: true, size: { width: w, height: h } }); await g.race(); await g.sim(1); await g.tick(2);
    const r = await g.page.evaluate(() => {
      const b = document.getElementById('slowbtn'), R = e => { const q = e.getBoundingClientRect(); return { l: q.left, t: q.top, r: q.right, b: q.bottom }; };
      const me = R(b), hits = [...document.querySelectorAll('button[data-k], #speed, #mini, .hud')].filter(e => e !== b && e.offsetParent && !['nitro', 'heat'].includes(e.id)).filter(e => { const o = R(e); return me.l < o.r - 2 && me.r > o.l + 2 && me.t < o.b - 2 && me.b > o.t + 2; }).map(e => e.id || e.dataset.k);
      return { vis: getComputedStyle(b).display !== 'none', w: me.r - me.l, h: me.b - me.t, me, hits };
    });
    assert.ok(r.vis); assert.ok(Math.abs(r.w - 70) < 2 && Math.abs(r.h - 70) < 2, 'round ' + r.w + 'x' + r.h);
    assert.ok(r.me.l >= 0 && r.me.r <= w && r.me.t >= 0 && r.me.b <= h); assert.deepEqual(r.hits, []);
    await g.page.evaluate(() => document.getElementById('slowbtn').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))); await g.tick(1);
    assert.equal(await g.ev(sr => sr.SLOW.count), 1, 'tap started it');
    await g.close(); await env.close();
  });
}

t('manual-play finding: when the race finishes while the bubble runs, the button hides and the blue-grey filter is cleared (nothing sits over the results card)', async () => {
  const env = await startEnv(); const g = await openGame(env, { track: 1, mobile: true, size: { width: 640, height: 300 } }); await g.race(); await g.sim(1);
  await g.page.evaluate(() => window.__sr.doSlow()); await g.tick(1);
  assert.equal(await g.ev(() => document.body.classList.contains('slowmo')), true);
  await g.page.evaluate(() => { window.__sr.state.mode = 'finished'; }); await g.tick(2);
  assert.equal(await g.ev(() => document.body.classList.contains('slowmo')), false);
  assert.equal(await g.ev(() => document.getElementById('slowbtn').style.display), 'none');
  await g.close(); await env.close();
});
