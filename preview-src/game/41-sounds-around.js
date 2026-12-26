// (204) tyres on the road and the two nearest rivals, for the ears
const _near = [];
function soundAround(dt) {
  const on = engineOn(), air = !!(player.tip || player.flip); setEngine(CARS[build.car].id);
  updateRoad(Math.hypot(player.vx, player.vz), player.off, player.onKerb, player.slip, on && !air);
  _near.length = 0; const cx = camera.position.x, cz = camera.position.z, e = camera.matrixWorld.elements;
  const add = (id, m, car) => {
    if (!m || !m.visible) return; const x = m.position.x, z = m.position.z, A = m.userData.snd ||= { x, z, sp: 0, d: 0, vr: 0 }, d = Math.hypot(x - cx, z - cz) + 0.01, k = Math.min(1, dt * 6);
    if (dt > 0) { A.sp += (Math.min(110, Math.hypot(x - A.x, z - A.z) / dt) - A.sp) * k; if (A.d) A.vr += (Math.max(-90, Math.min(90, (A.d - d) / dt)) - A.vr) * k; } A.x = x; A.z = z; A.d = d;
    if (d < 90) _near.push({ id, car, d, sp: A.sp, vr: A.vr, pan: ((x - cx) * e[0] + (z - cz) * e[2]) / d });
  };
  ais.forEach((a, k) => add('a' + k, a.mesh, CARS[a.car]?.id)); for (const [id, r] of remotes) add(id, r.mesh, CARS[r.mesh?.carIdx]?.id);
  _near.sort((a, b) => a.d - b.d); _near.length = Math.min(2, _near.length); updateRivals(_near, on);
  // (205) the crowd in the nearest stands and the sea, from where they are
  let cr = 0, cp = 0; for (const [x, z] of standSpots) { const dx = x - cx, dz = z - cz, d = Math.hypot(dx, dz) + 0.01, k = 1 / (1 + (Math.max(0, d - 22) / 26) ** 2); if (k > cr) { cr = k; cp = (dx * e[0] + dz * e[2]) / d; } }
  const S = THEMES[track.idx].sea, sd = S ? Math.max(0, (S.z - cz) * S.dir) : 1e9, all = state.mode === 'racing' || state.mode === 'countdown' || state.mode === 'finished';
  updatePlace(all && cr > 0.03 ? cr : 0, cp, player.drifting || performance.now() < (player.cheerT || 0) || state.mode === 'finished' || (_near.length && _near[0].d < 12) ? 1 : 0, all && S ? 1 / (1 + (sd / 45) ** 1.5) : 0, S ? S.dir * e[2] : 0);
}
// silence around the car: pause, garage
function hush() { fireSound(0); updateRoad(0, false, false, 0, false); updateRivals([], false); updatePlace(0, 0, 0, 0, 0); }

// ---------- online multiplayer: remote cars + room callbacks (lobby UI + socket live in mp.js) ----------
// Each remote car is drawn from its newest report, PREDICTED forward along its velocity for the time since it was sent
// (at most EXTRAP_S), and the drawn car follows that prediction smoothly (no freezes when a report is late, no jump when
// late reports arrive in a burst). Reports carry the sender's own clock (ts); the receiver learns the offset between the
// clocks from the fastest arrivals, so a report's age is known even when the network delay varies.
// EVENTS: what was going on, sent with every diagnostic event (events.js)
let gasOff = 'never pressed';   // why gas is not held: the player let go (keyup) or the window lost the keyboard (blur)
addEventListener('keyup', e => { if (actionOf(e.code) === 'gas') gasOff = 'keyup'; });
addEventListener('blur', () => { gasOff = 'blur'; });
const keySend = () => { const k = keySummary(); if (settings.keytrack && k.presses > 5) { logEvent('keys', { ...k, drive: settings.drive, steer: settings.steer || 'normal' }); const w = keyWords(); while (w.length) logEvent('key_trace', { w: w.splice(0, 22).join(' ') }); } keyReset(); keySentAt = performance.now(); };
let keySentAt = 0;   // after each race, or when a new one starts
eventContext(() => ({ drive: realDrive() ? 'real' : 'normal', flips: realDrive(), link: mp.on ? 'ok' : mp.reconnecting ? 'lost' : 'none', quiet: mp.on ? mpQuiet() : null, mode: state.mode, online: !!mp.inRace, track: track.idx, car: (CARS[build.car] || CARS[0]).id, kmh: Math.round(Math.hypot(player.vx, player.vz) * 3.6), eng: Math.round((1 - player.damage) * 100), wheels: player.mesh && player.mesh.wheelsOff || 0,
  off: !!player.off, kerb: !!player.onKerb, ride: +(+build.ride).toFixed(2), hits: player.hits || 0, hot: !!player.overheated, gear: player.gear, lap: player.lap, lat: Math.round(player.lat), touch: mobile, focus: document.hasFocus(), fps: fpsN > 10 ? Math.round(fpsN / fpsAcc) : null }));
// the speed falls by a third while gas is held and the brake is not: send the reason along (the numbers above)
// how smoothly the race runs: one 'perf' event per minute of racing (and at the end). slow = frames longer than 33 ms, worst = the longest one
const PF = { n: 0, ms: 0, cpu: 0, slow: 0, hitch: 0, worst: 0, top: 0, sent: 0 };
function perfFrame(ms, cpu) { if (ms > 2000) return; PF.n++; PF.ms += ms; PF.cpu += cpu; if (ms > 33) PF.slow++; if (ms > 100) PF.hitch++; PF.worst = Math.max(PF.worst, ms); PF.top = Math.max(PF.top, Math.hypot(player.vx, player.vz) * 3.6); if (PF.ms >= 60000) perfSend(); }
function perfSend() {
  if (PF.ms > 5000 && PF.sent < 15) { PF.sent++; logEvent('perf', { avgFps: Math.round(1000 * PF.n / PF.ms), slowPct: +(100 * PF.slow / PF.n).toFixed(1), hitches: PF.hitch, worstMs: Math.round(PF.worst), cpuMs: +(PF.cpu / PF.n).toFixed(1), topKmh: Math.round(PF.top), secs: Math.round(PF.ms / 1000), battery: battery ? Math.round(battery.level * 100) : null, charging: battery ? battery.charging : null, gfx: GFX_LEVEL(), cut: SM.S.tier, cuts: SM.S.steps, cpu: SM.S.cpu, ram: SM.S.ram, threads: SM.S.threads, hot: SM.S.pressure, px: renderer.domElement.width + 'x' + renderer.domElement.height, gpu: String(GPU || '').slice(0, 80) }); }
  Object.assign(PF, { n: 0, ms: 0, cpu: 0, slow: 0, hitch: 0, worst: 0, top: 0 });
}
const spd = []; let raceSeen = 0, coast = 0, coastV = 0;
setInterval(() => {
  const on = state.mode === 'racing' && !state.paused && !pauseMenu; markRace(on);
  if (on && raceSeen !== raceNo) { raceSeen = raceNo; keySend(); perfSend(); logEvent('race_start'); }
  const c = on ? inp() : {}, v = Math.hypot(player.vx, player.vz) * 3.6;
  if (on && !c.gas && !c.brake && !c.hand && !mobile && !player.flip && !player.out) {   // rolling out without gas: did the player let go, or did the key get lost?
    if (coast === 0) coastV = v; if (++coast === 6 && coastV > 90 && v < coastV * 0.8) logEvent('slowed_without_gas', { from: Math.round(coastV), why: gasOff }, 15000);
  } else coast = 0;
  if (!on || !c.gas || c.brake || c.hand || player.flip || player.out) { spd.length = 0; return; }
  spd.push({ v, hits: player.hits || 0, off: player.off }); if (spd.length > 7) spd.shift();
  const top = Math.max(...spd.map(s => s.v)); if (top > 90 && v < top * 0.67 && logEvent('slowed_with_gas', { from: Math.round(top), hit: (player.hits || 0) > spd[0].hits, wasOff: spd.some(s => s.off) }, 15000)) spd.length = 0;
}, 500);
