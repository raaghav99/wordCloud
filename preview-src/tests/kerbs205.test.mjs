// Preview 205: the kerbs are a low rounded profile on the edge of the road (tyre marks and car shadows, at 0.075, stay above it), the mountains have rock detail, and driving over a kerb is unchanged.
import { it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame, noErrors } from './helpers.mjs';
let env, g; before(async () => { env = await startEnv(); g = await openGame(env, { query: 'detail=high' }); }); after(() => env.close());
const start = async (w, k) => { await g.ev((sr, [w, k]) => { sr.setWeather(w); sr.resetRace(k); }, [w, k]); for (let i = 0; i < 200 && await g.ev(sr => sr.state.mode) !== 'racing'; i++) await g.sim(0.25); await g.sim(0.2); };
it('kerbs: right place, below the tyre marks, facing up, on every kind of track and in rain', async () => {
  for (const [w, k] of [['clear', 0], ['clear', 5], ['clear', 9], ['rain', 3]]) { await start(w, k);
    const r = await g.ev(sr => { let m = null, n = 0; sr.scene.traverse(o => { if (o.name === 'kerbs') { m = o; n++; } }); const T = sr.track, p = m.geometry.attributes.position, N = T.pts.length, q = m.geometry.attributes.normal; let hi = -9, lo = 9, bad = 0, up = 1, nan = 0;
      for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), ring = Math.floor(i / 5) % (N + 1) % N, c = T.pts[ring], o = T.nors[ring], d = Math.abs((x - c.x) * o.x + (z - c.z) * o.z); if (!Number.isFinite(x + y + z)) nan++; hi = Math.max(hi, y); lo = Math.min(lo, d); if (i % 5 === 2) { up = Math.min(up, q.getY(i)); } if (d > 20) bad++; }
      return { n, hi, lo, bad, up, nan, lit: !!sr.renderer.properties.get(m.material).currentProgram }; });
    const s = w + k + JSON.stringify(r); assert.equal(r.n, 1, s); assert.equal(r.nan, 0, s); assert.ok(r.hi < 0.07, s); assert.ok(r.up > 0.9, s); assert.equal(r.bad, 0, s); assert.ok(r.lit, s); }
  noErrors(g, assert);
});
it('mountains carry rock detail, also under rain', async () => {
  for (const w of ['clear', 'rain']) { await start(w, 0); const keys = await g.ev(sr => { const k = []; sr.scene.traverse(o => { if (o.name === 'hills' && o.renderOrder === -8) k.push(o.material.customProgramCacheKey()); }); return k; }); assert.equal(keys.length, 1); assert.match(keys[0], w === 'rain' ? /overcast.*rock/ : /^rock$/); }
  noErrors(g, assert);
});
