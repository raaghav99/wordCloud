// ---------- (205) NO LIMIT from 400 km/h on: the car burns, and a rival that is touched is KNOCKED OUT: over the wall, burning, losing parts, and an explosion in the sky.
// It is out for the rest of the race (a.out; a.prog far below zero = last everywhere). ----------
const WILD = 400 / 3.6;
const KO = { fwd: 1.2, side: 23, up: 21, t: 1.65 };   // forward (times your speed), to the side and up in m/s, seconds until it bursts: it stays in your picture all the way
const flyUp = new THREE.Vector3();
function launch(a, p) {
  // it leaves to the side on which it comes down farther from the road, much faster than you, so that you see it go up and burst in front of you
  const away = s => { let d = 1e9; const x = a.x + (player.vx * KO.fwd + p.nx * s * KO.side) * KO.t, z = a.z + (player.vz * KO.fwd + p.nz * s * KO.side) * KO.t; for (let i = 0; i < N; i += 4) d = Math.min(d, Math.hypot(track.pts[i].x - x, track.pts[i].z - z)); return d; };
  const side = away(1) > away(-1) ? 1 : -1, turn = Math.random() < 0.5 ? -1 : 1;
  a.fly = { y: 0, vy: KO.up + Math.random() * 2, vx: player.vx * KO.fwd + p.nx * side * KO.side, vz: player.vz * KO.fwd + p.nz * side * KO.side, rx: 0, ry: a.h, rz: 0, wx: side * (7 + Math.random() * 5), wy: turn * (2 + Math.random() * 3), wz: turn * (6 + Math.random() * 5), t: 0, lost: 0 };
  a.out = true; a.prog = -1000 - ais.filter(o => o.out).length; a.speed = 0; a.touch = 0; a.stun = 0; a.vlat = 0; a.spin = 0; a.yaw = 0; player.vx *= 0.985; player.vz *= 0.985; player.launched = (player.launched || 0) + 1;
  damageCar(a.mesh, player.x, player.z, 24, a.fly.vx, a.fly.vz); damageCar(player.mesh, a.x, a.z, 9, player.vx, player.vz); player.damage = Math.max(player.damage, Math.min(maxHurt(), player.damage + 0.05)); crash(1); buzz([80, 40, 120]); camera.userData.hit = 0.9; player.dirty = true; player.cheerT = performance.now() + 4500;
  flyAway(side * (Math.sin(player.h) * p.nx + Math.cos(player.h) * p.nz), 2.3);   // heard on the side it flies to
  for (let n = 0; n < 60; n++) emit(n % 3 ? spark : flame, a.x, 0.6 + Math.random(), a.z, player.vx * 0.9 + (Math.random() - 0.5) * 26, 2 + Math.random() * 14, player.vz * 0.9 + (Math.random() - 0.5) * 26, 0.7, n % 3 ? 0.3 : 0.8, 0.2);
  flashWarn(`💥 KNOCKOUT! ${CARS[a.car].name} is out of the race`, 2600, false);
}
const partGroups = car => { const P = partsOf(car); return [...P.wheels.filter(w => !w.off).map(w => () => { w.off = true; return w.ps.map(q => q.piv); }), () => P.wing.map(x => x.o), () => P.lip.map(x => x.o), () => P.mirrors.map(x => x.o)]; };
function stepFly(a, dt) {
  const F = a.fly, car = a.mesh; F.t += dt; F.vy -= 13 * dt; F.y = Math.max(0, F.y + F.vy * dt); a.x += F.vx * dt; a.z += F.vz * dt; F.rx += F.wx * dt; F.ry += F.wy * dt; F.rz += F.wz * dt;
  a.h = F.ry; car.rotation.set(F.rx, F.ry, F.rz); flyUp.set(0, 0.6, 0).applyEuler(car.rotation); car.position.set(a.x - flyUp.x, F.y + 0.6 - flyUp.y, a.z - flyUp.z);   // it turns around its middle
  for (let n = Math.ceil(dt * 150); n > 0; n--) { const b = Math.random() * dt; emit(n % 3 ? flame : smoke, a.x - F.vx * b + (Math.random() - 0.5) * 2, F.y + 0.8 + (Math.random() - 0.5), a.z - F.vz * b + (Math.random() - 0.5) * 2, F.vx * 0.55, 1.5, F.vz * 0.55, n % 3 ? 0.5 : 1.4, n % 3 ? 2.6 : 2.4, n % 3 ? 2 : 5); }
  if (F.t > 0.3 * (F.lost + 1)) { const g = partGroups(car), k = Math.floor(Math.random() * g.length); F.lost++; if (g[k]) flyOff(car, g[k](), F.vx * 0.8, F.vz * 0.8, 6, false); }   // it comes apart on the way
  spinCar(car, 30, 0, dt); if (F.t > KO.t) burst(a);
}
// the end of it: a ball of fire in the sky, everything that was still on the car, a cloud that stays for a moment
function burst(a) {
  const F = a.fly, y = F.y + 0.8, R = (k = 1) => (Math.random() - 0.5) * 2 * k;
  for (const g of partGroups(a.mesh)) flyOff(a.mesh, g(), F.vx * 0.5 + R(16), F.vz * 0.5 + R(16), 12, false);
  // (everything keeps most of its speed, so the ball of fire hangs in front of you instead of rushing past)
  for (let n = 0; n < 9; n++) emit(flameCore, a.x + R(1.5), y + R(1.5), a.z + R(1.5), F.vx * 0.8 + R(8), 2 + R(8), F.vz * 0.8 + R(8), 0.3 + Math.random() * 0.25, 14 + Math.random() * 8, 22);
  for (let n = 0; n < 64; n++) emit(flame, a.x + R(3), y + R(3), a.z + R(3), F.vx * 0.72 + R(24), 4 + R(24), F.vz * 0.72 + R(24), 0.6 + Math.random() * 0.9, 9 + Math.random() * 9, 12);
  for (let n = 0; n < 60; n++) emit(smoke, a.x + R(5), y + R(5), a.z + R(5), F.vx * 0.6 + R(16), 6 + R(12), F.vz * 0.6 + R(16), 2 + Math.random() * 1.6, 8 + Math.random() * 7, 9);
  for (let n = 0; n < 200; n++) emit(n % 2 ? spark : fwk[0], a.x, y, a.z, F.vx * 0.75 + R(48), 10 + R(40), F.vz * 0.75 + R(48), 0.9 + Math.random() * 1.1, 1.5, 0);
  crash(0.9); wallBreak(0.8); buzz([60, 30, 160]); camera.userData.hit = Math.max(camera.userData.hit || 0, 0.5); a.fly = null; a.mesh.visible = false;
}
// flames from the wheels and the back, more the faster it goes
function burn(x, z, h, vx, vz, dt) {
  const sp = Math.hypot(vx, vz), hot = clamp01((sp - WILD) / 50), fx = Math.cos(h), fz = -Math.sin(h), sx = Math.sin(h), sz = Math.cos(h); let n = (260 + 420 * hot) * dt; n = Math.min(18, Math.floor(n) + (Math.random() < n % 1 ? 1 : 0));
  for (let k = 0; k < n; k++) { const wheel = Math.random() < 0.45, s = Math.random() < 0.5 ? -1 : 1, f = wheel ? (Math.random() < 0.35 ? 1.0 : -1.6) : -1.4 - Math.random() * 1.0, w = wheel ? s * 1.0 : (Math.random() - 0.5) * 1.8, back = 5 + Math.random() * (9 + 12 * hot), life = 0.2 + Math.random() * (0.22 + 0.2 * hot), o = Math.random();   // (back: how fast the flame falls behind the car)
    emit(Math.random() < 0.35 ? nosRed : flame, x + fx * f + sx * w - vx * dt * o * 0.4, wheel ? 0.4 : 0.6 + Math.random() * 0.5, z + fz * f + sz * w - vz * dt * o * 0.4, vx - fx * back + (Math.random() - 0.5) * 2, 0.8 + Math.random() * 3, vz - fz * back + (Math.random() - 0.5) * 2, life, 0.9 + 0.6 * hot + Math.random() * 0.6, -0.9); }
  if (Math.random() < dt * 26) emit(spark, x - fx * 2, 0.4, z - fz * 2, vx * 0.7 + (Math.random() - 0.5) * 8, 2 + Math.random() * 4, vz * 0.7 + (Math.random() - 0.5) * 8, 0.5, 0.2, 0);
}
function burnStep(dt, sp) {
  const hot = NOLIM && state.mode === 'racing' && !player.flip && sp >= (player.burning ? WILD - 2 : WILD);
  if (hot && !player.burning) { backfire(1); buzz(60); if (performance.now() - (player.burnSaid || -1e9) > 20000) { player.burnSaid = performance.now(); flashWarn('🔥 So fast that you are on fire!', 1600, false); } }
  player.burning = hot; fireSound(hot && engineOn() ? Math.max(0.15, clamp01((sp - WILD) / 60)) : 0); if (hot) burn(player.x, player.z, player.h, player.vx, player.vz, dt);
}
