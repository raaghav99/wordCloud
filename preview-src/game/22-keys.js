
// ---------- input ----------
const keys = {};
let shiftReq = 0, lastGasTap = 0, savedBest = null, savedBestIdx = -1, savedBestStale = true;
function gasTap() { const n = performance.now(); if (n - lastGasTap < 350) tryBurst(); lastGasTap = n; }
// nitro tuning: a full tank at the start, a slow refill on its own (drifting refills much faster), short bursts
const BURST_S = 3, BURST_GAP_S = 3, NITRO_REGEN = 0.02, OVERHEAT_RELEASE = 0.7, OVERHEAT_COOL = 0.15;
function tryBurst() {   // double-tap gas = 3 s nitro burst, then a 3 s gap
  if (state.mode !== 'racing' || player.burstT > 0 || player.burstGap > 0 || player.overheated || player.nitro < 0.12) return;
  player.burstT = BURST_S; flashWarn('⚡ NITRO BURST', 900, false);
}
let fsCalls = 0;
let fsOwnExit = false;
const toggleFullscreen = () => { fsCalls++; try { if (document.fullscreenElement) { fsOwnExit = true; document.exitFullscreen(); } else if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(() => {}); } catch { /* not allowed here */ } };
// (preview 98, idea 125) H or ? shows / hides the controls card (desktop and keyboards)
addEventListener('keydown', e => { if ((e.code === 'KeyH' || e.key === '?') && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey && !(e.target && e.target.matches && e.target.matches('input, select, textarea'))) { startAudio(); if ($help.style.display !== 'flex') helpPause(); $help.style.display = $help.style.display === 'flex' ? 'none' : 'flex'; } });   // (preview 115 review) a race vs the AI pauses while the help card is open
const muteKey = () => { settings.sound = settings.sound === false; saveSettings(); setMuted(!settings.sound); UI.refresh(); };
let rHold = 0; const RESTART_HOLD_MS = 800;
addEventListener('keydown', e => {
  if (picking && !/^(KeyP|Escape)$/.test(e.code)) return;   // Enter and the arrows belong to the track screen
  if (pauseMenu && !hambPaused) { startAudio(); if (e.code === 'KeyP' || e.code === 'Escape' || e.code === 'Enter' && !(document.activeElement && $pause.contains(document.activeElement) && document.activeElement.id !== 'presume')) togglePause(false); else if (e.code === 'KeyR') { togglePause(false); resetRace(track.idx); } else if (e.code === 'KeyM') muteKey(); return; }
  if (e.code === 'Escape' && $tracks.classList.contains('open')) { setHamb(false); return; }   // (preview 74, idea 99) Esc closes the ☰ panel first
  if ((e.code === 'KeyP' || e.code === 'Escape') && !state.paused) { if (togglePause(true) || e.code !== 'Escape' || state.mode !== 'finished') return; }
  if (state.paused) {   // garage open: only close / mute
    startAudio(); if (e.code === 'KeyM') muteKey();
    if (e.code === 'Escape' && garageFrom === 'play') goHome(); else if (e.code === 'KeyG' || e.code === 'Escape') toggleGarage(false);
    return;
  }
  if (state.mode === 'menu') { startAudio(); if (e.code === 'KeyM') muteKey(); else if (e.code === 'Enter' && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey && !(e.target && e.target.matches && e.target.matches('input, select, textarea, button, a'))) { const b = document.getElementById('mlocal'); if (b && !b.disabled && b.offsetParent !== null) b.click(); } return; }   // (preview 104, idea 158) Enter on the start menu = Local race (a focused button keeps its own Enter)   // start menu open: the race has not started
  const act = actionOf(e.code); keys[plain(e.code)] = true; startAudio();
  if (e.code === 'KeyM') muteKey();
  if (act === 'gas' && !e.repeat) gasTap();
  if (e.code === 'KeyE') shiftReq = 1;
  if (e.code === 'KeyQ') shiftReq = -1;
  if (e.code === 'KeyG') openGarage();
  if (act === 'cam' && !e.repeat) cycleCam();
  if (act === 'back') backOnTrack();
  if (e.code.startsWith('Arrow') || e.code === 'Space' || (act && !e.ctrlKey && !e.metaKey && !e.altKey)) e.preventDefault();
  if (mp.on) return;   // online: the room decides track and start
  if ((e.code === 'Digit1' || e.code === 'Digit2' || e.code === 'Digit3' || e.code === 'Digit4') && trackOk(+e.code.slice(-1) - 1)) resetRace(+e.code.slice(-1) - 1);
  // (preview 38, idea 15) restart during a race: HOLD R for 0.8 s (never by accident); a short tap only shows the hint
  if (e.code === 'KeyR' && (state.mode === 'racing' || state.mode === 'countdown') && !e.ctrlKey && !e.metaKey) {
    if (!e.repeat) { rHold = performance.now(); flashWarn('Hold R to restart…', 900, false); }
    else if (rHold && performance.now() - rHold >= RESTART_HOLD_MS) { rHold = 0; resetRace(track.idx); }
    return;
  }
  if (state.mode === 'finished') { if (e.code === 'Enter' || (e.code === 'KeyN' && !mp.on && !e.ctrlKey && !e.metaKey && !e.altKey)) resetRace(nextTrack()); if (e.code === 'KeyR') resetRace(track.idx); if (e.code === 'Escape' && !mp.on) openMenu(); }   // (preview 89, ideas 103, 120) N = next track, Esc = back to the menu
});
addEventListener('keyup', e => { keys[plain(e.code)] = false; if (e.code === 'KeyR') rHold = 0; });
// (preview 28) a keyboard in use = a laptop / desktop: hide the touch buttons; a finger on the screen shows them again
addEventListener('keydown', e => { if (actionOf(e.code) && !document.body.classList.contains('kbd')) { document.body.classList.add('kbd'); for (const k in touch) touch[k] = false; } });
addEventListener('touchstart', () => document.body.classList.remove('kbd'), { passive: true });
const fingers = new Set();   // driving buttons with a finger really on them now (from the touch events). The iPhone's own pop-ups send blur / pointercancel while the finger is still down: the gas must stay on then
const clearInput = () => { for (const k in keys) keys[k] = false; for (const k in touch) if (!fingers.has(k)) touch[k] = false; document.querySelectorAll('#touch button.on').forEach(b => { if (!fingers.has(b.dataset.k)) b.classList.remove('on'); }); };
// The window loses the keyboard for a moment (a notification, the Windows "Sticky Keys" question after tapping Shift five times): no more key events
// arrive, so a held gas key looked released and the car rolled out with the finger still on it. Gas stays on for a short loss; after a long one, say so.
let blurAt = 0, blurT = null;   // blurAt: the gas is still on from before the loss and nothing has confirmed yet that the key is down
// Confirmed: back within a second, the key repeats, or the driver goes on with the gas for 5 s. (Before, the note stayed for ever: a tap on the brake minutes later took the gas away with the key
// still down, and a keyboard only repeats the last key pressed, so it did not come back by itself.)
addEventListener('focus', () => { if (blurAt && performance.now() - blurAt < 1000) blurAt = 0; else if (blurAt) blurAt = performance.now(); });
// the keys that are really down, also while a menu has the keyboard: after a pause a held key works at once
const fingersOn = new Set();
addEventListener('keydown', e => { const c = plain(e.code); fingersOn.add(c); if (actionOf(c) === 'gas') blurAt = 0; }, true);
addEventListener('keyup', e => { fingersOn.delete(plain(e.code)); }, true);
const heldAgain = () => { for (const a of ['gas', 'brake', 'left', 'right']) for (const k of binds[a]) if (k && fingersOn.has(k)) keys[k] = true; };
addEventListener('blur', () => {
  const gas = binds.gas.filter(k => keys[k]), racing = state.mode === 'racing' && !player.finished;
  clearInput(); fingersOn.clear(); blurAt = 0; if (!gas.length || !racing || document.hidden) return;
  for (const k of gas) keys[k] = true;
  blurAt = performance.now(); logEvent('focus_lost', {}, 5000); clearTimeout(blurT);
  blurT = setTimeout(() => { if (document.hasFocus()) return; blurAt = 0; for (const k of gas) keys[k] = false; if (state.mode === 'racing') flashWarn('⌨ Keyboard lost: click the game, then press gas again', 6000, true); }, 3000);
});
addEventListener('keydown', e => { if (blurAt && actionOf(e.code) === 'brake') { const now = performance.now(); if (now - blurAt < 5000) for (const k of binds.gas) keys[k] = false; blurAt = 0; } }, true);   // (if gas was let go meanwhile, the brake key ends it)
// (preview 66, idea 64) leaving the page in the middle of a single-player race asks first (the race would be lost)
// (preview 68, idea 63) keep the screen awake while racing (phones dim and lock mid-race otherwise); released in the menu / results / hidden tab
let wakeLock = null, wakeTries = 0, wakePending = false;
const wantAwake = () => !document.hidden && (state.mode === 'racing' || state.mode === 'countdown') && !pauseMenu;
function syncWake() {
  if (!navigator.wakeLock) return;
  if (wantAwake() && !wakeLock && !wakePending) { wakeTries++; wakePending = true; navigator.wakeLock.request('screen').then(l => { wakePending = false; if (!wantAwake()) { l.release().catch(() => {}); return; } wakeLock = l; l.addEventListener('release', () => { if (wakeLock === l) wakeLock = null; }); }).catch(() => { wakePending = false; }); }
  else if (!wantAwake() && wakeLock) { const l = wakeLock; wakeLock = null; l.release().catch(() => {}); }
}
if (navigator.wakeLock) setInterval(syncWake, 1000);   // (preview 74, idea 100) no timer when the API is missing
document.addEventListener('visibilitychange', syncWake);
// (preview 69, idea 79) a soft click on menu / panel buttons (not the driving buttons); follows mute and the volume setting
let clicks = 0;
document.addEventListener('click', e => { const b = e.target.closest && e.target.closest('button'); if (b && !b.closest('#touch') && !b.disabled) { clicks++; beep(760, 0.035); } }, true);
const leaveGuard = () => !mp.on && !mp.inRace && state.mode === 'racing' && player.started;
addEventListener('beforeunload', e => { if (leaveGuard()) { e.preventDefault(); e.returnValue = ''; } });
document.addEventListener('visibilitychange', () => { if (document.hidden) { fingers.clear(); fingersOn.clear(); clearInput(); if (!mp.on && (state.mode === 'racing' || state.mode === 'countdown')) { pauseNote = 'You switched away, so the race was paused'; if (!togglePause(true)) pauseNote = ''; } } pauseAudio(document.hidden); });   // (preview 63, idea 61) a single-player race pauses when you switch app / tab   // the frame loop stops in a hidden tab, so the engine would drone on
