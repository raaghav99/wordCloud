// Preview 133 (CONCEPT "Gravity wells", IDEAS X66): 4 glowing stars beside the track pull the car; a graze slingshots it x1.3-x2.5; "Gravity is unstable" events; stunned rivals are sucked in harder; pause-card option on / test / off. Offline only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame } from './helpers.mjs';
const t = process.env.PREVIEW === 'preview133' ? test : test.skip;
const open = async (o = {}) => { const env = await startEnv(); const g = await openGame(env, { track: 1, query: 'grav=on', ...o }); await g.race(); return { env, g }; };

t('four wells are built; a car near one is pulled towards it, one far away is not; off switches it all off', async () => {
  const { env, g } = await open(); await g.sim(1);
  assert.equal(await g.ev(sr => sr.GRAV.wells.length), 4);
  const r = await g.page.evaluate(() => { const sr = window.__sr, w = sr.GRAV.wells[0], p = sr.player; p.x = w.x + 25; p.z = w.z; p.vx = 0; p.vz = 0; sr.gravStep(0.1); const near = p.vx; p.x = w.x + 90; p.z = w.z; p.vx = 0; p.vz = 0; sr.gravStep(0.1); return { near, far: p.vx }; });
  assert.ok(r.near < -0.2 && r.far === 0, JSON.stringify(r));
  await g.page.evaluate(() => { window.__sr.GRAV.mode = 'off'; const sr = window.__sr, w = sr.GRAV.wells[0], p = sr.player; p.x = w.x + 25; p.z = w.z; p.vx = 0; sr.gravStep(0.1); });
  assert.equal(await g.ev(sr => sr.player.vx), 0, 'off = no pull');
  await g.close(); await env.close();
});

t('slingshot: a graze (closest 9) speeds you up x1.3-x2.5 and counts; a wide pass (closest 30) and a slow pass do not; the results mention it', async () => {
  const { env, g } = await open(); await g.sim(1);
  const r = await g.page.evaluate(() => {
    const sr = window.__sr, w = sr.GRAV.wells[0], p = sr.player, out = {};
    const pass = (minD, v) => { w.in = true; w.minD = minD; p.x = w.x + 60; p.z = w.z; p.vx = v; p.vz = 0; sr.gravStep(0.01); return Math.hypot(p.vx, p.vz) / v; };
    out.graze = pass(9, 60); out.wide = pass(30, 60); out.slow = pass(9, 10); return out;
  });
  assert.ok(r.graze >= 1.3 && r.graze <= 2.55, 'graze ' + r.graze); assert.equal(r.wide, 1); assert.equal(r.slow, 1);
  assert.equal(await g.ev(sr => sr.GRAV.sling), 1);
  await g.page.evaluate(() => window.__sr.resultsWith(0, 0));
  assert.match(await g.ev(() => document.getElementById('msg').textContent), /Gravity: 1 slingshot \(best ×\d\.\d\)/);
  await g.close(); await env.close();
});

t('a closer graze gives a bigger boost; the speed gain is NOT bled away at once (it fades over ~3 s)', async () => {
  const { env, g } = await open(); await g.page.keyboard.down('ArrowUp'); await g.sim(1);
  const r = await g.page.evaluate(() => { const sr = window.__sr, w = sr.GRAV.wells[0], p = sr.player, f = m => { w.in = true; w.minD = m; p.vx = 60; p.vz = 0; sr.gravStep(0.01); return Math.hypot(p.vx, p.vz); }; return { close: f(7), far: f(15) }; });
  assert.ok(r.close > r.far, JSON.stringify(r));
  const run = async sling => {
    await g.page.evaluate(sling => { const sr = window.__sr, p = sr.player, i = 40, t = sr.track.tans[i], w = sr.GRAV.wells[0]; p.x = sr.track.pts[i].x; p.z = sr.track.pts[i].z; p.h = Math.atan2(-t.z, t.x); p.vx = t.x * 70; p.vz = t.z * 70; p.vf = 70; p.idx = p.prog = i; sr.GRAV.slingT = 0;
      if (sling) { w.in = true; w.minD = 8; sr.gravStep(0.01); p.vf = Math.hypot(p.vx, p.vz); } }, sling);
    const a = await g.ev(sr => Math.hypot(sr.player.vx, sr.player.vz)); await g.sim(0.45); return { a, b: await g.ev(sr => Math.hypot(sr.player.vx, sr.player.vz)) };
  };
  const plain = await run(false), sl = await run(true);
  assert.ok(sl.a > plain.a * 1.8, JSON.stringify({ plain, sl })); assert.ok(sl.b > plain.b + 25, JSON.stringify({ plain, sl }));
  await g.close(); await env.close();
});

t('"Gravity is unstable": fires on schedule, pull x1.8 for 6 s, wobble with two wells, and wears off', async () => {
  const { env, g } = await open(); await g.sim(1);
  await g.page.evaluate(() => { const sr = window.__sr; sr.state.raceTime = sr.GRAV.nextAt + 0.1; sr.gravTick(0.016); });
  assert.equal(await g.ev(sr => sr.GRAV.pulses), 1); assert.ok(await g.ev(sr => sr.GRAV.unstableT) > 5);
  const r = await g.page.evaluate(() => { const sr = window.__sr, w = sr.GRAV.wells[0], p = sr.player, pull = () => { p.x = w.x + 25; p.z = w.z; p.vx = 0; p.vz = 0; sr.gravStep(0.1); return -p.vx; }; const u = pull(); sr.GRAV.unstableT = 0; return { u, s: pull() }; });
  assert.ok(r.u > r.s * 1.5, JSON.stringify(r));
  await g.close(); await env.close();
});

t('a stunned rival near a well is dragged towards it harder and held longer than a normal one', async () => {
  const { env, g } = await open(); await g.sim(1);
  const r = await g.page.evaluate(() => {
    const sr = window.__sr, w = sr.GRAV.wells[0], i = Math.floor(0.2 * sr.track.pts.length), res = {};
    for (const [k, stun] of [['calm', 0], ['hit', 1]]) { const a = sr.ais[0]; a.prog = i / 1 * 0 + i; a.lat = 0; a.vlat = 0; a.stun = stun; a.x = sr.track.pts[i].x; a.z = sr.track.pts[i].z; sr.gravTick(0.1); res[k] = Math.abs(a.vlat); }
    return res;
  });
  assert.ok(r.hit > r.calm * 1.5 && r.calm > 0, JSON.stringify(r));
  await g.close(); await env.close();
});

t('pause card option cycles on → test → off, off removes the stars and the pull; online it is always off', async () => {
  const { env, g } = await open(); await g.sim(1);
  await g.page.keyboard.press('KeyP'); await g.tick(1);
  assert.match(await g.ev(() => document.getElementById('pgrav').textContent), /on/);
  await g.page.click('#pgrav'); assert.match(await g.ev(() => document.getElementById('pgrav').textContent), /test/);
  await g.page.click('#pgrav'); assert.match(await g.ev(() => document.getElementById('pgrav').textContent), /off/);
  assert.equal(await g.ev(sr => sr.GRAV.wells.length), 0);
  await g.page.click('#pgrav'); assert.equal(await g.ev(sr => sr.GRAV.wells.length), 4);
  await g.page.evaluate(() => { window.__sr.mp.on = true; }); assert.equal(await g.ev(sr => sr.gravOn()), false);
  await g.close(); await env.close();
});

for (const [w, h] of [[640, 300], [740, 360]]) {
  t(`phone ${w}x${h}: the pause card with the Gravity option fits the screen and the option button is tappable`, async () => {
    const { env, g } = await open({ mobile: true, size: { width: w, height: h } }); await g.sim(1);
    await g.page.keyboard.press('KeyP'); await g.tick(1);
    const r = await g.page.evaluate(() => { const b = document.getElementById('pgrav').getBoundingClientRect(), c = document.querySelector('#pausebox > div').getBoundingClientRect(); return { bb: b.bottom, cb: c.bottom, ct: c.top, h: innerHeight }; });
    assert.ok(r.cb <= r.h + 1 && r.ct >= -1 && r.bb <= r.h, JSON.stringify(r));
    await g.page.click('#pgrav'); assert.match(await g.ev(() => document.getElementById('pgrav').textContent), /test/);
    await g.close(); await env.close();
  });
}
