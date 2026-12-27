function stepAI(dt) {
  const { pts, tans, nors, spacing } = track;
  const racing = state.mode === 'racing' || state.mode === 'finished';
  ais.forEach((a, k) => {
    if (a.fly) return stepFly(a, dt);
    if (a.out) { a.mesh.visible = false; return; }
    const i = ((Math.floor(a.prog) % N) + N) % N, j = (i + 1) % N, i2 = (i + 12) % N;
    const cur = Math.abs(Math.atan2(tans[i].x * tans[i2].z - tans[i].z * tans[i2].x, tans[i].x * tans[i2].x + tans[i].z * tans[i2].z));
    // rubber-banding keeps the race close, plus the odd mistake
    const gap = player.out ? 0 : (a.prog - player.prog) * spacing;
    const D = diffNow();   // (with Normal driving nobody loses time in the corners, so the rivals are 5% quicker too)
    let f = 1 - Math.max(-D.rubber[1], Math.min(D.rubber[0], gap / 500));
    a.mistake -= dt; if (a.mistake <= -3 && Math.random() < dt * 0.04 * D.mistakes) a.mistake = 1.1;
    if (a.mistake > 0) f *= 0.72;
    // overtake / avoid other cars: pick a clear side
    let targetLat = a.finished ? Math.sign(a.lat || a.side || 1) * (HALF_W - 2.2) : a.side * 0.9;   // finished: pull over to the edge
    const others = a.finished ? [] : [...(player.out ? [] : [{ prog: player.prog, lat: player.lat }]), ...ais.filter(o => o !== a && !o.out)];
    for (const o of others) {
      const lon = (o.prog - a.prog) * spacing;
      if (lon > -2 && lon < 11 && Math.abs(o.lat - a.lat) < 3.6) {
        const dir = a.lat >= o.lat ? 1 : -1;
        targetLat = Math.max(-(HALF_W - 3), Math.min(HALF_W - 3, o.lat + dir * 4.6));
        if (lon < 6) f *= 0.96;
      }
    }
    const prevLat = a.lat;
    // after a hit: slide sideways (tyres scrub the sideways speed off), spin, and only steer back once the driver recovers
    a.stun = Math.max(0, (a.stun || 0) - dt);
    a.vlat = (a.vlat || 0) * Math.exp(-(a.stun > 0 ? 0.6 : 2) * dt); a.lat += a.vlat * dt;   // a stunned car slides (its tyres have let go)
    // (CR6) lost: 1 = no control at all, then falling to 0 while the driver catches the car: it steers late, swings, has little grip to accelerate, and a car that stands across the road loses speed
    if (a.stun <= 0) a.daze = Math.max(0, (a.daze || 0) - dt); const lost = !(a.daze > 0) ? 0 : a.stun > 0 ? 1 : a.daze / a.dazeOf;
    a.spin = (a.spin || 0) * Math.exp(-2.5 * dt); a.yaw = (a.yaw || 0) + a.spin * dt; if (a.stun <= 0) a.yaw = Math.atan2(Math.sin(a.yaw), Math.cos(a.yaw)) * Math.exp(-(3 - 1.6 * lost) * dt) + Math.sin(simT * 5.5 + k * 2) * 0.9 * lost * Math.min(1, a.speed / 20) * dt;
    if (a.stun <= 0) a.lat += (targetLat - a.lat) * Math.min(1, (1.8 - 1.2 * lost) * dt);
    if (lost > 0) { f = Math.min(f, 1); a.speed *= Math.exp(-0.9 * Math.abs(Math.sin(a.yaw)) * dt); }
    const lim = BARRIER - 1.3;   // guard rail
    if (Math.abs(a.lat) > lim) { a.lat = Math.sign(a.lat) * lim; if (a.vlat * a.lat > 0) a.vlat *= -0.3; a.speed *= Math.exp(-1.5 * dt); }
    const offRoad = Math.abs(a.lat) > HALF_W + 1.4;
    let want = racing && !a.finished ? AI_PACE[k] * D.pace * (realDrive() ? 1 : 1.05) * RIVAL_V * f * (1 - Math.min(realDrive() ? 0.35 : 0.14, cur * D.corner)) : 0;
    if (NOLIM && want) want += Math.max(0, player.flowTop - MAX_SPEED) * D.pace * 0.9 * Math.max(0, 1 - cur * 2.5);   // (205) no limit is for everybody: on the straights the rivals grow with you
    if (a.stun > 0) want *= lost ? 0.42 : 0.55; else want *= 1 - 0.45 * lost;
    if (a.mesh.hurt) { want *= 1 - 0.3 * a.mesh.hurt; if (a.mesh.hurt > 0.2 && Math.random() < a.mesh.hurt * dt * 14) emit(smoke, a.x + Math.cos(a.h) * 1.6, 0.9, a.z - Math.sin(a.h) * 1.6, Math.random() - 0.5, 1.8, Math.random() - 0.5, 0.9, 0.8, 2.2); }
    if (a.mesh.wheelsOff) want *= Math.pow(0.78, a.mesh.wheelsOff);   // limping on a missing wheel
    const soft = offRoad && !NOLIM && !realDrive() && a.speed > GRASS.floor;   // Normal: the grass costs a rival the same 13 % a second as you
    if (offRoad) want = Math.min(want, NOLIM || realDrive() ? OFFROAD_MAX * 0.8 : GRASS.floor);
    if (soft) a.speed = Math.max(GRASS.floor, a.speed * GRASS.keep ** dt);
    else { const tune = (CARS[a.car] || CARS[0]).tune; a.speed += (want * (1 + (tune.top - 1) * 0.5) - a.speed) * Math.min(1, (a.stun > 0 || offRoad ? 0.8 : a.finished ? 0.9 : 1.5 * tune.accel * (1 - 0.6 * lost)) * dt); }
    if (a.finished && a.speed < 0.3) a.speed = 0;
    a.prog += a.speed * dt / spacing;
    if (!a.finished && racing && a.prog >= LAPS * N) {   // crossed the line after its 3rd lap: done, slow down at the side
      a.finished = true; a.finishT = state.raceClock;
      if (state.mode === 'finished' && !mp.on) showLocalResults();
    }
    // segment indices must come from the UPDATED progress, otherwise the car jumps back one segment each time it crosses a sample
    const fr = a.prog - Math.floor(a.prog), s0 = ((Math.floor(a.prog) % N) + N) % N, s1 = (s0 + 1) % N;
    const px = pts[s0].x * (1 - fr) + pts[s1].x * fr, pz = pts[s0].z * (1 - fr) + pts[s1].z * fr;
    const nx = nors[s0].x * (1 - fr) + nors[s1].x * fr, nz = nors[s0].z * (1 - fr) + nors[s1].z * fr;
    const tx = tans[s0].x * (1 - fr) + tans[s1].x * fr, tz = tans[s0].z * (1 - fr) + tans[s1].z * fr;
    a.x = px + nx * a.lat; a.z = pz + nz * a.lat;
    // nose points slightly into the lane change
    a.h = Math.atan2(-tz, tx) - Math.atan2((a.lat - prevLat) / Math.max(dt, 1e-3), Math.max(8, a.speed)) * 0.5 + a.yaw;
    a.mesh.position.set(a.x, 0, a.z); a.mesh.rotation.y = a.h;
    { const v = a.speed, turn = Math.atan2(Math.sin(a.h - (a.hPrev ?? a.h)), Math.cos(a.h - (a.hPrev ?? a.h))) / Math.max(dt, 1e-3), su = springStep(a.mesh, carSpec(a.car), (v - (a.vPrev ?? v)) / Math.max(dt, 1e-3), a.stun > 0 ? 0 : v * turn, dt);
      a.hPrev = a.h; a.vPrev = v; a.mesh.inner.rotation.x = su.roll; a.mesh.inner.rotation.z = su.pitch; a.mesh.inner.position.y = Math.max(0, su.hop * 0.25); }
    spinCar(a.mesh, a.speed, 0, dt);
    // (SM6) a rival that slides smokes and leaves marks, as you do
    { const slide = Math.abs(a.vlat) + Math.abs(Math.sin(a.yaw)) * a.speed; if (slide > 4 && a.speed > 6 && Math.hypot(a.x - player.x, a.z - player.z) < 110) {
      const amt = Math.min(1, slide / 12), ex = Math.cos(a.h), ez = -Math.sin(a.h); a.smokeAcc = (a.smokeAcc || 0) + (offRoad ? 60 : 90) * amt * dt; const n = Math.min(4, Math.floor(a.smokeAcc)); a.smokeAcc -= n; smokeOf = 2 + k;
      for (const w of [-1, 1]) { const qx = a.x - ex * 1.3 - ez * w * 0.95, qz = a.z - ez * 1.3 + ex * w * 0.95; if (!offRoad) addSkid(qx, qz, a.h, 'ai' + k + w);
        for (let q = 0; q < n; q++) emit(offRoad ? dust : smoke, qx + (Math.random() - 0.5) * 0.5, 0.2 + Math.random() * 0.25, qz + (Math.random() - 0.5) * 0.5, tx * a.speed * 0.18 + (Math.random() - 0.5) * 2.4, 0.6 + Math.random() * 1.2, tz * a.speed * 0.18 + (Math.random() - 0.5) * 2.4, 1.2 + 0.5 * amt + Math.random() * 0.6, 1.3 + Math.random() * 0.8, offRoad ? 3.4 : 4.6 + amt); }
      smokeOf = 0; } }
    const braking = a.speed > want + 2;
    if (NOLIM && a.speed > WILD && Math.hypot(a.x - player.x, a.z - player.z) < 120) burn(a.x, a.z, a.h, tx * a.speed, tz * a.speed, dt);
    for (const m of a.mesh.tails) m.emissiveIntensity = 1 + (braking ? 3 : 0);
    rearStep(a.mesh, track.theme.night || track.weather !== 'clear', track.weather === 'rain', braking, poolNow());
    if (track.weather === 'rain' && a.speed > 22 && Math.hypot(a.x - player.x, a.z - player.z) < 90) wheelSpray(a.x, a.z, Math.cos(a.h), -Math.sin(a.h), a.speed, 2);
    if (Math.hypot(a.x - player.x, a.z - player.z) < 130) sandTrail(a, a.x, a.z, Math.cos(a.h), -Math.sin(a.h), a.speed, 2, dt);
    for (const m of a.mesh.heads) m.emissiveIntensity = track.theme.night || track.weather === 'rain' || track.weather === 'sunset' ? 4 : 1.2;   // lights on in the rain / at dusk
    // contact with the player: two rigid boxes, an impulse at the point of touch (both cars move, turn and take damage)
    a.touch = Math.max(0, (a.touch || 0) - dt);
    if (racing && !a.finished && !player.finished && !player.out) {   // a car that has finished is out of the race: no contact
      const C = carSpec(build.car), ph = player.phys || (player.phys = PH.newState()), p = { tx, tz, nx, nz };
      const A = { x: player.x, z: player.z, h: player.h, vx: player.vx, vz: player.vz, r: ph.r, m: C.m }, B = aiBody(a, p), ct = sweepContact(A, B, dt);
      if (ct && NOLIM && !player.flip) {
        const side = (a.lat - prevLat) / Math.max(dt, 1e-3) - (a.vlat || 0);   // (its steering is not in its speed: a rival that turns into you drives into you)
        if (a.speed >= WILD && performance.now() - lastBack > 2000 && rivalHitsMe(A, B, ct, nx * side, nz * side)) { knockMe(a, p); return; }
        if (Math.hypot(player.vx, player.vz) >= WILD) { launch(a, p); return; }
      }
      if (ct) {
        const share = B.m / (A.m + B.m);
        player.x += ct.nx * ct.depth * share; player.z += ct.nz * ct.depth * share; aiPush(a, p, -ct.nx * ct.depth * (1 - share), -ct.nz * ct.depth * (1 - share));
        const res = PH.impulse(A, B, ct);
        if (res.speed > 0) {
          const jx = A.vx - player.vx, jz = A.vz - player.vz;
          player.vx = A.vx; player.vz = A.vz; ph.r = realDrive() ? Math.max(-6, Math.min(6, A.r)) : 0;
          const fresh = newImpact(a, res.speed);   // one contact = one hit of damage, not one per frame of pushing
          aiHit(a, p, B, res.dvB, ct, fresh, true);
          if (fresh) {
            jolt(player.mesh, jx, jz, player.h); player.loose = Math.min(1.2, res.dvA * 0.12);
            damageCar(player.mesh, ct.px, ct.pz, res.dvA * 2.6, player.vx, player.vz);
            bigCrash(res.dvA, -(ct.nx * Math.sin(player.h) + ct.nz * Math.cos(player.h)));
            const d = Math.min(hitCap(), (realDrive() ? 0.6 : 0.3) * PH.crashDamage(res.dvA), Math.max(0, maxHurt() - player.damage));   // (one hit never costs more than 15% of the engine)
            if (d > 0.01) { player.damage = Math.min(1, player.damage + d); flashWarn(`💥 Crash at ${Math.round(res.speed * 3.6)} km/h! Car ${carPct()}%`, 1500, true); }
            if (res.speed > 2) { crash(Math.min(1, 0.25 + res.speed / 25)); buzz(res.speed > 10 ? [60, 30, 90] : 40); camera.userData.hit = Math.min(0.8, 0.15 + res.dvA / 15); player.dirty = true; }
          }
        }
      }
    }
  });
  if (racing) for (let i = 0; i < ais.length; i++) for (let j = i + 1; j < ais.length; j++) if (!ais[i].finished && !ais[j].finished && !ais[i].out && !ais[j].out) {
    const at = a => aiAxes(((Math.floor(a.prog) % N) + N) % N);
    crashPair(ais[i], ais[j], at(ais[i]), at(ais[j]));
  }
  if (NOLIM && state.mode === 'racing' && !player.out && ais.length && ais.every(a => a.out && !a.fly)) finish(true);   // the last one standing, once the last explosion is over
}
