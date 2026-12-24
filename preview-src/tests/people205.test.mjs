// Preview 205: people by the fence have shadows on the ground, pointing away from the sun; a soft patch in rain and at night.
import { it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame, noErrors } from './helpers.mjs';
let env, g; before(async () => { env = await startEnv(); g = await openGame(env); }); after(() => env.close());
const look = () => g.ev(sr => { let people = 0, sh = 0, meshes = 0, low = 0, u = null; sr.scene.traverse(o => { if (o.name === 'people' && o.geometry.index.count > 500) people += o.userData.everybody.length / 16; if (o.name === 'peopleshadow') { const all = o.userData.everybody, n = all.length / 16; sh += n; meshes++; u = o.material.uniforms.uSun.value.toArray(); for (let i = 0; i < n; i++) low = Math.max(low, Math.abs(all[i * 16 + 13])); } }); return { people, sh, meshes, low, u, sun: sr.track.sunOffset.toArray(), wet: sr.track.weather === 'rain' || !!sr.track.theme.night }; });
it('everybody standing by the fence has a shadow on the ground, away from the sun', async () => {
  await g.sim(0.3); const r = await look();
  assert.ok(r.people > 50 && r.sh > r.people * 0.9 && r.sh <= r.people, JSON.stringify(r)); assert.ok(r.low < 0.5 && r.meshes === 1, JSON.stringify(r));
  assert.ok(!r.wet && r.u[2] === 0, JSON.stringify(r)); assert.ok(r.u[0] * r.sun[0] + r.u[1] * r.sun[2] < 0, 'points to the sun ' + JSON.stringify(r)); assert.ok(Math.abs(r.u[0] * r.sun[2] - r.u[1] * r.sun[0]) < 0.01 * Math.hypot(r.sun[0], r.sun[2]), JSON.stringify(r));
});
it('no errors', () => noErrors(g, assert));
