// A report reaches the others 0.1 - 0.3 s after it was sent (player, server, friend): without counting that, every car is drawn metres behind its real place,
// both players believe they lead, and a bump is felt by one of them only. All games of a race share one zero: the moment of GO on the room's clock.
let goZero = null;
function lagOf(off) {   // off: our clock minus the sender's, by the fastest report. Seconds the fastest report was on its way
  const rtt = mpRtt(), d = goZero === null ? -1 : off - goZero;
  return (d > rtt / 2 - 40 && d < rtt / 2 + 500 ? Math.max(rtt / 2, Math.min(d, rtt / 2 + 200)) : Math.min(rtt, 200)) / 1000;   // (a game from before this change sends another clock: then our own way there and back is the best guess)
}
const NET_HZ = 20, EXTRAP_S = 0.4, SNAP_U = 15, TELEPORT_U = 150;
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
  const vl = p.vx * Math.sin(p.h) + p.vz * Math.cos(p.h), ts = Math.round(lastSimAt - (goZero || 0)), r = v => Math.round(v * 1000) / 1000;
  fastSend([r(p.x), r(p.z), r(p.h), r(p.vf), r(p.steer), r(p.prog), p.lap, p.nitroOn ? 1 : 0, f, r(vl), ts]);
  if (force || netN++ % 2 === 0) mpSend({ t: 'state', x: p.x, z: p.z, h: p.h, vf: p.vf, st: p.steer, pg: p.prog, lap: p.lap, n: p.nitroOn ? 1 : 0, f, vl, ts });   // the time of the frame this place belongs to, not of the sending
}
// reports go out from a timer, not from the frame loop: steady whatever the frame rate, and still going in a
// background tab (where animation frames stop: the timer then also keeps the car simulated)
function netStart() { clearInterval(netT); netT = setInterval(netTick, 1000 / NET_HZ); }
function netStop() { clearInterval(netT); netT = null; }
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
  const b = o.snaps, s = b[b.length - 1], p = b.length > 1 ? b.findLast(q => s.T - q.T > 180) || b[0] : null;   // (the turn rate over 0.2 s: less is too noisy to look ahead with)
  const lag = s.grid ? 0 : Math.min(0.35, o.lag || 0), wait = Math.max(0, (now - s.T) / 1000), moving = wait <= EXTRAP_S && !o.away, e = Math.min(wait, EXTRAP_S) + lag;
  const w = p && s.T - p.T > 20 ? Math.max(-3, Math.min(3, angDiff(s.h, p.h) / ((s.T - p.T) / 1000))) : 0;
  const turn = Math.max(-1.2, Math.min(1.2, w)) * e, vel = h => [Math.cos(h) * s.vf + Math.sin(h) * s.vl, -Math.sin(h) * s.vf + Math.cos(h) * s.vl], [mx, mz] = vel(s.h + turn / 2), [vx, vz] = vel(s.h + turn);   // along the bend, not straight on
  return { x: s.x + mx * e, z: s.z + mz * e, h: s.h + w * e, e, vx: moving ? vx : 0, vz: moving ? vz : 0, vf: moving ? s.vf : 0, moving, s };
}
// how long a car has been standing (counted from GO); a car that stood long enough to be a ghost turns solid again only when it drives AND is clear of the other
const GHOST_S = 1.5;
const stillFor = (t = 0, v, gap, dt) => state.mode !== 'racing' && state.mode !== 'finished' ? 0 : Math.abs(v) < 4 ? t + dt : t > GHOST_S && gap < 2.5 * CAR_R ? t : 0;
function stepRemotes(dt) {
  { let gap = 1e9; for (const o of remotes.values()) if (o.racing && o.r) gap = Math.min(gap, Math.hypot(player.x - o.r.x, player.z - o.r.z)); player.ghostT = stillFor(player.ghostT, player.vf, gap, dt); }
  const now = performance.now(), night = track.theme.night, dim = night || track.weather === 'rain' || track.weather === 'sunset';
  for (const o of remotes.values()) {
    if (!o.snaps.length) { o.mesh.visible = false; continue; }
    const g = remoteTarget(o, now), s = g.s, car = o.mesh;
    if (s.pg !== undefined) o.prog = s.pg + Math.max(0, s.vf) * g.e / track.spacing;   // who leads: compared at the same moment
    let r = o.r;
    if (!r) r = o.r = { x: g.x, z: g.z, h: g.h };
    else {   // move with the predicted velocity, and ease out the difference to the prediction (snap only when far off)
      r.x += g.vx * dt; r.z += g.vz * dt;
      const ex = g.x - r.x, ez = g.z - r.z;
      const er = Math.hypot(ex, ez);
      if (er > TELEPORT_U) { r.x = g.x; r.z = g.z; r.h = g.h; }   // a real teleport / respawn far away: jump
      else if (er > SNAP_U) { const c = Math.min(er, 90 * dt) / er; r.x += ex * c; r.z += ez * c; r.h = lerpAng(r.h, g.h, Math.min(1, 10 * dt)); }   // far behind after a dead patch: catch up fast but visibly (no 30 m jump)
      else { const k = Math.min(1, 5 * dt); r.x += ex * k; r.z += ez * k; r.h = lerpAng(r.h, g.h, Math.min(1, 10 * dt)); }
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
    if (car.visible && (drift || (off && sp > 8))) for (const wx of [-1, 1]) {
      const px = r.x - fx * 1.3 + sx * wx * 0.95, pz = r.z - fz * 1.3 + sz * wx * 0.95;
      for (let k = 0; k < 2; k++) if (Math.random() < 0.8) emit(off ? dust : smoke, px + (Math.random() - 0.5) * 0.6, 0.2 + Math.random() * 0.3, pz + (Math.random() - 0.5) * 0.6, (Math.random() - 0.5) * 3 - fx * 2.5, 0.8 + Math.random() * 1.6, (Math.random() - 0.5) * 3 - fz * 2.5, 1.0 + Math.random() * 0.6, 1.5 + Math.random() * 0.8, off ? 3.4 : 5.2);
      if (drift && !off) addSkid(px, pz, r.h, o.id + ':' + wx);
    }
    // contact: you are pushed out of another car (each player resolves their own car, like with the AI cars). The other
    // car's velocity is the one it REPORTED, so the knock does not depend on network jitter, and both screens agree.
    o.touch = Math.max(0, o.touch - dt);
    const done = o.finished || (s.f & 8);
    // a car that stands still, or whose player is not heard from (still loading, bad connection), is not solid: hitting it at
    // full speed stopped you dead for no reason you could see. It is solid again once it drives and you are clear of it.
    // Both screens use the same rule for both cars, so a bump is either felt by both players or by neither.
    o.stillT = stillFor(o.stillT, s.vf, Math.hypot(player.x - g.x, player.z - g.z), dt);
    const ghost = s.grid || now - s.T > 1200 || o.stillT > GHOST_S || player.ghostT > GHOST_S;
    if (o.racing && !done && !ghost && !o.away && !player.finished && (state.mode === 'racing' || state.mode === 'finished')) {
      const hit = carContact(g.x, g.z, g.vx, g.vz, 1, 1);   // against where the car really is (predicted), not the eased drawing
      if (hit && newImpact(o, hit.power)) { damageCar(car, r.x + hit.nx * CAR_R, r.z + hit.nz * CAR_R, hit.power, g.vx, g.vz); damageCar(player.mesh, player.x - hit.nx * CAR_R, player.z - hit.nz * CAR_R, hit.power, player.vx, player.vz); }
    }
  }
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
  clock: () => performance.now() - (goZero || 0),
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
    for (const r of m.racers) if (r.id !== mp.id) { const o = getRemote(r); if (o) Object.assign(o, { snaps: [], r: null, off: null, ts: null, racing: true, finished: false, away: false, prog: 0, lap: 0, touch: 0 }); }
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
    netStart();
  },
  entered(r, at) {   // someone came back into the running race: their car waits at its last place (or on the grid) until it reports
    const old = remotes.get(r.id); if (old && old.racing) return;   // (a short drop: the car never went away)
    const o = getRemote(r); if (!o) return;
    let g = gridSlot(r.slot); if (at) { const i = ((Math.round(at.pg) % N) + N) % N, t = track.tans[i]; g = { x: at.x, z: at.z, h: Math.atan2(-t.z, t.x), prog: at.pg }; }
    Object.assign(o, { r: null, off: null, ts: null, racing: true, finished: false, away: false, prog: g.prog, lap: Math.max(0, Math.floor(g.prog / N)), touch: 0, snaps: [{ T: performance.now() - 500, x: g.x, z: g.z, h: g.h, vf: 0, vl: 0, st: 0, n: 0, f: 0, grid: true }] });
    flashWarn(`🏁 ${r.name} is back in the race`, 2000, false);
  },
  states(list) {
    const t = performance.now();
    for (const [id, x, z, h, vf, st, pg, lap, n, f = 0, vl = 0, ts = null] of list) {
      if (id === mp.id) continue; const o = remotes.get(id); if (!o || !o.racing) continue;
      if (Number.isFinite(ts)) { if (o.ts != null && ts <= o.ts && ts > o.ts - 3000) continue; o.ts = ts; }   // the same report came earlier, on the fast line
      let T = t;   // when the report was sent, on our clock: arrival minus (network delay - the fastest delay seen)
      if (Number.isFinite(ts)) {
        const d = t - ts;
        o.off = o.off == null || d < o.off || d > o.off + 3000 ? d : Math.min(d, o.off + 0.05 * (t - (o.lastArr || t)));   // slowly forget an old fastest
        T = ts + o.off;
      }
      o.lastArr = t; o.away = false; if (o.off != null) { const s = fastShift(id, mp.raceId); o.lag = s === null ? lagOf(o.off) : Math.max(0, Math.min(0.35, (o.off - s) / 1000)); }   // (the fast line knows how far the two clocks are apart: then the delay is known, not guessed)
      const last = o.snaps[o.snaps.length - 1];
      if (last && last.grid) { o.snaps = []; o.r = null; }   // its first real report: draw it there at once
      else if (last && T < last.T) continue;                // older than what we have
      o.snaps.push({ T, x, z, h, vf, st, pg, n, f: f | 0, vl: vl || 0 }); if (o.snaps.length > 12) o.snaps.shift();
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
    netStop(); state.endsAt = 0;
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
    netStop(); for (const o of remotes.values()) o.racing = false;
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
