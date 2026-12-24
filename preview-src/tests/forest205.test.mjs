// Preview 205: the forest and the people are one drawing per kind, filled with what the camera sees: nothing in view may be missing or drawn twice, nothing stands on the road, and phones keep the small forest.
import { it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame, noErrors } from './helpers.mjs';
let env, g; before(async () => { env = await startEnv(); g = await openGame(env, { query: 'detail=high' }); }); after(() => env.close());
// the game's own first start can still be on its way and put its track back: repeat until ours is the one that races; its trees arrive a moment later
const race = async (k, p = g) => {
  for (let t = 0; t < 4; t++) { await p.ev((sr, k) => sr.resetRace(k), k); for (let i = 0; i < 200 && await p.ev(sr => sr.state.mode) !== 'racing'; i++) await p.sim(0.25); if (await p.ev(sr => sr.track.idx) === k) break; }
  await p.page.waitForFunction(k => __sr.track.idx === k && Object.keys(__sr.forestSpots()).length > 0, k, { polling: 100, timeout: 30000 }); await p.sim(0.3); };
it('whichever way the camera looks, every tree and everybody in view is drawn, once', async () => {
  for (const k of [3, 7, 8]) { await race(k);
    const r = await g.ev(sr => { const cam = sr.camera, T = sr.track, out = { trees: 0, people: 0, missing: 0, twice: 0, looks: 0 }, V = cam.position.clone(), at = cam.position.clone(), qa = cam.quaternion.clone(), id = (x, z) => x.toFixed(1) + ',' + z.toFixed(1), F = Math.fround;
      for (const i of [40, 390]) for (let d = 0; d < 8; d++) { const c = T.pts[i], a = d / 8 * 6.283; cam.position.set(c.x, 3, c.z); cam.lookAt(c.x + Math.cos(a) * 50, 6, c.z + Math.sin(a) * 50); sr.forestView(cam); out.looks++; const have = {}, folk = [];
        sr.scene.traverse(o => { if (/^t[lh]_/.test(o.name)) { const e = o.instanceMatrix.array, n = have[o.name[3]] ||= new Map(), parts = o.material.uuid; if (o.visible) for (let q = 0; q < o.count; q++) { const w = id(e[q * 16 + 12], e[q * 16 + 14]), s = n.get(w) || []; if (s.includes(parts)) out.twice++; s.push(parts); n.set(w, s); } } if (o.name === 'people') folk.push(o); });
        const inView = (x, y, z) => { V.set(x, y, z).project(cam); return V.z < 1 && Math.abs(V.x) < 1 && Math.abs(V.y) < 1; };
        for (const [name, list] of Object.entries(sr.forestSpots())) for (const [x, z] of list) if (inView(x, 1, z)) { out.trees++; if (!have[name[3]]?.has(id(F(x), F(z)))) out.missing++; }
        for (const o of folk) { const all = o.userData.everybody, e = o.instanceMatrix.array, n = new Set(); if (o.visible) for (let q = 0; q < o.count; q++) n.add(e[q * 16 + 12] + ',' + e[q * 16 + 14]); for (let q = 0; q < all.length; q += 16) if (inView(all[q + 12], all[q + 13] + 1, all[q + 14])) { out.people++; if (!n.has(all[q + 12] + ',' + all[q + 14])) out.missing++; } } }
      cam.position.copy(at); cam.quaternion.copy(qa); sr.forestView(cam); return out; });
    const s = k + JSON.stringify(r); assert.ok(r.trees > 200 && r.people > 50, s); assert.equal(r.missing, 0, s); assert.equal(r.twice, 0, s); } noErrors(g, assert);
});
it('no tree of the whole forest stands on the road or in the wall; the forest tracks are dense; few drawings', async () => {
  for (const k of [0, 3, 4, 5, 6, 7, 8, 9]) { await race(k);
    const r = await g.ev(sr => { const T = sr.track; let n = 0, min = 1e9; for (const l of Object.values(sr.forestSpots())) for (const [x, z] of l) { n++; for (const p of T.pts) min = Math.min(min, (p.x - x) ** 2 + (p.z - z) ** 2); } let calls = 0; sr.scene.traverse(o => { if (/^t[lh]_/.test(o.name) || o.name === 'people') calls++; }); return { n, min: Math.sqrt(min), calls }; });
    const s = k + JSON.stringify(r); assert.ok(r.min > 17, s); assert.ok(r.calls <= 26, s);   // six kinds (bushes too), near and far, wood and leaves, and two kinds of people
    if (k === 8) assert.ok(r.n > 3000, s); if (k === 3) assert.ok(r.n > 1500, s); }
});
it('phones never get the deep forest, on low and on high graphics', async () => {
  const p = await openGame(env, { mobile: true }), count = async () => { await race(8, p); return p.ev(sr => [sr.level, Object.values(sr.forestSpots()).reduce((a, l) => a + l.length, 0)]); };
  for (const top of [1, 2]) { await p.ev((sr, top) => { sr.settings.detail = 'auto'; Object.assign(sr.LV, { at: top, top }); }, top); const [level, n] = await count(); assert.equal(level, top); assert.equal(n, top === 2 ? 2280 : 630, 'level ' + level + ' trees ' + n); } noErrors(p, assert);   // 760 or 210 trees, times 3 at the Ardennes, as before the deep forest
});
