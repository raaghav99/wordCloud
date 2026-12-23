// Preview 205: the painted hills keep their distance on every track (Sarthe drove up to 25 m from them) and carry trees, also in rain; phones keep the plain picture.
import { it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame, noErrors } from './helpers.mjs';
let env, g; before(async () => { env = await startEnv(); g = await openGame(env, { query: 'detail=high' }); }); after(() => env.close());
const start = async (w, k) => { await g.ev((sr, [w, k]) => { sr.setWeather(w); sr.resetRace(k); }, [w, k]); for (let i = 0; i < 200 && await g.ev(sr => sr.state.mode) !== 'racing'; i++) await g.sim(0.25); await g.sim(0.2); };
const look = i => g.ev((sr, i) => { const T = sr.track, c = T.pts[i], out = []; sr.scene.traverse(o => { if (o.isMesh && o.renderOrder >= -8 && o.renderOrder <= -6 && o.geometry.type === 'CylinderGeometry') out.push({ order: o.renderOrder, gap: o.geometry.parameters.radiusTop - Math.hypot(sr.camera.position.x - o.position.x, sr.camera.position.z - o.position.z), key: o.material.customProgramCacheKey(), lit: !!sr.renderer.properties.get(o.material).currentProgram }); }); return out; }, i);
it('hills stay at least 500 m away everywhere on the lap, with trees on High', async () => {
  for (const [w, k, n] of [['clear', 0, 3], ['clear', 5, 1], ['clear', 3, 3], ['clear', 8, 2], ['rain', 0, 3]]) { await start(w, k);
    const far = await g.ev(sr => { let b = 0, d = 0; sr.track.pts.forEach((p, i) => { const q = Math.hypot(p.x, p.z); if (q > d) { d = q; b = i; } }); return b; });
    await g.ev((sr, i) => { const c = sr.track.pts[i], t = sr.track.tans[i]; Object.assign(sr.player, { x: c.x, z: c.z, h: Math.atan2(-t.z, t.x), vx: t.x * 20, vz: t.z * 20, idx: i }); }, far); await g.sim(1.5);
    const r = await look(far), s = w + k + JSON.stringify(r); assert.equal(r.length, n, s); assert.ok(r.every(o => o.gap > 500 && o.lit), s); assert.ok(r.filter(o => o.order > -8).every(o => /hill/.test(o.key)), s); if (w === 'rain') assert.ok(r.every(o => /overcast/.test(o.key)), s); }
  noErrors(g, assert);
});
it('low graphics: same distance, plain picture', async () => { const p = await openGame(env, { query: 'detail=low' }); const keys = await p.ev(sr => { const k = []; sr.scene.traverse(o => { if (o.renderOrder === -6 && o.geometry?.type === 'CylinderGeometry') k.push(o.material.customProgramCacheKey()); }); return k; }); assert.equal(keys.length, 1); assert.ok(!/hill/.test(keys[0]), keys[0]); noErrors(p, assert); await p.close(); });
