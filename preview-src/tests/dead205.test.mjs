// ON12: dead reckoning. Where a friend's car is drawn while messages come late, bunched up or not at all.
// The game's own code (remoteTarget, states, the easing) is taken out of game.js and fed with a made-up drive over made-up networks. No browser: about a second.
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs'; import vm from 'node:vm'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const SRC = fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'game.js'), 'utf8').replace(/\r/g, '');
const grab = (a, b) => { const i = SRC.indexOf(a), j = SRC.indexOf(b, i); assert.ok(i >= 0 && j > i, 'not found in game.js: ' + a); return SRC.slice(i, j); };
const DT = 1000 / 60;
function game() {
  const ctx = vm.createContext({ Math, Number, Infinity, angDiff: (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b)), mpRtt: () => 100, performance: { now: () => ctx.now }, now: 0, fastShift: () => null, tellLate: () => {}, mp: { id: 'me', raceId: 1 }, remotes: new Map(), OUT: {} });
  vm.runInContext(`let goZero = 0; const NW = { quiet: 0 }, netJump = () => {}; ${grab('function lagOf', 'const NET_HZ')} ${grab('const NET_HZ', 'const models')} ${grab('const lerpAng', '// how long a car has been')}
    OUT.recv = list => { const t = performance.now(); ${grab('    for (const [id, x, z, h, vf', '  },\n  finished(m)')} };
    OUT.step = (o, dt, hung = false) => { const g = remoteTarget(o, performance.now()); let r = o.r; ${grab('    if (!r || o.cut || hung)', '    car.visible = o.racing')} return { x: o.r.x, z: o.r.z, h: o.r.h, vf: g.vf, moving: g.moving }; };`, ctx);
  const o = { racing: true, snaps: [], r: null, off: null }; ctx.remotes.set('b', o); return { ctx, o };
}
// 60 s: straights at 58 to 60 m/s, bends at 36 to 42 m/s, braking in between
const ROAD = []; { let x = 0, z = 0, h = 0, v = 0; for (let t = 0; t < 60000; t += 5) { const k = Math.floor(t / 2500) % 4; v += Math.max(-22, Math.min(12, ([58, 42, 60, 36][k] - v) * 2)) * 0.005; h += [0, 0.55, 0, -0.75][k] * 0.005; x += Math.cos(h) * v * 0.005; z -= Math.sin(h) * v * 0.005; ROAD.push([x, z, h, v]); } }
const at = t => ROAD[Math.max(0, Math.min(ROAD.length - 1, Math.round(t / 5)))];
const report = (t, p = at(t)) => ['b', p[0], p[1], p[2], p[3], 0, 0, 0, 0, 0, 0, t];
const rng = s => () => (s = s * 16807 % 2147483647) / 2147483647;
/** base, jitter: ms one way; hold: this long nothing comes through, every so many ms, then all at once (as TCP does); lose: share of reports that never come */
function drive({ base = 45, jitter = 20, hold = 0, every = 1, lose = 0, hz = 10, seed = 5, both = null }) {
  const { ctx, o } = game(), rnd = rng(seed), mail = []; let last = 0;
  for (let t = 100; t < 59000; t += 1000 / hz) { let a = t + base + rnd() * jitter; if (hold && t % every < hold) a += hold - t % every; last = Math.max(last, a); if (rnd() >= lose) mail.push([last, report(t)]); }
  if (both) for (let t = 100; t < 59000; t += 50) if (rnd() >= both.lose) mail.push([t + both.base + rnd() * both.jitter, report(t)]);
  mail.sort((a, b) => a[0] - b[0]);
  const out = { n: 0, halts: 0, slow: 0, back: 0, err: [], jolt: [] }; let k = 0, prev = null, was = false, pv = null;
  for (let t = 0; t < 58000; t += DT) {
    ctx.now = t; while (k < mail.length && mail[k][0] <= t) ctx.OUT.recv([mail[k++][1]]); if (!o.snaps.length) continue;
    const r = ctx.OUT.step(o, DT / 1000), p = at(t);
    if (prev && t > 6000) { const v = ((r.x - prev.x) * Math.cos(p[2]) - (r.z - prev.z) * Math.sin(p[2])) * 1000 / DT, slow = v < p[3] / 2; out.n++; if (slow) out.slow++; if (slow && !was) out.halts++; was = slow; if (v < -1) out.back++; out.err.push(Math.hypot(r.x - p[0], r.z - p[1])); if (pv !== null) out.jolt.push(Math.abs(v - pv)); pv = v; }
    prev = r;
  }
  for (const l of [out.err, out.jolt]) l.sort((a, b) => a - b); const q = (l, f) => l[Math.floor(l.length * f)]; return { halts: out.halts, slow: out.slow / out.n, back: out.back, mid: q(out.err, 0.5), far: q(out.err, 0.95), jolt: q(out.jolt, 0.99) };
}
const say = r => JSON.stringify(r, (k, v) => typeof v === 'number' ? Math.round(v * 1000) / 1000 : v);
describe('ON12: a friend\'s car drives on between the messages', () => {
  it('ON12: good network, where it really is, evenly', () => { const r = drive({}); assert.ok(r.halts === 0 && r.back === 0 && r.mid < 1 && r.far < 2 && r.jolt < 5, say(r)); });
  it('mobile data, half a second of nothing every 3 s: no stop and go', () => { const r = drive({ base: 50, jitter: 50, hold: 500, every: 3000 }); assert.ok(r.halts === 0 && r.back === 0 && r.far < 4 && r.jolt < 8, say(r)); });
  it('0.8 s of nothing every 4 s: hardly ever slow, no jump', () => { const r = drive({ base: 50, jitter: 60, hold: 800, every: 4000 }); assert.ok(r.slow < 0.02 && r.back === 0 && r.far < 8 && r.jolt < 8, say(r)); });
  it('every fifth report lost, and strong jitter: no stop', () => { for (const seed of [5, 77, 4242]) { const r = drive({ base: 40, jitter: 140, lose: 0.2, seed }); assert.ok(r.halts === 0 && r.back === 0 && r.mid < 2, seed + say(r)); } });
  it('the direct line fills the holes of the room, also when a third of it gets lost', () => { const r = drive({ base: 50, jitter: 60, hold: 800, every: 4000, both: { base: 20, jitter: 15, lose: 0.33 } }); assert.ok(r.halts === 0 && r.back === 0 && r.far < 2 && r.jolt < 6, say(r)); });
  it('silence: it slows down evenly and stands after two seconds, on the way it was going, and never starts again by itself', () => {
    const { ctx, o } = game(), t0 = 20000, p = at(t0); for (let t = t0 - 500; t <= t0; t += 100) { ctx.now = t + 45; ctx.OUT.recv([report(t)]); ctx.OUT.step(o, 0.1); }
    let prev = null, v0 = null; const v = []; for (let t = t0 + 45; t < t0 + 4000; t += DT) { ctx.now = t; const r = ctx.OUT.step(o, DT / 1000); if (prev) v.push([t - t0, Math.hypot(r.x - prev.x, r.z - prev.z) * 1000 / DT, r.vf, r.moving]); prev = r; }
    v0 = v[5][1]; const when = ms => v.find(x => x[0] >= ms); assert.ok(Math.abs(when(350)[1] - v0) < 3, 'full speed at first'); assert.ok(when(1200)[1] > v0 * 0.3 && when(1200)[1] < v0 * 0.8, 'half way ' + when(1200)); for (let i = 1; i < v.length; i++) assert.ok(Math.abs(v[i][1] - v[i - 1][1]) < 3, 'no sudden stop: ' + v[i - 1] + ' > ' + v[i]);
    const e = when(2300); assert.ok(e[1] < 1 && e[2] === 0 && e[3] === false, 'stands: ' + e); assert.ok(v.at(-1)[1] < 0.05); assert.ok(Math.hypot(prev.x - p[0], prev.z - p[1]) < p[3] * 1.5, 'not far beyond');
  });
  it('the friend really stops (a crash) during a gap: brought back without shooting off', () => {
    const { ctx, o } = game(), S = [0, 0, 0, 50]; let x = 0; for (let t = 0; t <= 1000; t += 100) { x = t * 0.05; ctx.now = t + 45; ctx.OUT.recv([report(t, [x, 0, 0, 50])]); ctx.OUT.step(o, 0.1); }
    let far = 0, r; for (let t = 1045; t < 4000; t += DT) { ctx.now = t; if (t > 1845) ctx.OUT.recv([report(Math.round(t - 45), [x, 0, 0, 0])]); r = ctx.OUT.step(o, DT / 1000); far = Math.max(far, r.x - x); } assert.ok(far < 50, 'went on for ' + far); assert.ok(Math.abs(r.x - x) < 0.5, 'ends where the friend stands: ' + (r.x - x)); void S;
  });
});
