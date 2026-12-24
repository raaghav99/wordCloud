
// ---------- main loop: fixed physics steps of at most 50 ms (several per slow frame), adaptive resolution ----------
let lastSimAt = performance.now(), lastFrameAt = performance.now(), fpsAcc = 0, fpsN = 0;
const gov = { good: 0, raised: false, locked: false };
// (preview 19) diagnostics: F3 (or the ` key) shows/hides it while playing; ?diag or ?fps opens it at start. It is read at run time
// and can be copied (📋) to send to the developer. Updated twice a second (cheap: a few numbers and one text node).
const DIAG = { on: /[?&](diag|fps)\b/.test(location.search), el: null, ft: new Float32Array(240), fi: 0, fn: 0, cpu: [0, 0, 0, 0], cpuN: 0, hitch: [], next: 0, txt: '' };
function diagEl() {
  if (DIAG.el) return DIAG.el;
  const d = DIAG.el = document.body.appendChild(document.createElement('div')); d.id = 'fpsbox';
  d.innerHTML = '<pre></pre><button type="button">📋 Copy</button>';
  const b = d.querySelector('button');
  b.addEventListener('pointerdown', e => e.stopPropagation());
  b.addEventListener('click', () => { const t = DIAG.txt; (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(() => { b.textContent = '✔ Copied'; }, () => { b.textContent = 'Select the text'; }); setTimeout(() => { b.textContent = '📋 Copy'; }, 1500); });
  return d;
}
function diagToggle(on = !DIAG.on) { DIAG.on = on; diagEl().style.display = on ? '' : 'none'; DIAG.next = 0; }
addEventListener('keydown', e => { if (e.code === 'F3' || e.code === 'Backquote') { if (e.target && /^(INPUT|TEXTAREA)$/.test(e.target.tagName)) return; e.preventDefault(); diagToggle(); } });   // (preview 115 fix) a backquote typed into a name / room-code box is not swallowed
// one frame: its length (ms) and where the CPU spent it: physics, world (camera/scenery/HUD), render (draw calls sent to the GPU)
function diagFrame(now, rawMs, tSim, tWorld, tRender) {
  const D = DIAG; D.ft[D.fi] = rawMs; D.fi = (D.fi + 1) % D.ft.length; D.fn = Math.min(D.fn + 1, D.ft.length);
  if (rawMs > 50) D.hitch.push(now);
  if (state.mode === 'racing') perfFrame(rawMs, tSim + tWorld + tRender);
  D.cpu[0] += tSim; D.cpu[1] += tWorld; D.cpu[2] += tRender; D.cpuN++;
  if (!D.on || now < D.next) return;
  D.next = now + 500; while (D.hitch.length && D.hitch[0] < now - 10000) D.hitch.shift();
  const f = Array.from(D.ft.subarray(0, D.fn)).sort((a, b) => a - b), n = f.length || 1, avg = f.reduce((a, b) => a + b, 0) / n;
  const med = f[n >> 1] || 0, p99 = f[Math.min(n - 1, Math.floor(n * 0.99))] || 0, k = D.cpuN || 1, c = D.cpu.map(x => x / k);
  const cpu = c[0] + c[1] + c[2], I = renderer.info, mem = performance.memory, cv = renderer.domElement;
  const bound = avg > 18 ? (cpu > avg * 0.7 ? 'CPU-bound (the game code is too slow)' : 'GPU-bound (drawing is too slow)') : 'OK';
  D.txt = [
    `${(1000 / Math.max(avg, 1e-3)).toFixed(0)} fps   frame ${avg.toFixed(1)} ms (median ${med.toFixed(1)}, worst 1% ${p99.toFixed(1)})   hitches >50 ms in last 10 s: ${D.hitch.length}   → ${bound}`,
    `CPU per frame: physics ${c[0].toFixed(1)} + world ${c[1].toFixed(1)} + render ${c[2].toFixed(1)} = ${cpu.toFixed(1)} ms`,
    `render scale ${(pr / basePR * 100).toFixed(0)}% (pixel ratio ${pr.toFixed(2)} of ${basePR}, screen DPR ${devicePixelRatio})   canvas ${cv.width}×${cv.height}   governor ${gov.locked ? 'locked' : 'free'}`,
    `scene ${LEVELS[level]} (${detailQ < 0 && !(settings.detail && settings.detail !== 'auto') ? 'auto' : 'fixed'}), GPU ${LT.ms.length ? LT.ms[LT.ms.length - 1].toFixed(1) + ' ms' : '?'}   ${(I.render.triangles / 1000).toFixed(0)}k triangles   ${I.render.calls} draw calls   ${I.memory.geometries} geometries   ${I.memory.textures} textures   shadow ${sun.shadow.mapSize.x}`,
    `GPU: ${GPU || 'unknown'}`,
    `${navigator.hardwareConcurrency || '?'} CPU threads${mem ? `   JS heap ${(mem.usedJSHeapSize / 1048576).toFixed(0)} MB` : ''}   track ${track.idx + 1}   weather ${settings.weather}   build preview205   ${navigator.userAgent.replace(/^Mozilla\/5\.0 /, '').slice(0, 90)}`,
  ].join('\n');
  D.cpu = [0, 0, 0, 0]; D.cpuN = 0;
  diagEl().firstChild.textContent = D.txt;
}
if (DIAG.on) diagToggle(true);
// garage open: the camera circles your real car slowly; the car sits right of the panel (we look at a point left of it)
let garageAng = 0.6, garageHold = 0; const _gf = new THREE.Vector3(), _gr = new THREE.Vector3(), _gt = new THREE.Vector3();
function garageView(dt) {
  if (player.mesh) player.mesh.visible = true;   // (the bumper camera hides it while racing)
  if (garageHold > 0) garageHold -= dt; else garageAng += dt * 0.3;   // slow turn, paused while you drag
  const cx = player.x, cz = player.z, vf = 34, th = Math.tan(vf * Math.PI / 360), aspect = innerWidth / innerHeight;
  const dock = document.querySelector('#garage .gdock'), f = Math.min(0.62, (dock ? dock.offsetHeight : 0) / innerHeight);
  const R = Math.max(8, 6.4 / (2 * th * aspect) * 1.2, 2.3 / (2 * th * (1 - f)) * 1.3);   // the whole car fits the free part, on wide and tall screens
  camera.position.set(cx + Math.cos(garageAng) * R, 0.7 + R * 0.19, cz + Math.sin(garageAng) * R);
  camera.fov = vf; camera.updateProjectionMatrix(); camera.lookAt(cx, 0.55 - f * R * th, cz);
}
// one physics step: countdown, race clock, your car, the AI cars
function simulate(dt, now) {
  state.clock += dt;
  if (state.mode === 'countdown') {
    if (!$loader.hidden) kbdLoading();
    if (!mp.inRace && (!$loader.hidden || kbdWaiting())) state.goClock = state.clock + 3;   // a slow computer: the countdown waits until the loading screen is gone
    const prev = Math.ceil(state.countdown);
    state.countdown = Math.max(0, mp.inRace ? (state.goAt - now) / 1000 : state.goClock - state.clock);   // online: real time, like the room
    const c = Math.ceil(state.countdown);
    if (c !== prev) { if (c > 0) beep(c === 1 ? 523 : 440); else stinger([659, 784, 1047]); buzz(c > 0 ? 15 : [40, 30, 40]); }   // (preview 77, idea 92) a tick on each countdown number, a double on GO
    if (state.countdown <= 0) {
      state.mode = 'racing'; state.raceClock = state.raceTime = Math.max(0, mp.inRace ? (now - state.goAt) / 1000 : state.clock - state.goClock);
      if (!store.get('seen', false)) store.set('seen', true); msg('GO!'); setTimeout(() => state.mode === 'racing' && msg(''), 900);
      kbdHide();   // (owner) gone the moment the race starts
    } else msg(kbdWaiting() ? '' : String(c));   // (205) the keys: a picture of the keyboard before the first three races (keyboard.js)
  } else if (state.mode === 'racing' || state.mode === 'finished') {
    state.raceClock = mp.inRace ? Math.max(state.raceClock || 0, (now - state.goAt) / 1000) : (state.raceClock || 0) + dt;
    if (state.mode === 'racing') state.raceTime = state.raceClock;
  }
  stepPlayer(dt);
  if (player.kick) { const d = player.kick * Math.min(1, 7 * dt); player.h += d; player.kick -= d; }   // yaw jolt from a crash
  if (!mp.on && !mp.inRace) stepAI(dt);
}
// (preview 62, idea 47) IDLE MENU: after 60 s without any touch / key / mouse on the start menu the 3D backdrop stops drawing (battery, heat); any input wakes it.
let lastInputAt = performance.now(), idleSkipped = 0;
for (const ev of ['pointerdown', 'pointermove', 'keydown', 'touchstart', 'wheel', 'resize', 'orientationchange']) addEventListener(ev, () => { lastInputAt = performance.now(); }, { passive: true });
const menuIdle = now => state.mode === 'menu' && !state.paused && now - lastInputAt > 60000;   // (preview 115 review) not while the garage is open from the settings page: the car on the turntable froze after a minute
// (preview 105, idea 135) after 20 s without input on the start menu the Local race button gently pulses (Calm mode: CSS turns it off)
function menuNudge(now = performance.now()) { const b = document.getElementById('mlocal'); if (!b) return false; const on = state.mode === 'menu' && now - lastInputAt > 20000; b.classList.toggle('nudge', on); return on; }
// (preview 111, idea 175) desktop: the mouse cursor hides during a race after ~2-4 s without mouse movement (keys do not count) and returns on the first move
let lastMouseAt = 0;
function cursorHide(now = performance.now()) { const on = !mobile && state.mode === 'racing' && !state.paused && !pauseMenu && now - lastMouseAt > 2000; document.body.classList.toggle('nocur', on); return on; }
addEventListener('pointermove', e => { lastMouseAt = performance.now(); if (document.body.classList.contains('nocur')) document.body.classList.remove('nocur'); }, { passive: true });
setInterval(() => { menuNudge(); cursorHide(); }, 2000);
// (preview 72, idea 60) two slow windows in a row (about 3 s under ~20 fps) while racing in rain: suggest Clear weather, once per session
let slowWin = 0, slowHinted = false;
function slowHint(avg) {
  slowWin = avg > 0.05 ? slowWin + 1 : 0;
  if (slowWin >= 2 && !slowHinted && state.mode === 'racing' && track.weather === 'rain' && !mp.on) { slowHinted = true; flashWarn('Running slowly? ☰ → Clear weather helps', 4000, false); return true; }
  return false;
}
// A laptop on battery: the browser's battery saver holds every page at 30 frames a second, which feels like lag and which no graphics setting cures. Say so, once.
let battery = null, capWin = 0, capTold = false;
if (navigator.getBattery) navigator.getBattery().then(b => { battery = b; }, () => {});
function capHint(avg) {
  capWin = !mobile && battery && !battery.charging && avg > 0.032 && avg < 0.0345 && state.mode === 'racing' ? capWin + 1 : 0;
  if (capWin >= 3 && !capTold) { capTold = true; flashWarn('🔋 On battery the browser limits the game to 30 FPS. Plug in the charger for smooth driving', 6000, false); }
}
// THE SAME GAME ON EVERY SCREEN: the driving is always calculated in steps of about 1/60 s. (Before, one step per picture: a wall took 212 km/h from you at 144 pictures a second and 283 at 20.)
// Up to 80 pictures a second: one or more whole steps per picture, no delay, nothing in between. Faster screens: steps of exactly 1/60 s, and the picture is drawn between the last two.
// A long stall (a background tab) is skipped: at most 0.25 s are caught up.
const STEP = { h: 1 / 60, avg: 1 / 60, fast: false, left: 0, was: null, is: null };
function placeNow() { return { x: player.x, z: player.z, h: player.h, them: mp.on || mp.inRace ? [] : ais.map(a => a.mesh && { m: a.mesh, x: a.mesh.position.x, y: a.mesh.position.y, z: a.mesh.position.z, ry: a.mesh.rotation.y, fly: !!a.fly }) }; }
function stepTime(total, now) {   // returns how far the picture is between the last two steps (1 = exactly at the last one)
  STEP.avg += (Math.min(0.05, total) - STEP.avg) * 0.08; STEP.fast = STEP.avg < (STEP.fast ? 0.0128 : 0.0118);
  if (!STEP.fast) { const t = total + STEP.left, n = Math.max(1, Math.round(t / STEP.h)); STEP.left = 0; STEP.was = null; for (let k = 0; k < n; k++) simulate(t / n, now); return 1; }
  STEP.left += total; while (STEP.left >= STEP.h) { STEP.was = placeNow(); simulate(STEP.h, now); STEP.left -= STEP.h; }
  return STEP.was ? STEP.left / STEP.h : 1;
}
function between(k) {
  const A = STEP.was, B = STEP.is = placeNow(), mid = (a, b) => a + (b - a) * k, turn = (a, b) => a + angDiff(b, a) * k;
  if (Math.hypot(B.x - A.x, B.z - A.z) < 8) { player.x = mid(A.x, B.x); player.z = mid(A.z, B.z); player.h = turn(A.h, B.h); }   // (farther = put back on the track, a new race: no gliding there)
  B.them.forEach((b, i) => { const a = A.them[i]; if (!b || !a || a.m !== b.m || Math.hypot(b.x - a.x, b.z - a.z) > 8) return; b.m.position.set(mid(a.x, b.x), mid(a.y, b.y), mid(a.z, b.z)); if (!b.fly && !a.fly) b.m.rotation.y = turn(a.ry, b.ry); });
}
function backToStep() { const B = STEP.is; player.x = B.x; player.z = B.z; player.h = B.h; for (const b of B.them) if (b) { b.m.position.set(b.x, b.y, b.z); if (!b.fly) b.m.rotation.y = b.ry; } }
function frame(now) {
  requestAnimationFrame(frame); frameId++;
  if (menuIdle(now)) { idleSkipped++; if (navigator.getGamepads && [...navigator.getGamepads()].some(g => g && (g.buttons.some(b => b.pressed) || g.axes.some(a => Math.abs(a) > 0.5)))) lastInputAt = now; return; }   // a gamepad wakes it too
  pad = padPoll();
  const raw = Math.max(0, (now - lastSimAt) / 1000); lastSimAt = now; lastFrameAt = now;
  setMusic(state.mode === 'menu' || state.mode === 'lobby');   // menu tune on the start menu / online lobby, never during a race
  setRain(track.weather === 'rain' && !state.paused && !pauseMenu && (state.mode === 'countdown' || state.mode === 'racing' || state.mode === 'finished'));   // (preview 39) rain on the roof
  wetTyres(track.weather === 'rain' && state.mode === 'racing' && !state.paused && !pauseMenu && !player.off ? Math.hypot(player.vx, player.vz) : 0);
  setRaceMusic(settings.music !== false && !state.paused && !pauseMenu && (state.mode === 'countdown' || state.mode === 'racing' || state.mode === 'finished'));   // soft music while racing. Decided HERE only: off again further down meant a new start on every paused frame (800 sounds and 20 MB a second)
  if (pauseMenu && !state.paused) { hush(); updateAudio(0.14, 0, 0, false, false, raw, 0); renderFrame(); return; }   // (preview 37) pause menu: the world stands still
  if (state.mode === 'loading' || state.paused) { if (state.paused) { hush(); updateAudio(0.14, 0, 0, false, false, raw, 0); garageView(raw); } renderFrame(); return; }
  fpsAcc += raw; if (++fpsN >= 90) {
    const avg = fpsAcc / fpsN; fpsAcc = 0; fpsN = 0;
    slowHint(avg); capHint(avg); if (state.mode === 'racing') { LT.n++; if (avg > 0.0225 && !(avg > 0.032 && avg < 0.0345)) LT.slow++; }   // (exactly 30 fps = a battery saver, not a slow chip)
    if (GFX_LEVEL() === 'ultra' && mobile) { /* phones run Ultra well: no governor */ }   // computers: the governor lowers the resolution when the GPU is too slow
    else if (avg > 0.026 && post && post.ao && !shed.ao) { shed.ao = true; }          // too slow: first drop ambient occlusion (the heaviest effect),
    else if (avg > 0.026 && post && (post.rays || post.blur) && !shed.fx) { shed.fx = true; }   // then god rays + motion blur,
    else if (avg > 0.0225 && !shed.shadow) { shed.shadow = true; shadowSize(sun.shadow.mapSize.x / 2); }   // then a smaller shadow picture: softer edges, but steady
    else if (avg > 0.026 && pr > PR_FLOOR()) { pr = Math.max(PR_FLOOR(), pr - 0.2); resize(); if (gov.raised) gov.locked = true; gov.good = 0; gov.raised = false; }
    // (preview 19) going back up needs 4 good windows in a row (~6 s), and after a raise that had to be undone it stays down for good:
    // before, a 60 Hz screen could flip between two sizes every 1.5 s, and every resize is a visible hitch
    else if (avg < 0.0185 && pr < basePR && !gov.locked) { if (++gov.good >= 4) { pr = Math.min(basePR, pr + 0.1); resize(); gov.good = 0; gov.raised = true; } }
    else gov.good = 0;
  }
  const tA = performance.now();
  const total = Math.min(0.25, raw), mix = stepTime(total, now);
  if (mp.on || mp.inRace) stepRemotes(total);
  if (mix < 1) between(mix);   // from here on only the picture: the cars stand where they are at this very moment, between the last two steps
  const tB = performance.now();
  player.mesh.position.set(player.x, 0, player.z);
  player.mesh.rotation.y = player.h;
  animatePlayer(total);
  updPool(smoke, total); updPool(spray, total); updPool(trail, total); desertStep(total, player, track.pts, track.nors, BARRIER, weedHit); updPool(dust, total); updPool(flame, total); updPool(flameCore, total); updPool(nosBlue, total); updPool(nosRed, total); updPool(spark, total); updPool(rubber, total); winStep(total); stepDebris(total);
  updateCamera(total); stormStep(total, camera, settings.calm, thunder); keyFrame({ racing: state.mode === 'racing' && !player.finished && !state.paused, busy: !!player.flip || player.hitT > -0.5 || Math.abs(player.lat || 0) > BARRIER - 2 || (player.driftAmt || 0) > 0.02 || realDrive(), inp: inp(), steer: player.steer, h: player.h, view: camYaw ?? player.h, now, kmh: Math.hypot(player.vx, player.vz) * 3.6 }); if (state.mode === 'racing' && performance.now() - keySentAt > 30000) keySend(); updateWorld(total, camera, simT); updateHud(total); drawMini();
  const tC = performance.now();
  renderFrame();
  if (mix < 1) backToStep();
  diagFrame(now, raw * 1000, tB - tA, tC - tB, performance.now() - tC);
}
