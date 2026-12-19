// Preview 140 (CONCEPT "Astronomy": day-night cycle + tides, IDEAS X25 X26). Pause card: Night on/test/off + Tides. Offline only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame } from './helpers.mjs';
const t = process.env.PREVIEW === 'preview140' ? test : test.skip;
const open = async (o = {}) => { const env = await startEnv(); const g = await openGame(env, { track: 1, query: 'lun=on', ...o }); await g.race(); return { env, g }; };

t('night cycle: day at 0 s, night at 60 s, day again at 120 s (30 s cycle in test mode); the dark overlay and the stars follow it, headlights get brighter', async () => {
  const { env, g } = await open(); await g.sim(1);
  const r = await g.page.evaluate(() => {
    const sr = window.__sr, L = sr.LUN, o = { d0: sr.lunNight(0), n60: sr.lunNight(60), d120: sr.lunNight(120) }; L.mode = 'test'; o.t15 = sr.lunNight(15);
    L.mode = 'on'; sr.state.raceTime = 60; sr.lunTick(0.016); const dark = document.getElementById('lundark'); o.dark = dark && dark.style.display; o.op = dark && +dark.style.opacity; o.pill = document.getElementById('lunpill').textContent;
    sr.state.raceTime = 0.2; sr.lunTick(0.016); o.opDay = dark && dark.style.display; return o;
  });
  assert.ok(r.d0 < 0.01 && r.n60 > 0.99 && r.d120 < 0.01 && r.t15 > 0.99, JSON.stringify(r)); assert.equal(r.dark, 'block'); assert.ok(r.op > 0.9); assert.match(r.pill, /night/); assert.equal(r.opDay, 'none');
  await g.close(); await env.close();
});

t('tides: one half of the road is slippery (grip x0.8 only there and only on the slippery sign of the lap), switching every lap; the centre line is safe', async () => {
  const { env, g } = await open(); await g.sim(1);
  const r = await g.page.evaluate(() => {
    const sr = window.__sr, p = sr.player, o = {}; sr.state.mode = 'racing'; p.lap = 0; const s0 = sr.lunSide(); o.s0 = s0; p.lat = 5 * s0; o.on = sr.lunGripK(); p.lat = -5 * s0; o.off = sr.lunGripK(); p.lat = 0.5 * s0; o.centre = sr.lunGripK();
    p.lap = 1; o.s1 = sr.lunSide(); p.lat = 5 * o.s1; o.on1 = sr.lunGripK(); sr.LUN.tides = false; o.tidesOff = sr.lunGripK(); sr.LUN.tides = true; sr.LUN.mode = 'off'; o.modeOff = sr.lunGripK(); return o;
  });
  assert.equal(r.on, 0.8); assert.equal(r.off, 1); assert.equal(r.centre, 1); assert.equal(r.s1, -r.s0); assert.equal(r.on1, 0.8); assert.equal(r.tidesOff, 1); assert.equal(r.modeOff, 1);
  await g.close(); await env.close();
});

t('the blue ribbon lies on the slippery half of the road ahead of the car and moves to the other side when the tide turns; "the tide turns" is announced and counted', async () => {
  const { env, g } = await open(); await g.sim(1);
  const side = async () => g.page.evaluate(() => { const sr = window.__sr, p = sr.player; sr.lunTick(0.016); const rb = sr.LUN.ribbon, a = rb.geometry.attributes.position, i = (p.idx || 0) % sr.track.pts.length, c = sr.track.pts[i], n = sr.track.nors[i]; const v = { x: a.getX(0) - c.x, z: a.getZ(0) - c.z }; return { s: Math.sign(v.x * n.x + v.z * n.z), vis: rb.visible, want: sr.lunSide() }; });
  const a = await side(); assert.ok(a.vis && a.s === a.want, JSON.stringify(a));
  await g.page.evaluate(() => { window.__sr.player.lap = 1; }); const b = await side(); assert.ok(b.s === b.want && b.s === -a.s, JSON.stringify({ a, b }));
  assert.equal(await g.ev(sr => sr.LUN.flips), 1);
  await g.page.evaluate(() => { window.__sr.LUN.tides = false; window.__sr.lunTick(0.016); }); assert.equal(await g.ev(sr => sr.LUN.ribbon.visible), false);
  await g.close(); await env.close();
});

t('results line and pill: night seconds, seconds on the slippery side, tide changes; off / online = no overlay, no ribbon, no grip change', async () => {
  const { env, g } = await open(); await g.sim(1);
  await g.page.evaluate(() => { const sr = window.__sr; sr.LUN.nightT = 40; sr.LUN.slipT = 12; sr.LUN.flips = 2; sr.resultsWith(0, 0); });
  assert.match(await g.ev(() => document.getElementById('msg').textContent), /Sky: 40 s of night · 12 s on the slippery tide side · 2 tide changes/);
  await g.page.evaluate(() => { const sr = window.__sr; sr.LUN.mode = 'off'; sr.state.raceTime = 60; sr.lunTick(0.016); });
  assert.equal(await g.ev(() => document.getElementById('lunpill').style.display), 'none'); assert.equal(await g.ev(sr => sr.LUN.ribbon.visible), false);
  await g.page.evaluate(() => { const sr = window.__sr; sr.LUN.mode = 'on'; sr.mp.on = true; }); assert.equal(await g.ev(sr => sr.lunOn()), false);
  await g.close(); await env.close();
});

t('pause card: Night cycles on → test → off, Tides toggles; both saved', async () => {
  const { env, g } = await open(); await g.sim(1); await g.page.keyboard.press('KeyP'); await g.tick(1);
  const txt = id => g.page.evaluate(i => document.getElementById(i).textContent, id);
  assert.match(await txt('plun'), /on/); await g.page.click('#plun'); assert.match(await txt('plun'), /test/); await g.page.click('#plun'); assert.match(await txt('plun'), /off/);
  await g.page.click('#plunTide'); assert.match(await txt('plunTide'), /☐/); assert.equal(JSON.parse(await g.ev(() => localStorage.getItem('sr:lunTides'))), false); assert.equal(JSON.parse(await g.ev(() => localStorage.getItem('sr:lunMode'))), 'off');
  await g.close(); await env.close();
});

for (const [w, h] of [[640, 300], [740, 360], [844, 390]]) {
  t(`phone ${w}x${h}: the sky pill overlaps no control; the dark overlay never blocks a tap (pointer-events none); the pause card with the night buttons fits`, async () => {
    const { env, g } = await open({ mobile: true, size: { width: w, height: h } }); await g.sim(1);
    await g.page.evaluate(() => { window.__sr.state.raceTime = 60; }); await g.tick(2);
    const r = await g.page.evaluate(() => { const R = e => { const q = e.getBoundingClientRect(); return { l: q.left, t: q.top, r: q.right, b: q.bottom }; }, p = document.getElementById('lunpill'), me = R(p), ov = (a, o) => a.l < o.r - 1 && a.r > o.l + 1 && a.t < o.b - 1 && a.b > o.t + 1; const over = [...document.querySelectorAll('body > div')].filter(d => /radial-gradient/.test(d.style.cssText) && d.style.position === 'fixed').map(d => d.style.pointerEvents);
      return { vis: getComputedStyle(p).display !== 'none', hits: [...document.querySelectorAll('button[data-k], #speed, #mini, .hud, #powerbar')].filter(e => e.offsetParent && ov(me, R(e))).map(e => e.id || e.className), over }; });
    assert.ok(r.vis); assert.deepEqual(r.hits, [], JSON.stringify(r)); assert.ok(r.over.length >= 1 && r.over.every(x => x === 'none'), JSON.stringify(r));
    await g.page.keyboard.press('KeyP'); await g.tick(1);
    const c = await g.page.evaluate(() => { const q = document.querySelector('#pausebox > div').getBoundingClientRect(); return { cb: q.bottom, ct: q.top, h: innerHeight, b: document.getElementById('plunTide').getBoundingClientRect().bottom }; });
    assert.ok(c.cb <= c.h + 1 && c.ct >= -1 && c.b <= c.h, JSON.stringify(c)); await g.page.click('#plunTide'); assert.equal(await g.ev(sr => sr.LUN.tides), false);
    await g.close(); await env.close();
  });
}
