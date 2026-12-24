
// ---------- tilt (gyroscope) steering ----------
const tilt = { on: false, val: 0 };
const tiltBtn = document.getElementById('tiltbtn'), $wheel = document.getElementById('wheel');
function onOrient(e) {
  if (e.beta == null || e.gamma == null) return;
  const b = e.beta * Math.PI / 180, g = e.gamma * Math.PI / 180;
  const ux = -Math.cos(b) * Math.sin(g), uy = Math.sin(b); // gravity-up vector in device coordinates
  const ang = ((screen.orientation && screen.orientation.angle != null) ? screen.orientation.angle : (window.orientation || 0)) * Math.PI / 180;
  const rightComp = ux * Math.cos(ang) - uy * Math.sin(ang);
  let v = rightComp / 0.42; // game steer: +1 = left, -1 = right; ~25 deg tilt = full lock
  if (Math.abs(v) < 0.06) v = 0;
  tilt.val = Math.max(-1, Math.min(1, v));
}
async function setTilt(on) {
  if (on) {
    if (typeof DeviceOrientationEvent === 'undefined') { tiltBtn.textContent = '🎮 No gyro'; return; }
    if (typeof DeviceOrientationEvent.requestPermission === 'function') {
      try { if (await DeviceOrientationEvent.requestPermission() !== 'granted') { tiltBtn.textContent = '🎮 Denied'; return; } } catch { tiltBtn.textContent = '🎮 No access'; return; }
    }
    addEventListener('deviceorientation', onOrient);
  } else { removeEventListener('deviceorientation', onOrient); tilt.val = 0; }
  tilt.on = on; document.body.classList.toggle('tilt', on);
  tiltBtn.textContent = on ? '🎮 Tilt: on' : '🎮 Tilt: off'; layButtons(); syncTogs();
}
tiltBtn.addEventListener('click', async () => { startAudio(); await setTilt(!tilt.on); settings.tilt = tilt.on; saveSettings(); });
tiltBtn.addEventListener('pointerdown', e => e.stopPropagation());

// the engine is only heard once the car can actually drive (after GO) — silent on the menu, in the lobby and in the countdown
const engineOn = () => (state.mode === 'racing' || state.mode === 'finished') && !state.paused;
// browsers allow sound only after a tap / click: the first one anywhere starts audio (and the menu music)
addEventListener('pointerdown', () => startAudio(), { capture: true });
