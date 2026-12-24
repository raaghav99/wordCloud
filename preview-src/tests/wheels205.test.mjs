// Preview 205: each wheel is one shape, one material per car; it spins, steers, blurs with speed, breaks off and comes back, and nothing shared is thrown away with a car.
import { it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame, noErrors } from './helpers.mjs';
let env, g; before(async () => { env = await startEnv(); g = await openGame(env, { query: 'detail=high' }); }); after(() => env.close());
const race = async k => { await g.ev((sr, k) => sr.resetRace(k), k); for (let i = 0; i < 200 && await g.ev(sr => sr.state.mode) !== 'racing'; i++) await g.sim(0.25); await g.sim(0.2); };
it('every car has four wheels of one shape each on the ground, with its own single material', async () => {
  const r = await g.ev(async sr => { const out = []; for (let i = 0; i < sr.CARS.length; i++) { await sr.getCar(i); const m = sr.models[i]; let low = 1e9, wheels = 0, loose = 0, bad = 0, body = 0; m.updateMatrixWorld(true); m.traverse(o => { if (!o.isMesh) return; if (o.name === 'body') body++; if (!o.parent.userData.wheel) { if (/^[wrd][1-4]$/.test(o.name)) loose++; return; } wheels++; const a = o.geometry.attributes, V = sr.camera.position.clone(); for (const k of ['position', 'normal', 'color', 'uv', 'aW']) if (!a[k] || [...a[k].array].some(v => !Number.isFinite(v))) bad++; for (let k = 0; k < a.position.count; k++) low = Math.min(low, V.fromBufferAttribute(a.position, k).applyMatrix4(o.matrixWorld).y); }); out.push({ id: sr.CARS[i].id, wheels, loose, bad, body, low }); } return out; });
  assert.ok(r.length >= 16); for (const c of r) { assert.deepEqual([c.wheels, c.loose, c.bad, c.body], [4, 0, 0, 1], JSON.stringify(c)); assert.ok(Math.abs(c.low) < 0.12, JSON.stringify(c)); }
  await race(0); const cars = await g.ev(sr => [sr.player.mesh, ...sr.ais.map(a => a.mesh)].map(c => ({ n: c.wheels.length, mats: [...new Set(c.wheels.map(w => w.mesh.material.uuid))], front: c.wheels.filter(w => w.front).length }))); assert.equal(new Set(cars.flatMap(c => c.mats)).size, cars.length); for (const c of cars) { assert.equal(c.n, 4); assert.equal(c.mats.length, 1); assert.equal(c.front, 2); }
});
it('the wheels turn and blur with speed, stand sharp when the car stands', async () => {
  await race(0); const at = v => g.ev((sr, v) => { const T = sr.track, c = T.pts[60], t = T.tans[60]; Object.assign(sr.player, { x: c.x, z: c.z, h: Math.atan2(-t.z, t.x), vx: t.x * v, vz: t.z * v, idx: 60, damage: 0 }); const m = sr.player.mesh, a = m.wheels[0].mesh.rotation.z; window.__tick(1, 16); return { turn: Math.abs(m.wheels[0].mesh.rotation.z - a), blur: m.wheelMat.userData.blur.value }; }, v);
  const s = await at(0), m = await at(15), f = await at(70); assert.ok(s.blur < 0.02 && s.turn < 0.05, JSON.stringify(s)); assert.ok(m.blur > 0.2 && m.blur < 0.7 && m.turn > 0.2, JSON.stringify(m)); assert.ok(Math.abs(f.blur - Math.PI * 0.4) < 1e-6, JSON.stringify(f));
});
it('a wheel breaks off in big hits and is back after a new race; a car that leaves takes only its own things', async () => {
  await race(0); const r = await g.ev(sr => { const P = sr.player, m = P.mesh; for (let k = 0; k < 6; k++) sr.damageCar(m, P.x + Math.cos(P.h) * 2 + Math.sin(P.h), P.z - Math.sin(P.h) * 2 + Math.cos(P.h), 24, 0, 0); return { off: m.wheelsOff, hidden: m.wheels.filter(w => !w.piv.visible).length, flying: sr.debris.length }; });
  assert.ok(r.off >= 1 && r.hidden === r.off && r.flying > 0, JSON.stringify(r)); await race(0); assert.deepEqual(await g.ev(sr => [sr.player.mesh.wheelsOff, sr.player.mesh.wheels.every(w => w.piv.visible)]), [0, true]);
  const tex = await g.ev(sr => { const t = sr.player.mesh.wheelMat.map; window.__gone = 0; t.addEventListener('dispose', () => window.__gone++); return !!t; }); assert.ok(tex); for (let k = 0; k < 3; k++) await race(k % 2 ? 0 : 4); assert.equal(await g.ev(() => window.__gone), 0); noErrors(g, assert);
});
