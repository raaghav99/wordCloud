// Preview 206: the Ultra graphics level (photo sky, real hills, photo ground, grass) and the storm in the rain.
import { it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame, noErrors } from './helpers.mjs';
let env, g; before(async () => { env = await startEnv(); g = await openGame(env, { query: 'detail=ultra' }); }); after(() => env.close());
const start = async (w, k = 0) => { await g.ev((sr, [w, k]) => { sr.setWeather(w); sr.resetRace(k); }, [w, k]); for (let i = 0; i < 200 && await g.ev(sr => sr.state.mode) !== 'racing'; i++) await g.sim(0.25); await g.sim(0.1); };
const parts = () => g.ev(sr => { const has = n => !!sr.scene.getObjectByName(n); let rings = 0, rain = 0; sr.scene.traverse(o => { if (o.renderOrder <= -6 && o.renderOrder >= -9) rings++; if (o.isLineSegments && o.userData.off) rain++; }); return { sky: has('photosky'), hills: has('hills'), blades: has('blades'), rings, rain }; });
it('Ultra: photo sky, hills and grass stand in for the painted ones, in every weather', async () => {
  assert.equal(await g.ev(sr => sr.level), 3);
  for (const w of ['clear', 'sunset', 'rain']) { await start(w); const r = await parts(); assert.deepEqual([r.sky, r.hills, r.blades, r.rings], [true, true, true, 0], w + JSON.stringify(r)); }
});
it('changing tracks and weather at Ultra leaves nothing behind', async () => {
  // a rival can be a car that was not on the track before: its own pictures are counted apart (they stay loaded on purpose)
  const seen = []; const round = async () => { for (const [w, k] of [['clear', 0], ['rain', 3], ['sunset', 0]]) await start(w, k); await g.sim(1); const r = await g.ev(sr => { const t = new Set(), of = r => r && r.traverse(o => { for (const m of [o.material].flat()) for (const k in m || {}) if (m[k] && m[k].isTexture && sr.renderer.properties.get(m[k]).__webglInit) t.add(m[k].source.uuid + m[k].uuid); }); sr.models.forEach(of); [sr.player, ...sr.ais].forEach(c => of(c.mesh)); return [sr.renderer.info.memory.textures, t.size]; }); seen.push(r); return r[0] - r[1]; }; await round(); await round(); const a = await round(); await round(); const b = await round(); assert.ok(b <= a + 3, `${a} -> ${b} ${JSON.stringify(seen)}`); noErrors(g, assert); console.log('[all, of cars]', JSON.stringify(seen));
});
