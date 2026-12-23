// Preview 206: the six cars made from the pictures with TRELLIS.2 (real glass, lamps, inside) and the showroom page.
import { it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame, noErrors } from './helpers.mjs';
let env, g; before(async () => { env = await startEnv(); g = await openGame(env); }); after(() => env.close());
const HD = ['apex', 'kaze', 'raijin', 'royale', 'ember', 'stallion'];
it('every rebuilt car has its parts, four turning wheels on the ground, and stands where the old one stood', async () => {
  const r = await g.ev(async (sr, HD) => { const out = {}; for (const id of HD) { const i = sr.CARS.findIndex(c => c.id === id); await sr.getCar(i); const m = sr.models[i], names = new Set(), box = {}; let tris = 0, wheels = 0; m.updateMatrixWorld(true);
    m.traverse(o => { if (o.userData.wheel) wheels++; if (!o.isMesh) return; names.add(o.name); tris += o.geometry.index.count / 3; o.geometry.computeBoundingBox(); const b = o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld); box[o.name] = [b.min.toArray(), b.max.toArray()]; });
    out[id] = { hd: sr.CARS[i].hd, names: [...names], tris, wheels, low: Math.min(...[1, 2, 3, 4].map(k => box['w' + k][0][1])), high: Math.max(...[1, 2, 3, 4].map(k => box['w' + k][0][1])), len: box.body[1][0] - box.body[0][0], tail: box.tl[1][0], head: box.hl1[0][0] }; } return out; }, HD);
  for (const id of HD) { const c = r[id]; assert.ok(c.hd, id); for (const n of ['body', 'glass', 'trim', 'hl1', 'tl', 'w1', 'w2', 'w3', 'w4']) assert.ok(c.names.includes(n), id + ' has no ' + n); assert.equal(c.wheels, 4, id); assert.ok(c.tris > 60000 && c.tris < 100000, id + ' triangles ' + c.tris); assert.ok(Math.abs(c.low) < 0.03 && Math.abs(c.high) < 0.03, `${id} wheels at ${c.low}..${c.high}`); assert.ok(Math.abs(c.len - 4.68) < 0.08, `${id} length ${c.len}`); assert.ok(c.tail < -1.2 && c.head > 1.2, `${id} lamps ${c.tail} ${c.head}`); }
});
it('a crash dents glass and trim together with the paint; a new race repairs them', async () => {
  await g.ev(sr => sr.pickCar(0, sr.CARS.findIndex(c => c.id === 'apex'))); await g.sim(0.5); await g.ev(sr => sr.resetRace(0)); for (let i = 0; i < 200 && await g.ev(sr => sr.state.mode) !== 'racing'; i++) await g.sim(0.25);
  const n = () => g.ev(sr => { const o = []; sr.player.mesh.traverse(m => { if (m.isMesh && m.userData.origGeo) o.push(m.name); }); return o; });
  assert.equal(await g.ev(sr => sr.CARS[sr.player.mesh.carIdx].id), 'apex'); assert.deepEqual(await n(), []);
  await g.ev(sr => { const p = sr.player, T = sr.track, i = 40, c = T.pts[i], t = T.tans[i]; Object.assign(p, { x: c.x, z: c.z, h: Math.atan2(-t.z, t.x) + 1.2, idx: i }); p.vx = Math.cos(p.h) * 70; p.vz = -Math.sin(p.h) * 70; }); await g.sim(1.5);
  const hit = await n(); assert.ok(hit.includes('body') && hit.includes('glass') && hit.includes('trim'), 'dented: ' + hit);
  await g.ev(sr => sr.resetRace(0)); await g.sim(0.3); assert.deepEqual(await n(), []);
});
it('no errors', () => noErrors(g, assert));
