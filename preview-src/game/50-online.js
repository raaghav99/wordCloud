// A report reaches the others 0.1 - 0.3 s after it was sent (player, server, friend): without counting that, every car is drawn metres behind its real place,
// both players believe they lead, and a bump is felt by one of them only. All games of a race share one zero: the moment of GO on the room's clock.
let goZero = null;
// The moment of GO reaches every game in one message. If that one was slow, this game's zero is late for the whole race: the others then draw this car too far ahead
// (7 m at 0.15 s), and it draws them too far behind. So both games tell each other how late the other's reports seem to be: one number is too big by exactly
// what the other is too small, half their sum is the real delay. (A game from before this change drops the note unread.)
function tellLate(id, o, t) {
  if (goZero === null || t < (o.lateAt || 0)) return; const d = Math.round(o.off - goZero), n = o.lateN | 0;
  o.lateAt = t + (n < 3 ? 400 : 3000); if (n > 5 && Math.abs(d - o.lateSaid) < 6) return;
  o.lateN = n + 1; o.lateSaid = d; mpSend({ t: 'sig', to: id, d: JSON.stringify({ late: d, race: mp.raceId }) });
}
function lagOf(off, late) {   // off: our clock minus the sender's, by the fastest report. Seconds the fastest report was on its way
  const rtt = mpRtt(), d = goZero === null ? -1 : off - goZero;
  if (Number.isFinite(late) && goZero !== null) return Math.max(0, Math.min(0.35, (d + late) / 2000));
  return (d > rtt / 2 - 40 && d < rtt / 2 + 500 ? Math.max(rtt / 2, Math.min(d, rtt / 2 + 200)) : Math.min(rtt, 200)) / 1000;   // (a game from before this change sends another clock: then our own way there and back is the best guess)
}
const NET_HZ = 20, EXTRAP_S = 0.4, ROLL_S = 1.6, KICK_S = 0.6, HIT_MS = 700, TURN_MS = 85, EASE = 9, SNAP_U = 15, TELEPORT_U = 150;
const models = [];   // loaded car models, same order as CARS
const modelOf = i => models[i] || models[build.car] || models.find(Boolean);
let myPos = 99, netT = null, garageFrom = null, leaveArmed = 0, endArmed = 0;
const remotes = new Map();   // id -> { mesh, label, snaps, paint, name, prog, lap, racing, finished, away, r, off, touch }
function nameTag(text) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 64; const x = c.getContext('2d');
  x.font = 'bold 34px system-ui,sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillStyle = 'rgba(0,0,0,.55)'; const w = Math.min(250, x.measureText(text).width + 28); x.fillRect(128 - w / 2, 8, w, 48);
  x.fillStyle = '#fff'; x.fillText(text, 128, 33);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true })); sp.scale.set(4.4, 1.1, 1); sp.position.y = 2.7; sp.renderOrder = 5;
  return sp;
}
function getRemote(r) {
  let o = remotes.get(r.id);
  const carIdx = Math.min(CARS.length - 1, (r.look | 0) >> 6 & 15);
  if (o && o.car !== carIdx && models[carIdx]) { o.mesh.remove(o.label); scene.remove(o.mesh); disposeCar(o.mesh); const mesh = makeCar(modelOf(carIdx), PAINTS[o.paint] ?? PAINTS[1]); mesh.add(o.label); o.mesh = mesh; o.car = carIdx; o.look = -1; primeSoon(); }
  if (!models[carIdx]) getCar(carIdx).then(() => { if (remotes.has(r.id)) getRemote(r); }).catch(() => {});   // a friend's car that is not here yet: another one stands in until it is
  if (!o && models.length) {
    const mesh = makeCar(modelOf(carIdx), PAINTS[r.paint] ?? PAINTS[1]), label = nameTag(r.name);
    mesh.add(label); o = { id: r.id, car: carIdx, look: -1, mesh, label, snaps: [], paint: r.paint | 0, name: r.name, prog: 0, lap: 0, racing: false, finished: false, away: false, r: null, off: null, touch: 0, av: 0, lvf: 0 };
    remotes.set(r.id, o); primeSoon();
  }
  const look = (r.look | 0) & 63;
  if (o && ((r.paint != null && (r.paint | 0) !== o.paint && PAINTS[r.paint | 0] != null) || look !== o.look)) {   // they picked another colour / livery
    if (PAINTS[r.paint | 0] != null) o.paint = r.paint | 0;
    o.look = look; setLook(o.mesh, PAINTS[o.paint], Math.min(LIVERIES.length - 1, look >> 4), ACCENTS[look & 15] ?? ACCENTS[0]);
  }
  return o;
}
// free the GPU memory of a car: its own (cloned) materials, the name tag texture and any dented copy of the bodywork
function disposeCar(car) {
  if (car.contact) { car.remove(car.contact); car.contact = null; }   // (shared by every car)
  rearFree(car);   // (their materials are shared)
  bodyLod(car, false);   // the light body is shared by every car: never free it with one car
  if (car.lodMat) { car.lodMat.dispose(); car.lodMat = null; }
  car.traverse(o => {
    for (const m of [].concat(o.material || [])) { if (m.map && m.map.isCanvasTexture && !isRimPicture(m.map)) m.map.dispose(); m.dispose(); }
    if (o.userData.origGeo) o.geometry.dispose();   // the dent copy; the original geometry is shared with the model
  });
}
function dropRemote(id) {
  const o = remotes.get(id); if (!o) return;
  scene.remove(o.mesh); disposeCar(o.mesh); remotes.delete(id);
}
let netN = 0;   // every second report goes to the room (10 a second), every one to the friends on the fast line
function sendState(force) {
  if (!force && state.mode !== 'racing' && state.mode !== 'finished') return;
  const p = player, f = (driftLit() ? 1 : 0) | (p.drifting || (p.slip > 4.5 && Math.abs(p.vf) > 14) ? 2 : 0) | (p.off ? 4 : 0) | (p.finished ? 8 : 0);
  const vl = p.vx * Math.sin(p.h) + p.vz * Math.cos(p.h), ts = Math.round(lastSimAt - (STEP.fast ? STEP.left * 1000 : 0) - (goZero || 0)), r = v => Math.round(v * 1000) / 1000;
  fastSend([r(p.x), r(p.z), r(p.h), r(p.vf), r(p.steer), r(p.prog), p.lap, p.nitroOn ? 1 : 0, f, r(vl), ts]);
  if (force || netN++ % 2 === 0) mpSend({ t: 'state', x: p.x, z: p.z, h: p.h, vf: p.vf, st: p.steer, pg: p.prog, lap: p.lap, n: p.nitroOn ? 1 : 0, f, vl, ts });   // the time of the frame this place belongs to, not of the sending
}
// reports go out from a timer, not from the frame loop: steady whatever the frame rate, and still going in a
// background tab (where animation frames stop: the timer then also keeps the car simulated)
// (the browser lets a hidden page's timers run once a second only; a worker's timer goes on as before)
let bgT = null;
function bgTimer() {
  const on = document.hidden && netT !== null; if (!on) { if (bgT) bgT.terminate(); bgT = null; return; }
  if (!bgT) try { const u = URL.createObjectURL(new Blob([`setInterval(() => postMessage(0), ${1000 / NET_HZ})`], { type: 'text/javascript' })); bgT = new Worker(u); URL.revokeObjectURL(u); let last = 0; bgT.onmessage = () => { const t = performance.now(); if (t - last > 30) { last = t; netTick(); } }; } catch { bgT = null; }
}
document.addEventListener('visibilitychange', bgTimer);
function netStart() { clearInterval(netT); netT = setInterval(netTick, 1000 / NET_HZ); bgTimer(); }
function netStop() { clearInterval(netT); netT = null; bgTimer(); }
function netTick() {
  if (!mp.inRace) return;
  const now = performance.now();
  if (now - lastFrameAt > 250 && state.mode !== 'loading') {
    let left = Math.min(1, (now - lastSimAt) / 1000); lastSimAt = now;
    while (left > 1e-6) { const h = Math.min(0.05, left); simulate(h, now); left -= h; }
  }
  sendState();
}
const lerpAng = (a, b, f) => a + angDiff(b, a) * f;
// where a remote car is now, predicted from its newest report
function remoteTarget(o, now) {
  const b = o.snaps, s = b[b.length - 1], p = b.length > 1 ? b.findLast(q => s.T - q.T > TURN_MS) || b[0] : null;
  const lag = s.grid ? 0 : Math.min(0.35, o.lag || 0), wait = Math.max(0, (now - s.T) / 1000), over = Math.min(ROLL_S, Math.max(0, wait - EXTRAP_S)), roll = 1 - over / ROLL_S, moving = roll > 0.2 && !o.away, e = Math.min(wait, EXTRAP_S) + over * (1 + roll) / 2 + lag;   // nothing heard for 0.4 s: it rolls on and stands after 2 s (it stopped dead at once and jumped when the next report came: stop, go, stop, go on mobile data)
  const w = p && s.T - p.T > 20 ? Math.max(-3, Math.min(3, angDiff(s.h, p.h) / ((s.T - p.T) / 1000))) : 0;
  let ac = p && s.T - p.T > 20 && s.T - p.T < 400 ? (s.vf - p.vf) / ((s.T - p.T) / 1000) : 0; ac = Math.abs(ac) > 32 ? 0 : Math.max(-25, Math.min(15, ac)) * Math.min(e, 0.25);   // speeding up or braking goes on for a moment too (more than a car can do was a crash: that does not go on)
  const turn = Math.max(-1.2, Math.min(1.2, w)) * e, vel = (h, a = 0) => [Math.cos(h) * (s.vf + a) + Math.sin(h) * s.vl, -Math.sin(h) * (s.vf + a) + Math.cos(h) * s.vl], [mx, mz] = vel(s.h + turn / 2, ac / 2), [vx, vz] = vel(s.h + turn, ac);   // along the bend, not straight on
  // bumped by us a moment ago: each push counts here at once, until a report that was sent after it (and so has it in it already) arrives. Before this the car stood in the way like a wall for the time of a round trip:
  // the same bump was felt again in every picture, almost twice as hard in all, and its drawing stopped and jumped back
  let kx = 0, kz = 0, px = 0, pz = 0;
  if (o.kicks && o.kicks.length) {
    // (does its report show the push already? A small one: both games feel it at the same moment. A big one: only when its speed has changed that way, for its game may have to be told first)
    const sent = s.T - lag * 1000, [ax, az] = vel(s.h);
    o.kicks = o.kicks.filter(k => now - k.at < KICK_S * 1000 && (sent < k.at || k.v > 3 && sent < k.at + lag * 1000 + 100 && (ax - k.fx) * k.vx + (az - k.fz) * k.vz < 0.4 * k.v * k.v));
    for (const k of o.kicks) { const t = (now - k.at) / 1000; kx += k.vx; kz += k.vz; px += k.x + k.vx * t; pz += k.z + k.vz * t; }
  }
  return { x: s.x + mx * e + px, z: s.z + mz * e + pz, h: s.h + w * e, e, vx: vx * roll + kx, vz: vz * roll + kz, vf: s.vf * roll, moving, s };
}
// looking ahead never goes through the guard rail (a friend who hit the wall was drawn 4 m inside it until the next report)
function wallStop(g) {
  const { pts, nors } = track, i0 = ((Math.round(g.s.pg ?? 0) % N) + N) % N, [i] = nearestIdx(g.x, g.z, i0), n = nors[i], off = (g.x - pts[i].x) * n.x + (g.z - pts[i].z) * n.z, a = Math.abs(Math.cos(g.h) * n.x - Math.sin(g.h) * n.z), lim = BARRIER - 0.3 - PH.HALF_LEN * a - PH.HALF_WID * Math.sqrt(Math.max(0, 1 - a * a));
  if (Math.abs(off) <= lim || Math.abs(off) > BARRIER + 12) return g;
  const d = Math.sign(off), over = Math.abs(off) - lim, v = (g.vx * n.x + g.vz * n.z) * d; g.x -= n.x * d * over; g.z -= n.z * d * over; if (v > 0) { g.vx -= n.x * d * v; g.vz -= n.z * d * v; }
  return g;
}
// how long a car has been standing (counted from GO); a car that stood long enough to be a ghost turns solid again only when it drives AND is clear of the other
const GHOST_S = 1.5;
const stillFor = (t = 0, v, gap, dt) => state.mode !== 'racing' && state.mode !== 'finished' ? 0 : Math.abs(v) < 4 ? t + dt : t > GHOST_S && gap < 2.5 * CAR_R ? t : 0;
function stepRemotes(dt, hung = false) {
  { let gap = 1e9; for (const o of remotes.values()) if (o.racing && o.r) gap = Math.min(gap, Math.hypot(player.x - o.r.x, player.z - o.r.z)); player.ghostT = stillFor(player.ghostT, player.vf, gap, dt); }
  if (hung) NW.hungAt = performance.now();
  const now = performance.now(), night = track.theme.night, dim = night || track.weather === 'rain' || track.weather === 'sunset';
  for (const o of remotes.values()) {
    if (!o.snaps.length) { o.mesh.visible = false; continue; }
    const g = wallStop(remoteTarget(o, now)), s = g.s, car = o.mesh;
    if (s.pg !== undefined) o.prog = s.pg + Math.max(0, s.vf) * g.e / track.spacing;   // who leads: compared at the same moment
    let r = o.r;
    if (!r || o.cut || hung) { o.cut = false; r = o.r = { x: g.x, z: g.z, h: g.h }; }   // (put back on the track, or this device hung: there at once, no gliding across the road)
    else {   // move with the predicted velocity, and ease out the difference to the prediction (snap only when far off)
      r.x += g.vx * dt; r.z += g.vz * dt;
      const ex = g.x - r.x, ez = g.z - r.z;
      const er = Math.hypot(ex, ez); netJump(o, er, now);
      if (er > TELEPORT_U) { r.x = g.x; r.z = g.z; r.h = g.h; }   // a real teleport / respawn far away: jump
      else if (er > SNAP_U) { const c = Math.min(er, 90 * dt) / er; r.x += ex * c; r.z += ez * c; r.h = lerpAng(r.h, g.h, Math.min(1, 10 * dt)); }   // far behind after a dead patch: catch up fast but visibly (no 30 m jump)
      else { const k = 1 - Math.exp(-EASE * dt); r.x += ex * k; r.z += ez * k; r.h = lerpAng(r.h, g.h, 1 - Math.exp(-12 * dt)); }
    }
    car.visible = o.racing; car.position.set(r.x, 0, r.z); car.rotation.y = r.h;
    spinCar(car, g.vf, s.st, dt);
    // body motion like your own car: lean into the corner, pitch under acceleration / braking, a little road rumble
    o.av += ((g.vf - o.lvf) / Math.max(dt, 1e-3) - o.av) * Math.min(1, 6 * dt); o.lvf = g.vf;
    const sp = Math.abs(g.vf), drift = g.moving && (s.f & 2) && sp > 14, off = g.moving && (s.f & 4);
    const roll = Math.max(-1, Math.min(1, s.st * Math.min(1, sp / 30))) * 0.07 + (drift ? Math.sign(s.st) * 0.05 : 0);
    const pitch = Math.max(-0.05, Math.min(0.05, o.av * 0.0016)) + (g.moving && s.n ? 0.03 : 0);
    car.roll += (roll - car.roll) * Math.min(1, 7 * dt); car.pitch += (pitch - car.pitch) * Math.min(1, 7 * dt);
    car.inner.rotation.x = car.roll; car.inner.rotation.z = car.pitch;
    const rumble = (off ? 0.07 : 0.012) * Math.min(1, sp / 25);
    car.inner.position.y = Math.sin(simT * 38 + r.x) * rumble + Math.sin(simT * 11) * rumble * 0.6;
    for (const m of car.tails) m.emissiveIntensity = 1 + (g.moving && (s.f & 1) ? 3 : 0);
    rearStep(car, dim, track.weather === 'rain', g.moving && !!(s.f & 1), poolNow());
    for (const m of car.heads) m.emissiveIntensity = dim ? 4 : 1.2;
    const fx = Math.cos(r.h), fz = -Math.sin(r.h), sx = Math.sin(r.h), sz = Math.cos(r.h);
    { const b = nosPhase(r, !!(g.moving && s.n), dt); if (b >= 0 && car.visible && Math.random() < 0.7) nitroFlame(r.x, r.z, fx, fz, Math.sin(r.h), Math.cos(r.h), b); }
    smokeOf = 32 + [...remotes.keys()].indexOf(o.id);
    if (car.visible && (drift || (off && sp > 8))) for (const wx of [-1, 1]) {
      const px = r.x - fx * 1.3 + sx * wx * 0.95, pz = r.z - fz * 1.3 + sz * wx * 0.95;
      for (let k = 0; k < 2; k++) if (Math.random() < 0.8) emit(off ? dust : smoke, px + (Math.random() - 0.5) * 0.6, 0.2 + Math.random() * 0.3, pz + (Math.random() - 0.5) * 0.6, (Math.random() - 0.5) * 3 - fx * 2.5, 0.8 + Math.random() * 1.6, (Math.random() - 0.5) * 3 - fz * 2.5, 1.0 + Math.random() * 0.6, 1.5 + Math.random() * 0.8, off ? 3.4 : 5.2);
      if (drift && !off) addSkid(px, pz, r.h, o.id + ':' + wx);
    } smokeOf = 0;
    // contact: you are pushed out of another car (each player resolves their own car, like with the AI cars). The other
    // car's velocity is the one it REPORTED, so the knock does not depend on network jitter, and both screens agree.
    o.touch = Math.max(0, o.touch - dt); const q = o.told && feelTold(o, now) ? wallStop(remoteTarget(o, now)) : g;   // (told of a bump just now: the friend's car has its push too, or the two would hit once more right here)
    const done = o.finished || (s.f & 8);
    // a car that stands still, or whose player is not heard from (still loading, bad connection), is not solid: hitting it at
    // full speed stopped you dead for no reason you could see. It is solid again once it drives and you are clear of it.
    // Both screens use the same rule for both cars, so a bump is either felt by both players or by neither.
    o.stillT = stillFor(o.stillT, s.vf, Math.hypot(player.x - g.x, player.z - g.z), dt);
    const ghost = s.grid || now - s.T > 1200 || o.stillT > GHOST_S || player.ghostT > GHOST_S;
    if (o.racing && !done && !ghost && !o.away && !player.finished && (state.mode === 'racing' || state.mode === 'finished')) {
      const hit = carContact(q.x, q.z, q.vx, q.vz, 1, 1);   // against where the car really is (predicted), not the eased drawing
      if (hit && newImpact(o, hit.power)) { damageCar(car, r.x + hit.nx * CAR_R, r.z + hit.nz * CAR_R, hit.power, g.vx, g.vz); damageCar(player.mesh, player.x - hit.nx * CAR_R, player.z - hit.nz * CAR_R, hit.power, player.vx, player.vz); }
      if (hit) {
        const c = Math.cos(s.h), n = Math.sin(s.h); if (hit.power > 3) (o.kicks ||= []).push({ at: now, vx: hit.dvx, vz: hit.dvz, v: Math.hypot(hit.dvx, hit.dvz), x: hit.cx, z: hit.cz, fx: c * s.vf + n * s.vl, fz: -n * s.vf + c * s.vl }); if (o.kicks && o.kicks.length > 90) o.kicks.shift();
        // tell the other player: with a slow connection their game often sees no contact at all, and only one of the two felt the bump
        if (hit.power > 1 && newHit(o, hit.power, now)) mpHit(o.id, [mp.raceId, hit.dvx, hit.dvz, hit.power, hit.nx, hit.nz].map(v => Math.round(v * 100) / 100));
      }
    }
  }
}
const newHit = (o, power, now) => { if (now - (o.hitAt ?? -1e9) < HIT_MS && power < (o.hitP || 0) + 6) return false; o.hitAt = now; o.hitP = power; return true; };   // one message for one bump, and one more when it gets clearly harder
// another player's game says that we two bumped. Felt already: nothing. Not felt here, and they really are next to us: take our half of it now
function bumped(id, a) {
  const o = remotes.get(id); if (o && Array.isArray(a)) { const s = o.snaps[o.snaps.length - 1], c = s ? Math.cos(s.h) : 1, n = s ? Math.sin(s.h) : 0; o.told = { at: performance.now(), a, fx: s ? c * s.vf + n * s.vl : 0, fz: s ? -n * s.vf + c * s.vl : 0 }; }   // felt when the two touch here too, see below
}
function feelTold(o, now) {
  const a = o.told.a; if (!o.racing || !o.snaps.length || o.away || o.finished || player.finished || state.mode !== 'racing') { o.told = null; return; }
  if (a.length !== 6 || !a.every(v => typeof v === 'number' && Number.isFinite(v)) || a[0] !== mp.raceId || o.stillT > GHOST_S + 0.6 || player.ghostT > GHOST_S + 0.6) { o.told = null; return; }   // (+ 0.6: the two games do not start counting at the same moment; whoever felt it saw a solid car)
  let [, dvx, dvz, power, nx, nz] = a; const v = Math.hypot(dvx, dvz), g = wallStop(remoteTarget(o, now)), gap = Math.hypot(player.x - g.x, player.z - g.z);
  if (gap > 2 * CAR_R + 0.3 && now - o.told.at < 120 && (player.vx - g.vx) * (player.x - g.x) + (player.vz - g.vz) * (player.z - g.z) < 0) return;   // still coming closer: not bouncing off thin air, wait for the touch (0.12 s at most)
  const told = o.told; o.told = null; if (gap > 2 * CAR_R + 3 + Math.hypot(player.vx - g.vx, player.vz - g.vz) * 0.35) return;   // too far away to be true
  if (v > 45) { dvx *= 45 / v; dvz *= 45 / v; } power = Math.max(0, Math.min(90, power)); if (!newHit(o, power, now)) return;
  player.vx += dvx; player.vz += dvz; if (power > 5 && !NOLIM) player.flowTop = 0;
  // the friend's car got the opposite push, about one message time ago. Without this it still seemed to come at us (or to stand in the way) and the same bump was felt again, a third harder in all
  if (power > 3) (o.kicks ||= []).push({ at: told.at - Math.min(0.35, o.lag || 0) * 1000, vx: -dvx, vz: -dvz, v: Math.hypot(dvx, dvz), x: 0, z: 0, fx: told.fx, fz: told.fz });
  if (power > 2 && player.hitT <= 0) { player.hitT = 0.3; crash(Math.min(1, 0.25 + power / 25)); camera.userData.hit = Math.min(0.5, 0.15 + power / 60); }
  if (newImpact(o, power)) { const c = o.mesh.position; damageCar(player.mesh, player.x + nx * CAR_R, player.z + nz * CAR_R, power, player.vx, player.vz); damageCar(o.mesh, c.x - nx * CAR_R, c.z - nz * CAR_R, power, g.vx, g.vz); }
  return true;
}
// online: your car shows the colour the room gave you (two players never share a colour)
function paintMine() {
  const me = mp.on && mp.lobby && mp.lobby.players.find(p => p.id === mp.id);
  if (me && player.mesh && PAINTS[me.paint] != null) setLook(player.mesh, PAINTS[me.paint], build.livery, ACCENTS[build.accent]);
}
// tell the room once this track and its scenery are here: the start waits for it
let readyFor = '';
function tellReady(idx) {
  const k = mp.id + ':' + idx; if (readyFor === k) return; readyFor = k;
  setTimeout(() => whenSceneLoaded(12000).then(warmUp).then(() => { if (readyFor === k && mp.on) mpSend({ t: 'ready', track: idx }); else if (readyFor === k) readyFor = ''; }), 0);
}
const mpApi = {
  paint: () => build.paint, look: () => lookOf(build), paintHex: i => PAINTS[i].toString(16).padStart(6, '0'),
  welcome() { readyFor = ''; },   // a new connection: the room has forgotten that this track is loaded, tell it again (it waited 15 s for nothing)
  inGarage: () => document.body.classList.contains('garage'),
  leaveGarage() { if (state.paused) toggleGarage(false); },
  clock: () => performance.now() - (goZero || 0), hit: bumped,
  late(id, m) { const o = remotes.get(id); if (o && m.race === mp.raceId && Math.abs(m.late) < 5000) o.late = m.late; },
  ding() { beep(880, 0.12); buzz(30); },
  joined(back) {   // in the room: park on the grid and wait
    if (back && state.paused) return;   // reconnected while in the garage: stay there
    closeMenu();   // (it stayed on top of the whole race for everyone who came in through Home → Online)
    for (const id of [...remotes.keys()]) dropRemote(id);
    resetRace(mp.lobby && trackOk(mp.lobby.track) ? mp.lobby.track : TRACKS_ON[0]); state.mode = 'lobby'; msg('');
  },
  lobby(L) {
    paintMine();
    if (mp.inRace) return;
    if (trackOk(L.track)) tellReady(L.track);
    for (const p of L.players) if (p.id !== mp.id) { const o = getRemote(p); if (o) o.racing = false; }
    for (const id of [...remotes.keys()]) if (!L.players.some(p => p.id === id)) dropRemote(id);
    if (state.mode === 'lobby' && trackOk(L.track) && track.idx !== L.track) { resetRace(L.track); state.mode = 'lobby'; }
  },
  start(m) {
    if (state.paused) toggleGarage(false);   // (only after a reload or a lost connection: nobody is in the garage at a normal start)
    UI.closeSettings(); closeMenu(); showPanel(false); setHamb(false); loader(false);
    for (const id of [...remotes.keys()]) if (!m.racers.some(r => r.id === id)) dropRemote(id);
    for (const r of m.racers) if (r.id !== mp.id) { const o = getRemote(r); if (o) Object.assign(o, { snaps: [], r: null, off: null, ts: null, racing: true, finished: false, away: false, prog: 0, lap: 0, touch: 0, kicks: null, told: null, late: null, lateAt: 0, lateN: 0, cut: false, jumping: false, gapAt: undefined, lastArr: undefined, hitAt: undefined, stillT: 0 }); }
    for (const o of remotes.values()) repairCar(o.mesh);
    const t0 = performance.now();   // the room's clock started now: rebuilding a track must not make this player start late
    goZero = t0 + m.in - mpRtt() / 2; resetRace(trackOk(m.track) ? m.track : TRACKS_ON[0]); state.goAt = t0 + m.in; state.countdown = Math.max(0.001, m.in / 1000); myPos = 99;
    if (m.at) {   // back after a reload: go on from the place the room last saw
      const i = ((Math.round(m.at.pg) % N) + N) % N, t = track.tans[i], run = Math.max(0, -m.in / 1000);
      Object.assign(player, { x: track.pts[i].x, z: track.pts[i].z, h: Math.atan2(-t.z, t.x), idx: i, prog: m.at.pg, lap: Math.max(0, Math.floor(m.at.pg / N)), started: m.at.pg >= 0, lapStart: run });
      camInit = false;
    }
    const now = performance.now();
    for (const r of m.racers) if (r.id !== mp.id) { const g = gridSlot(r.slot), o = remotes.get(r.id); if (o) { o.snaps = [{ T: now - 500, x: g.x, z: g.z, h: g.h, vf: 0, vl: 0, st: 0, n: 0, f: 0, grid: true }]; o.prog = g.prog; } }
    netReset(); netStart();
  },
  entered(r, at) {   // someone came back into the running race: their car waits at its last place (or on the grid) until it reports
    const old = remotes.get(r.id); if (old && old.racing) return;   // (a short drop: the car never went away)
    const o = getRemote(r); if (!o) return;
    let g = gridSlot(r.slot); if (at) { const i = ((Math.round(at.pg) % N) + N) % N, t = track.tans[i]; g = { x: at.x, z: at.z, h: Math.atan2(-t.z, t.x), prog: at.pg }; }
    Object.assign(o, { r: null, off: null, ts: null, late: null, lateAt: 0, lateN: 0, racing: true, finished: false, away: false, prog: g.prog, lap: Math.max(0, Math.floor(g.prog / N)), touch: 0, snaps: [{ T: performance.now() - 500, x: g.x, z: g.z, h: g.h, vf: 0, vl: 0, st: 0, n: 0, f: 0, grid: true }] });
    flashWarn(`🏁 ${r.name} is back in the race`, 2000, false);
  },
  states(list) {
    const t = performance.now();
    for (const [id, x, z, h, vf, st, pg, lap, n, f = 0, vl = 0, ts = null] of list) {
      if (id === mp.id) continue; const o = remotes.get(id); if (!o || !o.racing) continue;
      if (Number.isFinite(ts)) { if (o.ts != null && ts <= o.ts && ts > o.ts - 3000) continue; o.ts = ts; }   // the same report came earlier, on the fast line
      const gap = t - (o.lastArr ?? t); if (gap > 500) o.gapAt = t; if (gap > NW.quiet) NW.quiet = gap;
      let T = t;   // when the report was sent, on our clock: arrival minus (network delay - the fastest delay seen)
      if (Number.isFinite(ts)) {
        const d = t - ts;
        o.off = o.off == null || d < o.off || d > o.off + 3000 ? d : Math.min(d, o.off + 0.05 * (t - (o.lastArr || t)));   // slowly forget an old fastest
        T = ts + o.off;
      }
      o.lastArr = t; o.away = false; if (o.off != null) { const s = fastShift(id, mp.raceId); if (s === null) tellLate(id, o, t); o.lag = s === null ? lagOf(o.off, o.late) : Math.max(0, Math.min(0.35, (o.off - s) / 1000)); }   // (the fast line knows how far the two clocks are apart: then the delay is known, not guessed)
      const last = o.snaps[o.snaps.length - 1];
      if (last && last.grid) { o.snaps = []; o.r = null; }   // its first real report: draw it there at once
      else if (last && T < last.T) continue;                // older than what we have
      else if (last && last.timed && Number.isFinite(ts) && T - last.T < 1500) { const d = (T - last.T) / 1000, mx = x - last.x, mz = z - last.z, c = Math.cos(last.h), n = Math.sin(last.h), on = mx * c - mz * n, side = mx * n + mz * c, top = Math.max(last.vf, vf, 0) * d; if (on > top + 5 || on < -5 || Math.abs(side) > 5 + top * 0.5) { o.cut = true; o.snaps = []; o.kicks = null; } }
      o.snaps.push({ T, x, z, h, vf, st, pg, n, f: f | 0, vl: vl || 0, timed: Number.isFinite(ts) }); if (o.snaps.length > 12) o.snaps.shift();
      o.prog = pg; o.lap = lap;
    }
  },
  finished(m) {
    if (m.id === mp.id) { myPos = m.pos; msg(m.pos === 1 ? 'You won!' : `${mpOrd(m.pos)} place`, `${mpTime(m.time)}<br>Waiting for your friends to finish`); return; }
    const o = remotes.get(m.id); if (o) { o.finished = true; o.pos = m.pos; }
    flashWarn(`${racerName(m.id)} finished ${mpOrd(m.pos)}`, 2200, false);
  },
  deadline(ms) { state.endsAt = performance.now() + ms; },
  results(list) {
    netReport(); netStop(); state.endsAt = 0;
    const k = list.findIndex(r => r.id === mp.id), won = k >= 0 && !list[k].dnf, paint = id => PAINTS[(mp.racers.find(r => r.id === id) || {}).paint] ?? PAINTS[1];
    const rows = list.map(r => ({ me: r.id === mp.id, name: r.id === mp.id ? 'You' : mpEsc(r.name), color: '#' + paint(r.id).toString(16).padStart(6, '0'), t: r.dnf ? null : r.time }));
    finishCard({ place: won ? k + 1 : 0, where: track.theme.name, order: rows.filter(r => r.t != null), race: 'mp' + mp.raceId, note: 'Going back to the room' });
    $msg.querySelector('.podium').insertAdjacentHTML('afterend', `<table class="rtable">${rows.map((r, i) => `<tr class="${r.me ? 'me' : ''}"><td>${r.t == null ? '' : i + 1}</td><td><i class="dot" style="background:${r.color}"></i>${r.name}</td><td>${r.t == null ? 'Did not finish' : mpTime(r.t)}</td></tr>`).join('')}</table>`);
    $msg.classList.toggle('win', won && k < 3);
    if (won && k < 3) winStart(k + 1);
    if (state.mode !== 'finished') state.mode = 'lobby';
    for (const o of remotes.values()) o.racing = false;
    setTimeout(() => { if (mp.on && !mp.inRace) { showPanel(true); msg(''); state.mode = 'lobby'; } }, 7000);
  },
  raceLeft() {   // "Leave race": back on the grid, in the room
    netReport(); netStop(); for (const o of remotes.values()) o.racing = false;
    resetRace(track.idx); state.mode = 'lobby'; msg('');
  },
  gone(id) { dropRemote(id); },
  away(id) { const o = remotes.get(id); if (o) o.away = true; },   // dropped mid-race: drawn stopped until it reconnects
  event: logEvent,
  connection(ok) { if (ok) flashWarn('📶 Reconnected', 1500, false); else flashWarn('📶 Connection lost — reconnecting…', 30000, true); },
  raceOver() {   // reconnected after the race ended: the lobby (with the results) is shown
    netStop(); state.endsAt = 0; state.mode = 'lobby';
    for (const o of remotes.values()) o.racing = false;
    msg('Race over', 'It ended while you were disconnected'); showPanel(true);
  },
  left() { netStop(); state.endsAt = 0; for (const id of [...remotes.keys()]) dropRemote(id); applyBuildVisuals(); openMenu(); },   // left the room: back to the start menu
  closed() { if (!mp.on && state.mode === 'menu') openMenu(); },   // online panel closed without joining a room → back to the start menu
  pick(i) { build.paint = i; saveBuild(); },                       // colour picked in the room: also becomes your garage colour
  garage() { garageFrom = 'panel'; showPanel(false); toggleGarage(true); },
  paintCount: PAINTS.length,
};
