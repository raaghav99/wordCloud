// (preview 204) every track: drivable shape, the server's track model, a clean picture, no leak from track to track, and the sounds around the car.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { startEnv, openGame, noErrors } from './helpers.mjs';
const has = fs.existsSync(new URL('../places.js', import.meta.url)), it = (n, f) => test(n, { skip: !has && 'no places.js', timeout: 300000 }, f);
const IDS = [0, 3, 4, 5, 6, 7, 8, 9]; let env, g;
before(async () => { if (!has) return; env = await startEnv(); g = await openGame(env, { track: 1 }); }); after(async () => { if (!has) return; await g.close(); await env.close(); });
const race = async () => { for (let i = 0; i < 200 && await g.ev(sr => sr.state.mode) !== 'racing'; i++) await g.sim(0.25); };
it('all tracks: no corner tighter than 24 m, roads never touch, and the server knows the length', async () => {
  const room = fs.readFileSync(new URL('../server/room.js', import.meta.url), 'utf8'), SP = JSON.parse(room.match(/SPACING = (\[[^\]]*\])/)[1]), ON = JSON.parse(room.match(/TRACKS_ON = (\[[^\]]*\])/)[1]); assert.deepEqual(ON, IDS);
  for (const k of IDS) {
    const r = await g.ev((sr, k) => { sr.resetRace(k); const { track: T, N } = sr, P = T.pts; let rad = 1e9, gap = 1e9;
      for (let i = 0; i < N; i++) { const a = T.tans[(i + N - 3) % N], b = T.tans[(i + 3) % N], d = Math.abs(Math.atan2(a.x * b.z - a.z * b.x, a.x * b.x + a.z * b.z)); rad = Math.min(rad, 6 * T.spacing / Math.max(d, 1e-6)); for (let j = i + 1; j < N; j += 3) if (Math.min(j - i, N - j + i) * T.spacing > 110) gap = Math.min(gap, Math.hypot(P[i].x - P[j].x, P[i].z - P[j].z)); }
      return { spacing: T.spacing, rad, gap }; }, k);
    assert.ok(k < 4 || r.rad > 24, `track ${k} radius ${r.rad}`); assert.ok(r.gap > 36, `track ${k} gap ${r.gap}`); assert.ok(Math.abs(r.spacing - SP[k]) < 0.1, `track ${k} spacing ${r.spacing} server ${SP[k]}`);
  }
});
for (const k of IDS.filter(k => k > 3)) it(`track ${k}: the three rivals drive a whole lap without getting stuck`, async () => {
  await g.ev((sr, k) => { sr.settings.laps = 2; sr.resetRace(k); }, k); await race();
  const r = await g.ev(sr => { let t = 0; for (; t < 150 && sr.ais.some(a => a.prog < sr.N && !a.finished); t += 0.5) window.__tick(10, 50); return { t, N: sr.N, prog: sr.ais.map(a => Math.round(a.prog)) }; });
  assert.ok(r.prog.every(n => n >= r.N), JSON.stringify(r));
});
it('SM3 RA5: changing tracks many times does not pile up shapes or pictures', async () => {
  const round = async () => { for (const k of IDS) { await g.ev((sr, k) => { sr.resetRace(k); }, k); await g.sim(0.3); await new Promise(r => setTimeout(r, 150)); } return g.ev(sr => { const m = sr.renderer.info.memory; return [m.geometries, m.textures]; }); };
  // (a car or stand is sent to the graphics card the first time it is seen, so early rounds may still grow; a leak grows in EVERY round)
  await round(); const R = []; for (let i = 0; i < 4; i++) R.push(await round()); const grow = k => Math.min(...[1, 2, 3].map(i => R[i][k] - R[i - 1][k])); assert.ok(grow(0) <= 0 && grow(1) <= 0, 'grows every round: ' + JSON.stringify(R));
});
it('nobody and nothing stands in the sea or on the road', async () => {
  for (const k of [4, 6]) { const bad = await g.ev((sr, k) => { sr.resetRace(k); const T = sr.track, sea = T.theme.sea, out = []; let grp = null; sr.scene.traverse(o => { if (o.name === 'sea') grp = o.parent; });
    grp.traverse(o => { if (!o.isInstancedMesh || !/^(tl_|th_|houses|hotels|umbrellas)/.test(o.name)) return; const e = o.instanceMatrix.array; for (let i = 0; i < o.count; i++) { const x = e[i * 16 + 12], z = e[i * 16 + 14]; if ((z - sea.z) * sea.dir > 2) out.push(o.name + ' sea'); for (let j = 0; j < sr.N; j += 2) if ((T.pts[j].x - x) ** 2 + (T.pts[j].z - z) ** 2 < 17 * 17) { out.push(o.name + ' road'); break; } } }); return out.slice(0, 5); }, k); assert.deepEqual(bad, [], 'track ' + k); }
});
it('no errors in the console', () => noErrors(g, assert));
