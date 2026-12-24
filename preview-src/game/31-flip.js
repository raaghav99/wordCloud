
// MONEY SHIFT: downshifting far too fast. The engine is spun past the redline: it screams, the rear wheels lock and slide,
// and the engine is damaged for the rest of the race (less power, lower top speed, smoke). Small over-revs are harmless.
function moneyShift(over) {
  const sev = Math.min(1, over);
  player.damage = Math.min(NOLIM ? 0.9 : 1, player.damage + 0.25 + 0.6 * sev);
  player.heat = Math.min(1.05, player.heat + 0.35 * sev);
  player.lockT = 0.35 + 0.4 * sev;
  crash(0.35 + 0.4 * sev); buzz([80, 40, 120]);
  camera.userData.hit = Math.max(camera.userData.hit || 0, 0.4);
  flashWarn(`💸 MONEY SHIFT! Engine ${Math.round((1 - player.damage) * 100)}%`, 2200, true);
  const fx = Math.cos(player.h), fz = -Math.sin(player.h);
  for (let k = 0; k < 14; k++) emit(smoke, player.x + fx * 1.6, 0.9, player.z + fz * 1.6, (Math.random() - 0.5) * 3, 2 + Math.random() * 2, (Math.random() - 0.5) * 3, 1.2, 1, 3);
}

// THE WRECK: a car that takes off is thrown to the outside of the turn, tumbles, smashes the ground and the rails, loses parts,
// comes to rest on its roof or side, burns for a moment, and only then is put back on the track.
// ROLLOVER. Above about 90% of the car's flip speed the air lifts it: it gets light and wobbles. Turning hard then overloads the
// outer tyres; after a short shudder the inner wheels lift and the car balances on two, a rigid body tipping about the outer tyres
// (half track T, centre of mass height H): tyre grip turns it over, its weight pulls it back. Steer back or brake and it drops.
// Past LIFT it leaves the road and flies under gravity (stepFlip).
const TIP = { T: 0.8, H: 0.5, LIFT: 0.62, SHAKE: 0.35, G: 9.81 };
function startFlip(S) {
  const T = player.tip, dir = T.dir, sx = Math.sin(player.h), sz = Math.cos(player.h);   // (sx, sz) = the car's right: a left turn throws it right
  const speed = Math.hypot(player.vx, player.vz), railHits = player.hits || 0, w = player.light || 0;
  player.vx += sx * dir * 2; player.vz += sz * dir * 2;
  player.flip = { damage: player.damage, speed, railHits, t: 0, dir, hop: 0.01, vy: 3.2 + 2 * w, roll: dir * T.phi, rollV: dir * Math.max(3.5, Math.min(5, 2.8 + 1.5 * T.om)), yaw: 0, yawV: dir * 1.2, hits: 0, down: false, rest: 0 };
  logEvent('airborne', { limit: Math.round(flipSpeed(S) * 3.6), wing: Math.round(build.wing * 100), ride: Math.round(build.ride * 100) }, 5000);
  player.tip = null; player.wobble = 0; player.flowTop = 0; player.dirty = true; buzz([60, 40, 90]); crash(0.6); flashWarn('Airborne! Steer the other way!', 1300, true);
}
function stepRoll(dt, S, sp, racing) {
  if (!realDrive() || NOLIM || player.flip || !racing || mp.inRace || performance.now() < player.saveUntil) { player.light = 0; player.wobble = 0; player.air = 0; player.tip = null; return; }
  const w = clamp01((sp / flipSpeed(S) - 0.9) / 0.14), bump = (player.onKerb ? 0.25 : 0) + (player.off ? 0.3 : 0);
  player.light = w;
  const push = d => d * (0.65 + 0.55 * w) + bump * w;   // sideways force compared with what tips the car over (1 = the limit)
  const T = player.tip, demand = push(Math.abs(player.steer));
  if (w > 0.45 && performance.now() - (player.lightT || 0) > 4000) { player.lightT = performance.now(); flashWarn('⚠ Car is getting light: do not turn hard', 1600, true); }
  if (!T) {
    player.air = Math.max(0, (player.air || 0) + (w > 0 && demand >= 1 ? dt : -2 * dt));
    if (player.air > TIP.SHAKE) { player.air = 0; player.tip = { dir: Math.sign(player.steer) || 1, phi: 0.01, om: 0.25 }; flashWarn('⚠ Two wheels! Steer back!', 900, true); buzz([30, 30, 30]); }
  } else {
    const g = TIP.G * (1 - 0.35 * w), k = push(player.steer * T.dir), a = g * TIP.T / TIP.H * k, c = Math.cos(T.phi), n = Math.sin(T.phi);
    T.om += ((a * (TIP.H * c + TIP.T * n) - g * (TIP.T * c - TIP.H * n)) / (TIP.H * TIP.H + TIP.T * TIP.T)) * dt;
    T.om *= Math.exp(-0.8 * dt); T.phi += T.om * dt;
    const side = Math.sin(player.h) * T.dir, sidez = Math.cos(player.h) * T.dir;   // sparks where the outer tyres are being crushed
    if (Math.random() < dt * 40) emit(spark, player.x + side, 0.1, player.z + sidez, player.vx * 0.5 + (Math.random() - 0.5) * 5, 0.6 + Math.random() * 2, player.vz * 0.5 + (Math.random() - 0.5) * 5, 0.3, 0.2, 0);
    if (T.phi <= 0) { player.tip = null; player.air = 0; crash(0.3); buzz(40); camera.userData.hit = 0.35; flashWarn('Saved it!', 1200, false); }
    else if (T.phi > TIP.LIFT) { startFlip(S); return; }
  }
  // the wobble: the soft body rocks at about 2 Hz; bigger the lighter the car is and the nearer it is to the limit
  const amp = w * (0.02 + 0.075 * clamp01((demand - 0.4) / 0.6)) * (player.tip ? 0.6 : 1);
  player.wobble = amp * (Math.sin(simT * 14) + 0.45 * Math.sin(simT * 23));
}
// a huge crash at speed throws the car into the air. side > 0: the thing it hit is on its right
function bigCrash(dv, side) {
  if (!realDrive() || NOLIM || flipSpeed(specOf(build)) === Infinity || dv < 13 || player.flip || mp.inRace || state.mode !== 'racing' || Math.hypot(player.vx, player.vz) < 14) return;
  player.tip = { dir: side >= 0 ? 1 : -1, phi: 0.3, om: Math.min(1.6, dv * 0.07) }; startFlip(specOf(build));
}
function flipImpact(F) {
  const car = player.mesh, fx = Math.cos(player.h), fz = -Math.sin(player.h), sx = Math.sin(player.h), sz = Math.cos(player.h);
  const front = F.hits % 2 ? 1.7 : -1.7, side = F.hits % 4 < 2 ? F.dir : -F.dir;   // a different corner takes each blow
  const px = player.x + fx * front + sx * side, pz = player.z + fz * front + sz * side;
  damageCar(car, px, pz, 22, player.vx, player.vz);   // dents, scratches, and parts (mirrors, wing, wheels) fly off
  crash(1); buzz(80); camera.userData.hit = 1;
  for (let k = 0; k < 50; k++) emit(spark, px, 0.2, pz, (Math.random() - 0.5) * 16 + player.vx * 0.4, 1 + Math.random() * 6, (Math.random() - 0.5) * 16 + player.vz * 0.4, 0.4 + Math.random() * 0.5, 0.28, 0.1);
  for (let k = 0; k < 10; k++) emit(dust, px, 0.3, pz, (Math.random() - 0.5) * 6, 1 + Math.random() * 2, (Math.random() - 0.5) * 6, 0.9, 0.8, 2.2);
  F.hits++;
}
function stepFlip(dt, held) {
  const F = player.flip, sp = Math.hypot(player.vx, player.vz); F.t += dt;
  // THE SAVE: steering against the roll while still in the air brings the car back level (too late and it is past the point of no return)
  if (!F.hits && held * F.dir < -0.5 && Math.abs(F.roll) < 2.3) { F.rollV += (-F.roll * 30 - F.rollV * 8) * dt; F.yawV *= Math.exp(-6 * dt); F.yaw *= Math.exp(-6 * dt); }
  if (!F.down) {   // tumbling: gravity, spin, a bounce on every landing
    F.vy -= TIP.G * dt; player.vx *= Math.exp(-0.12 * dt); player.vz *= Math.exp(-0.12 * dt); F.hop += F.vy * dt; F.roll += F.rollV * dt; F.yaw += F.yawV * dt;
    if (F.hop <= 0 && F.vy < 0) {
      F.hop = 0;
      if (!F.hits && Math.abs(F.roll) < 0.55) {   // landed on its wheels: no damage, the speed stays
        player.damage = F.damage; const v = F.speed; player.vx = Math.cos(player.h) * v; player.vz = -Math.sin(player.h) * v;
        player.flip = null; player.saveUntil = performance.now() + 1500; crash(0.25); buzz(40); camera.userData.hit = 0.4;
        for (let k = 0; k < 24; k++) emit(spark, player.x + (Math.random() - 0.5) * 3, 0.15, player.z + (Math.random() - 0.5) * 3, player.vx * 0.5 + (Math.random() - 0.5) * 8, 1 + Math.random() * 3, player.vz * 0.5 + (Math.random() - 0.5) * 8, 0.4, 0.24, 0);
        flashWarn('Saved it!', 1400, false); return;
      }
      if (!F.hits) { F.rollV = F.dir * 7; player.vx += Math.sin(player.h) * F.dir * 6; player.vz += Math.cos(player.h) * F.dir * 6; }   // missed: now it really tumbles
      flipImpact(F); player.vx *= 0.68; player.vz *= 0.68;
      if (sp > 11 && F.hits < 5) { F.vy = Math.max(2, -F.vy * 0.4); F.rollV *= 0.78; F.yawV *= 0.7; }
      else {   // out of energy: it drops onto its roof or its side, never back on its wheels
        F.down = true; F.vy = 0;
        let q = Math.round(F.roll / (Math.PI / 2)); if (((q % 4) + 4) % 4 === 0) q += F.dir; F.target = q * Math.PI / 2;
      }
    }
  } else {   // sliding to a stop, sparks then fire
    F.roll += (F.target - F.roll) * Math.min(1, 6 * dt); F.yaw += F.yawV * dt; F.yawV *= Math.exp(-2 * dt);
    const k = Math.exp(-1.8 * dt); player.vx *= k; player.vz *= k;
    if (sp > 4) for (let n = 0; n < 3; n++) emit(spark, player.x + (Math.random() - 0.5) * 3, 0.15, player.z + (Math.random() - 0.5) * 3, player.vx * 0.4 + (Math.random() - 0.5) * 6, 1 + Math.random() * 3, player.vz * 0.4 + (Math.random() - 0.5) * 6, 0.45, 0.24, 0);
    else F.rest += dt;
  }
  if (F.down || F.hits > 1) {   // smoke and flames from the wreck
    if (Math.random() < dt * 30) emit(smoke, player.x + (Math.random() - 0.5) * 2, 0.9, player.z + (Math.random() - 0.5) * 2, (Math.random() - 0.5) * 1.5, 2 + Math.random() * 2, (Math.random() - 0.5) * 1.5, 1.6, 0.9, 2.6);
    if (F.down && Math.random() < dt * 22) emit(flame, player.x + (Math.random() - 0.5) * 1.6, 0.7, player.z + (Math.random() - 0.5) * 1.6, 0, 1.5 + Math.random() * 1.5, 0, 0.45, 0.7, -0.3);
  }
  if (F.rest > 1.8 || F.t > 8) {   // back to the track, still damaged
    player.damage = Math.min(0.3, F.damage + 0.12); lastBack = -1e9;   // the crew patches it up: a wreck costs time, not the race
    repairCar(player.mesh);   // wheels back on
    if (!backOnTrack()) player.flip = null;
    flashWarn(`Car wrecked! Engine ${Math.round((1 - player.damage) * 100)}%`, 2200, true);
  }
}
