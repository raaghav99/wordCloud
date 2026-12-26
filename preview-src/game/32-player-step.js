function stepPlayer(dt) {
  if (player.fly) return stepFly(player, dt); if (player.out) { if (state.mode === 'racing' && (player.outT -= dt) <= 0) knockedOut(); return; }   // knocked out (no limit)
  const c = state.mode === 'racing' || state.mode === 'finished' ? inp() : {};
  const S = specOf(build), GT = GEAR_TOP.map(x => x * S.gearScale); if (NOLIM) GT[6] = Math.max(GT[6], player.flowTop * 1.15);   // sixth gear grows with you
  const fx = Math.cos(player.h), fz = -Math.sin(player.h), sx = Math.sin(player.h), sz = Math.cos(player.h);
  let vf = player.vx * fx + player.vz * fz, vl = player.vx * sx + player.vz * sz;
  const prevVf = vf, racing = state.mode === 'racing';
  if (state.mode === 'finished') { c.gas = false; c.brake = true; c.nitro = false; c.hand = false; }
  if (player.flip) { const held = tilt.on ? tilt.val : (c.left ? 1 : 0) - (c.right ? 1 : 0); for (const k of Object.keys(c)) c[k] = false; stepFlip(dt, held); }   // in the air: only the counter-steer counts
  const wreckVx = player.vx, wreckVz = player.vz;

  // --- nitro: hold NOS, or double-tap gas for a 3 s burst (then a 3 s gap). Long use heats the engine up; an overheat locks
  // nitro out for ~2-3 s (until the heat is back under OVERHEAT_RELEASE). ---
  if (player.heat >= 1) player.overheated = true; else if (player.overheated && player.heat < OVERHEAT_RELEASE) player.overheated = false;
  const nosOk = !player.overheated && racing;
  if (player.burstGap > 0) player.burstGap -= dt;
  const manualNos = !!c.nitro && nosOk && player.nitro > 0.01 && vf > -1;
  let burst = false;
  if (player.burstT > 0) {
    if (!nosOk || player.nitro <= 0.01) { player.burstT = 0; player.burstGap = BURST_GAP_S; }
    else { player.burstT -= dt; burst = true; if (player.burstT <= 0) { player.burstT = 0; player.burstGap = BURST_GAP_S; burst = false; } }
  }
  const wantNos = manualNos || burst;
  if (wantNos && !player.nitroOn) { beep(660, 0.25); buzz(40); }
  player.nitroOn = wantNos;
  if (manualNos) player.nitro = Math.max(0, player.nitro - 0.28 * dt); else if (burst) player.nitro = Math.max(0, player.nitro - 0.15 * dt);
  else if (racing) player.nitro = Math.min(1, player.nitro + NITRO_REGEN * dt);   // slow refill on its own
  const cool = player.overheated ? OVERHEAT_COOL : (Math.abs(vf) > 5 ? 0.1 : 0.06);
  player.heat = Math.max(0, Math.min(1.05, player.heat + (wantNos ? (manualNos ? 0.2 : 0.16) * (1 + 0.8 * S.boost) : -cool) * dt));

  // --- gearbox ---
  const gb = build.gearbox, sp0 = Math.abs(vf);
  let gf = 1, rpm;
  if (gb === 'cvt') {
    const tgt = sp0 < 2 && !c.gas ? 0.16 : 0.5 + 0.42 * Math.min(1, sp0 / 60) + (c.gas ? 0.06 : 0);   // (preview 20: standing still off the gas = idle; it held 3.7k before)
    player.rpm += (tgt - player.rpm) * Math.min(1, 4 * dt); rpm = player.rpm;
    gf = 1.12 * (1 - Math.max(0, sp0 - 40) / 200);
  } else {
    if (shiftReq && gb === 'manual') {
      const ng = Math.max(1, Math.min(6, player.gear + shiftReq));
      if (ng !== player.gear) {
        const over = sp0 / GT[ng] - 1;   // > 0: the lower gear forces the engine past its redline
        if (ng < player.gear && over > 0.15) moneyShift(over);
        player.gear = ng; player.shiftT = 0.12; buzz(14);   // (preview 30, idea 14) a short tick on every gear change
      }
    }
    shiftReq = 0;
    let r = sp0 / GT[player.gear];
    if (gb === 'auto') {
      if (r > 0.93 && player.gear < 6) { player.gear++; player.shiftT = 0.22; }
      else if (player.gear > 1 && sp0 < GT[player.gear - 1] * 0.62) { player.gear--; player.shiftT = 0.15; }
      r = sp0 / GT[player.gear];
    }
    player.shiftT = Math.max(0, player.shiftT - dt);
    gf = GEAR_MUL[player.gear] * S.gearTq * torque(r) * (player.shiftT > 0 ? 0 : 1);
    if (r > 1) { const k = 1 - Math.min(0.5, Math.min(1, r - 1) * 45 * dt / Math.max(20, sp0)); player.vx *= k; player.vz *= k; }  // engine braking when over-revving
    rpm = sp0 < 2 ? 0.16 + (c.gas ? 0.45 : 0) : Math.min(1.35, Math.max(0.14, r));   // > 1.05 only after a money shift
    player.rpm = rpm;
  }
  const thr = (c.gas || wantNos) ? 1 : 0;
  player.spool += (thr - player.spool) * Math.min(1, (thr ? 1 / S.lag : 3) * dt);   // turbo spool-up / lag

  updateDraft(dt);
  const dr = 1 + 0.07 * player.draft;   // slipstream: less air resistance right behind another car (local races only)
  const maxV = dr * (player.off && !NOLIM && realDrive() ? OFFROAD_MAX : (wantNos ? NITRO_MAX : MAX_SPEED)) * S.top * (player.overheated ? 0.88 : 1) * (1 - 0.1 * player.damage - (NOLIM ? 0 : 0.8) * player.damage ** 4) * (player.mesh && player.mesh.wheelsOff ? 0.95 : 1);
  const accel = (1 + 0.25 * player.draft) * (wantNos ? 62 : 30) * gf * S.accel * (1 + 0.45 * S.boost * player.spool) * (player.overheated ? 0.75 : 1) * (NOLIM ? 1 : 1 - 0.35 * player.damage - 0.6 * player.damage ** 4);   // engine 0% = dead: the car crawls to a stop (damage^4 keeps small damage gentle)
  if (thr && !(c.brake && vf >= 0)) vf += accel * PULL * punchAt(S, vf, maxV) * Math.max(0, 1 - vf / maxV) * dt * (vf < maxV ? 1 : 0);
  // MOTION: arcade handling, on purpose (the tyre model tried in 202 made the car slow in corners and hard to turn). Real physics takes over for
  // crashes (rigid boxes and impulses, physics.js), the body on its springs, and take-offs.
  const C = carSpec(build.car), ph = player.phys || (player.phys = PH.newState());
  if (state.mode === 'finished') vf = vf > 0 ? Math.max(0, vf - 12 * dt) : Math.min(0, vf + 20 * dt);   // after the flag: roll to a stop at the side, never reverse away
  else if (c.brake && c.gas && vf >= 0) vf = Math.max(0, vf - 45 * dt);   // both together: the brake wins and the car stands (first gear pulled harder than the brakes: it crept on at 43 km/h)
  else if (c.brake) vf += (vf > 0 ? -45 : -14) * dt;
  if (vf < -REVERSE_MAX) vf = -REVERSE_MAX;
  vf -= vf * (0.12 * (S.drag / 1.178) + S.roll) * dt;
  if (!c.gas && !c.brake && !wantNos) vf -= Math.sign(vf) * Math.min(Math.abs(vf), 6 * dt);
  // above what the car can hold (after a nitro boost): the extra speed bleeds off like air drag would, over a few seconds
  // (no limit: at 700 km/h that was three times as strong as the brake, just from letting go of the gas)
  if (vf > maxV) vf -= Math.min(NOLIM && !c.brake ? NL.lift * dt : 1e9, (vf - maxV) * Math.min(1, (wantNos ? 1 : 0.7) * dt));
  if (player.off && (NOLIM || realDrive())) vf -= NOLIM ? Math.sign(vf) * Math.min(Math.abs(vf), NL.dirt * dt) : vf * 0.8 * dt;
  // FLOW: flat out, on the road, no brake, no drift, no nitro, holding the top speed the car has now (not pulling any more):
  // the held top speed rises by FLOW_GAIN, each step slower than the last. It survives corners; a crash or going off the
  // road loses it. Nitro goes above it, and the extra then fades back to it (nitro speed is not earned speed).
  const flat = racing && thr && !c.brake && !player.off && !player.lockT && vf > 36 && !c.hand;
  // the earned speed holds (beats the drag); after a brake or a slow corner it comes back on the next straight, once the car is near its own top speed
  if (NOLIM) vf = stepNoLimit(S, c, vf, prevVf, maxV, thr, wantNos, dt);
  else if (flat && player.flowTop > 0 && (vf > player.flowTop - 8 || (vf > 0.72 * maxV && Math.abs(player.steer) < 0.3))) vf = Math.max(vf, Math.min(player.flowTop, prevVf + 3 / airOf(S) * dt));
  const atTop = !wantNos && (player.flowTop > 0 ? vf >= player.flowTop - 0.3 : vf > 0.72 * maxV && player.accel < 0.3);
  if (NOLIM) player.flowT = 0;
  else if (flat && atTop) {
    player.flowT += dt;
    const need = flowStep(S, player.flowN);
    if (player.flowT >= need) { player.flowT -= need; player.flowTop = (player.flowTop > 0 ? player.flowTop : vf) + FLOW_GAIN; player.flowN++; }
  } else if (!flat) player.flowT = 0;
  if (player.off && !NOLIM) {
    if (realDrive()) player.flowTop = 0;
    else {   // Normal: grass costs a share of the speed per second, the same on every computer; a short slip costs little
      const k = GRASS.keep ** dt, low = player.flowTop * k, road = player.flowTop > 0 ? Math.max(vf, Math.min(prevVf, player.flowTop)) : vf;   // (road: what the same moment on the road would leave; speed left over from nitro fades there too)
      if (prevVf > GRASS.floor) vf = thr && !c.brake && racing ? Math.max(GRASS.floor, Math.min(road, prevVf) * k) : Math.min(vf, prevVf * k); else if (vf > GRASS.floor) vf = GRASS.floor;
      if (player.flowTop) { player.flowN = Math.max(0, player.flowN - (player.flowTop - low) / FLOW_GAIN); player.flowTop = low > MAX_SPEED * S.top * 0.72 ? low : 0; }
    }
  }
  if (player.damage > 0.95) { player.flowTop = 0; player.deadT = (player.deadT || 0) + dt; if (player.deadT > 1.4 && !player.deadWarned) { player.deadWarned = true; flashWarn(mobile ? '🔧 ENGINE DEAD: 0% · ☰ to restart' : '🔧 ENGINE DEAD: 0% · hold R to restart', 3500, true); } } else player.deadT = 0;
  if (!player.flowTop) player.flowN = 0;
  player.braking = !!c.brake && vf > 1; player.throttle = thr;
  let target = (tilt.on ? tilt.val : PAD.on && PAD.val ? PAD.val : (c.left ? 1 : 0) - (c.right ? 1 : 0));   // only the driver steers: nothing else ever turns the wheel
  if (state.mode === 'finished') target = pullOver(player.x, player.z, player.h, player.idx, player.lat);   // after the flag: off the racing line
  if (realDrive() || tilt.on || state.mode === 'finished') {
    const calmer = !tilt.on && Math.abs(target) < Math.abs(player.steer) ? 1.6 : 1 / (1 + Math.max(0, sp0 - 35) / 70);   // keys are all or nothing: the faster you go the more gently the wheel turns in, and it always comes back quickly
    player.steer += (target - player.steer) * Math.min(1, (tilt.on ? 12 : 8 * calmer) * STEER_K[settings.steer || 'normal'] * dt);   // (preview 47, idea 35) steering response: Soft / Normal / Sharp
  } else player.steer = keySteer(target, dt);
  const sp = Math.abs(vf);
  player.lockT = Math.max(0, player.lockT - dt);
  const drift = (!!c.hand || player.lockT > 0) && sp > 14 && !player.off;
  // downforce grows with speed squared; very low ride at speed makes it flutter (porpoising)
  const real = realDrive(), porp = real ? S.porp * clamp01((sp - 40) / 16) : 0, ClEff = S.Cl * (1 + 0.35 * porp * Math.sin(simT * 21));
  const scrape = (player.off || player.onKerb) ? S.porp : 0;   // a low car bottoms out on the kerb / grass: sparks, and a little speed. (It was 3.5 for both: a slammed car on the kerb fell from 289 to 49 km/h
  // in half a second with the gas held, no crash and no word about it. To the owner it felt as if the up arrow had died: live log of 2026-12-26.)
  if (scrape > 0 && sp > 6) { if (!NOLIM) vf -= vf * (!player.off ? 0.06 : realDrive() ? 0.4 : 0) * scrape * dt; if (Math.random() < 0.5) emit(flame, player.x - fx * 0.5, 0.15, player.z - fz * 0.5, (Math.random() - 0.5) * 5, 1 + Math.random() * 2, (Math.random() - 0.5) * 5, 0.25, 0.35, 0.1); }
  // DRIFT BLEND: the slide does not switch on and off. It builds over ~0.12 s when the rear lets go and fades over ~0.4 s when you stop (grip comes back
  // gradually, so there is no snap), and every number below is a blend between "gripping" and "sliding" by driftAmt (0..1).
  player.driftAmt = (player.driftAmt || 0) + ((drift ? 1 : 0) - (player.driftAmt || 0)) * Math.min(1, (drift ? 16 : 2.6) * dt);
  const dA = player.driftAmt;
  // AFTER A CRASH (loose > 0) the tyres have let go for a moment: the car keeps the spin and the sideways speed the impact gave it
  player.loose = Math.max(0, (player.loose || 0) - dt); const slack = Math.min(1, player.loose * 2);
  if (!realDrive()) player.loose = 0;   // Normal: a knock never spins the car round
  ph.r *= Math.exp(-(player.loose > 0 ? 1.8 : 9) * dt);
  let yaw = player.steer * (1 - 0.6 * slack) * S.turn * 1.9 * Math.min(1, sp / 9) / (1 + (NOLIM ? Math.min(sp, 105) : sp) / ((realDrive() || tilt.on ? 70 : 109) * (1 + 0.8 * ClEff))) * (vf >= 0 ? 1 : -1) * (1 + 0.55 * dA);
  // a steady, controllable slide: the nose is gently pulled back toward where the car is really going (like a driver's counter-steer), less so
  // while you steer into the corner. Without it a slide at the wrong angle just spins out; with it you hold an angle with the steering.
  if (dA > 0.05 && sp > 8) yaw -= 0.4 * dA * (1 - 0.7 * Math.abs(player.steer)) * Math.max(-0.7, Math.min(0.7, Math.atan2(vl, Math.abs(vf))));
  player.yawV = yaw;
  { // the steered part turns the path with the car (part of the velocity stays in the old direction, or there would be no drifting) ...
    const a = yaw * dt, k0 = c.hand ? 0.4 : 0.1, k = k0 + (0.6 - k0) * dA, vl2 = vl * Math.cos(a) + vf * Math.sin(a), vf2 = vf * Math.cos(a) - vl * Math.sin(a);
    vl += k * (vl2 - vl); vf += k * (vf2 - vf);
    // ... the spin from a crash only turns the body: the car goes on in the direction it was thrown
    const b = ph.r * dt, l = vl * Math.cos(b) + vf * Math.sin(b); vf = vf * Math.cos(b) - vl * Math.sin(b); vl = l;
    if (!player.flip) player.h += a + b; }
  // sideways grip: while sliding, throttle holds the slide (the rear is pushed out), lifting off lets it straighten
  const gripDecay = (c.hand ? 3 : S.grip * (1 + ClEff * 0.55 * Math.min(2.2, (sp / 56) ** 2))) * (1 - 0.85 * slack), slideDecay = 1.6 * S.driftK * (thr ? 0.8 : 1.2);
  vl *= Math.exp(-(gripDecay + (slideDecay - gripDecay) * dA) * dt);
  if (NOLIM && dA > 0.03 && vf > 5 && Math.abs(vl) > vf * 0.84) { const v = Math.hypot(vf, vl); vf = v * 0.766; vl = Math.sign(vl) * v * 0.643; }   // never more than 40 degrees sideways: beyond that a held drift became a spin and the speed was gone
  if (NOLIM) { const k = holdDrift(c, thr, dA, Math.hypot(player.vx, player.vz), Math.hypot(vf, vl), dt); vf *= k; vl *= k; }
  const nfx = Math.cos(player.h), nfz = -Math.sin(player.h), nsx = Math.sin(player.h), nsz = Math.cos(player.h);
  player.vx = nfx * vf + nsx * vl; player.vz = nfz * vf + nsz * vl;
  if (player.flip) { player.vx = wreckVx; player.vz = wreckVz; ph.r = 0; }   // in a wreck only the ground and the rails slow the car
  player.x += player.vx * dt; player.z += player.vz * dt;
  player.vf = vf; player.slip = Math.abs(vl);
  player.accel += ((vf - prevVf) / Math.max(dt, 1e-3) - player.accel) * Math.min(1, 6 * dt);
  // what the springs feel (body roll and pitch): kept to figures a real car on slicks could reach
  ph.ax = Math.max(-20, Math.min(14, player.accel)); ph.ay = Math.max(-13, Math.min(13, yaw * sp * 0.25));
  if (dA > 0.4 && sp > 14 && !player.off && Math.random() < dt * 30 * dA) for (const side of [-0.8, 0.8]) emit(smoke, player.x - nfx * 1.6 + nsx * side, 0.25, player.z - nfz * 1.6 + nsz * side, player.vx * 0.3, 0.8, player.vz * 0.3, 0.6, 0.7, 2);

  // floor sparks: at speed the car is pressed onto the road (downforce) and the floor scrapes; low ride and big wings spark more
  if (racing && sp > 34 && !player.off) {
    const press = (sp - 34) / 20 * (0.3 + S.porp + Math.max(0, S.Cl - 0.6) * 0.8);
    for (let n = Math.random() < press * dt * 24 ? 5 + (Math.random() * 6 | 0) : 0; n > 0; n--) {
      const side = (Math.random() - 0.5) * 1.7, back = 1.5 + Math.random() * 0.6;
      emit(spark, player.x - nfx * back + nsx * side, 0.09, player.z - nfz * back + nsz * side, player.vx * 0.55 + (Math.random() - 0.5) * 5, 0.8 + Math.random() * 2.2, player.vz * 0.55 + (Math.random() - 0.5) * 5, 0.35 + Math.random() * 0.3, 0.24, 0);
    }
  }
  stepRoll(dt, S, sp, racing);
  // drift scoring -> fills nitro
  const sliding = sp > 14 && Math.abs(vl) > 4.5 && !player.off && !player.flip && state.mode === 'racing';
  if (sliding) {
    player.drifting = true; player.driftIdle = 0;
    player.driftScore += Math.abs(vl) * sp * 0.06 * player.driftCombo * dt;
    player.driftCombo = Math.min(5, player.driftCombo + 0.35 * dt);
    player.nitro = Math.min(1, player.nitro + 0.16 * dt);
  } else if (player.drifting || player.driftScore > 0) {
    player.driftIdle += dt;
    if (player.driftIdle > 0.9) {
      if (!player.off) { player.driftTotal += Math.round(player.driftScore); player.bestDrift = Math.max(player.bestDrift || 0, Math.round(player.driftScore)); if (player.driftScore > 60) beep(990, 0.12); }
      player.driftScore = 0; player.driftCombo = 1; player.drifting = false;
    }
  }

  // track position
  const { pts, tans, nors } = track;
  const [i, d] = nearestIdx(player.x, player.z, player.idx);
  let di = i - player.idx; if (di < -N / 2) di += N; if (di > N / 2) di -= N;
  player.idx = i; player.prog += di;
  player.off = d > HALF_W + 1.4; player.onKerb = d > HALF_W - 0.4 && !player.off;
  // (preview 54, idea 24) CORNER ALERT (optional, Options row): a soft tick + "⚠ Corner" when a sharp bend is ahead and you are fast and not braking
  if (settings.corner && state.mode === 'racing' && player.started && !state.paused) cornerAlert(i, Math.hypot(player.vx, player.vz));
  // (preview 41, idea 32) STUCK?: barely moving for 4 s while racing -> a hint to use back-on-track
  if (state.mode === 'racing' && player.started && !state.paused) { if (Math.hypot(player.vx, player.vz) < 1.5) { player.stillT = (player.stillT || 0) + dt; if (player.stillT > 4) { flashWarn(mobile ? 'Stuck? tap ↺ Reset' : 'Stuck? press T', 1200, false); } } else player.stillT = 0; }
  // (preview 30, idea 17) race summary numbers
  if (state.mode === 'racing' && player.started) { const sp = Math.hypot(player.vx, player.vz); if (sp > player.topSpd) player.topSpd = sp; player.dist = (player.dist || 0) + sp * dt; if (player.off) { player.offT += dt; player.dirty = true; } }
  // (preview 29, idea 1) WRONG WAY: facing against the track direction for more than 1.2 s while moving -> a clear warning (T / the button puts you back)
  { const spd = Math.hypot(player.vx, player.vz), dotT = Math.cos(player.h) * tans[i].x - Math.sin(player.h) * tans[i].z;
    if (state.mode === 'racing' && player.started && spd > 3 && dotT < -0.35) player.wrongT = (player.wrongT || 0) + dt; else player.wrongT = Math.max(0, (player.wrongT || 0) - dt * 3);
    if (player.wrongT > 1.2) { flashWarn(mobile ? '⛔ WRONG WAY · tap ↺' : '⛔ WRONG WAY · press T', 400, true); if (performance.now() - lastWrongBeep > 1500) { lastWrongBeep = performance.now(); beep(330, 0.12); } } }   // (preview 90, idea 111) soft low beep about every 1.5 s
  player.lat = (player.x - pts[i].x) * nors[i].x + (player.z - pts[i].z) * nors[i].z;

  // guard rail: the corner of the car that reaches furthest is stopped, with an impulse at that very point,
  // so a glancing blow scrapes and straightens the car while a square hit spins it
  player.hitT -= dt;
  const lim = BARRIER - 0.3;
  let worst = 0, hitX = 0, hitZ = 0, out = 0; const touching = [];
  for (const [f, w] of [[1, 1], [1, -1], [-1, 1], [-1, -1], [1, 0]]) {
    const cx = player.x + nfx * PH.HALF_LEN * f + nsx * PH.HALF_WID * w, cz = player.z + nfz * PH.HALF_LEN * f + nsz * PH.HALF_WID * w;
    const [k] = nearestIdx(cx, cz, player.idx), off = (cx - pts[k].x) * nors[k].x + (cz - pts[k].z) * nors[k].z;
    if (Math.abs(off) > lim) touching.push([cx, cz, Math.abs(off) - lim, Math.sign(off)]);
    if (Math.abs(off) - lim > worst) { worst = Math.abs(off) - lim; hitX = cx; hitZ = cz; out = Math.sign(off) * 1; player.railI = k; }
  }
  if (worst > 0) {
    { const near = touching.filter(t => t[3] === out && worst - t[2] < 0.12); hitX = near.reduce((v, t) => v + t[0], 0) / near.length; hitZ = near.reduce((v, t) => v + t[1], 0) / near.length; }
    const k = player.railI, dx = nors[k].x * out, dz = nors[k].z * out;
    player.x -= dx * worst; player.z -= dz * worst;
    const body = { x: player.x, z: player.z, vx: player.vx, vz: player.vz, r: ph.r, m: C.m };
    const res = PH.impulse(body, null, { nx: -dx, nz: -dz, px: hitX - dx * worst, pz: hitZ - dz * worst }, 0.3);
    player.vx = body.vx; player.vz = body.vz; ph.r = real ? Math.max(-6, Math.min(6, body.r)) : 0;
    const vn = res.speed;
    if (vn > (real ? 2.5 : 4) && player.hitT <= 0 && !(player.flip && !player.flip.hits)) {   // (not while it is still flying, before the first landing)
      player.hitT = 0.3; player.dirty = true; player.hits = (player.hits || 0) + 1; crash(Math.min(1, vn / 22)); buzz(vn > 10 ? [60, 30, 90] : 60);
      camera.userData.hit = Math.min(1, vn / 20); player.loose = Math.min(1.2, res.dvA * 0.12);
      jolt(player.mesh, -dx * res.dvA, -dz * res.dvA, player.h);
      for (let n = 0; n < 12; n++) emit(flame, hitX, 0.6, hitZ, (Math.random() - 0.5) * 14 - dx * 6, Math.random() * 6, (Math.random() - 0.5) * 14 - dz * 6, 0.35, 0.5, 0.2);
      for (let n = 0; n < Math.min(70, 18 + vn * 3); n++) emit(spark, hitX, 0.4 + Math.random() * 0.5, hitZ, (Math.random() - 0.5) * 16 - dx * 5 + player.vx * 0.4, 1 + Math.random() * 5, (Math.random() - 0.5) * 16 - dz * 5 + player.vz * 0.4, 0.7, 0.26, 0.1);
      damageCar(player.mesh, hitX, hitZ, res.dvA * 2.2, player.vx, player.vz);
      const broke = railHit(hitX, hitZ, k, out, vn);   if (broke > 0.12) wallBreak(broke);   // (205) the wall is damaged too
      if (broke > 0.2) for (let n = 0; n < 3 + broke * 9; n++) { const o = railChunk(); o.position.set(hitX, 0.5 + Math.random() * 0.6, hitZ); scene.add(o); debris.push({ obj: o, vx: -dx * (2 + Math.random() * 7) + player.vx * 0.35 + (Math.random() - 0.5) * 6, vy: 3 + Math.random() * 7, vz: -dz * (2 + Math.random() * 7) + player.vz * 0.35 + (Math.random() - 0.5) * 6, wx: (Math.random() - 0.5) * 14, wz: (Math.random() - 0.5) * 14, roll: false, life: 4 }); }
      if (broke) for (let n = 0; n < 6 + broke * 22; n++) emit(dust, hitX, 0.5, hitZ, -dx * Math.random() * 5 + player.vx * 0.2 + (Math.random() - 0.5) * 4, 0.6 + Math.random() * 2.5, -dz * Math.random() * 5 + player.vz * 0.2 + (Math.random() - 0.5) * 4, 1.1, 0.9, 2.4);
      const d = Math.min(hitCap(), (realDrive() ? 0.6 : 0.3) * PH.crashDamage(res.dvA), Math.max(0, maxHurt() - player.damage));   // (one hit never costs more than 15% of the engine)
      if (d > 0.01) { player.damage = Math.min(1, player.damage + d); flashWarn(`💥 Hit the rail at ${Math.round(vn * 3.6)} km/h! Car ${carPct()}%`, 1500, true); }
    }
    if ((vn < 9 || !real) && !player.flip) {   // a glancing touch: the car lines up with the rail instead of sticking to it
      const df = angDiff(Math.atan2(-tans[k].z, tans[k].x), player.h); if (Math.abs(df) < Math.PI / 2) player.h += df * Math.min(1, 5 * dt); }
    if (!player.flip) bigCrash(res.dvA, dx * nsx + dz * nsz);
    const slide = Math.hypot(player.vx, player.vz);   // scraping along the rail: a stream of sparks and the paint wears
    if (slide > 8) {
      for (let n = 0; n < 3; n++) emit(spark, hitX, 0.35 + Math.random() * 0.3, hitZ, -player.vx * 0.3 + (Math.random() - 0.5) * 6, 0.5 + Math.random() * 3, -player.vz * 0.3 + (Math.random() - 0.5) * 6, 0.5, 0.2, 0.05);
      if (player.mesh) scuff(player.mesh, Math.min(0.02, slide * 0.008 * dt));
    }
  }

  // lap logic
  if (state.mode === 'racing') {
    if (!player.started && player.prog >= 0) { player.started = true; player.lapStart = state.raceTime; }
    if (player.prog >= (player.lap + 1) * N) {
      const lt = state.raceTime - player.lapStart, prevBest = player.best; player.lapStart = state.raceTime;
      const clean = !player.dirty; player.dirty = false; (player.laps || (player.laps = [])).push({ t: lt, clean });   // (preview 32, ideas 9 + 11) clean lap badge, lap list
      if (player.best == null || lt < player.best) player.best = lt;
      const saved = store.get(bestKey(track.idx), null); let rec = false;
      if (saved == null || lt < saved) { store.set(bestKey(track.idx), lt); player.newRecord = true; savedBestStale = true; rec = saved != null; }
      player.lap++; beep(880); buzz(rec ? [30, 40, 30, 40, 80] : [30, 40, 30]);   // (preview 58, idea 46) a longer buzz for a new personal best lap   // (preview 30, idea 14) lap done
      if (player.lap < LAPS) lapBanner(player.lap, lt, prevBest == null ? null : lt - prevBest, rec, clean, player.lap === LAPS - 1);
      if (player.lap >= LAPS) finish();
    }
  }
}

// steering that takes a finished car to the edge of the road (the side it is nearer to), so it is not parked on the racing line
function pullOver(x, z, h, idx, lat) {
  const { pts, nors } = track, k = (idx + 10) % N, side = (lat >= 0 ? 1 : -1) * (HALF_W - 2.2);
  const tx = pts[k].x + nors[k].x * side, tz = pts[k].z + nors[k].z * side;
  return Math.max(-1, Math.min(1, angDiff(Math.atan2(-(tz - z), tx - x), h) * 2.5));
}
