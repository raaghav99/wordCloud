// Preview 136 (CONCEPT "Biology / the driver's body", IDEAS X11 X21): adrenaline (risk -> up to +8 % top speed), fatigue (steering shake), heartbeat pulse. Pause card: Body on/test/off + heartbeat on/off. Offline only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame } from './helpers.mjs';
const t = process.env.PREVIEW === 'preview136' ? test : test.skip;
const open = async (o = {}) => { const env = await startEnv(); const g = await openGame(env, { track: 1, query: 'bio=on', ...o }); await g.race(); return { env, g }; };

t('risk: fast + scraping the wall + drifting + a rival beside you is much riskier than a calm cruise in the middle of the road', async () => {
  const { env, g } = await open();
  const r = await g.page.evaluate(() => { const f = window.__sr.bioRisk; return { calm: f(25, 0, false, false), fast: f(70, 0, false, false), wall: f(40, 15, false, false), all: f(70, 15, true, true) }; });
  assert.ok(r.calm < 0.2 && r.fast > 0.5 && r.wall > 0.5 && r.all > 1.4, JSON.stringify(r));
  await g.close(); await env.close();
});

t('adrenaline rises while driving at risk (+ up to 8 % top speed) and settles when calm; fatigue builds only after high adrenaline and recovers when calm', async () => {
  const { env, g } = await open(); await g.sim(1);
  const r = await g.page.evaluate(() => {
    const sr = window.__sr, B = sr.BIO, p = sr.player, o = {}; B.adr = 0; B.fat = 0;
    p.lat = 15; p.drifting = true; p.vx = 70; p.vz = 0; for (let i = 0; i < 300; i++) { p.vx = 70; p.vz = 0; sr.bioStep(0.05); } o.adrHi = B.adr; o.fatHi = B.fat; o.k = sr.bioTopK();
    p.lat = 0; p.drifting = false; for (let i = 0; i < 600; i++) { p.vx = 20; p.vz = 0; sr.bioStep(0.05); } o.adrLo = B.adr; o.fatLo = B.fat; o.kLo = sr.bioTopK(); return o;
  });
  assert.ok(r.adrHi > 0.9 && r.k > 1.07 && r.k <= 1.08001, JSON.stringify(r)); assert.ok(r.fatHi > 0.3, JSON.stringify(r));
  assert.ok(r.adrLo < 0.05 && r.fatLo < r.fatHi * 0.6 && r.kLo < 1.005, JSON.stringify(r));
  await g.close(); await env.close();
});

t('fatigue makes the steering shake (sideways velocity noise), no fatigue means none', async () => {
  const { env, g } = await open(); await g.sim(1);
  const r = await g.page.evaluate(() => {
    const sr = window.__sr, B = sr.BIO, p = sr.player, run = f => { B.fat = f; B.adr = 0.2; B.shakeT = 0; let m = 0; for (let i = 0; i < 40; i++) { p.vx = 50; p.vz = 0; sr.bioStep(0.025); m = Math.max(m, Math.abs(p.vz)); } return m; };
    return { tired: run(0.9), fresh: run(0) };
  });
  assert.ok(r.tired > 1.5 && r.tired < 12 && r.fresh < 0.01, JSON.stringify(r));
  await g.close(); await env.close();
});

t('the pulse follows the body: ~60 bpm calm, rises towards 180; the pill shows bpm / adrenaline / fatigue and turns red when exhausted', async () => {
  const { env, g } = await open(); await g.sim(1);
  const r = await g.page.evaluate(() => { const sr = window.__sr, B = sr.BIO, o = {}; B.adr = 0; B.fat = 0; for (let i = 0; i < 100; i++) sr.bioTick(0.05); o.calm = B.bpm; B.adr = 1; B.fat = 0.8; for (let i = 0; i < 200; i++) sr.bioTick(0.05); o.hi = B.bpm; o.txt = document.getElementById('biotxt').textContent; o.bg = document.getElementById('biopill').style.background; return o; });
  assert.ok(r.calm < 70 && r.hi > 160, JSON.stringify(r)); assert.match(r.txt, /bpm · adrenaline 100% · fatigue 80%/); assert.match(r.bg, /150/);
  await g.close(); await env.close();
});

t('test mode pins adrenaline up and builds fatigue fast; off = no pill, no boost, no shake; results line; online is always off', async () => {
  const { env, g } = await open(); await g.sim(1);
  await g.page.evaluate(() => { const sr = window.__sr; sr.BIO.mode = 'test'; sr.BIO.adr = 0; sr.BIO.fat = 0; sr.player.vx = 30; sr.player.vz = 0; for (let i = 0; i < 100; i++) sr.bioStep(0.05); });
  assert.ok(await g.ev(sr => sr.BIO.adr) === 1 && await g.ev(sr => sr.BIO.fat) > 0.4);
  await g.page.evaluate(() => window.__sr.resultsWith(0, 0)); assert.match(await g.ev(() => document.getElementById('msg').textContent), /Body: peak adrenaline 100% · peak fatigue \d+%/);
  await g.page.evaluate(() => { const sr = window.__sr; sr.BIO.mode = 'off'; sr.bioTick(0.05); });
  assert.equal(await g.ev(sr => sr.bioTopK()), 1); assert.equal(await g.ev(() => document.getElementById('biopill').style.display), 'none');
  await g.page.evaluate(() => { const sr = window.__sr; sr.BIO.mode = 'on'; sr.mp.on = true; }); assert.equal(await g.ev(sr => sr.bioOn()), false);
  await g.close(); await env.close();
});

t('pause card: Body cycles on → test → off, Heartbeat sound toggles; both saved', async () => {
  const { env, g } = await open(); await g.sim(1); await g.page.keyboard.press('KeyP'); await g.tick(1);
  const txt = id => g.page.evaluate(i => document.getElementById(i).textContent, id);
  assert.match(await txt('pbio'), /on/); await g.page.click('#pbio'); assert.match(await txt('pbio'), /test/); await g.page.click('#pbio'); assert.match(await txt('pbio'), /off/);
  await g.page.click('#pbiobeat'); assert.match(await txt('pbiobeat'), /off/); assert.equal(JSON.parse(await g.ev(() => localStorage.getItem('sr:bioBeat'))), false);
  assert.equal(JSON.parse(await g.ev(() => localStorage.getItem('sr:bioMode'))), 'off');
  await g.close(); await env.close();
});

for (const [w, h] of [[640, 300], [740, 360], [844, 390]]) {
  t(`phone ${w}x${h}: the pause card with the body buttons fits; the pulse pill overlaps no control; a tap toggles the heartbeat`, async () => {
    const { env, g } = await open({ mobile: true, size: { width: w, height: h } }); await g.sim(1); await g.tick(2);
    const pill = await g.page.evaluate(() => { const R = e => { const q = e.getBoundingClientRect(); return { l: q.left, t: q.top, r: q.right, b: q.bottom }; }, p = document.getElementById('biopill'), me = R(p), ov = (a, o) => a.l < o.r - 1 && a.r > o.l + 1 && a.t < o.b - 1 && a.b > o.t + 1; return { vis: getComputedStyle(p).display !== 'none', hits: [...document.querySelectorAll('button[data-k], #speed, #mini, .hud, #powerbar')].filter(e => e.offsetParent && ov(me, R(e))).map(e => e.id || e.className) }; });
    assert.ok(pill.vis); assert.deepEqual(pill.hits, [], JSON.stringify(pill));
    await g.page.keyboard.press('KeyP'); await g.tick(1);
    const r = await g.page.evaluate(() => { const c = document.querySelector('#pausebox > div').getBoundingClientRect(); return { cb: c.bottom, ct: c.top, h: innerHeight, b: document.getElementById('pbiobeat').getBoundingClientRect().bottom }; });
    assert.ok(r.cb <= r.h + 1 && r.ct >= -1 && r.b <= r.h, JSON.stringify(r));
    await g.page.click('#pbiobeat'); assert.equal(await g.ev(sr => sr.BIO.beat), false);
    await g.close(); await env.close();
  });
}
