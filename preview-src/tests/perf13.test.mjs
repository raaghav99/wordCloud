// Preview 13: frame-rate work. Idle particle pools are skipped, the forest and grass are culled by cells, the full-detail tree slots go
// to the nearest trees, the sky HDRI is read once per visit, the minimap outline is cached, speed lines use one pre-drawn streak.
import test, { describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame, noErrors } from './helpers.mjs';

let env, g;
before(async () => {
  env = await startEnv();
  // count how often the sky HDRI file is fetched
  g = await openGame(env, { track: 1, draw: true, initScripts: [[() => { const f = window.fetch; window.__hdrFetches = 0; window.fetch = (u, ...a) => { if (String(u).includes('.hdr')) window.__hdrFetches++; return f(u, ...a); }; }, null]] });
  await new Promise(r => setTimeout(r, 2500)); await g.race();
});
after(async () => { await g.close(); await env.close(); });

describe('particles', () => {
  test('a pool with no live particle is not drawn and not uploaded; one emit brings it back, and it goes idle again', async () => {
    const st = () => g.ev(sr => ({ vis: sr.spark.obj.visible, live: sr.spark.live }));
    await g.place(200, { speed: 0 }); await g.tick(40);   // every spark has died
    assert.deepEqual(await st(), { vis: false, live: 0 });
    await g.ev(sr => { const p = sr.player; sr.emit(sr.spark, p.x, 1, p.z, 0, 1, 0, 0.3, 0.3, 0); });
    await g.tick(1);
    assert.equal((await st()).vis, true, 'drawn while a spark lives');
    await g.tick(20);   // 1 s: the 0.3 s spark is gone
    assert.deepEqual(await st(), { vis: false, live: 0 });
  });
});

describe('culling', () => {
  // every instance of a culled mesh must sit inside its bounding sphere, or a tree / tuft would vanish while still on screen
  const check = prefix => g.ev((sr, prefix) => {
    const re = new RegExp('^(' + prefix + ')'), out = { meshes: 0, unculled: 0, outside: 0 };
    const m = new sr.camera.matrix.constructor(), v = new sr.camera.position.constructor();
    sr.scene.traverse(o => {
      if (!o.isInstancedMesh || !re.test(o.name)) return;
      out.meshes++; if (!o.frustumCulled) { out.unculled++; return; }
      const s = o.boundingSphere.clone().applyMatrix4(o.matrixWorld);
      for (let k = 0; k < o.count; k++) { o.getMatrixAt(k, m); v.setFromMatrixPosition(m).applyMatrix4(o.matrixWorld); if (v.distanceTo(s.center) > s.radius - 1) out.outside++; }
    });
    return out;
  }, prefix);
  test('the light forest is cut into cells that are frustum-culled, and every tree is inside its cell', async () => {
    const r = await check('tl_');
    assert.ok(r.meshes >= 8, 'several forest cells: ' + JSON.stringify(r));
    assert.equal(r.unculled, 0); assert.equal(r.outside, 0);
  });
  test('grass cells are frustum-culled, and every tuft is inside its cell', async () => {
    const r = await check('gr_');
    assert.ok(r.meshes > 0); assert.equal(r.unculled, 0); assert.equal(r.outside, 0);
  });
  test('a camera looking at the forest draws fewer triangles than before culling (all cells drawn)', async () => {
    await g.place(120, { speed: 0 }); await g.tick(10);
    const tri = (all) => g.ev((sr, all) => {
      const saved = []; if (all) sr.scene.traverse(o => { if (o.isInstancedMesh && /^(tl_|gr_)/.test(o.name)) { saved.push([o, o.frustumCulled]); o.frustumCulled = false; } });
      sr.renderer.render(sr.scene, sr.camera); const t = sr.renderer.info.render.triangles;
      for (const [o, f] of saved) o.frustumCulled = f; return t;
    }, all);
    const culled = await tri(false), every = await tri(true);
    assert.ok(culled < every * 0.9, `culled ${culled} vs all ${every}`);
  });
});

describe('tree level of detail', () => {
  test('the full-detail slots go to the trees nearest the camera', async () => {
    await g.place(300, { speed: 0 }); await g.tick(30);   // the LOD runs every 0.2 s; the camera has settled
    const r = await g.ev(sr => {
      const m = new sr.camera.matrix.constructor(), v = new sr.camera.position.constructor(), c = sr.camera.position, by = {};
      sr.scene.traverse(o => {
        const t = /^(tl|th)_(\w)$/.exec(o.name); if (!o.isInstancedMesh || !t) return;
        const e = (by[t[2]] ||= { hi: [], lo: [] });
        for (let k = 0; k < o.count; k++) { o.getMatrixAt(k, m); v.setFromMatrixPosition(m); (t[1] === 'th' ? e.hi : e.lo).push(Math.hypot(v.x - c.x, v.z - c.z)); }
      });
      return Object.fromEntries(Object.entries(by).map(([k, e]) => [k, { hi: e.hi.length, maxHi: Math.max(0, ...e.hi), minLo: Math.min(1e9, ...e.lo) }]));
    });
    let anyHi = 0;
    for (const [k, e] of Object.entries(r)) { anyHi += e.hi; assert.ok(e.maxHi <= e.minLo + 3, `model ${k}: a far tree is detailed while a nearer one is light ${JSON.stringify(e)}`); }
    assert.ok(anyHi > 0, 'some trees near the camera are full detail: ' + JSON.stringify(r));
  });
});

describe('loading', () => {
  test('the sky HDRI is fetched once, however often the track is rebuilt', async () => {
    const pick = async w => { await g.ev((sr, w) => document.querySelector(`#tracks button[data-w="${w}"]`).click(), w); await g.tick(4, 30); await new Promise(r => setTimeout(r, 600)); };
    await pick('clear'); await pick('rain'); await pick('clear'); await pick('rain'); await pick('clear');
    assert.equal(await g.ev(() => window.__hdrFetches), 1);
    assert.ok(await g.ev(sr => sr.scene.environment && sr.scene.environmentIntensity === 0.15), 'the HDRI reflections are on in clear weather');
  });
  test('the sky HDRI file is the small one (512 x 256)', async () => {
    const fs = await import('node:fs');
    const head = fs.readFileSync(new URL('../assets/sky/day.hdr', import.meta.url)).subarray(0, 200).toString('latin1');
    assert.match(head, /-Y 256 \+X 512/);
  });
  test('no errors', () => noErrors(g, assert));
});
