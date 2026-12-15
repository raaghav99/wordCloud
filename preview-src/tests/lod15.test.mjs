// Preview 15: a light, vertex-coloured body for rival cars far from the camera (~4k instead of ~28k triangles).
import test, { describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { startEnv, openGame, noErrors } from './helpers.mjs';

let env, g;
before(async () => { env = await startEnv(); g = await openGame(env, { track: 1, draw: true }); await g.ev(async sr => { for (let k = 0; k < 50 && sr.lodBodies.filter(Boolean).length < 2; k++) await new Promise(r => setTimeout(r, 100)); }); await g.race(); });
after(async () => { await g.close(); await env.close(); });

// put rival k at about `dist` metres from the camera, on the road, and let one frame run
const putAt = (k, dist) => g.ev((sr, a) => { const { track, camera, ais } = sr; let i = 0, best = 1e9;
  for (let j = 0; j < track.pts.length; j++) { const d = Math.abs(Math.hypot(track.pts[j].x - camera.position.x, track.pts[j].z - camera.position.z) - a.dist); if (d < best) { best = d; i = j; } }
  const m = ais[a.k].mesh; m.position.set(track.pts[i].x, 0, track.pts[i].z); m.visible = true; sr.renderer.render(sr.scene, camera); }, { k, dist });

describe('light car body', () => {
  test('both cars have a light body file, far lighter than the full body', async () => {
    const r = await g.ev(sr => sr.lodBodies.map(gm => gm && gm.index.count / 3));
    assert.equal(r.length, 2); for (const t of r) assert.ok(t > 1500 && t < 6000, 'light body triangles: ' + r);
    for (const f of ['car-lod.bin', 'car-muscle-lod.bin']) assert.ok(fs.statSync(new URL('../assets/' + f, import.meta.url)).size < 120000, f + ' is small');
  });
  test('a rival far away uses it, a near one does not, with a gap so it does not flip at one distance', async () => {
    await g.place(60, { speed: 0 }); await g.tick(20);
    const st = () => g.ev(sr => { sr.ais.forEach(a => { a.mesh.userData.shFar = undefined; }); return sr.ais[0].mesh.lodOn === true; });
    await putAt(0, 100); await g.ev(sr => sr.bodyLod(sr.ais[0].mesh, Math.hypot(sr.ais[0].mesh.position.x - sr.camera.position.x, sr.ais[0].mesh.position.z - sr.camera.position.z) > sr.LOD_FAR));
    assert.equal(await st(), true, 'light at 100 m');
    assert.equal(await g.ev(sr => sr.ais[0].mesh.inner.getObjectByName('body').geometry.userData.lodBody), true);
    await putAt(0, 20); await g.ev(sr => sr.bodyLod(sr.ais[0].mesh, false));
    assert.equal(await st(), false, 'full at 20 m');
  });
  test('the game swaps by itself every frame, by distance from the camera', async () => {
    await g.place(60, { speed: 0 }); await g.tick(20);
    const at = async d => { await g.ev((sr, d) => { const { track, camera, ais } = sr; let i = 0, best = 1e9;
        for (let j = 0; j < track.pts.length; j++) { const e = Math.abs(Math.hypot(track.pts[j].x - camera.position.x, track.pts[j].z - camera.position.z) - d); if (e < best) { best = e; i = j; } }
        ais[0].prog = i; ais[0].speed = 0; }, d);
      await g.tick(1);   // one real frame: the AI step puts the car there, renderFrame() picks its body
      return g.ev(sr => ({ lod: sr.ais[0].mesh.lodOn === true, d: Math.round(Math.hypot(sr.ais[0].mesh.position.x - sr.camera.position.x, sr.ais[0].mesh.position.z - sr.camera.position.z)) })); };
    const far = await at(110), near = await at(25), mid = await at(60);
    assert.equal(far.lod, true, 'far: ' + JSON.stringify(far)); assert.equal(near.lod, false, 'near: ' + JSON.stringify(near));
    assert.equal(mid.lod, false, 'between 55 and 65 m it keeps what it had (near -> stays full): ' + JSON.stringify(mid));
  });
  test('a hit on a far car dents its OWN body; the shared light body is never changed or freed', async () => {
    await putAt(1, 100); await g.ev(sr => sr.bodyLod(sr.ais[1].mesh, true));
    const sum = () => g.ev(sr => { const p = sr.lodBodies[sr.ais[1].mesh.carIdx].attributes.position.array; let s = 0; for (let i = 0; i < p.length; i++) s += p[i] * ((i % 7) + 1); return s; });
    const s0 = await sum();
    await g.ev(sr => { const m = sr.ais[1].mesh; window.__freed = 0; sr.lodBodies[m.carIdx].addEventListener('dispose', () => window.__freed++);
      sr.damageCar(m, m.position.x + 1.5, m.position.z, 20, 0, 0); });
    const r = await g.ev(sr => { const m = sr.ais[1].mesh, b = m.inner.getObjectByName('body'); return { lod: m.lodOn, own: !b.geometry.userData.lodBody, dented: !!b.userData.origGeo }; });
    assert.deepEqual(r, { lod: false, own: true, dented: true });
    assert.equal(await sum(), s0, 'the light body is unchanged');
    await g.ev(sr => { const m = sr.ais[1].mesh; sr.bodyLod(m, true); sr.disposeCar(m); });   // (as when an online rival leaves)
    assert.equal(await g.ev(() => window.__freed), 0, 'the shared light body is not freed with one car');
    assert.equal(await g.ev(sr => sr.ais[1].mesh.lodOn), false);
  });
  test('the light body shows the car\'s paint (the livery runs on its vertex colours)', async () => {
    const r = await g.ev(sr => { const m = sr.ais[0].mesh; sr.bodyLod(m, true); const b = m.inner.getObjectByName('body'), lm = b.material, hm = b.userData.hiMat;
      const out = { vc: lm.vertexColors, noMap: !lm.map && !lm.normalMap, sameColor: lm.color === hm.color, sameLiv: lm.userData.liv === hm.userData.liv, key: lm.customProgramCacheKey() }; sr.bodyLod(m, false); return out; });
    assert.deepEqual(r, { vc: true, noMap: true, sameColor: true, sameLiv: true, key: 'livery-color_fragment' });
  });
  test('no errors', () => noErrors(g, assert));
});
