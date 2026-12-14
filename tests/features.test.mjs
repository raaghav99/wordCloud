// New features: dead engine at 0%, AI difficulty, speed lines, nitro flame pools, room code + QR.
import test, { describe, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame, noErrors } from './helpers.mjs';

let env, g;
before(async () => { env = await startEnv(); g = await openGame(env, { track: 1 }); });
after(async () => { await g.close(); await env.close(); });
beforeEach(() => g.reset());

const topSpeed = async dmg => {
  await g.reset(); await g.race(); await g.place(100, { speed: 30 });
  await g.ev((sr, d) => { sr.player.damage = d; sr.player.heat = 0; }, dmg); await g.down('ArrowUp'); await g.tick(240);
  const v = await g.ev(sr => Math.hypot(sr.player.vx, sr.player.vz)); await g.up('ArrowUp'); return v;
};

describe('engine health', () => {
  test('a damaged engine is slower, and at 0% the car crawls (it is not just a little slower)', async () => {
    const healthy = await topSpeed(0), hurt = await topSpeed(0.5), dead = await topSpeed(1);
    assert.ok(hurt < healthy && hurt > healthy * 0.6, `damage 50%: ${hurt} vs ${healthy}`);
    assert.ok(dead < healthy * 0.2, `engine 0% must nearly stop the car: ${dead} vs ${healthy}`);
  });
  test('"ENGINE DEAD" is shown once the engine is at 0%', async () => {
    await g.race(); await g.ev(sr => { sr.player.damage = 1; }); await g.tick(32);   // a tick is 0.05 s: the warning shows after 1.4 s and stays 2.6 s
    assert.match(await g.ev(() => document.getElementById('warn').textContent), /ENGINE DEAD/);
  });
});

describe('AI difficulty', () => {
  test('Settings cycles Easy -> Medium -> Hard and remembers it', async () => {
    const txt = () => g.ev(() => document.getElementById('mdiff').textContent);
    await g.ev(sr => { sr.openMenu && sr.openMenu(); document.getElementById('mlocal').click(); });
    const seen = [await txt()];
    for (let k = 0; k < 3; k++) { await g.ev(() => document.getElementById('mdiff').click()); seen.push(await txt()); }
    assert.deepEqual(seen, ['Medium', 'Hard', 'Easy', 'Medium']);
    assert.equal(await g.ev(sr => sr.settings.diff), 'medium');
  });
  test('Hard rivals cover clearly more ground than Easy rivals in the same time', async () => {
    const dist = async d => { await g.reset(); await g.ev((sr, d) => { sr.settings.diff = d; }, d); await g.race(); await g.tick(600); return g.ev(sr => sr.ais.reduce((s, a) => s + a.prog, 0)); };
    const easy = await dist('easy'), hard = await dist('hard');
    assert.ok(hard > easy * 1.05, `hard ${hard} vs easy ${easy}`);
    await g.ev(sr => { sr.settings.diff = 'medium'; });
  });
});

describe('speed lines (every graphics level)', () => {
  test('a canvas draws streaks when fast and is empty when slow', async () => {
    const ink = () => g.ev(() => { const c = document.getElementById('speedlines'); if (!c) return -1; const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 8) n++; return n; });
    await g.race(); await g.place(100, { speed: 12 }); await g.tick(1);
    assert.equal(await ink(), 0, 'nothing at low speed');
    await g.place(100, { speed: 60 }); await g.down('ArrowUp'); await g.tick(2);
    assert.ok(await ink() > 200, 'streaks at 250 km/h');
  });
});

describe('effects', () => {
  test('the nitro flame has an orange tongue and a hot core; there is no exhaust smoke any more', async () => {
    await g.race(); await g.place(100, { speed: 30 }); await g.down('ArrowUp'); await g.tick(30);
    const live = pool => g.ev((sr, n) => sr[n] ? sr[n].life.filter(x => x > 0).length : -1, pool);
    assert.equal(await live('exhaust'), -1, 'no exhaust pool');
    await g.ev(sr => { sr.player.nitro = 1; }); await g.down('ShiftLeft'); await g.tick(6);
    assert.ok(await live('flame') > 0, 'orange flame');
    noErrors(g, assert);
  });
  test('crash sparks glow, fly out and fall in an arc (gravity)', async () => {
    const r = await g.ev(sr => { sr.emit(sr.spark, 0, 1, 0, 0, 0, 0, 1, 0.2, 0); const i = [...sr.spark.life].findIndex(x => x > 0); const y0 = sr.spark.pos[i * 3 + 1]; return { grav: sr.spark.grav, i, y0 }; });
    assert.ok(r.grav < -5 && r.i >= 0, JSON.stringify(r));
  });
});

describe('room code + QR', () => {
  test('the room form has an editable code field and rejects a bad one', async () => {
    await g.ev(() => { document.getElementById('mp').style.display = 'flex'; });
    const has = await g.ev(() => !!document.getElementById('mpnewcode') && !!document.getElementById('mpqr'));
    assert.ok(has);
    await g.ev(() => { document.getElementById('mpnewcode').value = 'a!'; document.getElementById('mpcreate').click(); });
    assert.match(await g.ev(() => document.getElementById('mpmsg').textContent), /3-12 letters or digits/);
  });
  test('the QR generator produces a real code for the invite link', async () => {
    const r = await g.ev(async () => { const q = (await import('./vendor/qr/qrcode.mjs')).default(0, 'M'); q.addData('https://example.org/?room=ABC123'); q.make(); const n = q.getModuleCount(); let dark = 0; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) dark++; return { n, dark }; });
    assert.ok(r.n >= 21 && r.dark > 100, JSON.stringify(r));
  });
});

describe('people (Kenney Blocky Characters, CC0)', () => {
  test('the crowd is made of the baked 60-triangle characters in one texture atlas, with a sane triangle budget', async () => {
    const r = await g.ev(sr => { let n = 0, meshes = 0, tiles = new Set(), tris = 0; sr.scene.traverse(o => { if (o.isInstancedMesh && o.geometry.attributes.aPart) { n += o.count; meshes++; tris += o.count * o.geometry.index.count / 3; for (let k = 0; k < o.count; k++) tiles.add(o.geometry.attributes.aTile.array[k]); } }); return { n, meshes, tiles: tiles.size, tris }; });
    assert.ok(r.n > 400, 'a crowd: ' + r.n);
    assert.equal(r.tiles, 6, 'all six looks are used');
    assert.ok(r.tris / r.n === 60, 'each person is 60 triangles');
    assert.ok(r.tris < 80000, 'the crowd stays cheap on Green Valley: ' + r.tris);
  });
});

describe('drift feel', () => {
  const slipAfterRelease = async (ticks) => {
    await g.reset(); await g.race(); await g.place(40, { speed: 30 }); await g.down('ArrowUp'); await g.down('Space');
    await g.ev(sr => { const p = sr.player; p.vx += Math.sin(p.h) * 12; p.vz += Math.cos(p.h) * 12; });
    await g.tick(10); const before = await g.ev(sr => sr.player.slip);
    await g.up('Space'); await g.tick(ticks); const after = await g.ev(sr => sr.player.slip); await g.releaseAll();
    return { before, after };
  };
  test('the slide fades out gradually when you let go (grip does not snap back)', async () => {
    const quick = await slipAfterRelease(1), later = await slipAfterRelease(14);
    assert.ok(quick.after > quick.before * 0.45, `0.05 s after letting go the slide is still there: ${quick.after} of ${quick.before}`);
    assert.ok(later.after < later.before * 0.35, `and it is gone after 0.7 s: ${later.after} of ${later.before}`);
  });
  test('the drift amount rises quickly and falls slowly', async () => {
    await g.reset(); await g.race(); await g.place(40, { speed: 30 }); await g.down('ArrowUp'); await g.down('Space'); await g.tick(2);
    const up = await g.ev(sr => sr.player.driftAmt); await g.up('Space'); await g.tick(2); const down = await g.ev(sr => sr.player.driftAmt); await g.releaseAll();
    assert.ok(up > 0.8, 'builds in 0.1 s: ' + up); assert.ok(down > 0.3 && down < up, 'fades slower than it built: ' + down);
  });
});

describe('particle textures, sun rays, sky light', () => {
  test('smoke / dust / flame / spark pools use the Kenney particle atlases (CC0)', async () => {
    const r = await g.ev(sr => [sr.smoke, sr.dust, sr.flame, sr.spark].map(P => P.mat.uniforms.uMap && P.mat.uniforms.uMap.value && P.mat.uniforms.uMap.value.image ? P.mat.uniforms.uMap.value.image.src.split('/').pop().split('?')[0] : null));
    assert.deepEqual(r, ['smoke.png', 'smoke.png', 'fire.png', 'fire.png']);
  });
  test('the sun-rays canvas draws only when the sun is in front of the camera on a clear day, never in rain', async () => {
    const ink = () => g.ev(() => { const c = document.getElementById('sunfx'); if (!c) return -1; const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 6) n++; return n; });
    const sunAhead = ahead => g.ev((sr, ahead) => { const p = sr.player, fx = Math.cos(p.h), fz = -Math.sin(p.h), k = ahead ? 1 : -1; sr.track.sunOffset.set(fx * 100 * k, 45, fz * 100 * k); }, ahead);
    await g.race(); await g.ev(sr => { sr.settings.sunfx = true; }); await g.tick(3);
    await sunAhead(true); await g.tick(2); const front = await ink();
    await sunAhead(false); await g.tick(2); const behind = await ink();
    await sunAhead(true); await g.ev(sr => { sr.track.weather = 'rain'; }); await g.tick(2); const rain = await ink();
    assert.ok(front > 300, 'rays and glow with the sun ahead: ' + front); await g.ev(sr => { sr.settings.sunfx = false; sr.track.weather = 'clear'; }); await sunAhead(true); await g.tick(2); assert.equal(await ink(), 0, 'off by default'); assert.equal(behind, 0, 'nothing with the sun behind'); assert.equal(rain, 0, 'nothing in rain');
  });
  test('the sky HDRI loads and lights the scene (reflections) on a clear day without errors', async () => {
    await g.reset(); await new Promise(r => setTimeout(r, 1500));
    assert.ok(await g.ev(sr => !!sr.scene.environment), 'environment map present');
    assert.ok(await g.ev(sr => sr.scene.environmentIntensity <= 0.3), 'the sky light must not brighten the picture (it was too bright at 0.9)');
    assert.equal(await g.ev(sr => !!sr.settings.sunfx), false, 'sun rays are off by default');
    noErrors(g, assert);
  });
});

describe('natural trees (Quaternius, CC0)', () => {
  test('a few detailed trees stand along the first stretch after the start; their files are small', async () => {
    const fs = await import('node:fs');
    for (const f of ['nt_a', 'nt_c']) assert.ok(fs.statSync(new URL(`../assets/valley/trees/${f}.glb`, import.meta.url)).size < 200 * 1024, f + ' stays under 200 KB');
    await g.reset(); await new Promise(r => setTimeout(r, 2500));
    const r = await g.ev(sr => { const s = sr.track.pts[0]; let n = 0, far = 0, tris = 0; sr.scene.traverse(o => { if (o.isInstancedMesh && o.name.startsWith('nt_')) { const e = o.instanceMatrix.array; tris += o.count * o.geometry.index.count / 3; for (let k = 0; k < o.count; k++) { n++; if (Math.hypot(e[k * 16 + 12] - s.x, e[k * 16 + 14] - s.z) > 170) far++; } } }); return { n, far, tris }; });
    assert.ok(r.n >= 10 && r.far === 0, JSON.stringify(r));
    assert.ok(r.tris < 40000, 'cheap: ' + r.tris);
  });
});

describe('air lines around the car', () => {
  test('thin air streaks flow past the car when it is fast, and are hidden when slow or stopped', async () => {
    const vis = () => g.ev(sr => { let v = null; sr.scene.traverse(o => { if (o.isLineSegments && o.geometry.attributes.position.count === 80) v = o; }); return v ? v.visible : null; });
    await g.race(); await g.place(100, { speed: 10 }); await g.tick(2); assert.equal(await vis(), false, 'hidden when slow');
    await g.place(100, { speed: 60 }); await g.down('ArrowUp'); await g.tick(2); assert.equal(await vis(), true, 'visible when fast');
    const near = await g.ev(sr => { let o2; sr.scene.traverse(o => { if (o.isLineSegments && o.geometry.attributes.position.count === 80) o2 = o; }); const a = o2.geometry.attributes.position.array, p = sr.player; let max = 0; for (let i = 0; i < a.length; i += 3) max = Math.max(max, Math.hypot(a[i] - p.x, a[i + 2] - p.z)); return max; });
    assert.ok(near < 16, 'the streaks stay around the car: ' + near);
  });
});

describe('body lean', () => {
  test('the car leans into corners (outside dips) clearly more than a degree or two, and the nose dives under braking', async () => {
    await g.race(); await g.place(100, { speed: 45 }); await g.down('ArrowUp'); await g.down('ArrowLeft'); await g.tick(8);
    const a = await g.ev(sr => Math.abs(sr.player.mesh.roll)); await g.releaseAll();
    assert.ok(a > 0.07, 'roll at full steering: ' + a + ' rad');
    await g.place(100, { speed: 55 }); await g.down('ArrowDown'); await g.tick(6);
    const p = await g.ev(sr => sr.player.mesh.pitch); await g.releaseAll();
    assert.ok(Math.abs(p) > 0.03, 'pitch under hard braking: ' + p);
  });
});

describe('kerb rumble', () => {
  test('driving on the kerb shakes the camera a little and taps the phone; the middle of the road does not', async () => {
    await g.race(); await g.place(100, { speed: 40 }); await g.ev(() => { window.__vib = 0; navigator.vibrate = () => { window.__vib++; return true; }; });
    const at = lat => g.ev((sr, lat) => { const i = sr.player.idx, p = sr.track.pts[i], n = sr.track.nors[i]; sr.player.x = p.x + n.x * lat; sr.player.z = p.z + n.z * lat; window.__vib = 0; window.__tick(2, 16);
      return { kerb: sr.player.onKerb, off: sr.player.off, shake: sr.camera.userData.shake, vib: window.__vib }; }, lat);
    const kerb = await at(sr10()), road = await at(0);
    assert.ok(kerb.kerb && !kerb.off && kerb.shake > 0.01 && kerb.vib > 0, 'on the kerb: ' + JSON.stringify(kerb));
    assert.ok(!road.kerb && road.shake === 0 && road.vib === 0, 'mid-road: ' + JSON.stringify(road));
  });
});
function sr10() { return 9.8; }   // HALF_W - 0.2: the kerb band starts at HALF_W - 0.4

describe('grass and detailed trees are drawn only near the camera', () => {
  test('the detailed trees (start stretch) are hidden far away; the grass (all around the lap, in cells) shows only the cells near the camera', async () => {
    const vis = () => g.ev(sr => { const r = { ntOn: 0, ntOff: 0, grOn: 0, grOff: 0 }; sr.scene.traverse(o => { if (o.isInstancedMesh) { if (o.name.startsWith('nt_')) r[o.visible ? 'ntOn' : 'ntOff']++; if (o.name.startsWith('gr_')) r[o.visible ? 'grOn' : 'grOff']++; } }); return r; });
    await g.reset(); await g.race(); await g.place(15, { speed: 5 }); await g.tick(3); const near = await vis();
    const fi = await g.ev(sr => { const P = sr.track.pts, s0 = P[0]; let far = 0, k = 0; P.forEach((p, i) => { const d = Math.hypot(p.x - s0.x, p.z - s0.z); if (d > far) { far = d; k = i; } }); return k; });
    await g.place(fi, { speed: 5 }); await g.tick(3); const far = await vis();
    assert.ok(near.ntOn > 0 && near.grOn > 0, 'visible near the start: ' + JSON.stringify(near));
    assert.ok(far.ntOn === 0 && far.ntOff > 0, 'detailed trees hidden far away: ' + JSON.stringify(far));
    assert.ok(far.grOff > far.grOn && far.grOn > 0, 'grass: only the nearby cells are drawn: ' + JSON.stringify(far));
  });
  test('the grass sways in the wind (strong sway for tufts) and the lawn has rolling light waves', async () => {
    const r = await g.ev(sr => { let ok = false; sr.scene.traverse(o => { if (o.isInstancedMesh && o.name.startsWith('gr_')) ok = [].concat(o.material)[0].customProgramCacheKey().startsWith('tree-sway9'); }); return ok; });
    assert.ok(r, 'grass material has its own stronger sway');
  });
});

describe('speedometer dial (rev counter with needle)', () => {
  test('the dial canvas is drawn, shows the speed, gear and km/h as text, and the needle moves with the revs', async () => {
    const px = () => g.ev(() => { const c = document.getElementById('gauge'); const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let h = 0, n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 40) { n++; h = (h * 31 + d[i - 3] + d[i - 2] * 3 + d[i - 1] * 7) >>> 0; } return { n, h }; });
    await g.race(); await g.place(100, { speed: 5 }); await g.tick(3); const a = await px();
    await g.place(100, { speed: 50 }); await g.down('ArrowUp'); await g.tick(6); const b = await px(); await g.releaseAll();
    assert.ok(a.n > 5000, 'the dial has ink: ' + a.n); assert.notEqual(a.h, b.h, 'the needle / arc moved');
    const t = await g.ev(() => document.getElementById('speed').textContent); assert.match(t, /\d+km\/h/); assert.match(t, /[DM]\d|CVT/);
  });
});

describe('trees: eight designs and a level of detail', () => {
  const count = async (gg) => gg.ev(sr => { const by = {}; sr.scene.traverse(o => { if (o.isInstancedMesh && /^(tl_|th_)/.test(o.name)) by[o.name] = (by[o.name] || 0) + o.count; }); const lo = Object.entries(by).filter(([k]) => k.startsWith('tl_')), hi = Object.entries(by).filter(([k]) => k.startsWith('th_')); return { kinds: lo.filter(([, n]) => n > 0).length, lo: lo.reduce((a, [, n]) => a + n, 0), hi: hi.reduce((a, [, n]) => a + n, 0) }; });
  test('the forest uses all eight designs; trees near the camera swap to the full-detail version, the rest stay light', async () => {
    await g.reset(); await g.race(); await g.place(200, { speed: 5 }); await new Promise(r => setTimeout(r, 1500)); await g.tick(6);
    const r = await count(g);
    assert.ok(r.kinds >= 7, 'designs in use: ' + JSON.stringify(r)); assert.ok(r.hi > 0 && r.hi <= 40, 'a few full-detail trees near the camera: ' + JSON.stringify(r)); assert.ok(r.lo > 300, 'most trees stay light: ' + JSON.stringify(r));
  });
  test('?trees=max makes every tree full detail (to compare; heavy)', async () => {
    const gm = await openGame(env, { track: 1, query: 'trees=max' });
    try { await gm.race(); await gm.tick(6); await new Promise(r => setTimeout(r, 800)); await gm.tick(6); const r = await count(gm); assert.equal(r.lo, 0, JSON.stringify(r)); assert.ok(r.hi > 300, JSON.stringify(r)); } finally { await gm.close(); }
  });
  test('tree files are small: light ones under 70 KB, full ones under 600 KB', async () => {
    const fs = await import('node:fs');
    for (const k of 'abcdefgh') { const lo = fs.statSync(new URL(`../assets/valley/trees/tl_${k}.glb`, import.meta.url)).size, hi = fs.statSync(new URL(`../assets/valley/trees/th_${k}.glb`, import.meta.url)).size; assert.ok(lo < 70 * 1024 && hi < 600 * 1024, `${k}: ${lo} / ${hi}`); }
  });
});
