// Preview 138 (CONCEPT "Geology": rockfall + earthquake). Pause card: Geology on/test/off + Rockfall + Quake switches. Offline only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame } from './helpers.mjs';
const t = process.env.PREVIEW === 'preview138' ? test : test.skip;
const open = async (o = {}) => { const env = await startEnv(); const g = await openGame(env, { track: 1, query: 'geo=on', ...o }); await g.race(); return { env, g }; };

t('a rock is warned by a ring, falls for 1.3 s, lands (ring gone), stays ~8 s, then is removed', async () => {
  const { env, g } = await open(); await g.sim(1);
  const r = await g.page.evaluate(() => { const sr = window.__sr, G = sr.GEO, p = sr.player, o = {}; G.rocks.length = 0; sr.geoDrop(p.x + 80, p.z); const k = G.rocks[0]; o.ring = k.ring.visible; o.y0 = k.rock.position.y; for (let i = 0; i < 6; i++) sr.geoTick(0.1); o.ymid = k.rock.position.y; o.landed0 = k.landed; for (let i = 0; i < 10; i++) sr.geoTick(0.1); o.landed = k.landed; o.y1 = k.rock.position.y; o.ringAfter = k.ring.visible; for (let i = 0; i < 100; i++) sr.geoTick(0.1); o.n = G.rocks.length; return o; });
  assert.ok(r.ring && r.y0 > 40 && r.ymid < r.y0 && r.ymid > 5 && !r.landed0 && r.landed && r.y1 < 2 && !r.ringAfter && r.n === 0, JSON.stringify(r));
  await g.close(); await env.close();
});

t('hitting a landed boulder halves the speed, adds engine damage, counts once; rivals under the landing are stunned; a car far away is untouched', async () => {
  const { env, g } = await open(); await g.sim(1);
  const r = await g.page.evaluate(() => {
    const sr = window.__sr, G = sr.GEO, p = sr.player, o = {}; G.rocks.length = 0; p.damage = 0; sr.geoDrop(p.x + 150, p.z); const far = G.rocks[0]; far.landed = true; p.vx = 40; p.vz = 0; sr.geoStep(0.02); o.farSpeed = p.vx;
    G.rocks.length = 0; sr.geoDrop(p.x, p.z); const k = G.rocks[0]; k.landed = true; p.vx = 40; p.vz = 0; sr.geoStep(0.02); o.hitSpeed = Math.hypot(p.vx, p.vz); o.dmg = p.damage; sr.geoStep(0.02); o.hits = G.hits;
    const a = sr.ais[0]; G.rocks.length = 0; sr.geoDrop(a.x, a.z); for (let i = 0; i < 16; i++) sr.geoTick(0.1); o.rival = a.stun > 0; o.rh = G.rivalHits; return o;
  });
  assert.equal(r.farSpeed, 40); assert.ok(r.hitSpeed < 21 && r.dmg >= 0.05 && r.hits === 1 && r.rival && r.rh >= 1, JSON.stringify(r));
  await g.close(); await env.close();
});

t('earthquake: starts on schedule for 5 s (grip x0.75, car trembles, pill shows QUAKE) and then ends; quake switch off disables it', async () => {
  const { env, g } = await open(); await g.sim(1);
  await g.page.evaluate(() => { const sr = window.__sr; sr.state.raceTime = sr.GEO.nextQuake + 0.1; sr.geoTick(0.016); });
  assert.equal(await g.ev(sr => sr.GEO.quakes), 1); assert.equal(await g.ev(sr => sr.geoGripK()), 0.75); assert.match(await g.ev(() => document.getElementById('geopill').textContent), /QUAKE/);
  const m = await g.page.evaluate(() => { const sr = window.__sr, p = sr.player; let mx = 0; for (let i = 0; i < 40; i++) { p.vx = 40; p.vz = 0; sr.geoStep(0.025); mx = Math.max(mx, Math.abs(p.vz)); } return mx; });
  assert.ok(m > 0.5 && m < 12, 'tremble ' + m);
  await g.page.evaluate(() => { for (let i = 0; i < 70; i++) window.__sr.geoTick(0.1); }); assert.equal(await g.ev(sr => sr.geoGripK()), 1);
  await g.page.evaluate(() => { const sr = window.__sr; sr.GEO.on.quake = false; sr.state.raceTime = sr.GEO.nextQuake + 1; sr.geoTick(0.016); }); assert.equal(await g.ev(sr => sr.GEO.quakes), 1);
  await g.close(); await env.close();
});

t('test mode drops rocks every 3 s; off / online = nothing; leaving the race removes the rocks; results line', async () => {
  const { env, g } = await open(); await g.sim(1);
  await g.page.evaluate(() => { const sr = window.__sr; sr.GEO.mode = 'test'; sr.GEO.rocks.length = 0; sr.state.raceTime = sr.GEO.nextRock + 0.1; sr.geoTick(0.016); });
  assert.equal(await g.ev(sr => sr.GEO.rocks.length), 1); assert.ok(await g.ev(sr => sr.GEO.nextRock - sr.state.raceTime) <= 3.01);
  await g.page.evaluate(() => { const sr = window.__sr; sr.GEO.hits = 2; sr.GEO.rivalHits = 1; sr.GEO.quakes = 1; sr.resultsWith(0, 0); });
  assert.match(await g.ev(() => document.getElementById('msg').textContent), /Geology: 2 boulder hits · 1 rival crushed · 1 quake/);
  await g.page.evaluate(() => { window.__sr.state.mode = 'finished'; window.__sr.geoTick(0.05); }); assert.equal(await g.ev(sr => sr.GEO.rocks.length), 0);
  await g.page.evaluate(() => { const sr = window.__sr; sr.state.mode = 'racing'; sr.GEO.mode = 'off'; sr.GEO.rocks.length = 0; sr.state.raceTime = 500; sr.geoTick(0.05); });
  assert.equal(await g.ev(sr => sr.GEO.rocks.length), 0); assert.equal(await g.ev(() => document.getElementById('geopill').style.display), 'none');
  await g.page.evaluate(() => { const sr = window.__sr; sr.GEO.mode = 'on'; sr.mp.on = true; }); assert.equal(await g.ev(sr => sr.geoOn()), false);
  await g.close(); await env.close();
});

t('pause card: Geology cycles on → test → off; Rockfall and Quake switches toggle and are saved', async () => {
  const { env, g } = await open(); await g.sim(1); await g.page.keyboard.press('KeyP'); await g.tick(1);
  const txt = id => g.page.evaluate(i => document.getElementById(i).textContent, id);
  assert.match(await txt('pgeo'), /on/); await g.page.click('#pgeo'); assert.match(await txt('pgeo'), /test/); await g.page.click('#pgeo'); assert.match(await txt('pgeo'), /off/);
  await g.page.click('#pgeorock'); assert.match(await txt('pgeorock'), /☐/); await g.page.click('#pgeoquake'); assert.equal(await g.ev(sr => sr.GEO.on.quake), false);
  assert.equal(JSON.parse(await g.ev(() => localStorage.getItem('sr:geoOn'))).rock, false);
  await g.close(); await env.close();
});

for (const [w, h] of [[640, 300], [740, 360], [844, 390]]) {
  t(`phone ${w}x${h}: the pause card with the geology buttons fits; the geology pill overlaps no control; a tap toggles rockfall`, async () => {
    const { env, g } = await open({ mobile: true, size: { width: w, height: h } }); await g.sim(1); await g.tick(2);
    const pill = await g.page.evaluate(() => { const R = e => { const q = e.getBoundingClientRect(); return { l: q.left, t: q.top, r: q.right, b: q.bottom }; }, p = document.getElementById('geopill'), me = R(p), ov = (a, o) => a.l < o.r - 1 && a.r > o.l + 1 && a.t < o.b - 1 && a.b > o.t + 1; return { vis: getComputedStyle(p).display !== 'none', hits: [...document.querySelectorAll('button[data-k], #speed, #mini, .hud, #powerbar')].filter(e => e.offsetParent && ov(me, R(e))).map(e => e.id || e.className) }; });
    assert.ok(pill.vis); assert.deepEqual(pill.hits, [], JSON.stringify(pill));
    await g.page.keyboard.press('KeyP'); await g.tick(1);
    const r = await g.page.evaluate(() => { const c = document.querySelector('#pausebox > div').getBoundingClientRect(); return { cb: c.bottom, ct: c.top, h: innerHeight, b: document.getElementById('pgeoquake').getBoundingClientRect().bottom }; });
    assert.ok(r.cb <= r.h + 1 && r.ct >= -1 && r.b <= r.h, JSON.stringify(r));
    await g.page.click('#pgeorock'); assert.equal(await g.ev(sr => sr.GEO.on.rock), false);
    await g.close(); await env.close();
  });
}
