// UNIT: vehicle physics (physics.js, preview 202 on). Pure Node, no browser. Skipped for previews that have no physics.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const file = new URL('../physics.js', import.meta.url);
const P = fs.existsSync(file) ? await import(file) : null;
const unit = (name, fn) => test(name, { skip: !P && 'this preview has no physics.js' }, fn);
const DT = 1 / 240;
const env = (o = {}) => ({ vmax: 70, vtop: 68, power: 1, mu: 1, ClA: 2.2, handling: 1, slideK: 1, ...o });
const sp = p => Math.hypot(p.vx, p.vz), slipDeg = s => Math.abs(Math.atan2(s.vl, s.vf)) * 57.3;
function run(c, secs, ctl, e = env(), pose = { h: 0, vx: 0, vz: 0 }, s = P.newState(), each) {
  for (let t = 0; t < secs; t += DT) { P.step(c, s, pose, typeof ctl === 'function' ? ctl(t, s, pose) : ctl, e, DT); if (each?.(t, s, pose) === false) break; }
  return { s, pose };
}
const cars = () => Object.entries(P.SPECS);
const gas = { steer: 0, drive: 1, brake: 0 };

unit('every car: 0-100 km/h in 1.5 to 6 s and levels off at its top speed', () => {
  for (const [id, c] of cars()) {
    let t100 = 99; run(c, 12, gas, env(), undefined, undefined, (t, s) => s.vf < 27.8 || ((t100 = t), false));
    assert.ok(t100 > 1.5 && t100 < 6, `${id} 0-100 ${t100}`);
    const top = sp(run(c, 60, gas).pose); assert.ok(Math.abs(top - 68) < 1.5, `${id} top ${top}`);
  }
});
unit('every car: corners at 1.2 to 3.4 g and stops from 100 km/h in 14 to 40 m', () => {
  for (const [id, c] of cars()) {
    let g = 0, n = 0;
    run(c, 6, (t, s, p) => ({ steer: 1, drive: sp(p) < 30 ? 1 : 0.2, brake: 0 }), env(), { h: 0, vx: 30, vz: 0 }, undefined, (t, s, p) => { if (t > 3) { g += Math.abs(s.r) * sp(p) / 9.81; n++; } });
    assert.ok(g / n > 1.2 && g / n < 3.4, `${id} skid ${g / n} g`);
    let d = 0; run(c, 6, { steer: 0, drive: 0, brake: 1 }, env(), { h: 0, vx: 27.8, vz: 0 }, undefined, (t, s, p) => (s.vf > 0.5 ? (d += sp(p) * DT, true) : false));
    assert.ok(d > 14 && d < 40, `${id} stops in ${d} m`);
  }
});
unit('every car: handbrake drift holds a slip angle, then straightens when released', () => {
  for (const [id, c] of cars()) {
    let beta = 0; const d = run(c, 2, { steer: 1, drive: 1, brake: 0, hand: true }, env(), { h: 0, vx: 35, vz: 0 }, undefined, (t, s) => { if (t > 1) beta = Math.max(beta, slipDeg(s)); });
    assert.ok(beta > 18 && beta < 50, `${id} drift angle ${beta}`);
    const r = run(c, 2, gas, env(), d.pose, d.s); assert.ok(slipDeg(r.s) < 4 && Math.abs(r.s.r) < 0.1, `${id} recovers: ${slipDeg(r.s)}`);
  }
});
unit('every car: stable after a flick at speed and when braking in a turn', () => {
  for (const [id, c] of cars()) {
    const fl = run(c, 4, t => ({ steer: t < 0.5 ? 1 : t < 1 ? -1 : 0, drive: 1, brake: 0 }), env(), { h: 0, vx: 65, vz: 0 });
    assert.ok(Math.abs(fl.s.r) < 0.08 && Math.abs(fl.s.vl) < 1.5, `${id} flick r=${fl.s.r}`);
    const st = P.newState(), p = { h: 0, vx: 30, vz: 0 }; let worst = 0;
    run(c, 1, { steer: 1, drive: 1, brake: 0 }, env(), p, st);
    run(c, 1.5, { steer: 1, drive: 0, brake: 1 }, env(), p, st, (t, s) => { if (s.vf > 8) worst = Math.max(worst, slipDeg(s)); });
    assert.ok(worst < 45, `${id} brake in turn slip ${worst}`);
  }
});
unit('regressions: launch at full lock, throttle stops reversing, grass is not a wall, handbrake slows', () => {
  for (const [id, c] of cars()) {
    const launch = sp(run(c, 3, { steer: 1, drive: 1, brake: 0 }).pose); assert.ok(launch > 6, `${id} stuck at ${launch} m/s`);
    assert.ok(run(c, 2, gas, env(), { h: 0, vx: -10, vz: 0 }).pose.vx > 0, id + ' keeps reversing');
    const grass = sp(run(c, 0.5, gas, env({ vmax: 26, vtop: 70, rollK: 9 }), { h: 0, vx: 60, vz: 0 }).pose); assert.ok(grass > 55, `${id} grass ${grass}`);
    const hb = sp(run(c, 2, { steer: 0, drive: 0, brake: 0, hand: true }, env(), { h: 0, vx: 8, vz: 0 }).pose); assert.ok(hb < 3, `${id} handbrake ${hb}`);
  }
});
const E = o => 0.5 * o.m * (o.vx ** 2 + o.vz ** 2) + 0.5 * P.inertia(o.m) * o.r ** 2;
const body = o => ({ h: 0, vx: 0, vz: 0, r: 0, m: 1250, ...o });
for (const [name, a, b] of [['rear-end', { x: -4.3, z: 0, vx: 30 }, { x: 0, z: 0, vx: 15 }], ['side swipe', { x: 0.5, z: 1.9, h: 0.05, vx: 40, vz: -3 }, { x: 0, z: 0, vx: 38, m: 1700 }], ['T-bone', { x: 1.2, z: 3.1, h: Math.PI / 2, vz: -20, m: 1995 }, { x: 0, z: 0, m: 950 }]])
  unit(`collision ${name}: detected, momentum kept, no energy gained`, () => {
    const A = body(a), B = body(b), ct = P.boxContact(A, B); assert.ok(ct, 'contact found');
    const mom = () => [A.m * A.vx + B.m * B.vx, A.m * A.vz + B.m * B.vz], p0 = mom(), e0 = E(A) + E(B);
    assert.ok(P.impulse(A, B, ct).speed > 0);
    assert.ok(Math.hypot(mom()[0] - p0[0], mom()[1] - p0[1]) < 1e-6); assert.ok(E(A) + E(B) <= e0 + 1e-6);
  });
unit('crash damage: none for a tap, grows with severity; bumpers bounce less the harder the hit', () => {
  assert.equal(P.crashDamage(2), 0); assert.ok(P.crashDamage(6) > 0); assert.ok(P.crashDamage(14) > P.crashDamage(6));
  assert.ok(P.restitution(1) > P.restitution(8)); assert.ok(P.restitution(40) >= 0.1);
});
