// Preview 205: the rubber on the road follows a racing line (inside at the apex, wide before it, dark where they brake), and the ground is drawn after everything solid.
import { it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame, noErrors } from './helpers.mjs';
let env, g; const TRACKS = [0, 3, 4, 5, 6, 7, 8, 9, 10];
before(async () => { env = await startEnv(); g = await openGame(env, { query: 'detail=high' }); }); after(() => env.close());
const race = async (k, w = 'clear') => { await g.ev((sr, [k, w]) => { sr.setWeather(w); sr.resetRace(k); }, [k, w]); for (let i = 0; i < 200 && await g.ev(sr => sr.state.mode) !== 'racing'; i++) await g.sim(0.25); await g.sim(0.2); };
it('the racing line stays on the road, has no jump, is inside at the hardest corner, and corners are darker than straights', async () => {
  for (const k of TRACKS) { await race(k);
    const r = await g.ev(sr => { const T = sr.track, n = T.pts.length; let A = null; sr.scene.traverse(o => { if (o.isMesh && o.geometry.attributes.aRub) A = o.geometry.attributes.aRub; }); const lat = [], dark = []; for (let i = 0; i < n; i++) { lat.push(A.getX(i * 2)); dark.push(A.getY(i * 2)); }
      const bend = T.tans.map((a, i) => { let s = 0; for (let j = -4; j < 4; j++) { const p = T.tans[(i + j + n) % n], q = T.tans[(i + j + 1 + n) % n]; s += p.x * q.z - p.z * q.x; } return s; }); let m = 0, f = 0; bend.forEach((v, i) => { if (Math.abs(v) > Math.abs(bend[m])) m = i; if (Math.abs(v) < Math.abs(bend[f])) f = i; });
      const c = T.pts[m], N = T.nors[m], a = T.pts[(m + 10) % n], b = T.pts[(m - 10 + n) % n], toInside = ((a.x + b.x) / 2 - c.x) * N.x + ((a.z + b.z) / 2 - c.z) * N.z;
      return { bad: lat.concat(dark).filter(v => !Number.isFinite(v)).length, max: Math.max(...lat.map(Math.abs)), jump: Math.max(...lat.map((v, i) => Math.abs(v - lat[(i + 1) % n]))) / T.spacing, inside: lat[m] * Math.sign(toInside), min: Math.min(...dark), top: Math.max(...dark), corner: dark[m] }; });
    const s = k + JSON.stringify(r); assert.equal(r.bad, 0, s); assert.ok(r.max <= 7.9, s); assert.ok(r.jump < 0.25, s); assert.ok(r.inside > 1.5, s); assert.ok(r.min >= 0.29 && r.top <= 1, s); assert.ok(r.corner > r.min + 0.2, s); } noErrors(g, assert);
});
it('the ground is drawn after all other solid things, in clear weather and in rain', async () => {
  for (const [k, w] of [[0, 'clear'], [8, 'rain'], [10, 'clear']]) { await race(k, w); const r = await g.ev(sr => { const G = sr.scene.getObjectByName('ground'), late = []; sr.scene.traverse(o => { if (o.isMesh && o !== G && ![].concat(o.material).some(m => m.transparent) && o.renderOrder >= G.renderOrder) late.push(o.name || o.geometry.type); }); return { late, func: G.material.depthFunc, solid: !G.material.transparent }; }); assert.deepEqual(r, { late: [], func: 2, solid: true }, k + w); } await g.ev(sr => sr.setWeather('clear')); noErrors(g, assert);
});
