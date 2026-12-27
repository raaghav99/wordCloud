
// ---------- boot ----------
const carParts = [], carJobs = [], carFailed = new Set();   // how much of each car file is here, the running downloads, the ones that did not work
const getCar = i => carJobs[i] ??= loadCar(i).catch(err => { carFailed.add(i); carJobs[i] = null; throw err; });
const loadCar = i => new Promise((ok, no) => new GLTFLoader().load(`../preview202/assets/${CARS[i].file}?v=190`, gltf => {
  const model = gltf.scene; model.userData.cal = CARS[i].cal; prepWheels(model); if (CARS[i].id === 'ion') openCockpit(model); models[i] = model; carParts[i] = 1; carFailed.delete(i); ok();
  loadLodBody(i);   // (not awaited: until it arrives, every car keeps its full body)
}, e => { if (e.total) carParts[i] = Math.min(0.98, e.loaded / e.total); }, no));
// (preview 15) LIGHT CAR BODY for rivals far from the camera. Made offline: the body mesh welded by position (ignoring its UV seams), simplified with
// meshoptimizer (~28k -> ~3k triangles, shape error under ~5 cm) and the texture's colour baked into every vertex (linear light). Its material runs
// the same paint / livery shader on those colours, with the car's own uniforms, so paint, stripes and scuffs match. File: header [magic 'CLD2', verts,
// indices], float32 positions, uint16 linear colours (4-wide), uint16 / uint32 indices.
const lodBodies = [];
async function loadLodBody(i) {
  if (CARS[i].noLod) return;   // no light body made for this car: it keeps the full one far away
  try {
    const buf = await (await fetch(`../preview202/assets/${CARS[i].file.replace('.glb', '-lod.bin')}?v=190`)).arrayBuffer(), h = new Uint32Array(buf, 0, 3);
    if (h[0] !== 0x32444c43) throw new Error('not a light-body file');
    const nv = h[1], ni = h[2]; let o = 12;
    const pos = new Float32Array(buf.slice(o, o + nv * 12)); o += nv * 12;
    const c4 = new Uint16Array(buf, o, nv * 4), col = new Uint16Array(nv * 3); o += nv * 8; for (let k = 0; k < nv; k++) { col[k * 3] = c4[k * 4]; col[k * 3 + 1] = c4[k * 4 + 1]; col[k * 3 + 2] = c4[k * 4 + 2]; }
    const idx = nv < 65536 ? new Uint16Array(buf.slice(o, o + ni * 2)) : new Uint32Array(buf.slice(o, o + ni * 4));
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3, true)); geo.setIndex(new THREE.BufferAttribute(idx, 1));
    geo.computeVertexNormals(); geo.computeBoundingSphere(); geo.computeBoundingBox(); geo.userData.lodBody = true; lodBodies[i] = geo;
  } catch (e) { console.warn('light car body not available, far cars keep the full body:', e.message); }
}
// its material: a copy of the car's own body material without textures (they need UVs), vertex colours on, the same colour object and paint uniforms
function lodMaterial(car, hi) {
  if (car.lodMat) return car.lodMat;
  const m = hi.clone(); for (const k of Object.keys(m)) if (m[k] && m[k].isTexture && k !== 'envMap') m[k] = null;
  m.vertexColors = true; m.color = hi.color;   // (shared: scuffs and plain paints show on the light body too)
  if (hi.userData.liv) liveryMaterial(m, null, 'color_fragment', hi.userData.liv); else { m.onBeforeCompile = () => {}; m.customProgramCacheKey = () => 'lodbody'; }
  return (car.lodMat = m);
}
// swap a car's body to the light one (far) or back to its own (near). Its own geometry is kept, dents included; the light geometry is shared.
const LOD_FAR = 65, LOD_NEAR = 55;
function bodyLod(car, far) {
  if (!car || !car.inner) return;
  const b = car.bodyMesh || (car.bodyMesh = car.inner.getObjectByName('body') || null); if (!b) return;
  if (far && !car.lodOn && !car.hits) { const lg = lodBodies[car.carIdx]; if (!lg) return; const lm = lodMaterial(car, b.material); lm.roughness = b.material.roughness;
    b.userData.hiGeo = b.geometry; b.userData.hiMat = b.material; b.geometry = lg; b.material = lm; car.lodOn = true; }
  else if (!far && car.lodOn) { b.geometry = b.userData.hiGeo; b.material = b.userData.hiMat; delete b.userData.hiGeo; delete b.userData.hiMat; car.lodOn = false; }
}
// Only your own car and one for each rival are needed to start (4 of 16 files). The others follow while you are in the menus; not while you drive, a new car would cost a frame.
const firstCars = (() => { if (!CARS[build.car]) build.car = 0; const was = HERE && HERE.page === 'race' && HERE.race; if (was && CARS[was.car] && was.car !== build.car) { ownCar = build.car; build.car = was.car; }   // (a quick race only borrowed its car)
  const o = CARS.map((c, i) => i).filter(i => i !== build.car); for (let k = o.length - 1; k > 0; k--) { const j = Math.floor(Math.random() * (k + 1)); [o[k], o[j]] = [o[j], o[k]]; } const back = was ? (was.rivals || []).filter(i => o.includes(i)) : []; return [build.car, ...back, ...o.filter(i => !back.includes(i))]; })();
// (205) where the player is now, for a reload (resume.js)
function whereAmI() {
  if (state.mode === 'loading' || !document.getElementById('title').hidden) return undefined;   // not there yet: keep what is written down
  if (mp.on || mp.inRace) return null;   // (an online seat has its own way back)
  const b = document.body.classList;
  if (b.contains('garage')) return { page: 'garage', from: garageFrom, tab: garageTab };
  if ((state.mode === 'racing' || state.mode === 'countdown') && !player.out && !(b.contains('menu') && !picking)) return { page: 'race', race: { track: track.idx, laps: LAPS, car: build.car, rivals: ais.map(a => a.car), mode: state.mode, clock: state.raceClock || 0, me: { ...plainOf(player), flip: null, lockT: 0 }, them: ais.map(plainOf) } };
  if (state.mode === 'menu') return $m('mtracks').style.display !== 'none' ? { page: 'tracks', chosen } : { page: 'home' };
  return { page: 'tracks', chosen: track.idx };   // the race is over
}
const noteHere = () => { const h = whereAmI(); if (h !== undefined) saveHere(h); };
setInterval(noteHere, 1500); addEventListener('pagehide', noteHere); document.addEventListener('visibilitychange', () => { if (document.hidden) noteHere(); });
function comeBack(h) {
  leaveTitle();
  if (h.page === 'race' && h.race && trackOk(h.race.track)) {
    const r = h.race; closeMenu(); applySettings(); resetRace(r.track); castRivals(r.rivals);
    if (r.mode === 'racing') {
      LAPS = LAP_CHOICES.includes(r.laps) ? r.laps : LAPS; putBack(player, r.me); ais.forEach((a, k) => putBack(a, (r.them || [])[k]));
      state.mode = 'racing'; state.raceClock = state.raceTime = +r.clock || 0; lastPlace = 0; camInit = false; progMark = player.prog; msg('');
    }
    let n = 4; const hold = () => { if (--n > 0) return requestAnimationFrame(hold); if (togglePause(true)) { pauseNote = 'Welcome back, your race waited for you'; $pause.querySelector('#pinfo').innerHTML = pauseInfo(); } }; requestAnimationFrame(hold);   // a few frames first: car, camera and display must stand in their places behind the pause menu
  } else if (h.page === 'garage') { menuPage('home'); garageFrom = h.from === 'play' ? 'play' : null; garageTab = typeof h.tab === 'string' ? h.tab : 'cars'; if (garageFrom) { closeMenu(); toggleGarage(true); } }
  else { menuPage(h.page === 'tracks' ? 'tracks' : 'home'); if (h.page === 'tracks' && TRACKS_ON.includes(h.chosen)) choose(h.chosen); }
}

async function loadRest() {
  if (SM.lowRam()) return;   // little memory: the other cars come when they are picked in the garage
  for (const i of firstCars) { if (models[i]) continue; while ((state.mode === 'racing' || state.mode === 'countdown') && !state.paused) await new Promise(ok => setTimeout(ok, 1000)); await getCar(i).catch(() => {}); }
}
const NEED = AI_COUNT + 1; let bootDone = false;
(function bootBar() { if (bootDone) return; const got = firstCars.slice(0, NEED).reduce((a, i) => a + (carParts[i] || 0), 0), n = models.filter(Boolean).length; if (n < NEED) UI.progress('title', 0.7 * got / NEED, 'Cars are loading'); setTimeout(bootBar, 120); })();
// (205) The first track is built while the cars are still on their way, and its shaders are prepared meanwhile. Before, the graphics card waited for the last car, then did everything at once.
const firstTrack = () => { const q = parseInt(new URLSearchParams(location.search).get('track'), 10), last = store.get('lastTrack', null); return trackOk(q - 1) ? q - 1 : trackOk(last) ? last : TRACKS_ON[0]; };
let early = null;
(async () => {
  const cars = Promise.all(firstCars.slice(0, NEED).map(i => getCar(i).catch(() => {})));
  await new Promise(ok => setTimeout(ok, 0)); drawHold++; loadTrack(firstTrack()); early = skyReady(2500).then(() => warmUp(false));
  await cars;
  for (const i of firstCars) { if (models.filter(Boolean).length >= NEED) break; if (!models[i]) await getCar(i).catch(() => {}); }   // one did not load: take another
  if (!models.some(Boolean)) throw new Error('no car could be downloaded');
})().then(async () => {
  bootDone = true;
  if (!models[build.car]) build.car = models.findIndex(Boolean);
  player.mesh = makeCar(modelOf(build.car), null);
  for (let k = 0; k < AI_COUNT; k++) ais.push({ mesh: null, car: 0, x: 0, z: 0, h: 0, prog: 0, speed: 0, side: 0, lat: 0, mistake: 0 });
  castRivals();
  applyBuildVisuals();
  resetRace(firstTrack());
  state.mode = 'loading';   // resetRace() above started a countdown; hold it until the scene has arrived
  const hudDone = primeHud();
  const carsToo = warmUp(false);   // the shaders known so far compile while the pictures still download
  await whenSceneLoaded(20000, sceneBar('title', 0.7));   // sky, hills, grass, trees: the game starts only once they are all here
  UI.progress('title', 1, 'Almost ready'); await early; await carsToo; await warmUp(); firstLook(); await hudDone; drawHold--; await painted();
  state.mode = 'menu'; msg('');
  $m('mlocal').disabled = $m('mnolimit').disabled = $m('mfast').disabled = $m('monline').disabled = false; applyButtons(); setMuted(settings.sound === false); document.getElementById('title').classList.add('ready'); document.querySelector('#title p').textContent = mobile ? 'Tap to play' : 'Click or press any key to play'; loadRest();
  initMP(mpApi);
  if (staticHost) $m('monline').querySelector('small').textContent = 'Opens the online server';
  if (mp.wantRoom) { menuNext = 'online'; leaveTitle(); closeMenu(); applySettings(); }   // an invite link skips the Settings page: apply the saved ones (auto-accelerate, tilt) anyway
  else if (QS.get('online') === '1' && !staticHost) { menuNext = 'online'; leaveTitle(); menuPage('home'); playOnline(); }   // arrived from the GitHub Pages copy
  else if (HERE) comeBack(HERE);
  else menuPage('home');   // (201) title screen first, then home; a ?room= invite link goes straight to the online panel
}).catch(err => { bootDone = true; console.warn('boot failed', err); const t = document.querySelector('#title p'); t.textContent = 'The game could not load. Check your internet, then tap to try again'; document.getElementById('title').onclick = () => location.reload(); });
keepFiles('v=@V@'.slice(2));
requestAnimationFrame(frame);
if (location.hash === '#debug') window.__sr = { FIRE, SM, chipNeeds, S8, showSharp, menuIdle, get idleAt() { return lastInputAt; }, set idleAt(v) { lastInputAt = v; }, set garageFrom(v) { garageFrom = v; }, netWatch, NW, gpuDown, forestSpots, forestView, desertState, putWeed, trail, dust, railState, railHit, launch, layButtons, PAD, goHome, WILD, stormStep, strike, noteHere, setWeather, levelNext, levelPick, LV, LT, NL, get NOLIM() { return NOLIM; }, get level() { return level; }, get shed() { return shed; }, sun, setBind, get binds() { return binds; }, keyWords, keySummary, keyLog, keyReset, nosRed, nosBlue, flowGain, stepPlayer, startFlip, flipSpeed, specOf, pickCar, OPT_DEFAULTS, helpPausedNow: () => helpPaused, resetNeed: () => backBtn.classList.contains('need'), restartTap, cursorHide, resultsWith: (h, o) => { player.hits = h; player.offT = o; if (player.finishT == null) player.finishT = 60; showLocalResults(); }, menuNudge, pauseNoteOf: () => pauseNote, fullscreenNote, padResults, topToast, setTopRec: v => { topRec = v; topToasted = false; }, nitroPing, fsCalls: () => fsCalls, stingerCount: () => stingerCount, placeToast, slowHint, resetOptions, clickCount: () => clicks, syncWake, wakeInfo: () => ({ held: !!wakeLock, tries: wakeTries }), rumble, leaveGuard, storageOk, menuIdle, idleSkipped: () => idleSkipped, pauseInfo, cornerAlert, VOLS, padState, STEER_K, recordProfile, settings, setHudCache: v => { hudCache = v; miniCache = v; lastIkey = null; }, updateHud, drawMini, RESTART_HOLD_MS, togglePause, isPaused: () => pauseMenu, stBuilt: () => stBuilt, backOnTrack, WIN, fwk, winStart, VTX, rubber, airDims, skids, lite, GPU, fpsWin: () => fpsN, DIAG, diagToggle, cycleCam, updateCamera, showLocalResults, lodBodies, UI, mpApi, getCar, carsLeft: () => CARS.length - models.filter(Boolean).length - carFailed.size, bodyLod, LOD_FAR, disposeCar, buzz, lapBanner, rank, renderStats, drawGauge, flameCore, spark, dust, updateDraft, getPost: () => post, emit, smoke, flame, CARS, models, camera, renderer, scene, setLook, LIVERIES, ACCENTS, sun, player, state, track, THEMES, ais, resetRace, buildWorld, store, N, build, toggleGarage, tryBurst, estimate, specOf, mp, remotes, settings, openMenu, tilt, PAINTS, engineOn, debris, partsOf, damageCar, HALF_W, BARRIER };
