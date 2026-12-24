// NOTE: the game uses the car figures and the COLLISION half of this file. step() is the realistic driving model that 202 first shipped with; players
// found it too hard, so the car now moves with the arcade handling in game.js. step() stays for the tools and tests only.
// VEHICLE PHYSICS. Pure functions: no three.js, no DOM, so tools/test-physics.mjs can measure them in Node. Units: m, s, kg, N.
// Model: planar rigid body, two axles ("bicycle model"), Magic-Formula-shaped tyres with load sensitivity and a friction circle,
// longitudinal + lateral weight transfer, aerodynamic drag and downforce, engine power limit, ABS brakes with fade.
// World: heading h, forward = (cos h, -sin h); yaw rate r > 0 turns left. See PHYSICS.md.
export const G = 9.81, RHO = 1.225;

// m mass, L wheelbase, T track width, H centre of mass height, front = share of weight on the front axle, kW engine, mu tyre grip,
// aeroF = share of downforce on the front axle. Figures are those of the class of car each one looks like.
const car = (m, L, T, H, front, kW, drive, mu, aeroF, extra = {}) => ({ m, L, T, H, front, kW, drive, mu, aeroF, ...extra });
export const SPECS = {
  racer:    car(1250, 2.65, 1.62, 0.44, 0.45, 520, 'rwd', 1.70, 0.44),
  muscle:   car(1650, 2.75, 1.60, 0.54, 0.54, 560, 'rwd', 1.55, 0.42),
  aurora:   car(1390, 2.66, 1.66, 0.42, 0.44, 880, 'rwd', 1.62, 0.40),
  vortex:   car(1150, 2.70, 1.70, 0.36, 0.45, 540, 'rwd', 1.80, 0.45),
  lemans:   car(1200, 2.41, 1.44, 0.42, 0.43, 420, 'rwd', 1.68, 0.42),
  rosso:    car(1240, 2.45, 1.60, 0.44, 0.42, 480, 'rwd', 1.60, 0.40),
  azure:    car(1100, 2.60, 1.66, 0.38, 0.48, 400, 'awd', 1.82, 0.47),
  proto:    car(1030, 2.80, 1.90, 0.33, 0.46, 480, 'rwd', 1.85, 0.45),
  toro:     car(1575, 2.70, 1.70, 0.44, 0.43, 610, 'awd', 1.64, 0.42),
  ion:      car(1750, 2.90, 1.68, 0.35, 0.50, 950, 'awd', 1.66, 0.48, { ev: true }),
  apex:     car(1450, 2.45, 1.58, 0.46, 0.39, 480, 'rwd', 1.68, 0.40),
  kaze:     car(950, 2.40, 1.44, 0.50, 0.53, 230, 'rwd', 1.45, 0.45),
  raijin:   car(1540, 2.67, 1.54, 0.50, 0.57, 500, 'awd', 1.70, 0.45),
  royale:   car(1995, 2.71, 1.74, 0.46, 0.43, 1100, 'awd', 1.62, 0.43),
  ember:    car(1380, 2.57, 1.60, 0.45, 0.42, 340, 'rwd', 1.66, 0.43),
  stallion: car(1750, 2.72, 1.66, 0.54, 0.54, 560, 'rwd', 1.52, 0.42),
};
export const specFor = id => SPECS[id] || SPECS.racer;

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
// PLAYABILITY: sideways tyre grip is this much higher than on a real car. Real grip (1.7 g) needs a wheel, pedals and braking points; on a
// keyboard or a phone the car just ran wide. Only cornering is helped: launch, braking, weight transfer and crashes keep their real figures.
export const SIDE_GRIP = 1.5;
// tyre curve: force share (0..1 of mu*load) against slip angle; peaks near 10 degrees, then falls off a little (C > 1)
const B = 12, C = 1.45, BR = 15;   // (rear tyres are stiffer than the fronts, as on any road or race car)
export const tyre = (a, k = B) => Math.sin(C * Math.atan(k * a));
export const PEAK_SLIP = Math.tan(Math.PI / (2 * C)) / B;
// a tyre carrying more load grips a little less per newton (load sensitivity)
const muAt = (mu, Fz, Fz0) => mu * clamp(1 - 0.09 * (Fz / Fz0 - 1), 0.72, 1.12);

export const downforce = (ClA, v) => 0.5 * RHO * ClA * v * v;
// the grip-limited corner speed for radius R (downforce helps); Infinity when downforce alone could hold any speed
export function cornerSpeed(c, ClA, R, muK = 1) {
  const mu = c.mu * SIDE_GRIP * muK * 0.93 * (1 - 0.18 * Math.max(0, c.m - 1150) / 850), d = 1 - mu * 0.5 * RHO * ClA * R / c.m;
  return d <= 0.05 ? Infinity : Math.sqrt(mu * G * R / d);
}
export const brakeDecel = (c, ClA, v) => 0.85 * c.mu * (G + downforce(ClA, v) / c.m);

export function newState() { return { r: 0, vf: 0, vl: 0, ax: 0, ay: 0, brakeHeat: 0, slide: 0, delta: 0, slipF: 0, slipR: 0 }; }

// One step. s = state from newState (keeps r, brakeHeat, slide, last accelerations), pose = { h, vx, vz }.
// inp = { steer -1..1 (left +), drive 0..1, brake 0..1, hand bool }
// env = { vmax, power (factor), mu (surface factor), ClA, aero (front damage etc), handling, slideK, pull, noBrakeFade }
export function step(c, s, pose, inp, env, dt) {
  const fx = Math.cos(pose.h), fz = -Math.sin(pose.h);
  let u = pose.vx * fx + pose.vz * fz;                    // forward speed
  let v = pose.vx * fz - pose.vz * fx;                    // sideways speed, left positive
  const speed = Math.hypot(u, v), a = c.L * (1 - c.front), b = c.L * c.front, Iz = c.m * (c.L * c.L + c.T * c.T) / 9.5;
  const beta = speed > 3 ? Math.atan2(v, Math.abs(u)) : 0;  // body slip angle

  // aerodynamics: wings stall when the car travels sideways
  const stall = Math.max(0.35, Math.cos(Math.min(1.2, Math.abs(beta) * 2)));
  const DF = downforce(env.ClA, speed) * stall;
  // vertical load per axle: weight + downforce, moved rearward by acceleration and forward by braking
  const shift = c.m * s.ax * c.H / c.L;
  const Fzf = Math.max(c.m * G * 0.05, c.m * G * c.front + DF * c.aeroF - shift);
  const Fzr = Math.max(c.m * G * 0.05, c.m * G * (1 - c.front) + DF * (1 - c.aeroF) + shift);
  // lateral weight transfer unloads the inner tyres: the pair grips a bit less than two equally loaded ones
  const lt = clamp(Math.abs(s.ay) * c.H / (c.T * G), 0, 0.6), ltK = 1 - 0.22 * lt * lt;
  const surf = env.mu * (env.handling || 1);
  const muF = muAt(c.mu, Fzf, c.m * G * c.front) * surf * ltK, muR = muAt(c.mu, Fzr, c.m * G * (1 - c.front)) * surf * ltK * 1.1;   // (wider rear tyres: stable by default)

  // drift blend: the handbrake breaks rear grip at once; grip returns over ~0.4 s
  s.slide += ((inp.hand && speed > 9 ? 1 : 0) - s.slide) * Math.min(1, (inp.hand ? 14 : 2.8) * dt);
  const sl = s.slide;

  // steering: full key = as much lock as the tyres can use at this speed (a driver does not turn the wheel further than that)
  const ayMax = SIDE_GRIP * (muF * Fzf + muR * Fzr) / c.m;
  const lock = clamp(Math.atan(c.L * ayMax / Math.max(9, u * u)) + PEAK_SLIP * 0.6, 0.05, 0.55);
  // self-aligning / counter-steer help: in a slide the front wheels follow the direction of travel
  const delta = clamp((inp.steer + (env.pull || 0)) * lock + beta * Math.sign(u || 1) * (0.55 + 0.35 * sl) * (speed > 8 ? 1 : 0), -0.6, 0.6);
  s.delta = delta;

  // longitudinal forces
  const muGf = muF * Fzf, muGr = muR * Fzr;
  let Fxf = 0, Fxr = 0;
  if (inp.drive > 0 && u < -0.5) Fxr += muGr * 0.8 * inp.drive;   // rolling backwards: the throttle stops the car first
  else if (inp.drive > 0) {
    // the car's top speed: power tails off over the last few percent (the limiter; wind does the rest)
    const fade = clamp((env.vmax * 1.02 - u) / (env.vmax * 0.08), 0, 1);
    const want = fade * Math.min(c.kW * 1000 * env.power * inp.drive / Math.max(12, Math.abs(u)), c.m * G * 2.2);
    // traction control leaves grip for cornering: a tyre that is busy pulling cannot steer (strong four-wheel-drive cars ploughed straight on)
    // (from about 40 km/h: pulling away with the wheel turned needs the grip for pulling)
    const turning = Math.min(1, Math.abs(inp.steer)) * clamp((u - 8) / 10, 0, 1), tcF = 1 - 0.7 * turning, tcR = 1 - 0.45 * turning;
    if (c.drive === 'awd') { Fxf = Math.min(want * 0.42, muGf * 0.92 * tcF); Fxr = Math.min(want * 0.58, muGr * 0.95 * (sl > 0.3 ? 1 : tcR)); }
    else Fxr = Math.min(want, muGr * (sl > 0.3 ? 1 : 0.93 * tcR));   // traction control, off while drifting
  }
  if (sl < 0.1) { const tc = clamp(1 - (Math.abs(beta) - 0.06) * 7, 0.15, 1); Fxf *= tc; Fxr *= tc; }   // ... and it cuts power while the tail is out
  // brakes: ABS holds each axle just under its grip; hot brakes fade
  const fade = 1 - 0.35 * clamp((s.brakeHeat - 0.6) / 0.4, 0, 1);
  const st = Math.min(1, Math.abs(inp.steer));   // brake force is eased off while cornering (ABS + brake distribution), or the tail comes round
  if (inp.brake > 0 && u > 0.6) { Fxf -= muGf * 0.88 * inp.brake * fade * (1 - 0.25 * st); Fxr -= muGr * 0.8 * inp.brake * fade * (1 - sl) * (1 - 0.65 * st); }
  else if (inp.brake > 0 && u < -(env.reverseMax || 12)) Fxf += muGf * 0.8 * inp.brake;   // too fast backwards: brakes
  else if (inp.brake > 0 && u > -(env.reverseMax || 12)) Fxr -= c.m * 7 * inp.brake;   // reverse
  if (inp.hand && Math.abs(u) > 0.3) Fxr -= Math.sign(u) * Math.min(muGr * 0.4, Math.abs(u) * c.m * 6);   // the handbrake also slows the car
  s.brakeHeat = clamp(s.brakeHeat + (inp.brake > 0 && u > 8 ? inp.brake * u * c.m / 1.2e6 : -0.09 - u / 900) * dt, 0, 1);
  // drag and rolling resistance. The drag area is chosen so this car levels off at exactly its top speed.
  // (from the car's healthy top speed: a lower limit now, on grass or with a hurt engine, must not act like a wall of air)
  const roll = 0.015 * c.m * G * (env.rollK || 1), vm = env.vmax, vt = env.vtop || env.vmax;
  const kd = Math.max(0.25, (c.kW * 1000 * 0.7 / vt - 0.015 * c.m * G) / (vt * vt));
  const resist = kd * speed * speed + roll + (inp.drive > 0 ? 0 : c.m * 0.9 * Math.min(1, speed / 8)) + (u > vm ? c.m * 2.5 * Math.min(1, (u - vm) / 8) : 0);

  // lateral forces from slip angles
  const uu = Math.max(4, Math.abs(u)), dir = u >= 0 ? 1 : -1;
  s.slipF = delta * dir - Math.atan2(v + a * s.r, uu); s.slipR = -Math.atan2(v - b * s.r, uu);
  const room = (max, fxa) => Math.sqrt(Math.max(0.12, 1 - Math.min(1, (fxa / max) ** 2)));   // friction circle
  const lowK = env.loose ? 1 : clamp((speed - 2) / 6, 0, 1);   // at walking pace slip angles mean nothing
  const Fyf = SIDE_GRIP * muGf * tyre(s.slipF) * room(muGf, Fxf) * lowK;
  const rearK = 1 - sl * (1 - 0.5 / Math.max(0.7, env.slideK || 1));   // locked / sliding rear keeps only part of its side grip
  const Fyr = SIDE_GRIP * muGr * tyre(s.slipR, BR) * room(muGr, Fxr) * rearK * lowK;
  if (sl > 0.05 && u > 6) Fxr -= muGr * 0.1 * sl;

  // equations of motion (semi-implicit; the body frame rotates at r)
  const cd = Math.cos(delta), sd = Math.sin(delta);
  const Fx = Fxf * cd + Fxr - Fyf * sd - resist * (speed > 0.01 ? u / speed : 0);
  const Fy = Fyf * cd + Fyr + Fxf * sd - resist * (speed > 0.01 ? v / speed : 0);
  let M = a * (Fyf * cd + Fxf * sd) - b * Fyr;
  // stability control (every car here has it): damps yaw the driver did not ask for; hands over to drift control with the handbrake
  const rMax = ayMax / Math.max(6, speed);
  const rRef = clamp(u * Math.tan(delta) / c.L, -rMax, rMax);
  if (sl < 0.1 && !env.loose) M += (rRef - s.r) * Iz * (2.5 + 6 * clamp((Math.abs(beta) - 0.05) / 0.08, 0, 1)) * clamp(speed / 12, 0, 1);
  else if (sl >= 0.1 && !env.loose) {   // drift control: hold a slip angle set by the steering key (a skilled driver balancing throttle and counter-steer)
    const want = -inp.steer * 0.52 * Math.min(1.25, env.slideK || 1);   // nose inside the path
    const rPath = Fy / (c.m * Math.max(8, speed));
    M += sl * ((rPath + (beta - want) * 3.2 - s.r) * Iz * 7 - M);
  }

  let du = Fx / c.m - s.r * -v, dv = Fy / c.m - s.r * u;
  let u2 = u + du * dt, v2 = v + dv * dt;
  s.r += M / Iz * dt;
  // at walking pace slip angles mean nothing: roll like a kinematic car
  const k = env.loose ? 1 : clamp((speed - 2) / 6, 0, 1);
  if (k < 1) { const rk = u2 * Math.tan(delta) / c.L; s.r = s.r * k + rk * (1 - k); v2 *= 1 - (1 - k) * Math.min(1, 12 * dt); }
  if (inp.brake > 0 && u > 0 && u2 < 0 && u < 1) u2 = Math.min(0, u2);
  if (!inp.drive && !inp.brake && Math.abs(u2) < 0.3) u2 = 0;
  s.ax += (Fx / c.m - s.ax) * Math.min(1, 14 * dt); s.ay += (Fy / c.m - s.ay) * Math.min(1, 14 * dt);
  pose.h += s.r * dt;
  const nx = Math.cos(pose.h), nz = -Math.sin(pose.h);
  // (u2, v2) are components on the OLD axes turned by r*dt; dv above already holds the -r*u term, so lay them on the new axes
  pose.vx = nx * u2 + nz * v2; pose.vz = nz * u2 - nx * v2;
  s.vf = u2; s.vl = -v2;
}

// ---------- collisions: rigid boxes, impulses ----------
export const HALF_LEN = 2.2, HALF_WID = 0.98;
export const inertia = m => m * (4.4 * 4.4 + 1.96 * 1.96) / 12;
// restitution falls with impact speed: bumpers spring back at parking speeds, crumple in a real crash
export const restitution = v => clamp(0.45 - 0.028 * v, 0.1, 0.45);
const axes = o => { const c = Math.cos(o.h), n = Math.sin(o.h); return [[c, -n], [n, c]]; };
const corners = o => { const [f, r] = axes(o); return [[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([i, j]) => [o.x + f[0] * HALF_LEN * i + r[0] * HALF_WID * j, o.z + f[1] * HALF_LEN * i + r[1] * HALF_WID * j]); };
const inside = (p, o) => { const [f, r] = axes(o), dx = p[0] - o.x, dz = p[1] - o.z; return Math.abs(dx * f[0] + dz * f[1]) <= HALF_LEN + 1e-6 && Math.abs(dx * r[0] + dz * r[1]) <= HALF_WID + 1e-6; };
// separating-axis test of two car boxes: null, or { nx, nz (from B to A), depth, px, pz (contact point) }
export function boxContact(A, Bb) {
  if (Math.hypot(A.x - Bb.x, A.z - Bb.z) > 2 * Math.hypot(HALF_LEN, HALF_WID)) return null;
  const ca = corners(A), cb = corners(Bb);
  let depth = Infinity, nx = 0, nz = 0;
  for (const [x, z] of [...axes(A), ...axes(Bb)]) {
    const pa = ca.map(p => p[0] * x + p[1] * z), pb = cb.map(p => p[0] * x + p[1] * z);
    const o = Math.min(Math.max(...pa) - Math.min(...pb), Math.max(...pb) - Math.min(...pa));
    if (o <= 0) return null;
    if (o < depth) { depth = o; const s = (A.x - Bb.x) * x + (A.z - Bb.z) * z < 0 ? -1 : 1; nx = x * s; nz = z * s; }
  }
  const pts = [...ca.filter(p => inside(p, Bb)), ...cb.filter(p => inside(p, A))];
  const px = pts.length ? pts.reduce((t, p) => t + p[0], 0) / pts.length : (A.x + Bb.x) / 2;
  const pz = pts.length ? pts.reduce((t, p) => t + p[1], 0) / pts.length : (A.z + Bb.z) / 2;
  return { nx, nz, depth, px, pz };
}
// Impulse between A and B at a contact (B = null: an immovable wall). Bodies: { x, z, vx, vz, r, m }. Changes vx, vz, r.
// Returns { speed: closing speed, dvA, dvB: each car's change of velocity (crash severity), j }.
export function impulse(A, Bb, ct, mu = 0.35) {
  const { nx, nz, px, pz } = ct;
  // angular velocity is about +y; with yaw rate r > 0 = left, a point at offset (rx, rz) moves at r * (rz, -rx)
  const arm = o => [px - o.x, pz - o.z], vel = (o, [rx, rz]) => [o.vx + o.r * rz, o.vz - o.r * rx];
  const ra = arm(A), rb = Bb ? arm(Bb) : [0, 0], va = vel(A, ra), vb = Bb ? vel(Bb, rb) : [0, 0];
  const rel = [va[0] - vb[0], va[1] - vb[1]], vn = rel[0] * nx + rel[1] * nz;
  if (vn >= 0) return { speed: 0, dvA: 0, dvB: 0, j: 0 };
  const eff = (tx, tz) => { let k = 1 / A.m + (ra[1] * tx - ra[0] * tz) ** 2 / inertia(A.m); if (Bb) k += 1 / Bb.m + (rb[1] * tx - rb[0] * tz) ** 2 / inertia(Bb.m); return k; };
  const jn = -(1 + restitution(-vn)) * vn / eff(nx, nz);
  let tx = -nz, tz = nx; if (rel[0] * tx + rel[1] * tz < 0) { tx = -tx; tz = -tz; }
  const jt = Math.min(mu * jn, (rel[0] * tx + rel[1] * tz) / eff(tx, tz));   // metal on metal / on the rail scrubs speed
  const Jx = nx * jn - tx * jt, Jz = nz * jn - tz * jt;
  const push = (o, r, s) => { o.vx += s * Jx / o.m; o.vz += s * Jz / o.m; o.r += s * (r[1] * Jx - r[0] * Jz) / inertia(o.m); };
  push(A, ra, 1); if (Bb) push(Bb, rb, -1);
  const J = Math.hypot(Jx, Jz);
  return { speed: -vn, dvA: J / A.m, dvB: Bb ? J / Bb.m : 0, j: J };
}
// engine / body damage from a change of velocity: nothing below ~11 km/h, serious from ~50 km/h
export const crashDamage = dv => dv < 3 ? 0 : Math.min(0.4, 0.004 * (dv - 3) ** 2 + 0.008 * (dv - 3));
