// Garage physics model: specOf() and estimate() invariants (pure functions, evaluated in the page).
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame, DEFAULT_BUILD } from './helpers.mjs';

let env, g;
before(async () => { env = await startEnv(); g = await openGame(env, { track: 1 }); });
after(async () => { await g.close(); await env.close(); });

const B = (o = {}) => ({ ...DEFAULT_BUILD, ...o });
/** specOf + estimate for an array of builds */
const calc = builds => g.ev((sr, bs) => bs.map(b => ({ s: sr.specOf(b), e: sr.estimate(b) })), builds);
const T100 = e => e.t100 == null ? Infinity : e.t100;

test('more wing angle: more downforce AND more drag, lower top speed', async () => {
  const [lo, mid, hi] = await calc([B({ wing: 0.1 }), B({ wing: 0.5 }), B({ wing: 0.9 })]);
  assert.ok(lo.s.Cl < mid.s.Cl && mid.s.Cl < hi.s.Cl, 'Cl must increase with wing');
  assert.ok(lo.s.Cd < mid.s.Cd && mid.s.Cd < hi.s.Cd, 'Cd must increase with wing');
  assert.ok(lo.s.top > mid.s.top && mid.s.top > hi.s.top, 'top speed multiplier must fall with wing');
  assert.ok(lo.e.top > hi.e.top, `estimated top speed: ${lo.e.top} vs ${hi.e.top}`);
  const d1 = mid.s.Cd - lo.s.Cd, d2 = hi.s.Cd - mid.s.Cd;
  assert.ok(d2 > d1, 'drag grows with the SQUARE of wing angle (convex)');
});

test('very long gearing lowers acceleration; short gearing accelerates harder', async () => {
  const [short, mid, long] = await calc([B({ gearing: 0.05 }), B({ gearing: 0.5 }), B({ gearing: 1 })]);
  assert.ok(short.s.gearTq > mid.s.gearTq && mid.s.gearTq > long.s.gearTq, 'torque multiplier falls with longer gearing');
  assert.ok(short.s.gearScale < long.s.gearScale);
  assert.ok(T100(long.e) > T100(short.e), `0-100: long ${long.e.t100} vs short ${short.e.t100}`);
  assert.ok(T100(long.e) >= T100(mid.e), `0-100: long ${long.e.t100} vs mid ${mid.e.t100}`);
});

test('softer tyres: more grip, lower top speed; harder: more drift-friendly', async () => {
  const [hard, soft] = await calc([B({ tyre: 0 }), B({ tyre: 1 })]);
  assert.ok(soft.s.grip > hard.s.grip, 'grip'); assert.ok(soft.s.top < hard.s.top, 'top speed');
  assert.ok(soft.s.roll > hard.s.roll, 'rolling resistance'); assert.ok(soft.s.driftK < hard.s.driftK, 'drift factor: hard tyres slide longer');
});

test('turbo boost lowers 0-100 time and adds a little top speed, but adds lag', async () => {
  const [off, max] = await calc([B({ boost: 0 }), B({ boost: 1 })]);
  assert.ok(T100(max.e) < T100(off.e), `0-100: boost ${max.e.t100} vs none ${off.e.t100}`);
  assert.ok(max.s.lag > off.s.lag); assert.ok(max.s.top > off.s.top);
});

test('locked diff: less grip, longer drifts', async () => {
  const [open, locked] = await calc([B({ diff: 0 }), B({ diff: 1 })]);
  assert.ok(locked.s.grip < open.s.grip); assert.ok(locked.s.driftK < open.s.driftK);
});

test('ride height: ground effect (low = more downforce, less drag); below 0.2 porpoising factor > 0, none at/above 0.2', async () => {
  const rs = [0, 0.05, 0.1, 0.19, 0.2, 0.5, 1];
  const out = await calc(rs.map(ride => B({ ride })));
  for (let i = 0; i < rs.length; i++) {
    if (rs[i] < 0.2) assert.ok(out[i].s.porp > 0, `ride ${rs[i]} should porpoise, porp=${out[i].s.porp}`);
    else assert.equal(out[i].s.porp, 0, `ride ${rs[i]} must not porpoise`);
    assert.ok(out[i].s.porp >= 0 && out[i].s.porp <= 1);
  }
  assert.equal(out[0].s.porp, 1);
  assert.ok(out[0].s.Cl > out[6].s.Cl, 'lower ride = more downforce'); assert.ok(out[0].s.Cd < out[6].s.Cd, 'lower ride = less drag');
});

test('gearbox type effects: CVT -3% accel, manual +4%, auto baseline', async () => {
  const [a, c, m] = await calc(['auto', 'cvt', 'manual'].map(gearbox => B({ gearbox })));
  assert.equal(a.s.accel, 1); assert.ok(Math.abs(c.s.accel - 0.97) < 1e-9); assert.ok(Math.abs(m.s.accel - 1.04) < 1e-9);
});

test('specOf / estimate are finite and sane on a grid over the whole 0..1 range of every slider and every gearbox', async () => {
  const r = await g.ev(sr => {
    const vals = [0, 0.25, 0.5, 0.75, 1], bad = [], keys = ['wing', 'ride', 'gearing', 'tyre', 'diff', 'boost'];
    let n = 0, minTop = 1e9, maxTop = 0, maxT100 = 0, nullT100 = 0;
    const walk = (k, b) => {
      if (k === keys.length) {
        for (const gearbox of ['auto', 'manual', 'cvt']) {
          const bb = { ...b, gearbox, paint: 0 }; n++;
          const s = sr.specOf(bb), e = sr.estimate(bb);
          for (const [name, v] of Object.entries(s)) if (!Number.isFinite(v)) bad.push(`specOf.${name}=${v} @${JSON.stringify(bb)}`);
          if (!(s.Cl > 0 && s.Cd > 0 && s.top > 0 && s.grip > 0 && s.lag > 0 && s.gearScale > 0 && s.gearTq > 0 && s.driftK > 0 && s.accel > 0)) bad.push('non-positive spec @' + JSON.stringify(bb));
          if (!Number.isFinite(e.top) || e.top <= 0) bad.push(`estimate.top=${e.top} @${JSON.stringify(bb)}`);
          if (e.t100 != null && (!Number.isFinite(e.t100) || e.t100 <= 0)) bad.push(`estimate.t100=${e.t100} @${JSON.stringify(bb)}`);
          if (e.t100 == null) nullT100++; else maxT100 = Math.max(maxT100, e.t100);
          minTop = Math.min(minTop, e.top); maxTop = Math.max(maxTop, e.top);
          if (bad.length > 10) return;
        }
        return;
      }
      for (const v of vals) walk(k + 1, { ...b, [keys[k]]: v });
    };
    walk(0, {});
    return { n, bad: bad.slice(0, 10), minTop, maxTop, maxT100, nullT100 };
  });
  assert.deepEqual(r.bad, [], 'non-finite / invalid outputs');
  assert.equal(r.n, 5 ** 6 * 3);
  assert.ok(r.minTop > 50 && r.maxTop < 500, `estimated top speeds out of range: ${r.minTop}..${r.maxTop} km/h`);
});

test('estimate() for the default build gives plausible numbers (regression anchor)', async () => {
  const [d] = await calc([B()]);
  assert.ok(d.e.top > 150 && d.e.top < 260, 'top speed km/h ' + d.e.top);
  assert.ok(d.e.t100 > 0.8 && d.e.t100 < 12, '0-100 s ' + d.e.t100);
});

test('specOf is finite at the all-zero and all-one extreme corners', async () => {
  const [lo, hi] = await calc([B({ wing: 0, ride: 0, gearing: 0, tyre: 0, diff: 0, boost: 0 }), B({ wing: 1, ride: 1, gearing: 1, tyre: 1, diff: 1, boost: 1 })]);
  for (const x of [lo, hi]) for (const v of Object.values(x.s)) assert.ok(Number.isFinite(v));
});
