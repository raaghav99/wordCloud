// CR6 and SM6 in ACCEPTANCE.md: a rival you hit needs time to recover; tyre smoke goes over and around cars, and a rival that slides smokes too.
import { it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame, noErrors } from './helpers.mjs';
let env, g; before(async () => { env = await startEnv(); g = await openGame(env, { query: 'detail=low', quick: 50 }); await g.ev(sr => { Object.assign(sr.settings, { nolimit: false, laps: 5, auto: false }); sr.resetRace(5); }); for (let i = 0; i < 200 && await g.ev(sr => sr.state.mode) !== 'racing'; i++) await g.sim(0.25); }); after(() => env.close());
// one rival at 45 m/s on the straight, you `diff` faster behind it (null = nobody hits it); then you are gone. Returns its speed every tenth of a second
const run = (diff, ms = 16.7, second = false) => g.ev((sr, [diff, ms, second]) => { const { player: p, track: T, ais, N } = sr, i = 146, c = T.pts[i], d = T.tans[i], a = ais[0], own = 45 + (diff || 0), out = [];
  ais.forEach((q, k) => Object.assign(q, { prog: i + (k ? N / 2 + 15 * k : 4.7 / T.spacing), lat: 0, side: 0, speed: 45, mistake: 0, stun: 0, daze: 0, vlat: 0, yaw: 0, spin: 0, touch: 0, out: false, fly: null, finished: false })); a.mesh.hits = 0; a.mesh.wheelsOff = 0; a.mesh.hurt = 0;
  if (second) Object.assign(ais[1], { prog: a.prog - 5.6 / T.spacing, speed: 60 });
  const away = () => { const j = (Math.round(a.prog - 50 / T.spacing) + N) % N; Object.assign(p, { x: T.pts[j].x, z: T.pts[j].z, h: Math.atan2(-T.tans[j].z, T.tans[j].x), vx: T.tans[j].x * 45, vz: T.tans[j].z * 45, idx: j, prog: a.prog - 50 / T.spacing, damage: 0 }); };
  if (diff == null) away(); else Object.assign(p, { x: c.x, z: c.z, h: Math.atan2(-d.z, d.x), vx: d.x * own, vz: d.z * own, idx: i, prog: i, lat: 0, damage: 0, hitT: 0, started: true, steer: 0, flip: null });
  let hit = diff == null, smokeMax = 0, swing = 0, t = 0, next = 0; const real = Math.random; Math.random = () => 0.5;   // (no odd mistake of the driver)
  try { while (t < 16) { window.__tick(1, ms); t += ms / 1000; if (a.touch > 0 || a.stun > 0) hit = true; if (hit) away(); a.mesh.hurt = 0; a.mesh.wheelsOff = 0; if (t > 1.5) swing = Math.max(swing, Math.abs(a.yaw)); let n = 0; for (let q = 0; q < sr.smoke.n; q++) if (sr.smoke.life[q] > 0 && sr.smoke.by[q] === 2) n++; smokeMax = Math.max(smokeMax, n); if (t >= next) { out.push([+a.speed.toFixed(1), a.prog]); next += 0.1; } } } finally { Math.random = real; }
  return { v: out, hit, smokeMax, swing, end: [a.stun, a.daze || 0, a.yaw], fin: [a.x, a.z, a.speed].every(Number.isFinite) }; }, [diff, ms, second]);
// (compared with the speed of the car nobody hit at the same PLACE: after a crash it reaches the corners later)
const at = (free, prog) => (free.v.find(x => x[1] >= prog) || free.v.at(-1))[0];
const back = (r, free) => { let last = -1; r.v.forEach(([v, prog], k) => { if (v < at(free, prog) * 0.93) last = k; }); return (last + 1) / 10; }, low = r => Math.min(...r.v.map(x => x[0]));
it('CR6: a hard hit costs a rival 4 to 10 s, a light touch less than 3, then it races as before', async t => {
  const free = await run(null), rows = []; for (const ms of [16.7, 50]) for (const [diff, lo, hi] of [[8, 0, 3], [14, 4, 10], [25, 4, 10]]) { const r = await run(diff, ms); rows.push({ diff, ms, lo, hi, s: back(r, free), low: low(r), r }); }
  for (const x of rows) t.diagnostic(`${Math.round(x.diff * 3.6)} km/h faster, ${x.ms} ms: ${x.s} s until it is fast again, slowest ${Math.round(x.low * 3.6)} km/h, swing ${(x.r.swing * 57).toFixed(0)} degrees, smoke ${x.r.smokeMax}`);
  for (const x of rows) { assert.ok(x.r.hit && x.r.fin, 'it was hit: ' + x.diff); assert.ok(x.s >= x.lo && x.s <= x.hi, `${x.diff} m/s, ${x.ms} ms: ${x.s} s, wanted ${x.lo} to ${x.hi}`); assert.ok(x.r.end.every(e => Math.abs(e) < 0.05), 'all over at the end: ' + x.r.end); }
  assert.ok(rows.filter(x => x.diff > 10).every(x => x.r.smokeMax >= 8), 'a hard hit smokes');
});
it('CR6: rivals that touch each other are not slowed by it', async () => { const r = await run(null, 16.7, true); assert.equal(await g.ev(sr => Math.max(...sr.ais.map(a => a.daze || 0))), 0); assert.ok(r.fin); });
it('SM6: no puff stands inside a car that drives through smoke, and its own smoke is left alone', async t => {
  for (const ms of [16.7, 50]) for (const who of ['rival', 'you']) { const r = await g.ev((sr, [ms, who]) => { const { player: p, track: T, ais, N, smoke: S } = sr, i = 146, a = ais[0], me = who === 'you', id = me ? 1 : 2; let inside = 0, seen = 0, own = 0, before = 0, worst = '';
      S.life.fill(0); S.live = 2; ais.forEach((q, k) => Object.assign(q, { prog: i + (k || me ? N / 2 + 15 * k : 0), lat: 0, side: 0, speed: 45, mistake: 0, stun: 0, daze: 0, vlat: 0, yaw: 0, spin: 0, touch: 0 }));
      const put = j => { const q = me ? j : j - 12; Object.assign(p, { x: T.pts[q].x, z: T.pts[q].z, h: Math.atan2(-T.tans[q].z, T.tans[q].x), vx: T.tans[q].x * 45, vz: T.tans[q].z * 45, idx: q, prog: q, damage: 0, flip: null }); }; put(i);
      for (let k = 0; k < 300; k++) { const j = i + 12 / T.spacing + k % 30 * 0.8 / T.spacing, m = Math.floor(j), n = T.nors[m], lat = (k % 11 - 5) * 0.3; S.pos[k*3] = T.pts[m].x + n.x * lat; S.pos[k*3+1] = 0.2 + (k % 7) * 0.15; S.pos[k*3+2] = T.pts[m].z + n.z * lat; S.vel[k*3] = S.vel[k*3+1] = S.vel[k*3+2] = 0; S.life[k] = S.max[k] = 6; S.base[k] = 1.5; S.grow[k] = 4; S.by[k] = k < 250 ? 9 : id; }
      for (let s = 0; s < 1.3; s += ms / 1000) { window.__tick(1, ms); const c = me ? { x: p.x, z: p.z, h: p.h } : a, fx = Math.cos(c.h), fz = -Math.sin(c.h);
        for (let k = 0; k < 300; k++) { if (!(S.life[k] > 0)) continue; const dx = S.pos[k*3] - c.x, dz = S.pos[k*3+2] - c.z, f = dx * fx + dz * fz, w = Math.abs(dz * fx - dx * fz), y = S.pos[k*3+1]; if (Math.abs(f) > 2.1 || w > 0.9) continue; if (k >= 250) { own++; continue; } seen++; if (y < (f > 0.9 ? 0.72 : 1.1)) { inside++; worst = [f, w, y].map(v => v.toFixed(2)).join(' '); } } }
      return { inside, seen, own, worst }; }, [ms, who]); t.diagnostic(`${who}, ${ms} ms: ${r.seen} puffs over the car, ${r.inside} inside`); assert.ok(r.seen > 15, 'the car met the smoke: ' + JSON.stringify(r)); assert.equal(r.inside, 0, `${who} ${ms}: ` + r.worst); assert.ok(r.own > 0, 'its own smoke is not moved'); } });
it('no errors', () => noErrors(g, assert));
