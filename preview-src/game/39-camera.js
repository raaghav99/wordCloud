
const cam = new THREE.Vector3(), look = new THREE.Vector3();
let camInit = false;
let punch = 0, punchWas = false;
let finOrbit = 0, camSwing = 0, camYaw = null, camYawV = 0, camRoll = 0; const CAM_SWING_SIGN = 1;
const _camWant = new THREE.Vector3();   // (preview 60, idea 49) reused every frame instead of a new Vector3
function updateCamera(dt) {
  if (player.out && koCam) return koCamera(dt);
  // (preview 20) the chase camera follows where the car is GOING, part-way between its nose and its direction of travel, so in a drift
  // you see the car sideways in front of you (before, the camera stayed glued behind the nose and the whole world spun round)
  const slip = slipAngle(player), dA = player.driftAmt || 0, yawWant = player.h + Math.max(-0.75, Math.min(0.75, slip)) * (0.35 + 0.4 * dA);
// the view turns on a soft spring that knows how fast the car is turning: it starts and stops smoothly, and is still again 0.4 s after the car
  if (camYaw == null || !camInit || Math.abs(angDiff(yawWant, camYaw)) > 1.5) { camYaw = yawWant; camYawV = 0; }
  else for (let n = Math.ceil(dt * 240) || 1, h = dt / n, v = 0.75 * (player.flip ? 0 : player.yawV || 0); n-- > 0;) { camYawV += (81 * angDiff(yawWant, camYaw) + 18 * (v - camYawV)) * h; camYaw += camYawV * h; }
  const bumperNow = settings.cam === 'bumper' && (state.mode === 'racing' || state.mode === 'countdown');
  const fx = Math.cos(bumperNow ? player.h : camYaw), fz = -Math.sin(bumperNow ? player.h : camYaw), sp = Math.hypot(player.vx, player.vz);
  // (201) nitro punch: the camera is left behind for a moment and the view stretches, then settles
  if (player.nitroOn && !punchWas && state.mode === 'racing') punch = 1;
  punchWas = player.nitroOn; punch = Math.max(0, punch - dt * 1.8);
  const kick = settings.calm ? 0 : Math.sin(Math.min(1, (1 - punch) * 3) * Math.PI / 2) * punch;
  const nos = (player.nitroOn ? 2.2 : 0) + kick * 1.6;
  const bumper = settings.cam === 'bumper' && (state.mode === 'racing' || state.mode === 'countdown');   // (preview 17)
  let want;
  if (state.mode === 'finished') {   // after the flag the camera swings slowly round the car
    finOrbit += dt * 0.32; const a = Math.atan2(-fz, -fx) + 0.5 + finOrbit;   // starts behind the car
    want = _camWant.set(player.x + Math.cos(a) * 8.5, 2.6 + Math.sin(finOrbit * 0.7) * 0.5, player.z + Math.sin(a) * 8.5);
  } else if (bumper) {   // (preview 17) low on the nose, fixed to the car
    finOrbit = 0; want = _camWant.set(player.x + fx * 1.7, 0.95, player.z + fz * 1.7); camSwing = 0;
  } else {
    const far = settings.cam === 'far', D = far ? 10.2 : 6.3, H = far ? 3.7 : 2.5;   // (preview 17) Far: higher and further back
    finOrbit = 0; want = _camWant.set(player.x - fx * (D + sp * 0.03 + nos), H + sp * 0.012, player.z - fz * (D + sp * 0.03 + nos));
    // the camera swings a little to the side the car is sliding to, so a drift shows the car's flank (TV chase-cam style)
    const swing = settings.calm ? 0 : player.steer * 0.25 * (1 - dA) * Math.min(1, sp / 30);   // (a drift's side view now comes from following the travel direction)
    camSwing += (swing - camSwing) * Math.min(1, 3 * dt); want.x += -fz * camSwing * CAM_SWING_SIGN; want.z += fx * camSwing * CAM_SWING_SIGN;
  }   // close behind the car, like a TV chase shot
  if (!camInit || bumper) { cam.copy(want); camInit = true; }   // (the bumper view is fixed to the car: no lag)
  if (NOLIM && sp > 60 && !bumperNow) { const k = (1 - 60 / sp) * 0.92 * dt; cam.x += player.vx * k; cam.z += player.vz * k; }   // (205) no limit: above 216 km/h the camera travels with the car, or it would fall 50 m behind
  cam.lerp(want, Math.min(1, 6 * dt));
  if (!bumper && state.mode !== 'finished') { const side = (want.x - cam.x) * -fz + (want.z - cam.z) * fx, k = side; cam.x += -fz * k; cam.z += fx * k; }   // (sideways it stays exactly behind: only the spring above decides how the picture turns)
  if (player.mesh && player.mesh.visible === bumper) player.mesh.visible = !bumper;   // your own car is not drawn from the bumper
  camera.position.copy(cam);
  if (state.mode === 'finished') {
    look.set(player.x, 0.9, player.z);
    if ($msg.classList.contains('win')) {   // (preview 24) the results card is on the right: aim a little right of the car so the car + crown sit in the free left part of the screen
      let dx = player.x - cam.x, dz = player.z - cam.z; const L = Math.hypot(dx, dz) || 1; look.x += -dz / L * 2.4; look.z += dx / L * 2.4; look.y = 1.25;
    }
  } else if (bumper) look.set(player.x + fx * 30, 0.85, player.z + fz * 30); else look.set(player.x + fx * 7, 1.0, player.z + fz * 7);
  const hit = camera.userData.hit || 0; camera.userData.hit = Math.max(0, hit - dt * 2.5);
  const sh = settings.calm ? 0 : (camera.userData.shake || 0) + hit * 0.5;   // (preview 55, idea 7) Calm cam also removes the shake
  if (sh) { camera.position.x += (Math.random() - 0.5) * sh * 2; camera.position.y += (Math.random() - 0.5) * sh * 2; }
  camera.lookAt(look);
  camRoll += ((-player.steer * 0.035 * (1 - dA) + slip * 0.05) * Math.min(1, sp / 30) - camRoll) * (1 - Math.exp(-7 * dt)); if (!settings.calm) camera.rotateZ(camRoll);   // a slight tilt with the slide (no flip when you counter-steer)
  camera.fov += (((settings.calm ? (bumper ? 62 : 54) : (bumper ? 60 + sp * 0.22 : 50 + Math.min(sp, 140) * 0.3) + (player.nitroOn ? 14 : 0) + kick * 16)) - camera.fov) * Math.min(1, (4 + 8 * punch) * dt);
  camera.updateProjectionMatrix();
  followSun(player.x, player.z);
}
// Move the shadow light with the player in whole shadow-map texels (in light space). Without this the shadow map re-samples every
// frame and every car shadow shimmers / crawls, which looks like the car flickering.
const _L = new THREE.Vector3(), _R = new THREE.Vector3(), _U = new THREE.Vector3(), _P = new THREE.Vector3();
function followSun(px, pz) {
  _L.copy(track.sunOffset).normalize(); _R.set(0, 1, 0).cross(_L).normalize(); _U.copy(_L).cross(_R).normalize();
  const texel = (sun.shadow.camera.right - sun.shadow.camera.left) / sun.shadow.mapSize.x;
  _P.set(px, 0, pz);
  const a = _P.dot(_R), b = _P.dot(_U), sa = Math.round(a / texel) * texel, sb = Math.round(b / texel) * texel;
  _P.addScaledVector(_R, sa - a).addScaledVector(_U, sb - b);
  sun.target.position.copy(_P); sun.position.set(_P.x + track.sunOffset.x, track.sunOffset.y, _P.z + track.sunOffset.z);
  sun.target.updateMatrixWorld();
}
