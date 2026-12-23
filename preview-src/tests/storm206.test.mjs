// Preview 206: the storm in the rain (lightning, thunder, rain at night).
import { it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame, noErrors } from './helpers.mjs';
let env, g; before(async () => { env = await startEnv(); g = await openGame(env, { query: 'detail=ultra' }); }); after(() => env.close());
const start = async (w, k = 0) => { await g.ev((sr, [w, k]) => { sr.setWeather(w); sr.resetRace(k); }, [w, k]); for (let i = 0; i < 200 && await g.ev(sr => sr.state.mode) !== 'racing'; i++) await g.sim(0.25); await g.sim(0.1); };
const parts = () => g.ev(sr => { const has = n => !!sr.scene.getObjectByName(n); let rings = 0, rain = 0; sr.scene.traverse(o => { if (o.renderOrder <= -6 && o.renderOrder >= -9) rings++; if (o.isLineSegments && o.userData.off) rain++; }); return { sky: has('photosky'), hills: has('hills'), blades: has('blades'), rings, rain }; });
it('storm: lightning lights up sky and ground and then everything is as before; no flash with Calm camera', async () => {
  await start('rain'); const at = calm => g.ev((sr, calm) => { const H = () => +sr.scene.children.find(o => o.isHemisphereLight).intensity.toFixed(4), F = () => sr.scene.fog.color.getHexString(), noop = () => {}; sr.stormStep(5, sr.camera, calm, noop); sr.stormStep(0.7, sr.camera, true, noop); sr.stormStep(0.2, sr.camera, true, noop); const a = [H(), F()]; sr.strike(sr.camera); let boom = 0; sr.stormStep(0.02, sr.camera, calm, () => boom++); const b = [H(), F()], bolt = !!sr.scene.getObjectByName('bolt'); for (let i = 0; i < 40; i++) sr.stormStep(0.1, sr.camera, calm, () => boom++); return { a, b, c: [H(), F()], bolt, boom, left: !!sr.scene.getObjectByName('bolt') }; }, calm);
  let r = await at(false); assert.ok(r.b[0] > r.a[0] + 0.5 && r.bolt, JSON.stringify(r)); assert.deepEqual(r.c, r.a); assert.equal(r.left, false); assert.equal(r.boom, 1, 'one thunder, later than the flash');
  r = await at(true); assert.deepEqual(r.b, r.a, 'calm: no flash'); assert.equal(r.boom, 1);
  await start('clear'); const q = await g.ev(sr => { sr.strike(sr.camera); return !!sr.scene.getObjectByName('bolt'); }); assert.equal(q, false, 'no lightning on a dry day');
});
it('Gulf Night: rain takes the stars away and wets the road', async () => {
  const stars = () => g.ev(sr => { let n = 0; sr.scene.traverse(o => { if (o.isPoints && o.geometry.attributes.position.count > 100 && o.parent !== sr.scene) n++; }); return n; });
  await start('clear', 9); const dry = await stars(); await start('rain', 9); assert.ok(await stars() < dry, 'stars'); assert.equal((await parts()).rain, 1); assert.equal(await g.ev(sr => sr.track.weather), 'rain');
});
