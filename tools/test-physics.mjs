// node tools/test-physics.mjs  — measures preview202/physics.js like a road test
import * as P from '../preview202/physics.js';
const DT = 1 / 240;
const env = (c, o = {}) => ({ vmax: 70, power: 1, mu: 1, ClA: 2.2, handling: 1, slideK: 1, ...o });
function run(c, secs, ctl, e = env(c), pose = { h: 0, vx: 0, vz: 0 }, s = P.newState(), each) {
  for (let t = 0; t < secs; t += DT) { P.step(c, s, pose, typeof ctl === 'function' ? ctl(t, s, pose) : ctl, e, DT); if (each && each(t, s, pose) === false) return { t, s, pose }; }
  return { t: secs, s, pose };
}
const sp = p => Math.hypot(p.vx, p.vz), fail = [];
const check = (name, ok) => { if (!ok) fail.push(name); };
console.log('car       0-100  top    skid(g)  stop100(m) drift(deg) driftSpd lap-in-turn');
for (const [id, c] of Object.entries(P.SPECS)) {
  const t100 = run(c, 12, { steer: 0, drive: 1, brake: 0 }, env(c), undefined, undefined, (t, s) => s.vf < 27.8).t;
  const top = sp(run(c, 60, { steer: 0, drive: 1, brake: 0 }).pose);
  // skidpad at ~30 m/s, full lock, throttle holding speed
  let g = 0, n = 0;
  run(c, 6, (t, s, p) => ({ steer: 1, drive: sp(p) < 30 ? 1 : 0.2, brake: 0 }), env(c), { h: 0, vx: 30, vz: 0 }, undefined, (t, s, p) => { if (t > 3) { g += Math.abs(s.r) * sp(p) / 9.81; n++; } });
  let d = 0; run(c, 6, { steer: 0, drive: 0, brake: 1 }, env(c), { h: 0, vx: 27.8, vz: 0 }, undefined, (t, s, p) => { if (s.vf <= 0.5) return false; d += sp(p) * DT; });
  let beta = 0; const dr = run(c, 2, { steer: 1, drive: 1, brake: 0, hand: true }, env(c), { h: 0, vx: 35, vz: 0 }, undefined, (t, s) => { if (t > 1) beta = Math.max(beta, Math.abs(Math.atan2(s.vl, s.vf)) * 57.3); });
  // recovery: let go after the drift, the car must straighten
  const rec = run(c, 2, { steer: 0, drive: 1, brake: 0 }, env(c), dr.pose, dr.s);
  const off = Math.abs(Math.atan2(rec.s.vl, rec.s.vf)) * 57.3;
  console.log(id.padEnd(9), t100.toFixed(1).padStart(5), (top * 3.6).toFixed(0).padStart(5), (g / n).toFixed(2).padStart(7), d.toFixed(0).padStart(9), beta.toFixed(0).padStart(10), (sp(dr.pose) * 3.6).toFixed(0).padStart(8), off.toFixed(1).padStart(8));
  check(id + ' 0-100', t100 > 1.5 && t100 < 6); check(id + ' top', Math.abs(top - 68) < 1.5); check(id + ' skid', g / n > 1.2 && g / n < 2.6);
  check(id + ' brake', d > 14 && d < 40); check(id + ' drift', beta > 18 && beta < 50); check(id + ' recover', off < 4 && Math.abs(rec.s.r) < 0.1);
  // hands off at top speed must stay straight; a flick of the wheel at speed must not spin it
  const fl = run(c, 4, t => ({ steer: t < 0.5 ? 1 : t < 1 ? -1 : 0, drive: 1, brake: 0 }), env(c), { h: 0, vx: 65, vz: 0 });
  check(id + ' flick', Math.abs(fl.s.r) < 0.08 && Math.abs(fl.s.vl) < 1.5);
}
for (const [id, c] of Object.entries(P.SPECS)) {
  const launch = sp(run(c, 3, { steer: 1, drive: 1, brake: 0 }).pose); check(id + ' launch at full lock (' + launch.toFixed(1) + ')', launch > 6);   // (a full-lock circle only holds about 8 m/s)
  let worst = 0;
  const st = P.newState(), p = { h: 0, vx: 30, vz: 0 }; run(c, 1, { steer: 1, drive: 1, brake: 0 }, env(c), p, st);
  run(c, 1.5, { steer: 1, drive: 0, brake: 1 }, env(c), p, st, (t, s) => { if (s.vf > 8) worst = Math.max(worst, Math.abs(Math.atan2(s.vl, s.vf)) * 57.3); });
  check(id + ' brake in turn (' + worst.toFixed(0) + ' deg)', worst < 40);
  const rev = run(c, 2, { steer: 0, drive: 1, brake: 0 }, env(c), { h: 0, vx: -10, vz: 0 }); check(id + ' stops reversing', rev.pose.vx > 0);
  const grass = run(c, 0.5, { steer: 0, drive: 1, brake: 0 }, env(c, { vmax: 26, vtop: 70, rollK: 9 }), { h: 0, vx: 60, vz: 0 }); check(id + ' grass is not a wall', sp(grass.pose) > 55);
  const hb = run(c, 2, { steer: 0, drive: 0, brake: 0, hand: true }, env(c), { h: 0, vx: 8, vz: 0 }); check(id + ' handbrake slows', sp(hb.pose) < 3);
}
// collisions conserve momentum and never add energy
const E = o => 0.5 * o.m * (o.vx ** 2 + o.vz ** 2) + 0.5 * P.inertia(o.m) * o.r ** 2;
for (const [name, A, B] of [
  ['rear-end', { x: -4.3, z: 0, h: 0, vx: 30, vz: 0, r: 0, m: 1250 }, { x: 0, z: 0, h: 0, vx: 15, vz: 0, r: 0, m: 1250 }],
  ['side swipe', { x: 0.5, z: 1.9, h: 0.05, vx: 40, vz: -3, r: 0, m: 1250 }, { x: 0, z: 0, h: 0, vx: 38, vz: 0, r: 0, m: 1700 }],
  ['T-bone', { x: 1.2, z: 3.1, h: Math.PI / 2, vx: 0, vz: -20, r: 0, m: 1995 }, { x: 0, z: 0, h: 0, vx: 0, vz: 0, r: 0, m: 950 }],
]) {
  const ct = P.boxContact(A, B); check(name + ' detected', !!ct); if (!ct) continue;
  const p0 = [A.m * A.vx + B.m * B.vx, A.m * A.vz + B.m * B.vz], e0 = E(A) + E(B), res = P.impulse(A, B, ct);
  const p1 = [A.m * A.vx + B.m * B.vx, A.m * A.vz + B.m * B.vz];
  check(name + ' momentum', Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) < 1e-6); check(name + ' energy', E(A) + E(B) <= e0 + 1e-6);
  console.log(name.padEnd(11), 'closing', res.speed.toFixed(1), 'm/s  dV', res.dvA.toFixed(1), '/', res.dvB.toFixed(1), ' spin', A.r.toFixed(2), '/', B.r.toFixed(2), ' damage', P.crashDamage(res.dvA).toFixed(2), '/', P.crashDamage(res.dvB).toFixed(2));
}
console.log(fail.length ? 'FAIL: ' + fail.join(', ') : 'ALL PASS');
