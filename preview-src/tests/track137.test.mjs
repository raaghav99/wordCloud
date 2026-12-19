// Preview 137 (CONCEPT "Chemistry: tyre temperature + entropy", IDEAS X22 X4): cold -> optimal -> overheated tyres change grip; the track gets 3 more loose patches every lap. Pause card: Tyres on/test/off + Entropy on/off. Offline only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame } from './helpers.mjs';
const t = process.env.PREVIEW === 'preview137' ? test : test.skip;
const open = async (o = {}) => { const env = await startEnv(); const g = await openGame(env, { track: 1, query: 'chem=on', ...o }); await g.race(); return { env, g }; };

t('grip by temperature: cold < normal < optimal window > overheated; patch under the car cuts grip to 60 %; off = 1', async () => {
  const { env, g } = await open(); await g.sim(1);
  const r = await g.page.evaluate(() => { const sr = window.__sr, C = sr.CHEM, k = T => { C.T = T; return sr.chemGripK(); }; const o = { cold: k(0.1), edge: k(0.4), opt: k(0.6), hot: k(0.95), melt: k(1.1) }; C.onPatch = true; o.patch = sr.chemPatchK(); C.onPatch = false; o.none = sr.chemPatchK(); C.mode = 'off'; o.off = sr.chemGripK(); return o; });
  assert.ok(r.cold < 0.9 && r.opt === 1.06 && r.edge > r.cold && r.hot < r.opt && r.hot > r.melt && r.melt >= 0.8 - 1e-9 && r.melt < 0.81, JSON.stringify(r));
  assert.equal(r.patch, 0.6); assert.equal(r.none, 1); assert.equal(r.off, 1);
  await g.close(); await env.close();
});

t('tyres start cold, warm up when you slide / corner / go fast, cool down when you go gently; the phase shows in the pill', async () => {
  const { env, g } = await open(); await g.sim(1);
  const r = await g.page.evaluate(() => {
    const sr = window.__sr, C = sr.CHEM, p = sr.player, o = {}; C.T = 0.15; o.start = C.T; C.entropy = false;
    p.vx = 60; p.vz = 0; p.slip = 6; for (let i = 0; i < 200; i++) sr.chemStep(0.05); o.warm = C.T; sr.chemTick(0.016); o.pill = document.getElementById('chempill').textContent;
    p.slip = 20; p.drifting = true; for (let i = 0; i < 300; i++) sr.chemStep(0.05); o.hot = C.T; sr.chemTick(0.016); o.pillHot = document.getElementById('chempill').textContent;
    p.slip = 0; p.drifting = false; p.vx = 10; for (let i = 0; i < 400; i++) sr.chemStep(0.05); o.cool = C.T; return o;
  });
  assert.ok(r.start < 0.2 && r.warm > 0.4 && r.warm < 0.8, JSON.stringify(r)); assert.match(r.pill, /optimal/); assert.ok(r.hot > 0.85 && /overheating/.test(r.pillHot), JSON.stringify(r)); assert.ok(r.cool < 0.45, JSON.stringify(r));
  await g.close(); await env.close();
});

t('entropy: lap 0 has no patches, every new lap adds 3 loose patches (planes on the road), driving over one cuts grip and heats the tyres; switching entropy off removes them', async () => {
  const { env, g } = await open(); await g.sim(1);
  assert.equal(await g.ev(sr => sr.CHEM.patches.length), 0);
  await g.page.evaluate(() => { window.__sr.player.lap = 1; window.__sr.chemTick(0.016); }); assert.equal(await g.ev(sr => sr.CHEM.patches.length), 3);
  await g.page.evaluate(() => { window.__sr.player.lap = 2; window.__sr.chemTick(0.016); }); assert.equal(await g.ev(sr => sr.CHEM.patches.length), 6);
  assert.equal(await g.ev(sr => sr.CHEM.objs.length), 6);
  const r = await g.page.evaluate(() => { const sr = window.__sr, C = sr.CHEM, p = sr.player, q = C.patches[0]; p.x = q.x; p.z = q.z; p.vx = 20; p.vz = 0; C.T = 0.5; sr.chemStep(0.05); const on = C.onPatch, k = sr.chemPatchK(); p.x = q.x + 200; sr.chemStep(0.05); return { on, k, off: C.onPatch, hits: C.patchHits }; });
  assert.deepEqual(r, { on: true, k: 0.6, off: false, hits: 1 });
  await g.page.keyboard.press('KeyP'); await g.tick(1); await g.page.click('#pchement'); assert.equal(await g.ev(sr => sr.CHEM.objs.length), 0); assert.match(await g.page.evaluate(() => document.getElementById('pchement').textContent), /off/);
  await g.close(); await env.close();
});

t('test mode: 6 patches from the start and fast heating; off = no pill, no grip change; results line; online always off', async () => {
  const { env, g } = await open(); await g.sim(1);
  await g.page.evaluate(() => { const sr = window.__sr; sr.CHEM.mode = 'test'; sr.CHEM.lap = -1; sr.chemTick(0.016); }); assert.equal(await g.ev(sr => sr.CHEM.patches.length), 6);
  await g.page.evaluate(() => { const sr = window.__sr; sr.CHEM.optT = 12; sr.CHEM.coldT = 5; sr.CHEM.hotT = 3; sr.CHEM.peakT = 0.9; sr.CHEM.patchHits = 2; sr.resultsWith(0, 0); });
  assert.match(await g.ev(() => document.getElementById('msg').textContent), /Tyres: 12 s in the window · 5 s cold · 3 s overheated · 2 slick patches hit/);
  await g.page.evaluate(() => { const sr = window.__sr; sr.CHEM.mode = 'off'; sr.chemTick(0.016); });
  assert.equal(await g.ev(sr => sr.chemGripK()), 1); assert.equal(await g.ev(() => document.getElementById('chempill').style.display), 'none');
  await g.page.evaluate(() => { const sr = window.__sr; sr.CHEM.mode = 'on'; sr.mp.on = true; }); assert.equal(await g.ev(sr => sr.chemOn()), false);
  await g.close(); await env.close();
});

t('the cold start is real: with cold tyres the car holds less grip than with warm ones (same speed, same steering, more sideways slip)', async () => {
  const { env, g } = await open(); await g.page.keyboard.down('ArrowUp'); await g.sim(1);
  const run = async T => { await g.page.evaluate(T => { const sr = window.__sr, p = sr.player, i = 40, tn = sr.track.tans[i]; p.x = sr.track.pts[i].x; p.z = sr.track.pts[i].z; p.h = Math.atan2(-tn.z, tn.x); p.vx = tn.x * 40; p.vz = tn.z * 40; p.vf = 40; p.idx = p.prog = i; sr.CHEM.entropy = false; sr.CHEM.T = T; sr.CHEM.mode = 'on'; window.__frozenT = T; }, T);
    await g.page.keyboard.down('ArrowLeft'); let m = 0; for (let k = 0; k < 6; k++) { await g.page.evaluate(() => { window.__sr.CHEM.T = window.__frozenT; }); await g.sim(0.1); m = Math.max(m, await g.ev(sr => sr.player.slip)); } await g.page.keyboard.up('ArrowLeft'); return m; };
  const cold = await run(0.05), warm = await run(0.6);
  assert.ok(cold > warm, JSON.stringify({ cold, warm }));
  await g.close(); await env.close();
});

for (const [w, h] of [[640, 300], [740, 360], [844, 390]]) {
  t(`phone ${w}x${h}: the pause card with the tyre buttons fits; the tyre pill overlaps no control; a tap toggles entropy`, async () => {
    const { env, g } = await open({ mobile: true, size: { width: w, height: h } }); await g.sim(1); await g.tick(2);
    const pill = await g.page.evaluate(() => { const R = e => { const q = e.getBoundingClientRect(); return { l: q.left, t: q.top, r: q.right, b: q.bottom }; }, p = document.getElementById('chempill'), me = R(p), ov = (a, o) => a.l < o.r - 1 && a.r > o.l + 1 && a.t < o.b - 1 && a.b > o.t + 1; return { vis: getComputedStyle(p).display !== 'none', hits: [...document.querySelectorAll('button[data-k], #speed, #mini, .hud, #powerbar')].filter(e => e.offsetParent && ov(me, R(e))).map(e => e.id || e.className) }; });
    assert.ok(pill.vis); assert.deepEqual(pill.hits, [], JSON.stringify(pill));
    await g.page.keyboard.press('KeyP'); await g.tick(1);
    const r = await g.page.evaluate(() => { const c = document.querySelector('#pausebox > div').getBoundingClientRect(); return { cb: c.bottom, ct: c.top, h: innerHeight, b: document.getElementById('pchement').getBoundingClientRect().bottom }; });
    assert.ok(r.cb <= r.h + 1 && r.ct >= -1 && r.b <= r.h, JSON.stringify(r));
    await g.page.click('#pchement'); assert.equal(await g.ev(sr => sr.CHEM.entropy), false);
    await g.close(); await env.close();
  });
}
