// Preview 205: the forest floor. Needles and moss only where trees stand, ferns and bushes behind the wall, nothing of it on touch screens or on tracks without a forest, and it is freed with the track.
import { it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame, noErrors } from './helpers.mjs';
let env, g; before(async () => { env = await startEnv(); g = await openGame(env, { query: 'detail=high' }); }); after(() => env.close());
// (the game's own first start can still be on its way and put its track back: repeat until ours is the one that races)
const race = async (k, p = g) => {
  for (let t = 0; t < 4; t++) { await p.ev((sr, k) => sr.resetRace(k), k); for (let i = 0; i < 200 && await p.ev(sr => sr.state.mode) !== 'racing'; i++) await p.sim(0.25); if (await p.ev(sr => sr.track.idx) === k) break; }
  await p.page.waitForFunction(k => __sr.track.idx === k && Object.keys(__sr.forestSpots()).length > 0, k, { polling: 100, timeout: 30000 }); await p.sim(0.3); };
const look = (p = g) => p.ev(sr => { const T = sr.track, out = { ferns: 0, min: 1e9, floor: false }; let gr = null, f = null; sr.scene.traverse(o => { if (o.name === 'ground') gr = o; if (o.name === 'ferns') f = o; });
  const near = (x, z) => { let d = 1e9; for (const q of T.pts) d = Math.min(d, (q.x - x) ** 2 + (q.z - z) ** 2); return Math.sqrt(d); };
  if (f) { const e = f.userData.everybody; out.ferns = e.length / 16; for (let i = 0; i < e.length; i += 16) out.min = Math.min(out.min, near(e[i + 12], e[i + 14])); }
  const spots = sr.forestSpots(); out.bushes = (spots.tl_u || []).length; out.bushMin = Math.min(1e9, ...(spots.tl_u || []).map(([x, z]) => near(x, z)));
  const F = gr.userData.floor || gr.material.userData.floor; if (F && F.tex.value) { out.floor = true; const { data, width: n } = F.tex.value.image, a = F.at.value, at = (x, z) => { const i = Math.floor((x - a.x) * a.z * n), j = Math.floor((z - a.y) * a.w * n); return i < 0 || j < 0 || i >= n || j >= n ? 0 : data[j * n + i]; };
    const trees = Object.entries(spots).filter(([k]) => /_[de]$/.test(k)).flatMap(([, l]) => l); out.under = trees.filter(([x, z]) => at(x, z) > 60).length / trees.length; out.road = Math.max(...T.pts.map(q => at(q.x, q.z))); out.edge = Math.max(...Array.from({ length: n }, (_, i) => Math.max(data[i], data[i * n], data[(n - 1) * n + i], data[i * n + n - 1]))); }
  return out; });
it('needles under the firs, not on the road; ferns and bushes stay behind the wall', async () => {
  for (const k of [8, 3, 5]) { await race(k); const r = await look(), s = k + JSON.stringify(r); assert.ok(r.floor && r.ferns > 200 && r.bushes > 50, s); assert.ok(r.min > 15 && r.bushMin > 15, s); assert.equal(r.road, 0, s); assert.equal(r.edge, 0, s); if (k !== 5) assert.ok(r.under > 0.95, s); }
  noErrors(g, assert);
});
it('no forest floor on tracks without a forest, nothing left behind', async () => {
  // every forest picture is followed by identity and the total may not grow at all: the pictures of rivals come by luck, so every car and the driver are loaded first
  await g.ev(async sr => { window.__wood = []; for (let i = 0; i < sr.CARS.length; i++) await sr.getCar(i); const u = performance.getEntriesByType('resource').map(r => r.name).find(n => /scenery\.js/.test(n)), seat = sr.scene.clone(false); (await import(u)).seatDriver(seat); for (let k = 0; k < 100 && !seat.getObjectByProperty('isMesh', true); k++) await new Promise(r => setTimeout(r, 50));
    for (const root of [seat, ...sr.models]) root && root.traverse(o => { for (const m of [].concat(o.material || [])) for (const v of Object.values(m)) if (v && v.isTexture) sr.renderer.initTexture(v); }); }); const mem = [];
  for (let i = 0; i < 4; i++) { await race(8); await g.ev(sr => { sr.scene.traverse(o => { if (o.name !== 'ground') return; const t = o.material.woodPicture, e = { up: sr.renderer.properties.has(t), freed: false }; t.addEventListener('dispose', () => { e.freed = true; }); window.__wood.push(e); }); });
    await race(0); const r = await look(); assert.ok(!r.floor && !r.ferns && !r.bushes, JSON.stringify(r)); mem.push(await g.ev(sr => sr.renderer.info.memory.textures)); }
  const w = await g.ev(() => window.__wood); console.log('textures', JSON.stringify(mem), JSON.stringify(w)); assert.equal(w.length, 4); assert.ok(w.every(e => e.up && e.freed), JSON.stringify(w)); assert.equal(mem[3], mem[1], JSON.stringify(mem));
});
it('touch screens: none of it, also on high graphics', async () => {
  const p = await openGame(env, { mobile: true }); for (const top of [1, 2]) { await p.ev((sr, top) => { sr.settings.detail = 'auto'; Object.assign(sr.LV, { at: top, top }); }, top); await race(8, p); const r = await look(p); assert.equal(await p.ev(sr => sr.level), top); assert.ok(!r.floor && !r.ferns && !r.bushes, JSON.stringify(r)); } noErrors(p, assert);
});
