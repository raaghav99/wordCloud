// Preview 134 (CONCEPT "Storm + lightning", IDEAS X67): 3 stages by lap (lightning / crosswind / headwind), electric car charges on a strike, fuel car burns, car design (wing, body) matters per stage. Pause card: Storm on/test/off + electric/fuel. Offline only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame } from './helpers.mjs';
const t = process.env.PREVIEW === 'preview134' ? test : test.skip;
const open = async (o = {}) => { const env = await startEnv(); const g = await openGame(env, { track: 1, query: 'storm=on&pt=ev', ...o }); await g.race(); return { env, g }; };

t('a strike on an ELECTRIC car charges it (nitro full, speed burst, top speed raised); on a FUEL car it starts a fire: engine damage and a 30 % lower top speed', async () => {
  const { env, g } = await open(); await g.sim(1);
  const ev = await g.page.evaluate(() => { const sr = window.__sr, p = sr.player; p.nitro = 0.2; p.vx = 30; p.vz = 0; sr.STORM.pt = 'ev'; const k0 = sr.stormTopK(); sr.stormHitPlayer(); return { nitro: p.nitro, vx: p.vx, boost: sr.STORM.boostT, ch: sr.STORM.charged, k0 }; });
  assert.equal(ev.nitro, 1); assert.ok(ev.vx > 35 && ev.boost > 3 && ev.ch === 1, JSON.stringify(ev));
  const fu = await g.page.evaluate(() => { const sr = window.__sr, p = sr.player; sr.STORM.boostT = 0; sr.STORM.pt = 'fuel'; p.damage = 0; const k0 = sr.stormTopK(); sr.stormHitPlayer(); return { dmg: p.damage, fire: sr.STORM.fireT, fires: sr.STORM.fires, k0, k1: sr.stormTopK() }; });
  assert.ok(fu.dmg > 0.1 && fu.fire > 5 && fu.fires === 1 && Math.abs(fu.k1 / fu.k0 - 0.7) < 0.01, JSON.stringify(fu));
  await g.close(); await env.close();
});

t('a strike is warned by a red ring, lands after 1.4 s: hits a car inside 9, only a close call at 9–25, nothing far away; rivals under it are stunned', async () => {
  const { env, g } = await open(); await g.sim(1);
  const r = await g.page.evaluate(() => {
    const sr = window.__sr, p = sr.player, S = sr.STORM, out = {};
    sr.stormStrike(p.x + 60, p.z); sr.stormStrike(p.x, p.z + 15); const a = sr.ais[0]; sr.stormStrike(a.x, a.z); sr.stormStrike(p.x, p.z);
    out.rings = S.strikes.filter(s => s.ring.visible).length; for (let i = 0; i < 16; i++) sr.stormTick(0.1);
    out.charged = S.charged; out.near = S.near; out.rival = S.rivalHits; out.stun = a.stun > 0; return out;
  });
  assert.equal(r.rings, 4); assert.equal(r.charged, 1); assert.ok(r.near >= 1 && r.rival >= 1 && r.stun, JSON.stringify(r));
  await g.sim(3); assert.equal(await g.ev(sr => sr.STORM.strikes.length), 0, 'strike objects removed');
  await g.close(); await env.close();
});

t('the stage follows the lap (0 lightning, 1 crosswind, 2 headwind, 3 lightning again); in test mode it follows the race clock; the pill names it', async () => {
  const { env, g } = await open(); await g.sim(1);
  const r = await g.page.evaluate(() => { const sr = window.__sr, o = []; for (const l of [0, 1, 2, 3]) { sr.player.lap = l; o.push(sr.stormStage()); } sr.player.lap = 1; sr.stormTick(0.01); return { o, name: document.getElementById('stormpill').textContent }; });
  assert.deepEqual(r.o, [0, 1, 2, 0]); assert.match(r.name, /CROSSWIND · 🔋 electric/);
  await g.page.evaluate(() => { window.__sr.STORM.mode = 'test'; window.__sr.state.raceTime = 16; }); assert.equal(await g.ev(sr => sr.stormStage()), 1);
  await g.close(); await env.close();
});

t('crosswind: a big wing and the heavy Muscle GT are pushed less than no wing / the light Racer; no push in the other stages', async () => {
  const { env, g } = await open(); await g.sim(1);
  const r = await g.page.evaluate(() => {
    const sr = window.__sr, p = sr.player, push = (wing, car, lap) => { sr.build.wing = wing; sr.build.car = car; p.lap = lap; sr.state.raceTime = 1.2; p.idx = 40; p.vx = 0; p.vz = 0; sr.stormStep(0.1); return Math.hypot(p.vx, p.vz); };
    return { nowing: push(0, 0, 1), bigwing: push(1, 0, 1), muscle: push(0, 1, 1), calm: push(0, 0, 0), head: push(0, 0, 2) };
  });
  assert.ok(r.nowing > 0.1 && r.bigwing < r.nowing * 0.6 && r.muscle < r.nowing * 0.7, JSON.stringify(r)); assert.equal(r.calm, 0); assert.equal(r.head, 0);
  await g.close(); await env.close();
});

t('headwind: a low wing keeps more top speed than a big wing; lightning stage gives the electric car +4 %', async () => {
  const { env, g } = await open(); await g.sim(1);
  const r = await g.page.evaluate(() => { const sr = window.__sr, p = sr.player, k = (wing, lap, pt) => { sr.build.wing = wing; p.lap = lap; sr.STORM.pt = pt; sr.STORM.fireT = 0; return sr.stormTopK(); }; return { low: k(0, 2, 'ev'), high: k(1, 2, 'ev'), ev: k(0, 0, 'ev'), fuel: k(0, 0, 'fuel'), cross: k(0, 1, 'ev') }; });
  assert.ok(r.low > r.high && Math.abs(r.low - 0.96) < 0.001 && Math.abs(r.high - 0.84) < 0.001, JSON.stringify(r)); assert.equal(r.ev, 1.04); assert.equal(r.fuel, 1); assert.equal(r.cross, 1);
  await g.close(); await env.close();
});

t('storm off (or online) = no strikes, no gusts, no pill; the pause card buttons cycle and are remembered; results show the storm line', async () => {
  const { env, g } = await open(); await g.sim(1);
  await g.page.keyboard.press('KeyP'); await g.tick(1);
  const lab = id => g.ev(i => document.getElementById(i).textContent, id);
  assert.match(await g.page.evaluate(() => document.getElementById('pstorm').textContent), /on/);
  await g.page.click('#pstorm'); assert.match(await g.page.evaluate(() => document.getElementById('pstorm').textContent), /test/);
  await g.page.click('#pstorm'); assert.match(await g.page.evaluate(() => document.getElementById('pstorm').textContent), /off/);
  await g.page.click('#pptrain'); assert.match(await g.page.evaluate(() => document.getElementById('pptrain').textContent), /Fuel/);
  assert.equal(await g.ev(sr => sr.stormOn()), false);
  await g.page.keyboard.press('KeyP'); await g.tick(1); await g.page.evaluate(() => { window.__sr.state.raceTime = 30; }); await g.tick(5);
  assert.equal(await g.ev(sr => sr.STORM.strikes.length), 0); assert.equal(await g.ev(() => document.getElementById('stormpill').style.display), 'none');
  await g.page.evaluate(() => { const sr = window.__sr; sr.STORM.mode = 'on'; sr.STORM.charged = 2; sr.STORM.near = 1; sr.resultsWith(0, 0); });
  assert.match(await g.ev(() => document.getElementById('msg').textContent), /Storm: 2 charges · 1 close call/);
  await g.page.evaluate(() => { window.__sr.mp.on = true; }); assert.equal(await g.ev(sr => sr.stormOn()), false);
  await g.close(); await env.close();
});

for (const [w, h] of [[640, 300], [740, 360], [844, 390]]) {
  t(`phone ${w}x${h}: the pause card with the storm buttons fits and both are tappable; the stage pill overlaps no control`, async () => {
    const { env, g } = await open({ mobile: true, size: { width: w, height: h } }); await g.sim(1); await g.tick(2);
    const pill = await g.page.evaluate(() => { const R = e => { const q = e.getBoundingClientRect(); return { l: q.left, t: q.top, r: q.right, b: q.bottom }; }, me = R(document.getElementById('stormpill')), ov = (a, o) => a.l < o.r - 1 && a.r > o.l + 1 && a.t < o.b - 1 && a.b > o.t + 1; return { vis: getComputedStyle(document.getElementById('stormpill')).display !== 'none', hits: [...document.querySelectorAll('button[data-k], #speed, #mini, .hud, #powerbar')].filter(e => e.offsetParent && ov(me, R(e))).map(e => e.id || e.className), me }; });
    assert.ok(pill.vis); assert.deepEqual(pill.hits, [], JSON.stringify(pill));
    await g.page.keyboard.press('KeyP'); await g.tick(1);
    const r = await g.page.evaluate(() => { const c = document.querySelector('#pausebox > div').getBoundingClientRect(); return { cb: c.bottom, ct: c.top, h: innerHeight, b2: document.getElementById('pptrain').getBoundingClientRect().bottom }; });
    assert.ok(r.cb <= r.h + 1 && r.ct >= -1 && r.b2 <= r.h, JSON.stringify(r));
    await g.page.click('#pptrain'); assert.match(await g.page.evaluate(() => document.getElementById('pptrain').textContent), /Fuel/);
    await g.close(); await env.close();
  });
}
