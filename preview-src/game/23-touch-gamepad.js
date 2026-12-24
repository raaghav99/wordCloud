const touch = {};
document.querySelectorAll('#touch button[data-k]').forEach(b => {
  const k = b.dataset.k;
  b.addEventListener('pointerdown', e => { touch[k] = true; b.classList.add('on'); startAudio(); try { b.setPointerCapture(e.pointerId); } catch { /* the finger is already gone */ } if (k === 'gas') gasTap(); if (k === 'shiftup') shiftReq = 1; if (k === 'shiftdn') shiftReq = -1; });
  const up = () => { if (fingers.has(k)) return; touch[k] = false; b.classList.remove('on'); };
  b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); b.addEventListener('lostpointercapture', up);   // (also when the buttons are hidden mid-press: no stuck gas / steering)
});
// iPhone: a held finger brings up the magnifier / text selection, and two quick taps zoom the page. These are buttons, not text: say so to
// the system before it decides (only a cancelled touchstart does that; the CSS alone is not enough). Buttons that need a click are left out.
const drives = t => t && t.closest && t.closest('#touch [data-k], canvas#game, #touch .grp, #pad') && !t.closest('#touch .pill');
for (const ev of ['touchstart', 'touchmove']) addEventListener(ev, e => { if (e.cancelable && drives(e.target)) e.preventDefault(); }, { passive: false, capture: true });
for (const ev of ['gesturestart', 'gesturechange', 'dblclick']) addEventListener(ev, e => e.preventDefault(), { passive: false });
for (const ev of ['selectstart', 'dragstart']) document.addEventListener(ev, e => { if (!(e.target.closest && e.target.closest('input, textarea, #mpmsg, #fpsbox'))) e.preventDefault(); });
// the list of fingers on the glass decides which driving buttons are down
const readFingers = e => {
  fingers.clear();
  for (const t of e.touches) { const b = t.target && t.target.closest && t.target.closest('#touch [data-k]'); if (b) fingers.add(b.dataset.k); }
  for (const b of document.querySelectorAll('#touch [data-k]')) { const k = b.dataset.k, on = fingers.has(k); touch[k] = on; b.classList.toggle('on', on); }
};
for (const ev of ['touchstart', 'touchmove', 'touchend', 'touchcancel']) addEventListener(ev, readFingers, { passive: true, capture: true });
// (205, owner) places for the buttons: with automatic gas each half of the screen steers; ?layout=1 to 15 tries the others (see buttons.html)
const PAD = { on: false, val: 0, id: null }, $pad = document.getElementById('pad');
const LAYOUT_NO = mobile ? Math.min(LAYOUTS.length, Math.max(0, +new URLSearchParams(location.search).get('layout') || 0)) : 0, LAYOUT = LAYOUT_NO ? LAYOUTS[LAYOUT_NO - 1] : null;
let laidNow = null;
function layButtons() {
  const L = LAYOUT;   /* (owner, 2026-12-26: the half-screen steering with automatic gas is gone again; without ?layout= the buttons are where they always were) */ if (L === laidNow) return; laidNow = L;
  document.body.classList.toggle('laid', !!L); document.body.classList.toggle('zoned', !!(L && L.b.zl)); PAD.on = !!(L && L.b.pad); PAD.val = 0; document.body.classList.toggle('padded', PAD.on);
  for (const b of document.querySelectorAll('#touch [data-k], #pad')) { const at = L && L.b[b.dataset.b || b.dataset.k]; b.removeAttribute('style'); b.classList.toggle('used', !!at); if (Array.isArray(at)) for (const [k, v] of Object.entries(place(at))) b.style.setProperty(k, v, 'important'); }
}
const padMove = e => { if (!PAD.on) return; let t = null; for (const q of e.touches) if (q.target === $pad) t = q; const r = $pad.getBoundingClientRect(); PAD.val = t ? -Math.max(-1, Math.min(1, (t.clientX - r.left - r.width / 2) / (r.width * 0.4))) : 0; if (Math.abs(PAD.val) < 0.08) PAD.val = 0; $pad.firstElementChild.style.left = 50 - PAD.val * (50 - 50 * Math.min(1, r.height / r.width) * 0.42) + '%'; };
for (const ev of ['touchstart', 'touchmove', 'touchend', 'touchcancel']) addEventListener(ev, padMove, { passive: true, capture: true });
let auto = false;
const autoBtn = document.getElementById('autobtn');
let syncTogs = () => {};   // (preview 115 review) the ☰ → Options copies of Auto / Tilt (set up with the ☰ panel below)
function setAuto(on) { auto = on; autoBtn.textContent = auto ? '⚡ Auto: on' : '⚡ Auto: off'; layButtons(); syncTogs(); }
autoBtn.addEventListener('click', () => { setAuto(!auto); settings.auto = auto; saveSettings(); startAudio(); });
autoBtn.addEventListener('pointerdown', e => e.stopPropagation());
const backBtn = document.getElementById('backbtn');   // (preview 29) the phone's ↺ Back on track pill
backBtn.addEventListener('click', () => { startAudio(); backOnTrack(); }); backBtn.addEventListener('pointerdown', e => e.stopPropagation());
// (preview 51, idea 34) GAMEPAD: left stick / d-pad steers, RT gas, LT brake, A drift, RB / B nitro, Start pause. Polled each frame (only when a pad is connected).
function padState() {
  const pads = navigator.getGamepads ? navigator.getGamepads() : []; let p = null;
  for (const q of pads) if (q && q.connected) { p = q; break; }
  if (!p) return null;
  const b = i => !!(p.buttons[i] && (p.buttons[i].pressed || p.buttons[i].value > 0.5)), ax = p.axes[0] || 0;
  return { left: ax < -0.25 || b(14), right: ax > 0.25 || b(15), gas: b(7) || b(12), brake: b(6) || b(13), drift: b(0), nitro: b(5) || b(1), start: b(9), a: b(0), bb: b(1), x: b(2) };
}
let padStartHeld = false, padResHeld = { a: false, bb: false, x: false };
// (preview 99, idea 136) a controller can leave the results: A = next track, X = retry, B = menu (press only, 1.5 s after the flag, single player)
function padResults(s) {
  if (state.mode === 'finished' && !mp.on && performance.now() - state.finishAt > 1500) {
    if (s.a && !padResHeld.a) resetRace(nextTrack()); else if (s.x && !padResHeld.x) resetRace(track.idx); else if (s.bb && !padResHeld.bb) openMenu();
  }
  padResHeld = { a: s.a, bb: s.bb, x: s.x };
}
function padPoll() { const s = padState(); if (!s) return null; if (s.start && !padStartHeld) { if (pauseMenu) togglePause(false); else togglePause(true); } padStartHeld = s.start; padResults(s); return s; }
const held = a => keys[binds[a][0]] || keys[binds[a][1]] || false;   // (either of the action's two keys)
const inp = () => ({
  gas: held('gas') || touch.gas || (pad && pad.gas) || (auto && !(held('brake') || touch.brake || (pad && pad.brake))),   // auto accelerate lets go while you brake / reverse
  brake: held('brake') || touch.brake || (pad && pad.brake),
  left: held('left') || touch.left || (pad && pad.left),
  right: held('right') || touch.right || (pad && pad.right),
  hand: held('drift') || touch.drift || (pad && pad.drift),
  nitro: held('nitro') || touch.nitro || (pad && pad.nitro),
});
let pad = null;   // refreshed once per frame by padPoll()
