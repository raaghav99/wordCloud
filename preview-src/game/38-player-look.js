
// Slipstream: close behind another car, in its wake, the air pushes less: a little more top speed and pull, building up the longer you stay there.
const $draft = document.getElementById('draft');
function updateDraft(dt) {
  let target = 0;
  if (!mp.on && state.mode === 'racing' && !player.finished && !player.off) {
    const fx = Math.cos(player.h), fz = -Math.sin(player.h), sx = Math.sin(player.h), sz = Math.cos(player.h);
    for (const a of ais) {
      if (a.finished || a.out || !a.mesh.visible) continue;
      const dx = a.x - player.x, dz = a.z - player.z, along = dx * fx + dz * fz, side = Math.abs(dx * sx + dz * sz);
      if (along > 4 && along < 30 && side < 1.6 + along * 0.07) target = Math.max(target, 1 - (along - 4) / 26);
    }
  }
  player.draft += (target - player.draft) * Math.min(1, dt * (target > player.draft ? 1.6 : 2.5));
  if ($draft) $draft.classList.toggle('on', player.draft > 0.3);
}
// (preview 20) slip angle: how far the direction the car is really going is from where its nose points (radians; < 0 = going to its right)
function slipAngle(p) { const sp = Math.hypot(p.vx, p.vz); if (sp < 6) return 0; let d = Math.atan2(-p.vz, p.vx) - p.h; d = Math.atan2(Math.sin(d), Math.cos(d)); return Math.abs(d) > 1.6 ? 0 : d; }   // (going backwards: no "slide")
function spinCar(car, vf, steer, dt) {
  car.spin += vf / 0.36 * dt; setBlur(car.wheelMat, vf / 0.36);
  for (const w of car.wheels) { w.mesh.rotation.z = -car.spin; if (w.front) w.piv.rotation.y = steer * 0.5; }
}
let simT = 0;
// (201) exhaust backfire: on an upshift under power, when you lift off at high revs, and as the nitro runs out
const BF = { gear: 1, thr: 0, nos: false, t: 0, cool: 0 };
function backfireStep(dt, fx, fz, sx, sz, sp) {
  BF.cool -= dt;
  const racing = state.mode === 'racing' && !player.flip;
  const shifted = player.gear > BF.gear && player.throttle > 0.5, lifted = BF.thr > 0.5 && player.throttle < 0.2 && player.rpm > 0.55, nosEnd = BF.nos && !player.nitroOn;
  if (racing && BF.cool <= 0 && sp > 18 && (shifted || lifted || nosEnd)) { BF.t = lifted || nosEnd ? 0.3 : 0.14; BF.cool = 0.5; backfire(lifted || nosEnd ? 1 : 0.6); }
  BF.gear = player.gear; BF.thr = player.throttle; BF.nos = player.nitroOn;
  if (BF.t <= 0) return;
  BF.t -= dt;
  if (Math.random() < 0.75) for (const side of [-0.45, 0.45]) {
    const px = player.x - fx * 2.4 + sx * side, pz = player.z - fz * 2.4 + sz * side, v = 4 + Math.random() * 7;
    emit(flame, px, 0.34, pz, player.vx - fx * v, Math.random() * 1.2, player.vz - fz * v, 0.1 + Math.random() * 0.08, 0.6 + Math.random() * 0.7, -0.3);
    if (Math.random() < 0.3) emit(spark, px, 0.3, pz, player.vx * 0.6 - fx * v + (Math.random() - 0.5) * 3, Math.random() * 2, player.vz * 0.6 - fz * v + (Math.random() - 0.5) * 3, 0.3, 0.16, 0);
  }
}
function animatePlayer(dt) {
  simT += dt;
  const car = player.mesh, sp = Math.abs(player.vf), vf = player.vf;
  // (preview 20) in a slide the front wheels point where the car is going (the counter-steer you see on a real drift car), and
  // the body leans with the slide itself, not with the steering sign (which flipped the lean when you counter-steered)
  const slip = slipAngle(player), dA = player.driftAmt || 0, wheel = (player.steer * 0.5) * (1 - dA) + Math.max(-0.6, Math.min(0.6, slip)) * dA;
  spinCar(car, vf, wheel / 0.5, dt);
  const ph = player.phys, su = springStep(car, carSpec(build.car), ph ? ph.ax : 0, ph ? ph.ay : 0, dt);   // real weight transfer on springs: it overshoots and settles
  car.roll = su.roll; car.pitch = su.pitch;
  car.inner.rotation.x = car.roll; car.inner.rotation.z = car.pitch + (player.light || 0) * 0.05;   // light at speed: the nose comes up
  const rumble = (player.off ? 0.07 : 0.012) * Math.min(1, sp / 25) + (realDrive() ? specOf(build).porp * Math.min(1, Math.max(0, sp - 40) / 16) * 0.05 : 0);
  car.inner.position.y = (build.ride - 0.5) * 0.12 + Math.sin(simT * 38) * rumble + Math.sin(simT * 11) * rumble * 0.6 + su.hop * 0.25;
  const F = player.flip, T = player.tip;
  car.inner.position.x = car.inner.position.z = 0; car.inner.rotation.y = 0;
  if (!F && (T || player.wobble)) {   // wobble, or up on the outer two wheels (turning about the line where they touch the road)
    const th = (T ? T.dir * T.phi : car.roll) + (player.wobble || 0), p = Math.sign(th) * TIP.T;
    car.inner.rotation.x = th;
    if (T) { car.inner.position.y += p * Math.sin(th); car.inner.position.z = p * (1 - Math.cos(th)); }
  }
  if (F) {   // tumble about the middle of the car, resting on whatever side is down
    const sup = Math.abs(Math.cos(F.roll)) * 0.6 + Math.abs(Math.sin(F.roll)) * 1.1;
    car.inner.rotation.x = F.roll; car.inner.rotation.y = F.yaw;
    car.inner.position.y = sup + F.hop - 0.6 * Math.cos(F.roll); car.inner.position.z = -0.6 * Math.sin(F.roll);
  }
  // lights: brake lights glow when braking, headlights stronger at night
  const night = track.theme.night, dim = night || track.weather === 'rain' || track.weather === 'sunset';   // dim light: lights on
  const lit = driftLit();
  for (const m of car.tails) m.emissiveIntensity = 1 + (lit ? 3 : 0);
  rearStep(car, dim, track.weather === 'rain' && !player.flip, lit, player.flip ? 0 : poolNow());
  for (const m of car.heads) m.emissiveIntensity = dim ? 4 : 1.2;
  const fx = Math.cos(player.h), fz = -Math.sin(player.h), sx = Math.sin(player.h), sz = Math.cos(player.h);
  headSpot.intensity = night ? 140 : dim ? 60 : 0;
  headSpot.position.set(player.x + fx * 2.2, 0.8, player.z + fz * 2.2);
  headSpot.target.position.set(player.x + fx * 30, 0, player.z + fz * 30);
  if ((player.heat > 0.8 && Math.random() < 0.6) || (player.damage > 0.3 && Math.random() < player.damage * 0.25)) emit(smoke, player.x + fx * 1.6, 0.9, player.z + fz * 1.6, (Math.random() - 0.5), 1.8, (Math.random() - 0.5), 0.9, 0.8, 2.2);
  // nitro flames: a thin blue-white core inside an orange tongue that shrinks as it streams back (not a fat orange blob)
  { const b = nosPhase(player, player.nitroOn && !player.flip, dt); if (b >= 0) for (let k = 0; k < 2; k++) nitroFlame(player.x, player.z, fx, fz, sx, sz, b, player.nitroOn ? 1 : 0.4 + 0.6 * player.nosOut / NOS_OUT); }
  backfireStep(dt, fx, fz, sx, sz, sp); burnStep(dt, sp);
  // rain: a fine spray of water thrown up behind the wheels when fast
  if (track.weather === 'rain' && sp > 22 && !player.off && state.mode !== 'countdown') wheelSpray(player.x, player.z, fx, fz, sp, 1.6);
  if (!player.off && !player.flip && state.mode !== 'countdown') sandTrail(player, player.x, player.z, fx, fz, sp, 1.6, dt);
  // tyre smoke + skid marks when sliding, dust when on the grass
  const sliding = player.drifting || (player.slip > 4.5 && sp > 14);
  if ((sliding || (player.off && sp > 8)) && state.mode !== 'countdown') {
    // (preview 20) smoke per SECOND, more the harder the tyres slide (it was per frame: thin at 30 fps, too thick at 144 Hz); the puffs
    // start with a little of the car's speed and are left behind where the slide happened, so a drift leaves a trail
    const amt = player.off ? 1 : Math.max(0.35, Math.min(1, player.slip / 9)), want = (player.off ? 150 : 210) * amt * dt;
    player.smokeAcc = (player.smokeAcc || 0) + want; const n = Math.min(8, Math.floor(player.smokeAcc)); player.smokeAcc -= n;
    smokeOf = 1; for (const wx of [-1, 1]) {
      const px = player.x - fx * 1.3 + sx * wx * 0.95, pz = player.z - fz * 1.3 + sz * wx * 0.95;
      for (let k = 0; k < n; k++) emit(player.off ? dust : smoke, px + (Math.random() - 0.5) * 0.5, 0.2 + Math.random() * 0.25, pz + (Math.random() - 0.5) * 0.5, player.vx * 0.18 + (Math.random() - 0.5) * 2.4, 0.6 + Math.random() * 1.2, player.vz * 0.18 + (Math.random() - 0.5) * 2.4, (player.off ? 1.0 : 1.3 + 0.6 * amt) + Math.random() * 0.8, 1.3 + Math.random() * 0.8, player.off ? 3.4 : 4.6 + 1.6 * amt);
      if (sliding && !player.off) {
        addSkid(px, pz, player.h, 'me' + wx);
        // rubber crumbs: thrown out sideways from the tyre (away from the car) and up a little, carried along with some of the car's speed
        player.crumbAcc = (player.crumbAcc || 0) + 45 * amt * dt; const nc = Math.min(4, Math.floor(player.crumbAcc)); player.crumbAcc -= nc;
        for (let k = 0; k < nc; k++) emit(rubber, px + (Math.random() - 0.5) * 0.3, 0.12, pz + (Math.random() - 0.5) * 0.3, player.vx * 0.35 + sx * wx * (1 + Math.random() * 3) + (Math.random() - 0.5) * 2, 1.2 + Math.random() * 2.6, player.vz * 0.35 + sz * wx * (1 + Math.random() * 3) + (Math.random() - 0.5) * 2, 0.9 + Math.random() * 0.7, 0.07 + Math.random() * 0.05, 0);
      }
    } smokeOf = 0;
  }
  $fx.style.opacity = player.nitroOn ? '0.9' : '0';
  // kerb rumble: driving on the red-and-white kerb buzzes the camera a little and pulses the phone (a short tap about 7 times a second)
  const kerb = player.onKerb && !player.off && sp > 18 && state.mode === 'racing' ? Math.min(1, sp / 40) : 0;
  camera.userData.shake = player.nitroOn ? 0.06 : (player.off ? 0.04 * Math.min(1, sp / 20) : kerb * 0.03);
  if (kerb > 0 && performance.now() - (player.kerbVibT || 0) > 140) { player.kerbVibT = performance.now(); buzz(10); }
}
