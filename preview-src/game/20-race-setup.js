
const player = { x: 0, z: 0, h: 0, vx: 0, vz: 0, steer: 0, idx: 0, prog: 0, lap: 0, lapStart: 0, started: false, best: null, off: false, mesh: null, finished: false, lat: 0, braking: false,
  nitro: 1, nitroOn: false, drifting: false, driftScore: 0, driftTotal: 0, topSpd: 0, offT: 0, driftCombo: 1, driftIdle: 0, vf: 0, slip: 0, accel: 0, throttle: 0, newRecord: false, hitT: 0,
  draft: 0, heat: 0, overheated: false, burstT: 0, burstGap: 0, gear: 1, shiftT: 0, rpm: 0.16, spool: 0, damage: 0, deadWarned: false, driftAmt: 0, lockT: 0, flowTop: 0, flowT: 0, flowN: 0 };
const driftLit = () => player.braking || (player.driftAmt || 0) > 0.5;   // the rear lights: braking, or holding a drift (a drift brakes too). Only the lights: player.braking also feeds the physics
const ais = [];
// clock: simulated seconds (every physics step adds its dt). A local race starts at goClock (sim time); an online race at
// goAt (performance.now ms), so its countdown and race clock follow real time like the server's.
const state = { mode: 'loading', countdown: 0, raceTime: 0, finishAt: 0, paused: false, clock: 0, goClock: 3, goAt: 0, endsAt: 0 };
let bounds = { a: 0, b: 1, c: 0, d: 1 };

function gridSlot(k) { // k = 0 pole .. AI_COUNT
  const { pts, tans, nors } = track;
  const i = (N - 8 - k * 9 + N) % N, side = (k % 2 ? -1 : 1) * 4;
  return { i, x: pts[i].x + nors[i].x * side, z: pts[i].z + nors[i].z * side, h: Math.atan2(-tans[i].z, tans[i].x), prog: i - N, side };
}

function loadTrack(idx) {
  camInit = false; camSwing = 0;   // the camera starts at the car on the new track (no sweep across the map)
  weather.mode = ['clear', 'sunset', 'rain'].includes(WEATHER_PARAM) ? WEATHER_PARAM : settings.weather;   // (the visual variant is read when the track is built)
  buildWorld(idx); SM.scan(worldGroup()); if (track.theme.dust) dust.mat.uniforms.uColor.value.setRGB(...track.theme.dust); else dust.mat.uniforms.uColor.value.set(0xb89c6c);
  const { pts } = track;
  let a = 1e9, b = -1e9, c = 1e9, d = -1e9;
  for (const p of pts) { a = Math.min(a, p.x); b = Math.max(b, p.x); c = Math.min(c, p.z); d = Math.max(d, p.z); }
  bounds = { a, b, c, d };
  skids.count = 0; skidHead = 0; skidLast.clear(); VTX.pts = [[], []];
}

let resetNeedUntil = 0, offRun = 0, noProgT = 0, progMark = 0;   // (preview 115 review) when the phone's ↺ Reset button is shown (see updateHud)
function castRivals(same) {   // same: these cars, in this order (a race that comes back after a reload)
  const pool = CARS.map((c, i) => i).filter(i => models[i] && i !== build.car);
  ais.forEach((a, k) => {
    if (!pool.length) return;
    const at = same ? pool.indexOf(same[k]) : -1, i = pool.splice(at >= 0 ? at : Math.floor(Math.random() * pool.length), 1)[0], c = CARS[i], mesh = makeCar(models[i], c.look.main);
    setLook(mesh, c.look.main, 0, c.look.acc, c.look.str);
    if (a.mesh) { mesh.position.copy(a.mesh.position); mesh.rotation.copy(a.mesh.rotation); scene.remove(a.mesh); disposeCar(a.mesh); }
    a.mesh = mesh; a.car = i; AI_NAMES[k] = c.name; AI_COLORS[k] = c.look.dot;
  });
}
// (201) loading screen: while a new track builds and its sky, trees and pictures arrive; the countdown starts afterwards
const LOAD_TIPS = ['Slipstream: stay close behind a car, then pull out and pass', 'Hold drift through a long bend to fill your nitro', 'Brake before the corner, accelerate out of it', 'Kerbs are fine. Grass slows you down', 'The heavy downforce cars never take off: pick one if you hate flying'];
const $loader = document.getElementById('loader');
const loader = (on, name) => {
  const e = $loader; if (on && e.hidden) { UI.progress('loader', 0, 'Tracks are loading'); document.getElementById('ltip').textContent = LOAD_TIPS[Math.floor(performance.now()) % LOAD_TIPS.length]; }
  if (name) document.getElementById('lname').textContent = name; e.hidden = !on;
};
const painted = () => new Promise(ok => { requestAnimationFrame(() => requestAnimationFrame(ok)); setTimeout(ok, 250); });   // (a tab in the background gets no frames: go on anyway)
let scenePeak = 0;   // the most files that were missing at once: the bar shows how many of them are here now
const sceneBar = (where, from = 0) => n => { scenePeak = Math.max(scenePeak, n); UI.progress(where, from + (1 - from) * (scenePeak ? 1 - n / scenePeak : 1), n > 0 ? 'Tracks are loading' : 'Ready'); };
// The browser prepares its own drawing code the first time it meets a new kind of text, shadow or dial. In a player's very first race that cost three freezes of
// about 0.4 s in the countdown. So the race display is drawn once while the game loads, almost fully transparent.
async function primeHud() {
  const b = document.body, was = b.classList.contains('menu'), q = id => document.getElementById(id), L = [...document.querySelectorAll('#lights i')], wait = () => new Promise(ok => setTimeout(ok, 350));
  try {
    b.classList.add('prehud'); b.classList.remove('menu'); updateHud(0.016); drawMini(); lapBanner(1, 60, -0.1, true, true, false);
    $drift.innerHTML = 'DRIFT 100<small>x1.0 combo</small>'; $warn.textContent = 'NITRO BURST'; $poschg.textContent = '▲ 1st'; q('lights').classList.add('on'); q('draft').classList.add('on'); $poschg.classList.add('on', 'good');
    L.forEach((i, k) => i.classList.toggle('lit', k < 3)); msg('3', 'Get ready'); await wait();
    L.forEach(i => i.classList.remove('lit')); q('lights').classList.add('green'); $warn.classList.add('bad'); $poschg.classList.replace('good', 'bad'); $heat.classList.add('hot'); msg('GO!'); await wait();
  } catch (e) { console.warn('race display not prepared:', e.message); }
  msg(''); $drift.innerHTML = $warn.textContent = $poschg.textContent = ''; $heat.classList.remove('hot'); $warn.classList.remove('bad'); $poschg.classList.remove('on', 'good', 'bad'); q('draft').classList.remove('on'); q('lights').classList.remove('on', 'green'); $lapban.classList.remove('on'); lapBanUntil = -1;
  b.classList.remove('prehud'); if (was) b.classList.add('menu');
}
let holdNo = 0;   // (205) only the newest race may end the loading screen: an older one, left early, used to hide it too soon and set the countdown back to 3
function holdForScene() {
  const my = ++holdNo;
  loader(true, track.theme.name); scenePeak = 0;
  drawHold++;
  whenSceneLoaded(20000, sceneBar('loader')).then(() => { UI.progress('loader', 1, 'Almost ready'); return warmUp(); }).finally(() => { drawHold--; }).then(painted).then(() => { if (my !== holdNo) return; if (state.mode === 'countdown' && !mp.inRace) { state.goClock = state.clock + 3; state.countdown = 3; } loader(false); });
}
let trackStale = false;   // the weather was changed in the menu: the track is built again when a race needs it
const wantLaps = () => mp.on || mp.inRace ? 3 : LAP_CHOICES.includes(settings.laps) ? settings.laps : 3;
function resetRace(idx = track.idx) {
  const newTrack = idx !== track.idx && !!track.pts.length;
  if (!mp.on && trackOk(idx)) store.set('lastTrack', idx);   // (preview 31, idea 16) the next visit starts on the track you last raced
  raceNo++; LAPS = wantLaps(); NOLIM = !!settings.nolimit && !mp.on && !mp.inRace; savedBestStale = true;
  winStop(); SM.probe(); levelPick(); { const o = store.get('smooth', null); const soon = o && Date.now() - o.at < 20 * 60e3; SM.restart(SM.firstTier(soon ? o.tier - 1 : 0), o ? Math.max(0, (o.gpu | 0) - (soon ? 0 : 1)) : 0, gpuDown); }   // (a device that was hot a moment ago still is)
  if (idx !== track.idx || trackStale || !track.pts.length) { trackStale = false; loadTrack(idx); }
  const s = gridSlot(mp.on ? mp.slot : AI_COUNT);   // online: your grid slot comes from the room
  Object.assign(player, { stillT: 0, wrongT: 0, x: s.x, z: s.z, h: s.h, vx: 0, vz: 0, steer: 0, idx: s.i, prog: s.prog, lap: 0, lapStart: 0, started: false, best: null, finished: false, off: false,
    nitro: 1, nitroOn: false, drifting: false, driftScore: 0, driftTotal: 0, topSpd: 0, dist: 0, bestDrift: 0, offT: 0, hits: 0, passes: 0, laps: [], dirty: false, driftCombo: 1, driftIdle: 0, vf: 0, slip: 0, accel: 0, newRecord: false, braking: false, throttle: 0,
    hitT: 0, onKerb: false, draft: 0, heat: 0, overheated: false, burstT: 0, burstGap: 0, gear: 1, shiftT: 0, rpm: 0.16, spool: 0, damage: 0, deadWarned: false, driftAmt: 0, lockT: 0, flowTop: 0, nosBase: 0, flowT: 0, flowN: 0, flip: null, air: 0, light: 0, fly: null, out: false, outBy: '' });
  koCam = null; ais.forEach((a, k) => { const g = gridSlot(k); Object.assign(a, { prog: g.prog, side: g.side, lat: g.side * 0.9, speed: 0, mistake: 0, vlat: 0, stun: 0, daze: 0, spin: 0, yaw: 0, finished: false, finishT: null, touch: 0, out: false }); });
  if (!mp.on) castRivals();
  repairCar(player.mesh); for (const a of ais) { a.fly = null; repairCar(a.mesh); } railWhole(); player.burning = false; clearDebris(); player.kick = 0; player.phys = PH.newState(); player.loose = 0; player.keyV = 0; for (const c of [player, ...ais]) if (c.mesh) c.mesh.susp = null; applyBuildVisuals();
  for (const o of remotes.values()) o.touch = 0;
  skids.count = 0; skidHead = 0; skidLast.clear(); VTX.pts = [[], []]; skids.instanceMatrix.needsUpdate = true; shiftReq = 0;
  pauseMenu = false; hambPaused = false; helpPaused = false; $hambNote.classList.remove('on'); $pause.style.display = 'none'; resetNeedUntil = 0; offRun = 0; noProgT = 0; progMark = player.prog;
  lastCorner = -1e9; lastPlace = 0; lastNitro = 1; topToasted = false; topRec = NOLIM ? 0 : (store.get('profile', null) || {}).top || 0; state.mode = 'countdown'; state.countdown = 3; state.raceTime = 0; state.paused = false; document.body.classList.remove('garage'); state.goClock = state.clock + 3; state.goAt = performance.now() + 3000; state.endsAt = 0; state.raceClock = 0; player.finishT = null; player.record = false; player.last = false;
  for (const a of ais) if (a.mesh) a.mesh.visible = !mp.on;
  msg('');
  if ($tracks.classList.contains('open')) hambPauseSync(true);   // (preview 115 review) restarted with the ☰ still open (R / 1-4 keys): the new race waits too
  if (newTrack && !mp.on && !document.body.classList.contains('menu')) holdForScene();
}
