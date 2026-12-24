// Preview 205, track 10 "Red Mesa": the road is free, there is room under the arch, the rivals get round, nothing piles up, and online does not offer it yet.
import { it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame, noErrors } from './helpers.mjs';
let env, g; const ready = async (p = g) => { for (let i = 0; i < 200 && await p.ev(sr => sr.state.mode) !== 'racing'; i++) await p.sim(0.25); };
const race = async (k, p = g) => { await p.ev((sr, k) => sr.resetRace(k), k); await ready(p); await p.sim(0.2); };
before(async () => { env = await startEnv(); g = await openGame(env, { query: 'detail=high' }); await ready(); }); after(() => env.close());
// the nearest any corner of the named things comes to the middle of the road, below 9 m
const clear = p => p.ev(sr => { const T = sr.track, out = {}; sr.scene.updateMatrixWorld(true); sr.scene.traverse(o => { if (!/^(arch|mesas|boulders|cacti|poles|signback)$/.test(o.name)) return; const q = o.geometry.attributes.position, V = sr.camera.position.clone(), M = o.matrixWorld.clone(), I = o.matrixWorld.clone(); let min = 1e9;
  for (let n = 0; n < (o.isInstancedMesh ? o.count : 1); n++) { if (o.isInstancedMesh) { o.getMatrixAt(n, I); M.multiplyMatrices(o.matrixWorld, I); } for (let k = 0; k < q.count; k += o.name === 'mesas' ? 3 : 1) { V.fromBufferAttribute(q, k).applyMatrix4(M); if (V.y > 9 || V.y < -0.3) continue; for (let i = 0; i < T.pts.length; i += 2) { const d = (T.pts[i].x - V.x) ** 2 + (T.pts[i].z - V.z) ** 2; if (d < min) min = d; } } } out[o.name] = Math.min(out[o.name] ?? 1e9, Math.sqrt(min)); }); return out; });
it('nothing stands on the road or in the wall, and the arch leaves room', async () => {
  await race(10); const r = await clear(g); for (const k of ['arch', 'mesas', 'boulders', 'cacti', 'poles', 'signback']) assert.ok(r[k] > 16.3, k + ' ' + JSON.stringify(r));
  const top = await g.ev(sr => { const o = sr.scene.getObjectByName('arch'), i = o.userData.at, p = sr.track.pts[i], n = sr.track.nors[i], q = o.geometry.attributes.position; let low = 1e9; for (let k = 0; k < q.count; k++) if (Math.abs((q.getX(k) - p.x) * n.x + (q.getZ(k) - p.z) * n.z) < 12) low = Math.min(low, q.getY(k)); return low; }); assert.ok(top > 12 && top < 40, 'height over the road ' + top); noErrors(g, assert);
});
it('corners wide enough, roads far apart, the start on a straight', async () => {
  const r = await g.ev(sr => { const { track: T, N } = sr, P = T.pts; let rad = 1e9, gap = 1e9; for (let i = 0; i < N; i++) { const a = T.tans[(i + N - 3) % N], b = T.tans[(i + 3) % N]; rad = Math.min(rad, 6 * T.spacing / Math.max(1e-6, Math.abs(Math.atan2(a.x * b.z - a.z * b.x, a.x * b.x + a.z * b.z)))); for (let j = i + 1; j < N; j += 3) if (Math.min(j - i, N - j + i) * T.spacing > 110) gap = Math.min(gap, Math.hypot(P[i].x - P[j].x, P[i].z - P[j].z)); } const s = T.tans[0], e = T.tans[N - 12]; return { rad, gap, start: s.x * e.x + s.z * e.z, len: T.spacing * N }; });
  assert.ok(r.rad > 24 && r.gap > 36 && r.start > 0.97 && r.len > 2500, JSON.stringify(r));
});
it('the three rivals drive a whole lap', async () => {
  await g.ev(sr => { sr.settings.laps = 2; }); await race(10); const r = await g.ev(sr => { let t = 0; for (; t < 150 && sr.ais.some(a => a.prog < sr.N && !a.finished); t += 0.5) window.__tick(10, 50); return { t, prog: sr.ais.map(a => Math.round(a.prog)), N: sr.N }; }); assert.ok(r.prog.every(n => n >= r.N), JSON.stringify(r));
});
it('there and back many times: no shapes or pictures pile up; rain works', async () => {
  // car models stay loaded on purpose (they come in by chance), so only shapes that belong to no car are counted; every upload is noted from here on, a freed shape drops out again
  await g.ev(sr => { let E = sr.scene.children.find(o => o.geometry).geometry; while (E && !Object.hasOwn(E, 'addEventListener')) E = Object.getPrototypeOf(E); const f = E.addEventListener, r = E.removeEventListener, live = window.__shapes = new Set();
    E.addEventListener = function (type, l) { if (type === 'dispose' && this.isBufferGeometry) live.add(this); return f.call(this, type, l); }; E.removeEventListener = function (type, l) { if (type === 'dispose' && this.isBufferGeometry) live.delete(this); return r.call(this, type, l); }; });
  // which rivals come is luck: every car and the driver of the Ion are loaded first, their pictures too, so what is counted afterwards does not depend on it. The driver is known by identity: a second copy of it would count
  await g.ev(async sr => { for (let i = 0; i < sr.CARS.length; i++) await sr.getCar(i); const url = performance.getEntriesByType('resource').map(r => r.name).find(n => /scenery\.js/.test(n)), seat = sr.scene.clone(false); (await import(url)).seatDriver(seat); for (let k = 0; k < 100 && !seat.getObjectByProperty('isMesh', true); k++) await new Promise(r => setTimeout(r, 50)); window.__driver = []; seat.traverse(o => { if (o.geometry) window.__driver.push(o.geometry); });
    for (const root of [seat, ...sr.models]) root && root.traverse(o => { for (const m of [].concat(o.material || [])) for (const v of Object.values(m)) if (v && v.isTexture) sr.renderer.initTexture(v); }); }); assert.ok(await g.ev(() => window.__driver.length) > 0, 'the driver is loaded');
  const mem = () => g.ev(sr => { const model = new Set(window.__driver); for (const m of sr.models) if (m) (m.scene || m).traverse?.(o => { if (o.geometry) model.add(o.geometry); }); let n = 0; for (const G of window.__shapes) if (!model.has(G)) n++; return [n, sr.renderer.info.memory.geometries, sr.renderer.info.memory.textures]; });
  const m = []; for (let k = 0; k < 7; k++) { await race(9); await race(10); m.push(await mem()); } assert.ok(m[0][0] > 40, 'the hook sees the shapes'); assert.ok(m[6][0] - m[1][0] <= 2, JSON.stringify(m)); assert.ok(m[6][2] - m[1][2] <= 1, JSON.stringify(m));
  await g.ev(sr => sr.setWeather('rain')); await race(10); assert.ok(await g.ev(sr => !!sr.scene.getObjectByName('arch') && sr.track.weather === 'rain')); noErrors(g, assert);
});
it('in the track list, not in the online list; low graphics have fewer things', async () => {
  assert.equal(await g.ev(() => [...document.querySelectorAll('#mptrack option')].some(o => +o.value === 10)), false);
  const p = await openGame(env, { query: 'detail=low' }); await race(10, p); const n = q => q.ev(sr => { let c = 0; sr.scene.traverse(o => { if (o.name === 'boulders' || o.name === 'cacti') c += o.count; }); return c; }); assert.ok(await n(p) < 0.6 * await n(g)); const r = await clear(p); assert.ok(Object.values(r).every(d => d > 16.3), JSON.stringify(r)); noErrors(p, assert); await p.close();
});
it('tumbleweeds roll over the road and burst under the car, and never change how it drives; none in the rain or on other tracks', async () => {
  await g.ev(sr => sr.setWeather('clear')); await race(10);
  const drive = weed => g.ev((sr, weed) => { const T = sr.track, c = T.pts[60], t = T.tans[60]; Object.assign(sr.player, { x: c.x, z: c.z, h: Math.atan2(-t.z, t.x), vx: t.x * 40, vz: t.z * 40, idx: 60, prog: 60, damage: 0, flowTop: 0, steer: 0, yawV: 0, slip: 0, hits: 0 }); for (const a of sr.ais) a.prog = -300; if (weed) sr.putWeed(c.x + t.x * 8, c.z + t.z * 8); const b = sr.desertState().bursts; window.__tick(10, 50); const P = sr.player; return { x: P.x, z: P.z, h: P.h, v: Math.hypot(P.vx, P.vz), hits: P.hits, damage: P.damage, burst: sr.desertState().bursts - b }; }, weed);
  const a = await drive(false), b = await drive(true); assert.equal(b.burst >= 1, true, JSON.stringify(b)); for (const k of ['x', 'z', 'h', 'v']) assert.ok(Math.abs(a[k] - b[k]) < 0.05, k + JSON.stringify([a, b])); assert.equal(b.hits, a.hits); assert.equal(b.damage, a.damage);
  const s = await g.ev(sr => { const seen = new Set(); let bad = 0; for (let k = 0; k < 60; k++) { window.__tick(4, 50); for (const w of sr.desertState().weeds) { if (![w.x, w.y, w.z].every(Number.isFinite) || w.y > 12) bad++; for (let i = 0; i < 700; i += 3) if (Math.hypot(sr.track.pts[i].x - w.x, sr.track.pts[i].z - w.z) < 9) seen.add(k); } } return { bad, onRoad: seen.size }; }); assert.equal(s.bad, 0); assert.ok(s.onRoad > 3, JSON.stringify(s));
  await g.ev(sr => sr.setWeather('rain')); await race(10); const r = await g.ev(sr => sr.desertState()); assert.ok(!r.sand && !r.shown, JSON.stringify(r)); await g.ev(sr => sr.setWeather('clear')); await race(0); assert.equal(await g.ev(sr => sr.desertState()), null); noErrors(g, assert);
});
it('every car pulls sand behind it in the desert, not on other tracks', async () => {
  const n = async k => { await race(k); await g.sim(2); return g.ev(sr => { const T = sr.track, c = T.pts[60], t = T.tans[60]; Object.assign(sr.player, { x: c.x, z: c.z, h: Math.atan2(-t.z, t.x), vx: t.x * 50, vz: t.z * 50, idx: 60 }); window.__tick(6, 50); return sr.trail.life.filter(v => v > 0).length; }); }; assert.ok(await n(10) > 15); assert.equal(await n(0), 0);
});
