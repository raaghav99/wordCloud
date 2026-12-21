// node tools/lap-sim.mjs — a robot driver (keyboard-like: steer -1/0/1, throttle, brake) laps the real tracks with preview202's physics and
// the same corner-speed line the AI and the brake help use. Compares it with an AI car's pace. Rails are approximated at the car's centre.
import { readFileSync } from 'node:fs';
import * as THREE from '../vendor/three.module.js';
import * as PH from '../preview202/physics.js';
const world = readFileSync(new URL('../preview202/world.js', import.meta.url), 'utf8'), game = readFileSync(new URL('../preview202/game.js', import.meta.url), 'utf8');
const N = +/export const N = (\d+)/.exec(world)[1], HALF = 10;
const themes = [...world.matchAll(/name: '([^']+)', scale: ([\d.]+)[\s\S]*?ctrl: (\[\[[\s\S]*?\]\])\s*,?\s*\n/g)].map(m => ({ name: m[1], scale: +m[2], ctrl: JSON.parse(m[3].replace(/,\s*\]$/, ']')) }));
const cars = [...game.matchAll(/\{ id: '(\w+)', name: '[^']+'[\s\S]*?tune: (\{[^}]+\})/g)].map(m => ({ id: m[1], tune: Function('return ' + m[2])() }));
function trackOf(t) {
  const curve = new THREE.CatmullRomCurve3(t.ctrl.map(([x, z]) => new THREE.Vector3(x * t.scale, 0, z * t.scale)), true, 'centripetal'), pts = [], tans = [];
  for (let i = 0; i < N; i++) { pts.push(curve.getPointAt(i / N)); const g = curve.getTangentAt(i / N); g.y = 0; tans.push(g.normalize()); }
  return { pts, tans, spacing: curve.getLength() / N, len: curve.getLength() };
}
function line(T, C, ClA) {
  const n = N, v = new Float32Array(n), sp = T.spacing;
  for (let i = 0; i < n; i++) { const a = T.tans[(i - 6 + n) % n], b = T.tans[(i + 6) % n], turn = Math.abs(Math.atan2(a.x * b.z - a.z * b.x, a.x * b.x + a.z * b.z)); v[i] = Math.min(120, turn < 1e-3 ? 120 : PH.cornerSpeed(C, ClA, 12 * sp / turn * 0.9)); }
  for (let p = 0; p < 2; p++) for (let i = n - 1; i >= 0; i--) { const nx = v[(i + 1) % n]; v[i] = Math.min(v[i], Math.sqrt(nx * nx + 2 * PH.brakeDecel(C, ClA, nx) * 0.65 * sp)); }
  return v;
}
for (const th of [themes[0], themes[3]]) {
  const T = trackOf(th);
  console.log(`\n${th.name}: ${T.len.toFixed(0)} m\ncar        lap(s)  avg km/h  offroad%  rail  spins | AI lap(s)`);
  for (const car of cars) {
    const C = PH.specFor(car.id), tune = car.tune, Cl = 0.63 * 0.92 * tune.cl, ClA = 3.8 * Cl, vtop = 62 * tune.top, v = line(T, C, ClA);
    const env = { vmax: vtop * 1.03, vtop, mu: 1, power: tune.accel, ClA, handling: 1, slideK: 1 };
    const s = PH.newState(), p = { x: T.pts[0].x, z: T.pts[0].z, h: Math.atan2(-T.tans[0].z, T.tans[0].x), vx: 0, vz: 0 };
    let idx = 0, prog = 0, t = 0, steer = 0, off = 0, rail = 0, spins = 0, touching = false, spinning = false, lapT = [], last = 0; const dt = 1 / 120;
    while (t < 400 && lapT.length < 2) {
      const sp = Math.hypot(p.vx, p.vz), j = (idx + Math.round((8 + sp * 0.45) / T.spacing)) % N, q = T.pts[j];
      let e = Math.atan2(-(q.z - p.z), q.x - p.x) - p.h; e = Math.atan2(Math.sin(e), Math.cos(e));
      steer += ((e > 0.03 ? 1 : e < -0.03 ? -1 : 0) - steer) * Math.min(1, 8 * dt);
      const brake = sp > 15 && sp > v[idx] * 1.0;
      env.pull = 0; PH.step(C, s, p, { steer, drive: brake ? 0 : 1, brake: brake ? 1 : 0 }, env, dt); p.x += p.vx * dt; p.z += p.vz * dt; t += dt;
      let best = idx, bd = 1e18; for (let d = -20; d <= 20; d++) { const k = (idx + d + N) % N, x = (T.pts[k].x - p.x) ** 2 + (T.pts[k].z - p.z) ** 2; if (x < bd) { bd = x; best = k; } }
      let di = best - idx; if (di > N / 2) di -= N; if (di < -N / 2) di += N; prog += di; idx = best;
      const d = Math.sqrt(bd); if (d > HALF + 1.4) off += dt;
      if (d > 14.5) { if (!touching) rail++; touching = true; const k = 14.5 / d; const nx = (p.x - T.pts[idx].x) / d, nz = (p.z - T.pts[idx].z) / d; p.x = T.pts[idx].x + (p.x - T.pts[idx].x) * k; p.z = T.pts[idx].z + (p.z - T.pts[idx].z) * k; const vn = p.vx * nx + p.vz * nz; if (vn > 0) { p.vx -= 1.3 * vn * nx; p.vz -= 1.3 * vn * nz; } } else touching = false;
      const slip = Math.abs(Math.atan2(s.vl, s.vf)); if (slip > 0.7 && sp > 10) { if (!spinning) spins++; spinning = true; } else if (slip < 0.2) spinning = false;
      if (prog >= (lapT.length + 1) * N) { lapT.push(t - last); last = t; }
    }
    // the AI: a rail car at medium difficulty following the same line
    let a = 0, av = 0, at = 0, alast = 0, al = [];
    while (at < 400 && al.length < 2) { const goal = Math.min(0.94 * 62 * (1 + (tune.top - 1) * 0.5), v[Math.floor(a) % N] * 1.0); if (goal < av) av = Math.max(goal, av - PH.brakeDecel(C, 2.2, av) * dt); else av += Math.min(goal - av, Math.min(C.mu * PH.G * 0.85, C.kW * 1000 / (C.m * Math.max(12, av))) * Math.max(0.1, 1 - (av / (66 * tune.top)) ** 2) * dt); a += av * dt / T.spacing; at += dt; if (a >= (al.length + 1) * N) { al.push(at - alast); alast = at; } }
    const lap = lapT[1] ?? NaN;
    console.log(car.id.padEnd(10), lap.toFixed(1).padStart(6), (T.len / lap * 3.6).toFixed(0).padStart(9), (100 * off / t).toFixed(1).padStart(9), String(rail).padStart(5), String(spins).padStart(6), '|', al[1].toFixed(1));
  }
}
