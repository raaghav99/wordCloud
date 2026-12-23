// Preview 206: every track at Ultra, dry and wet.
import { it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame, noErrors } from './helpers.mjs';
let env, g; before(async () => { env = await startEnv(); g = await openGame(env, { query: 'detail=ultra' }); }); after(() => env.close());
const start = async (w, k = 0) => { await g.ev((sr, [w, k]) => { sr.setWeather(w); sr.resetRace(k); }, [w, k]); for (let i = 0; i < 200 && await g.ev(sr => sr.state.mode) !== 'racing'; i++) await g.sim(0.25); await g.sim(0.1); };
const parts = () => g.ev(sr => { const has = n => !!sr.scene.getObjectByName(n); let rings = 0, rain = 0; sr.scene.traverse(o => { if (o.renderOrder <= -6 && o.renderOrder >= -9) rings++; if (o.isLineSegments && o.userData.off) rain++; }); return { sky: has('photosky'), hills: has('hills'), blades: has('blades'), rings, rain }; });
it('every track builds and draws at Ultra, in dry and wet, without an error', async () => {
  const n = await g.ev(sr => sr.THEMES ? sr.THEMES.length : 10); for (let k = 0; k < n; k++) for (const w of ['clear', 'rain']) { await start(w, k); assert.equal(await g.ev(sr => sr.state.mode), 'racing', k + w); } noErrors(g, assert);
});
