
// ---------- car-to-car contact ----------
// Cars are circles of radius CAR_R. On overlap both are pushed apart and exchange an impulse along the line between them
// (restitution BUMP_E), split by mass. Changes the player's car directly (incl. a yaw jolt: the car loses its balance)
// and returns the other car's share, or null.
const CAR_R = 1.8, BUMP_E = 0.25, PLAYER_MASS = 1.15;   // about the same weight: the rammer loses speed too
function carContact(ox, oz, ovx, ovz, mSelf, mOther) {
  const dx = player.x - ox, dz = player.z - oz, dist = Math.hypot(dx, dz);
  if (dist >= 2 * CAR_R || dist < 0.01) return null;
  const nx = dx / dist, nz = dz / dist, over = 2 * CAR_R - dist, inv = 1 / mSelf + 1 / mOther;
  player.x += nx * over * (1 / mSelf) / inv; player.z += nz * over * (1 / mSelf) / inv;   // separate, the lighter car moves more
  const vrel = (player.vx - ovx) * nx + (player.vz - ovz) * nz;
  let j = 0;
  if (vrel < 0) {
    j = -(1 + BUMP_E) * vrel / inv; const dvx = nx * j / mSelf, dvz = nz * j / mSelf;
    player.vx += dvx; player.vz += dvz;
    // yaw jolt: the push lands at the contact point, off the centre of mass -> the car twists (front/rear hit, left/right push)
    const fx = Math.cos(player.h), fz = -Math.sin(player.h), lever = -(nx * fx + nz * fz) * CAR_R, side = dvx * -Math.sin(player.h) + dvz * -Math.cos(player.h);
    if (realDrive()) player.kick = Math.max(-0.6, Math.min(0.6, (player.kick || 0) + lever * side * 0.03));
  }
  const power = Math.max(0, -vrel);
  if (power > 5) { if (!NOLIM) player.flowTop = 0; }   // a real knock costs the earned speed
  if (power > 2 && player.hitT <= 0) { player.hitT = 0.3; crash(Math.min(1, 0.25 + power / 25)); camera.userData.hit = Math.min(0.5, 0.15 + power / 60); }
  const co = -over * (1 / mOther) / inv;
  return { dvx: -nx * j / mOther, dvz: -nz * j / mOther, cx: nx * co, cz: nz * co, power, nx, nz };
}

// contact bookkeeping per pair of cars (o = the other car): damage when a contact starts, or on a clearly harder new impact
// while still touching; o.touch counts down from TOUCH_S after the last frame of contact
const TOUCH_S = 0.35;
function newImpact(o, power) {
  const fresh = !(o.touch > 0) || power > (o.touchP || 0) + 6;
  o.touchP = fresh ? power : Math.max(o.touchP || 0, power) * 0.98; o.touch = TOUCH_S;
  return fresh;
}
// ---------- (202) specs, the speed each corner allows, and box-to-box crashes ----------
const carSpec = i => PH.specFor((CARS[i] || CARS[0]).id);
// the body rocks on its springs after a hit: (dvx, dvz) is the change of velocity in the world
function jolt(mesh, dvx, dvz, h) {
  if (!mesh) return;
  const s = mesh.susp || (mesh.susp = { roll: 0, vroll: 0, pitch: 0, vpitch: 0, hop: 0, vhop: 0 });
  const f = dvx * Math.cos(h) - dvz * Math.sin(h), r = dvx * Math.sin(h) + dvz * Math.cos(h), k = 0.16;
  s.vpitch += Math.max(-2, Math.min(2, f * k)); s.vroll += Math.max(-2.5, Math.min(2.5, -r * k * 1.3)); s.vhop += Math.min(2.5, Math.hypot(dvx, dvz) * 0.12);
}
function springStep(mesh, C, ax, ay, dt) {
  const s = mesh.susp || (mesh.susp = { roll: 0, vroll: 0, pitch: 0, vpitch: 0, hop: 0, vhop: 0 });
  // heavy cars sway slower; tall cars are less damped and roll further (ride frequency about 2 to 3 Hz)
  const w = 2 * Math.PI * (2.9 - (C.m - 950) / 1045), z = Math.max(0.22, Math.min(0.55, 0.3 + (0.46 - C.H) * 1.2));
  const rollT = Math.max(-0.11, Math.min(0.11, ay * C.H * 0.010)), pitchT = Math.max(-0.07, Math.min(0.07, ax * C.H * 0.006));
  const n = Math.ceil(dt * 120) || 1, h = dt / n;
  for (let i = 0; i < n; i++) {
    s.vroll += (w * w * (rollT - s.roll) - 2 * z * w * s.vroll) * h; s.roll += s.vroll * h;
    s.vpitch += (w * w * (pitchT - s.pitch) - 2 * z * w * s.vpitch) * h; s.pitch += s.vpitch * h;
    s.vhop += (-w * w * 1.6 * s.hop - 2 * z * w * 1.26 * s.vhop) * h; s.hop += s.vhop * h;
  }
  return s;
}
// Two boxes that move: at 230 km/h of difference and 20 pictures a second they overlap by 3 m at once, and the shortest way out is then sideways: no crash at all.
// So go back along the way of this picture to the moment of the first touch, and take the direction of the hit from there.
function sweepContact(A, B, dt) {
  const rx = (A.vx - B.vx) * dt, rz = (A.vz - B.vz) * dt, way = Math.hypot(rx, rz);
  if (way < 0.4 || Math.hypot(A.x - B.x, A.z - B.z) > way + 6) return PH.boxContact(A, B);
  const n = Math.min(40, Math.ceil(way / 0.25)), at = k => PH.boxContact({ ...A, x: A.x - rx * k / n, z: A.z - rz * k / n }, B);
  if (at(n)) return PH.boxContact(A, B);   // they touched before this picture already
  for (let k = n - 1; k >= 0; k--) { const c = at(k); if (c) { c.depth += Math.max(0, -(rx * c.nx + rz * c.nz)) * k / n; return c; } }
  return null;
}
function crashPair(a, b, pa, pb) {   // two AI cars
  const A = aiBody(a, pa), B = aiBody(b, pb), ct = PH.boxContact(A, B);
  if (!ct) return;
  aiPush(a, pa, ct.nx * ct.depth / 2, ct.nz * ct.depth / 2); aiPush(b, pb, -ct.nx * ct.depth / 2, -ct.nz * ct.depth / 2);
  const res = PH.impulse(A, B, ct);
  if (res.speed <= 0) return;
  aiHit(a, pa, A, res.dvA, ct, res.speed > 3); aiHit(b, pb, B, res.dvB, ct, res.speed > 3);
}
const aiAxes = i => { const { tans, nors } = track; return { tx: tans[i].x, tz: tans[i].z, nx: nors[i].x, nz: nors[i].z }; };
const aiBody = (a, p) => ({ x: a.x, z: a.z, h: a.h, vx: p.tx * a.speed + p.nx * (a.vlat || 0), vz: p.tz * a.speed + p.nz * (a.vlat || 0), r: a.spin || 0, m: carSpec(a.car).m });
function aiPush(a, p, dx, dz) { a.x += dx; a.z += dz; a.lat += dx * p.nx + dz * p.nz; a.prog += (dx * p.tx + dz * p.tz) / track.spacing; }
function aiHit(a, p, body, dv, ct, fresh, mine = false) {   // mine: you hit it (CR6), not another rival
  jolt(a.mesh, body.vx - (p.tx * a.speed + p.nx * (a.vlat || 0)), body.vz - (p.tz * a.speed + p.nz * (a.vlat || 0)), a.h);
  a.speed = Math.max(-5, body.vx * p.tx + body.vz * p.tz); a.vlat = body.vx * p.nx + body.vz * p.nz; a.spin = Math.max(-6, Math.min(6, body.r));
  if (!fresh) return;
  damageCar(a.mesh, ct.px, ct.pz, dv * 2.6, p.tx * a.speed, p.tz * a.speed);
  a.mesh.hurt = Math.min(1, (a.mesh.hurt || 0) + PH.crashDamage(dv));
  if (dv > 1.5) a.stun = Math.max(a.stun || 0, Math.min(mine ? 3 : 2.6, dv * (mine ? 0.3 : 0.25)));
  if (mine && dv > 1.5) a.daze = a.dazeOf = Math.max(a.daze || 0, Math.min(5, 0.4 + dv * 0.38));   // the time after that in which the driver fights for control
}
