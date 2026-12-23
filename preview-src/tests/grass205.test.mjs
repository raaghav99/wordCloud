// Preview 205: the grass is made of thin blades: never on the road, the kerbs, inside the walls or on gravel; along the walls it is long; phones get far less of it; changing tracks leaves nothing behind.
import { it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame, noErrors } from './helpers.mjs';
let env, g; const ready = async p => { for (let i = 0; i < 200 && await p.ev(sr => sr.state.mode) !== 'racing'; i++) await p.sim(0.25); };
before(async () => { env = await startEnv(); g = await openGame(env, { query: 'detail=high' }); await ready(g); });
after(() => env.close());
const start = async (w, k, p = g) => { await p.ev((sr, [w, k]) => { sr.setWeather(w); sr.resetRace(k); }, [w, k]); await ready(p); await p.sim(0.4); };
const look = (p = g) => p.ev(sr => { const T = sr.track, N = T.pts.length, r = { n: 0, tall: 0, tris: 0, on: 0, off: 0, road: 0, wall: 0, gravel: 0, bad: 0, high: 0, foot: 0, keys: new Set(), geos: new Set() };
  const trap = T.pts.map((_, i) => { const a = T.tans[(i - 8 + N) % N], b = T.tans[(i + 8) % N], t = a.x * b.z - a.z * b.x; return Math.abs(t) < 0.12 ? 0 : t > 0 ? -1 : 1; });
  sr.scene.traverse(o => { if (!o.isInstancedMesh || !o.name.startsWith('gr_')) return; r.keys.add(o.material.customProgramCacheKey()); r.geos.add(o.geometry.uuid); r[o.visible ? 'on' : 'off']++; r.tris += o.geometry.index.count / 3 * o.count; const e = o.instanceMatrix.array;
    for (let k = 0; k < o.count; k++) { const x = e[k * 16 + 12], z = e[k * 16 + 14], s = Math.hypot(e[k * 16 + 4], e[k * 16 + 5], e[k * 16 + 6]); r.n++; if (o.name === 'gr_tall') r.tall++; if (!Number.isFinite(x + z + s) || s <= 0) r.bad++; r.high = Math.max(r.high, s); let d = 1e9, at = 0; for (let i = 0; i < N; i++) { const a = T.pts[i], b = T.pts[(i + 1) % N], ux = b.x - a.x, uz = b.z - a.z, f = Math.max(0, Math.min(1, ((x - a.x) * ux + (z - a.z) * uz) / (ux * ux + uz * uz))), q = Math.hypot(x - a.x - ux * f, z - a.z - uz * f); if (q < d) { d = q; at = i; } }
      if (d < 11.3) r.road++; if (d > 16.1 && d < 16.6) r.wall++; if (d > 15 && d < 16.05) r.foot++; const side = Math.sign((x - T.pts[at].x) * T.nors[at].x + (z - T.pts[at].z) * T.nors[at].z); if (d < 15 && trap[at] === side && trap[(at + 1) % N] === side) r.gravel++; } });
  return { ...r, keys: [...r.keys], geos: r.geos.size }; });
it('blades grow only where grass can grow, on every kind of track', async () => {
  for (const [w, k] of [['clear', 0], ['clear', 3], ['rain', 8], ['clear', 6]]) { await start(w, k); const r = await look(), s = w + k + JSON.stringify(r);
    assert.equal(r.bad, 0, s); assert.equal(r.road, 0, s); assert.ok(r.wall <= r.n * 0.002, s); assert.ok(r.gravel <= r.n * 0.002, s); assert.ok(r.n > (k === 6 ? 1500 : 6000), s); assert.ok(r.foot > r.n * 0.1, s); assert.ok(r.high < 1.5, s); assert.ok(r.on > 0 && r.off > r.on, s); assert.deepEqual(r.keys, ['tree-sway9-blades'], s); assert.equal(r.geos, 2, s); }
  noErrors(g, assert);
});
it('coming back to a track gives the same grass, nothing is left behind', async () => { await start('clear', 0); const a = await look(); await start('clear', 5); await start('clear', 0); const b = await look(); assert.deepEqual([b.n, b.tris, b.on + b.off], [a.n, a.tris, a.on + a.off]); noErrors(g, assert); });
it('low graphics: far less grass', async () => { const a = await look(), p = await openGame(env, { query: 'detail=low' }); await ready(p); await start('clear', 0, p); const r = await look(p); assert.ok(r.n > 300 && r.tris < a.tris / 5, JSON.stringify([r.n, r.tris, a.tris])); assert.equal(r.road, 0); noErrors(p, assert); await p.close(); });
