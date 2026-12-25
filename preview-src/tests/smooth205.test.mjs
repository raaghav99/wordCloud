// SM1: a weak or hot processor: scenery is left out in steps and comes back; the car, the road, the rails and the rivals always stay.
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame } from './helpers.mjs';

describe('smooth mode', () => {
  let env; before(async () => { env = await startEnv(); }); after(async () => { await env.close(); });
  // the governor alone, with made-up frame times: [ms per picture, of it our own code], for so many seconds
  const drive = (g, parts, gpu = 3, hot = '') => g.ev((sr, [parts, gpu, hot]) => { sr.SM.S.pressure = hot; const S = sr.SM; let left = gpu, now = 1e6, flips = 0, last = 1; const real = performance.now; performance.now = () => now; S.S.on = true; S.restart(1); const seen = [];
    for (const [ms, js, sec] of parts) { for (let t = 0; t < sec * 1000; t += ms) { now += ms; S.tick(ms, js, () => left > 0 ? (left--, () => { left++; }) : null, false); if (S.S.tier !== last) { flips++; last = S.S.tier; } } seen.push([S.S.tier, gpu - left]); } performance.now = real; S.S.on = false; S.restart(1); return { seen, flips }; }, [parts, gpu, hot]);
  it('SM1: keeps up: nothing changes, at 60, 90, 120 and 144 pictures a second; one slow moment is nothing', async () => {
    const g = await openGame(env, {}); try {
      for (const [ms, js] of [[16.7, 7], [11.1, 5], [8.3, 4], [6.9, 3]]) { const r = await drive(g, [[ms, js, 40]]); assert.deepEqual(r, { seen: [[1, 0]], flips: 0 }, ms + ' ms'); }
      assert.equal((await drive(g, [[16.7, 6, 10], [60, 50, 0.2], [16.7, 6, 10]])).flips, 0);
      let r = await drive(g, [[40, 32, 6]]); assert.equal(r.seen[0][0], 4, 'weak processor, in 6 s: ' + JSON.stringify(r)); r = await drive(g, [[28, 5, 4]]); assert.ok(r.seen[0][1] > 0 && r.seen[0][0] < 4, 'weak graphics chip first gives there: ' + JSON.stringify(r));
      r = await drive(g, [[40, 32, 6], [16.7, 5, 200]]); assert.deepEqual(r.seen[1], [1, 0], 'cool again: all back ' + JSON.stringify(r)); assert.ok(r.flips <= 6, 'and no back and forth: ' + r.flips);
      r = await drive(g, [[40, 32, 6], [16.7, 5, 200]], 3, 'serious'); assert.deepEqual(r.seen[1], r.seen[0], 'the browser says the processor is hot: nothing comes back yet');
    } finally { await g.close(); }
  });
  for (const track of [1, 5, 9]) it(`SM1: what is drawn in each step, track ${track}`, async () => {
    const g = await openGame(env, { track, size: { width: 480, height: 270 } }); try {
      await g.race(); const see = async tier => { await g.ev((sr, t) => { sr.SM.S.tier = t; }, tier); await g.sim(0.5); return g.ev(sr => { const on = o => { for (let q = o; q; q = q.parent) if (!q.visible) return false; return !!(o.layers.mask & 1); }, any = n => { let k = 0; sr.scene.traverse(o => { if (o.name === n && on(o)) k++; }); return k; }, car = c => { let n = 0; c.mesh.traverse(o => { if (o.isMesh && on(o)) n++; }); return n; };
        let all = 0, tris = 0, cast = 0; const cars = new Set(); for (const c of [sr.player, ...sr.ais]) c.mesh.traverse(o => cars.add(o)); sr.scene.traverse(o => { if (!o.isMesh || !on(o) || cars.has(o)) return; all++; if (o.castShadow) cast++; const q = o.geometry; tris += (q.index ? q.index.count : q.attributes.position.count) / 3 * (o.isInstancedMesh ? o.count : 1); });
        return { all, tris: Math.round(tris), cast, stay: ['ground', 'kerbs', 'railwall', 'gantry'].map(any), me: car(sr.player), rivals: sr.ais.map(car), signs: any('signback') + any('brakeboard'), people: any('people') }; }); };
      const s = []; for (const t of [1, 2, 3, 4, 1]) s.push(await see(t)); const say = JSON.stringify(s);
      for (const x of s) { assert.ok(x.stay.every(n => n >= 1), 'the road and the rails stay: ' + say); assert.ok(x.me > 0 && x.rivals.every(n => n > 0), 'the cars stay: ' + say); }
      assert.ok(s[1].tris <= s[0].tris && s[2].tris <= s[1].tris && s[3].tris <= s[2].tris && s[3].tris < s[0].tris * 0.75 && s[3].all < s[0].all, 'less in every step: ' + say); assert.equal(s[2].signs, 0); assert.equal(s[4].all, s[0].all, 'everything is back: ' + say); assert.equal(s[4].cast, s[0].cast, 'the shadows too: ' + say); assert.deepEqual(g.errors || [], []);
    } finally { await g.close(); }
  });
  it('SM1: four undo steps lead back to the start whatever was taken off', async () => {
    const g = await openGame(env, {}); try { await g.race(); const r = await g.ev(sr => { const look = () => JSON.stringify([sr.shed, sr.renderer.getPixelRatio()]), a = look(), u = []; for (let i = 0; i < 12; i++) { const f = sr.gpuDown(); if (!f) break; u.push(f); } const b = look(), n = u.length; while (u.length) u.pop()(); return { a, b, c: look(), n }; }); assert.ok(r.n > 0 && r.b !== r.a, JSON.stringify(r)); assert.equal(r.c, r.a, JSON.stringify(r)); } finally { await g.close(); }
  });
});
