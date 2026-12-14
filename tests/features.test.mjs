// New features: dead engine at 0%, AI difficulty, speed lines, exhaust smoke, nitro flame pools, room code + QR.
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
  test('exhaust smoke appears under throttle, and the nitro flame has a hot core pool', async () => {
    await g.race(); await g.place(100, { speed: 30 }); await g.down('ArrowUp');
    const live = pool => g.ev((sr, n) => sr[n] ? sr[n].life.filter(x => x > 0).length : -1, pool);
    await g.tick(60); assert.ok(await live('smoke') > 3, 'exhaust smoke particles');
    await g.ev(sr => { sr.player.nitro = 1; }); await g.down('ShiftLeft'); await g.tick(6);
    assert.ok(await live('flame') > 0, 'orange flame');
    noErrors(g, assert);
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
