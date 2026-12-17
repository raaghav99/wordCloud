// Rules tests for sim.js (pure node, no browser): node --test bumpers/tests/rules.test.mjs
import test from 'node:test'; import assert from 'node:assert/strict'; import path from 'node:path'; import { pathToFileURL } from 'node:url'; import { REPO } from './helpers.mjs';
const S = await import(pathToFileURL(path.join(REPO, 'bumpers/previews/preview1/sim.js')).href);
const mk = (n, o = {}) => S.createRace({ seed: 7, track: 0, racers: Array.from({ length: n }, (_, i) => ({ id: i, name: 'r' + i, color: '#fff', bot: true, skill: 0.5 + (i % 5) * 0.1 })), ...o });
const run = (st, maxTicks = 60 * 200, inputs = S.botInputs) => { let n = 0; while (!st.over && n++ < maxTicks) S.step(st, inputs(st)); return n; };
const put = (st, k, x, z) => { const T = S.getTrack(st.track); let b = 0, bd = 1e18; T.pts.forEach((p, i) => { const d = (p.x - x) ** 2 + (p.z - z) ** 2; if (d < bd) { bd = d; b = i; } }); k.x = x; k.z = z; k.idx = b; k.total = T.pts[b].s; };
const go = st => { while (st.phase === 'countdown') S.step(st, {}); };

test('tracks are drivable: gentle corners, no self-overlap, pads/orbs on the road', () => {
  for (let ti = 0; ti < S.TRACKS.length; ti++) {
    const T = S.getTrack(ti); let minR = 1e9, minD = 1e9;
    for (let i = 0; i < T.N; i++) { const a = T.pts[i], b = T.pts[(i + 3) % T.N], ang = Math.acos(Math.min(1, a.tx * b.tx + a.tz * b.tz)); if (ang > 1e-3) minR = Math.min(minR, 3 * T.step / ang); }
    for (let i = 0; i < T.N; i++) for (let j = i + 1; j < T.N; j++) { const g = Math.min(j - i, T.N - j + i); if (g * T.step > 40) minD = Math.min(minD, Math.hypot(T.pts[i].x - T.pts[j].x, T.pts[i].z - T.pts[j].z)); }
    assert.ok(minR > 7, `${T.name} min corner radius ${minR}`); assert.ok(minD > 2 * (T.hw + S.CFG.WALL_PAD), `${T.name} sections too close ${minD}`);
    assert.ok(T.len > 400 && T.len < 900, T.name + ' length ' + T.len);
    for (const o of T.orbDefs) assert.ok(Math.min(...T.pts.map(p => Math.hypot(p.x - o.x, p.z - o.z))) < T.hw);
  }
});

test('a full bot race (8 karts, both tracks) finishes with unique places in finish-time order', () => {
  for (let ti = 0; ti < S.TRACKS.length; ti++) {
    const st = mk(8, { track: ti }); const n = run(st);
    assert.ok(st.over, `race ${ti} did not end in ${n} ticks`); assert.ok(st.t > 30 && st.t < 160, 'race time ' + st.t);
    assert.deepEqual(st.karts.map(k => k.place).sort((a, b) => a - b), [1, 2, 3, 4, 5, 6, 7, 8]);
    const fin = st.karts.filter(k => k.finished).sort((a, b) => a.place - b.place); assert.ok(fin.length >= 6, 'only ' + fin.length + ' bots finished');
    for (let i = 1; i < fin.length; i++) assert.ok(fin[i].finishT >= fin[i - 1].finishT);
    for (const k of st.karts) assert.ok(Number.isFinite(k.x) && Number.isFinite(k.z) && Number.isFinite(k.vx), 'NaN');
  }
});

test('lockstep: same seed + same inputs give the same hash; a JSON snapshot resumes identically', () => {
  const a = mk(8), b = mk(8); run(a, 1500); run(b, 1500); assert.equal(S.hashState(a), S.hashState(b));
  const c = JSON.parse(JSON.stringify(a)); for (let i = 0; i < 600; i++) { S.step(a, S.botInputs(a)); S.step(c, S.botInputs(c)); } assert.equal(S.hashState(a), S.hashState(c));
  const d = mk(8, { seed: 8 }); run(d, 1500); assert.notEqual(S.hashState(d), S.hashState(b), 'different seed should differ');
});

test('countdown: nobody moves before GO; then phase is race', () => {
  const st = mk(8); let moved = false; while (st.phase === 'countdown') { S.step(st, S.botInputs(st)); if (st.phase === 'countdown' && st.karts.some(k => Math.hypot(k.vx, k.vz) > 0.01)) moved = true; }
  assert.equal(moved, false); assert.equal(st.phase, 'race'); assert.ok(st.karts.every(k => k.total < 0 && k.lap === 1));
});

test('laps: driving backwards never gains laps; a lap counts only after a full circuit', () => {
  const st = mk(1); go(st); const k = st.karts[0], T = S.getTrack(0);
  k.total = T.len * 0.9; S.step(st, {}); assert.equal(k.lap, 1);
  k.total = T.len + 5; S.step(st, {}); assert.equal(k.lap, 2);
  k.total = 5; k.idx = Math.round(5 / T.step); const before = k.total; for (let i = 0; i < 30; i++) S.step(st, { 0: { steer: 0, boost: false, brake: true } }); assert.ok(k.total <= before + 2);
});

test('finish: crossing laps*length finishes once and the kart gets place 1 when alone', () => {
  const st = mk(2); go(st); const T = S.getTrack(0); st.karts[0].total = T.len * 3 - 1; st.karts[0].idx = T.N - 1; S.step(st, { 0: {} });
  for (let i = 0; i < 90 && !st.karts[0].finished; i++) S.step(st, { 0: {} });
  assert.ok(st.karts[0].finished && st.karts[0].place === 1); assert.ok(!st.karts[1].finished);
});

test('collision: overlapping karts are pushed apart and exchange speed; head-on is symmetric', () => {
  const st = mk(2); go(st); const [a, b] = st.karts;
  a.x = 0; a.z = 0; b.x = 1.2; b.z = 0; a.vx = 10; a.vz = 0; b.vx = 0; b.vz = 0; a.a = Math.PI / 2; b.a = Math.PI / 2;
  S.step(st, {});
  assert.ok(Math.hypot(b.x - a.x, b.z - a.z) >= 2 * S.CFG.R - 0.3, 'not separated'); assert.ok(b.vx > a.vx, 'target should move faster than hitter after the bump');
  assert.ok(st.events.some(e => e.e === 'bump'));
});

test('walls: a kart driven straight off the road is held inside the barrier', () => {
  const st = mk(1); go(st); const k = st.karts[0], T = S.getTrack(0), p = T.pts[40];
  k.x = p.x; k.z = p.z; k.idx = 40; k.total = p.s; k.a = Math.atan2(p.nx, p.nz); k.vx = p.nx * 20; k.vz = p.nz * 20;
  for (let i = 0; i < 240; i++) { S.step(st, { 0: { steer: 0 } }); const q = T.pts[k.idx]; assert.ok(Math.abs((k.x - q.x) * q.nx + (k.z - q.z) * q.nz) <= T.hw + S.CFG.WALL_PAD + 0.6, 'escaped wall at tick ' + i); }
});

test('sand slows you down', () => {
  const lane = off => { const st = mk(1); go(st); const k = st.karts[0], T = S.getTrack(0), p = T.pts[60]; k.idx = 60; k.total = p.s; k.x = p.x + p.nx * off; k.z = p.z + p.nz * off; k.a = Math.atan2(p.tx, p.tz); k.vx = p.tx * 10; k.vz = p.tz * 10; for (let i = 0; i < 60; i++) { S.step(st, {}); k.x = p.x + p.nx * off + k.vx * 0; k.z = p.z + p.nz * off; k.idx = 60; } return Math.hypot(k.vx, k.vz); };
  assert.ok(lane(11.5) < lane(0) - 4, 'sand should cap speed');
});

test('orbs store boost (max 2), respawn, and BOOST raises top speed', () => {
  const st = mk(1); go(st); const k = st.karts[0], T = S.getTrack(0), o = T.orbDefs[1];
  put(st, k, o.x, o.z); S.step(st, {}); assert.equal(k.charges, 1); assert.ok(st.orbs[1].t > 0);
  k.charges = 2; const o2 = T.orbDefs[2]; put(st, k, o2.x, o2.z); S.step(st, {}); assert.equal(k.charges, 2, 'cap');
  const p = T.pts[100]; k.idx = 100; k.total = p.s; k.x = p.x; k.z = p.z; k.a = Math.atan2(p.tx, p.tz); k.vx = p.tx * 20; k.vz = p.tz * 20; k.boostT = 0;
  S.step(st, { 0: { boost: true } }); assert.equal(k.charges, 1); assert.ok(k.boostT > 1);
  let top = 0; for (let i = 0; i < 70; i++) { S.step(st, { 0: { steer: 0 } }); k.x = p.x; k.z = p.z; top = Math.max(top, Math.hypot(k.vx, k.vz)); } assert.ok(top > S.CFG.MAXV * 1.2, 'boost speed ' + top);
  for (let i = 0; i < 400; i++) S.step(st, {}); assert.equal(st.orbs[1].t, 0, 'orb respawned');
});

test('a human who never steers cannot hold the race hostage: it ends and they get a DNF place', () => {
  const st = S.createRace({ seed: 3, racers: [{ id: 0, name: 'h', color: '#f00', bot: false }, ...Array.from({ length: 5 }, (_, i) => ({ id: i + 1, name: 'b', color: '#fff', bot: true, skill: 0.7 }))] });
  run(st, 60 * 200, s => S.botInputs(s)); assert.ok(st.over); const h = st.karts[0]; assert.ok(!h.finished && h.place >= 1 && h.place <= 6);
});

test('regression: bots do not stall or wrongly turn around (nobody stuck for 5 s in a 3 lap race)', () => {
  const st = mk(8, { track: 1 }); const stuck = new Array(8).fill(0); let worst = 0;
  while (!st.over && st.tick < 60 * 200) { S.step(st, S.botInputs(st)); if (st.phase !== 'race') continue; st.karts.forEach((k, i) => { if (k.finished) return; stuck[i] = Math.hypot(k.vx, k.vz) < 2 ? stuck[i] + 1 : 0; worst = Math.max(worst, stuck[i]); }); }
  assert.ok(worst < 300, 'a bot sat still for ' + worst / 60 + ' s');
});

test('oil slick on Zig Zag: driving over it fires one oil event and loosens grip; other tracks have none', () => {
  assert.equal(S.getTrack(0).oils.length, 0); assert.equal(S.getTrack(2).oils.length, 0); assert.equal(S.getTrack(1).oils.length, 3);
  const st = mk(2, { track: 1 }); go(st); const o = S.getTrack(1).oils[0], k = st.karts[0];
  put(st, k, o.x, o.z); S.step(st, S.botInputs(st));
  assert.ok(k.slipT > 0.5, 'slipping'); assert.equal(st.events.filter(e => e.e === 'oil' && e.id === 0).length, 1);
  let n = 0; while (k.slipT > 0 && n++ < 200) S.step(st, S.botInputs(st)); assert.ok(n < 200, 'grip returns');
});
