// Preview 205: the low town and the belt of trees around the towers of Delhi, and the old quarter under the towers of Gulf Night: far from the road, standing on the ground, nothing left behind.
import { it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame, noErrors } from './helpers.mjs';
let env, g; const ready = async p => { for (let i = 0; i < 200 && await p.ev(sr => sr.state.mode) !== 'racing'; i++) await p.sim(0.25); };
before(async () => { env = await startEnv(); g = await openGame(env, { query: 'detail=high' }); await ready(g); });
after(() => env.close());
const start = async (w, k, p = g) => { await p.ev((sr, [w, k]) => { sr.setWeather(w); sr.resetRace(k); }, [w, k]); await ready(p); await p.sim(0.2); };
const look = (p = g) => p.ev(sr => { const T = sr.track, r = { n: {}, bad: 0, lit: true, low: 1e9, high: 0, near: 1e9, blocks: 0 }; for (const k of ['lowtown', 'tanks', 'streetlamps']) r.n[k] = 0;
  sr.scene.traverse(o => { if (!(o.name in r.n)) return; r.n[o.name]++; r.lit = r.lit && !!sr.renderer.properties.get(o.material).currentProgram; if (!o.isInstancedMesh) return; const a = o.instanceMatrix.array;
    for (let k = 0; k < o.count; k++) { const e = a.subarray(k * 16, k * 16 + 16), w = Math.hypot(e[0], e[1], e[2]), h = Math.hypot(e[4], e[5], e[6]), d = Math.hypot(e[8], e[9], e[10]); if (![...e].every(Number.isFinite) || h <= 0) r.bad++; if (o.name === 'lowtown') { r.blocks++; r.low = Math.min(r.low, e[13]); r.high = Math.max(r.high, e[13] + h); } for (const q of T.pts) r.near = Math.min(r.near, Math.hypot(q.x - e[12], q.z - e[14]) - Math.hypot(w, d) / 2); } }); return r; });
it('the low town stands far from the road, in every weather', async () => {
  for (const [w, k] of [['clear', 7], ['rain', 7], ['sunset', 7], ['clear', 9], ['rain', 9]]) { await start(w, k); const r = await look(), s = w + k + JSON.stringify(r); assert.equal(r.n.lowtown, 1, s); assert.equal(r.n.tanks, k === 7 ? 1 : 0, s); assert.equal(r.n.streetlamps, k === 9 ? 1 : 0, s); assert.equal(r.bad, 0, s); assert.ok(r.lit, s); assert.equal(r.low, 0, s); assert.ok(r.high > 14 && r.high < 45, s); assert.ok(r.near > 55, s); assert.ok(r.blocks > (k === 7 ? 700 : 150), s); }
  noErrors(g, assert);
});
it('other tracks have none; coming back builds the same town; low graphics has a smaller one', async () => {
  await start('clear', 7); const a = await look(); await start('clear', 0); const z = await look(); assert.deepEqual(z.n, { lowtown: 0, tanks: 0, streetlamps: 0 }); await start('clear', 7); assert.deepEqual(await look(), a); noErrors(g, assert);
  const p = await openGame(env, { query: 'detail=low' }); await ready(p); await start('clear', 7, p); const q = await look(p); assert.equal(q.n.lowtown, 1); assert.ok(q.blocks > 100 && q.blocks <= a.blocks, q.blocks + ' ' + a.blocks); noErrors(p, assert); await p.close();
});
