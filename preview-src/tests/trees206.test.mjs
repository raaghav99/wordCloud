// Preview 206: every tree has a shadow on the ground, also far from the car (the sun's shadow map ends at 70 m); the sign on the footbridge can be read by the drivers.
import { it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame, noErrors } from './helpers.mjs';
let env, g; before(async () => { env = await startEnv(); g = await openGame(env, { query: 'detail=ultra' }); }); after(() => env.close());
const look = () => g.ev(sr => { const r = { meshes: 0, sh: 0, spots: new Set(), missing: 0, flat: 0, bad: 0 }, trees = new Set(); let m = null;
  sr.scene.traverse(o => { if (o.name === 'treeshadows') { r.meshes++; m = o; } if (/^t[lh]_/.test(o.name)) for (let i = 0; i < o.count; i++) trees.add(o.instanceMatrix.array[i * 16 + 12].toFixed(1) + ',' + o.instanceMatrix.array[i * 16 + 14].toFixed(1)); });
  if (m) { const a = m.geometry.attributes.aT.array; r.sh = m.geometry.instanceCount; for (let i = 0; i < r.sh; i++) { r.spots.add(a[i * 4].toFixed(1) + ',' + a[i * 4 + 1].toFixed(1)); if (!(a[i * 4 + 2] > 0.5)) r.flat++; } for (const t of trees) if (!r.spots.has(t)) r.missing++; r.u = m.material.uniforms.uSun.value.toArray(); r.follows = m.material.uniforms.uAt.value === sr.sun.target.position; r.lit = !!sr.renderer.properties.get(m.material).currentProgram; }
  return { ...r, spots: r.spots.size, trees: trees.size, sun: sr.track.sunOffset.toArray(), textures: sr.renderer.info.memory.textures, geo: sr.renderer.info.memory.geometries }; });
const start = async (w, k) => { await g.ev((sr, [w, k]) => { sr.setWeather(w); sr.resetRace(k); }, [w, k]); for (let i = 0; i < 200 && await g.ev(sr => sr.state.mode) !== 'racing'; i++) await g.sim(0.25); for (let i = 0; i < 40 && !(await look()).meshes; i++) await g.sim(0.25); await g.sim(0.3); return look(); };
it('every tree has a shadow that points away from the sun', async () => {
  for (const [w, k] of [['clear', 0], ['clear', 6], ['sunset', 0], ['rain', 0]]) { const r = await start(w, k), s = w + k + JSON.stringify(r);
    assert.equal(r.meshes, 1, s); assert.ok(r.trees > 100 && r.missing === 0 && r.flat === 0, s); assert.ok(r.follows && r.lit, s); assert.equal(r.u[2], w === 'rain' ? 1 : 0, s);
    assert.ok(r.u[0] * r.sun[0] + r.u[1] * r.sun[2] < 0 && Math.abs(r.u[0] * r.sun[2] - r.u[1] * r.sun[0]) < 0.01 * Math.hypot(r.sun[0], r.sun[2]), 'direction ' + s); }
});
it('the footbridge sign faces the drivers', async () => {
  await start('clear', 0); const f = await g.ev(sr => { const out = []; sr.scene.updateMatrixWorld(true); sr.scene.traverse(o => { if (o.name !== 'bridgesign') return; const e = o.matrixWorld.elements, T = sr.track; let b = 0, d = 1e9; T.pts.forEach((p, i) => { const q = (p.x - e[12]) ** 2 + (p.z - e[14]) ** 2; if (q < d) { d = q; b = i; } }); out.push(e[8] * T.tans[b].x + e[10] * T.tans[b].z); }); return out; });
  assert.equal(f.length, 2); assert.ok(Math.min(...f) < -0.95 && Math.max(...f) > 0.95, JSON.stringify(f));
});
it('changing tracks leaves nothing behind', async () => {
  // a rival can be a car nobody has seen yet: its shapes stay loaded on purpose. So only rounds in which no new car model appeared are compared.
  const seen = new Set(), log = []; let last = null, quiet = 0;
  for (let i = 0; i < 9 && quiet < 2; i++) { const n0 = seen.size; for (const [w, k] of [['clear', 6], ['rain', 0], ['clear', 0]]) { await start(w, k); for (const c of await g.ev(sr => [sr.player, ...sr.ais].map(c => { let u = ''; c.mesh.traverse(o => { if (!u && o.geometry) u = o.geometry.uuid; }); return u; }))) seen.add(c); }
    const geo = (await look()).geo; log.push([geo, seen.size]); if (last != null && seen.size === n0) { quiet++; assert.ok(geo <= last + 1, JSON.stringify(log)); } last = geo; }
  console.log('[shapes, car models seen]', JSON.stringify(log)); noErrors(g, assert);
});
