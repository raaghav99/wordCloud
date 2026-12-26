// ---------- settings: every option once; the same rows are shown in the settings panel and, for the most used ones, on the menu and in a room ----------
function applyLook() {
  document.body.classList.toggle('calm', !!settings.calm); document.body.classList.toggle('bighud', !!settings.big); document.body.classList.toggle('minhud', !!settings.minhud);
  setVolume(VOLS[settings.vol] || 1); lastSpd = ''; UI.refresh();
}
const OPT_DEFAULTS = { nolimit: false, drive: 'normal', detail: 'auto', keytrack: false, calm: false, corner: false, vol: 'full', big: false, steer: 'normal', minhud: mobile, unit: 'kmh', cam: 'chase', diff: 'medium', laps: 3, sound: true, music: true, haptics: true, auto: false, tilt: false, buttons: undefined };
const resetOptions = () => { Object.assign(settings, OPT_DEFAULTS); saveSettings(); applySettings(); applyLook(); keyShow(false); loadBinds(null); saveSettings(); newKeys(); };
const ONOFF = [[true, 'On'], [false, 'Off']], racingNow = () => mp.on ? 'Online the room decides' : document.body.classList.contains('menu') || state.paused ? '' : 'You can change this before a race';
const opt = (id, tab, label, note, opts, more = {}) => ({ id, tab, label, note, opts, get: () => typeof opts[0][0] === 'boolean' && id in OPT_DEFAULTS ? (settings[id] ?? OPT_DEFAULTS[id]) : settings[id], set: v => { settings[id] = v; saveSettings(); applyLook(); }, ...more });
let resetArm = 0;
let grabbing = null;   // the [action, slot] waiting for its new key
const newKeys = () => { for (const k in keys) keys[k] = false; controlsHint(); fillHelp(); };
UI.defineSettings([
  opt('tilt', 'Controls', 'Steering', 'Tilt: turn the phone like a wheel', [[false, 'Buttons'], [true, 'Tilt']], { when: mobile, get: () => tilt.on || (!!settings.tilt && state.mode === 'menu'),
    set: async v => { await setTilt(v); settings.tilt = tilt.on; saveSettings(); if (v && !tilt.on) return 'Your phone did not allow the motion sensor'; } }),
  opt('auto', 'Controls', 'Accelerate', mobile ? 'Auto: you only steer, brake and drift' : 'Auto: the car drives forward by itself', [[false, 'Manual'], [true, 'Auto']], { get: () => auto || !!settings.auto, set: v => { settings.auto = v; setAuto(v); saveSettings(); }, lock: () => mobile && !buttonsOn() ? 'Always auto while the screen buttons are hidden' : '' }),
  opt('drive', 'Controls', 'Driving', 'Normal helps you in corners. Realistic: no help, and the car can flip', [['normal', 'Normal'], ['real', 'Realistic']], { get: () => realDrive() ? 'real' : 'normal', lock: () => !mp.on && racingNow() }),
  opt('steer', 'Controls', 'Steering response', 'How quickly the car turns', [['soft', 'Soft'], ['normal', 'Normal'], ['sharp', 'Sharp']], { get: () => settings.steer || 'normal' }),
  opt('buttons', 'Controls', 'Buttons on screen', 'Steering, gas, brake and nitro', ONOFF, { get: () => buttonsOn(), set: v => { settings.buttons = v; saveSettings(); applyButtons(); setAuto(!!settings.auto || (mobile && !v)); } }),
  opt('haptics', 'Controls', 'Vibration', mobile ? '' : 'For a controller', ONOFF, { set: v => { settings.haptics = v; saveSettings(); if (v) buzz(30); } }),
  ...Object.keys(ACTIONS).map(a => opt('key_' + a, 'Keys', ACTIONS[a], '', [[0, ''], [1, '']], { when: !mobile, get: () => grabbing && grabbing[0] === a ? grabbing[1] : '', text: i => grabbing && grabbing[0] === a && grabbing[1] === i ? 'Press a key' : keyName(binds[a][i]),
    set: i => new Promise(done => { UI.grabKey(null); grabbing = [a, i]; UI.refresh(); UI.grabKey(code => { grabbing = null; if (!code || code === 'Escape') return done(''); const say = setBind(a, i, code); saveSettings(); newKeys(); done(say); }); }) })),
  opt('keyreset', 'Keys', 'Normal keys', 'Puts every key back', [['go', 'Reset']], { when: !mobile, get: () => '', set: () => { loadBinds(null); saveSettings(); newKeys(); return 'Done: the normal keys are back'; } }),
  opt('laps', 'Race', 'Laps', 'Online races are always 3 laps', LAP_CHOICES.map(n => [n, String(n)]), { get: () => LAP_CHOICES.includes(settings.laps) ? settings.laps : 3, lock: racingNow }),
  opt('nolimit', '', 'No limit', 'Experimental: drive well and your top speed never stops rising. Not online', [[false, 'Off'], [true, 'On']], { lock: racingNow, set: v => { settings.nolimit = v; saveSettings(); if (document.body.classList.contains('menu') && $m('mtracks').style.display !== 'none') menuPage('tracks'); } }),
  opt('diff', 'Race', 'Rivals', 'How fast the computer drives', Object.keys(DIFFS).map(k => [k, DIFFS[k].name]), { set: v => { settings.diff = v; saveSettings(); } }),
  opt('weather', 'Race', 'Weather', '', [['clear', 'Clear'], ['sunset', 'Sunset'], ['rain', 'Rain']], { set: setWeather, lock: () => racingNow() }),
  opt('corner', 'Race', 'Corner warning', 'A tick and a sign before a sharp corner', ONOFF),
  opt('sound', 'Sound', 'Sound', mobile ? '' : 'Key: M', ONOFF, { set: v => { settings.sound = v; saveSettings(); setMuted(!v); } }),
  opt('vol', 'Sound', 'Volume', '', [['low', 'Low'], ['mid', 'Medium'], ['full', 'Full']], { get: () => settings.vol || 'full', set: v => { settings.vol = v; saveSettings(); applyLook(); startAudio(); beep(660, 0.1); } }),
  opt('music', 'Sound', 'Music', '', ONOFF),
  opt('cam', 'Display', 'Camera', mobile ? '' : 'Key: C', Object.entries(CAMS), { set: v => { settings.cam = v; camInit = false; saveSettings(); } }),
  opt('calm', 'Display', 'Calm camera', 'No shake, swing or zoom', ONOFF),
  opt('minhud', 'Display', 'Race info', 'Simple hides the list of drivers', [[true, 'Simple'], [false, 'Full']]),
  opt('big', 'Display', 'Text size', '', [[false, 'Normal'], [true, 'Large']]),
  opt('unit', 'Display', 'Speed in', '', [['kmh', 'km/h'], ['mph', 'mph']]),
  opt('keytrack', 'Display', 'Key tracker', 'Shows each key next to what the car does', ONOFF, { when: !mobile, get: () => !!settings.keytrack, set: v => { settings.keytrack = v; saveSettings(); keyShow(v); } }),
  opt('detail', 'Display', 'Graphics', 'Auto picks the best that runs smoothly here', [['auto', 'Auto'], ['low', 'Low'], ['medium', 'Medium'], ['high', 'High']], { get: () => settings.detail || 'auto', set: v => { settings.detail = v; saveSettings(); return 'From the next race'; } }),
  opt('fps', 'Display', 'Frame rate', mobile ? 'Shows how smooth the game runs' : 'Shows how smooth the game runs. Key: F3', ONOFF, { get: () => DIAG.on, set: v => { if (v !== DIAG.on) diagToggle(); } }),
  opt('reset', 'Display', 'Reset all settings', 'Your car and lap times stay', [['go', 'Reset']], { get: () => '', set: () => { if (performance.now() - resetArm < 4000) { resetArm = 0; resetOptions(); return 'Done: everything is back to normal'; } resetArm = performance.now(); return 'Press Reset once more to confirm'; } }),
]);
addEventListener('keydown', e => { if (e.code === 'F3' || e.code === 'Backquote') UI.refresh(); });
syncTogs = UI.refresh; keyShow(!mobile && !!settings.keytrack);
const controlsHint = () => { UI.controlStrips(mobile ? ['tilt', 'auto', 'drive'] : ['auto', 'drive'], mobile ? '' : keysLine()); };
controlsHint();
applyLook();
// (preview 43, idea 26) HOW TO PLAY: the controls for phone and keyboard, any time from the ☰ panel (tap / any key closes it)
const $help = document.createElement('div'); $help.id = 'helpbox';
$help.style.cssText = 'position:fixed;inset:0;z-index:61;display:none;align-items:center;justify-content:center;background:rgba(8,14,28,.6);font-family:system-ui,sans-serif;color:#fff;padding:10px;box-sizing:border-box';
const fillHelp = () => { const rows = mobile ? [['Steer', 'Left and right buttons, or tilt the phone'], ['Accelerate', 'Gas pedal, or automatic'], ['Brake', 'Brake pedal. Hold it to reverse'], ['Drift', 'Hold DRIFT in a bend, it fills your nitro'], ['Nitro', 'NITRO button, or tap the gas twice. Its ring shows how much is left'], ['Stuck', 'Menu, then Back on track']]
  : [['Brake', 'Hold it to reverse'], ['Drift', 'Hold it in a bend, it fills your nitro'], ['Pause', 'P'], ['Restart', 'Hold R'], ['Gears', 'Q and E, with a manual gearbox'], ['Controller', 'Stick steers, RT and LT, A drift, RB nitro']];
$help.innerHTML = `<div style="padding:16px 24px;max-width:${mobile ? 560 : 900}px;max-height:92vh;overflow:auto;font-size:15px;line-height:1.45"><h2 style="margin:0 0 6px;font-size:24px;font-weight:900;font-style:italic">How to play</h2><dl style="display:grid;grid-template-columns:auto 1fr;gap:3px 20px;margin:0">${rows.map(([k, v]) => `<dt style="font-weight:700">${k}</dt><dd style="margin:0">${v}</dd>`).join('')}</dl><p style="margin:10px 0 0;color:var(--mute)">Very fast cars lift off in a hard turn: steer the other way to save it. Online, the devices in a room connect straight to each other when they can, so they see each other's internet address. ${mobile ? 'Tap anywhere to close.' : 'Press any key to close. Settings, Keys changes them.'}</p></div>`; if (!mobile) $help.querySelector('h2').after(keyboard()); };
fillHelp();
document.body.appendChild($help);
// (preview 115 review) a race vs the AI stands still while the help card is open (before, the rivals drove on); closing the card carries on
// (opened from the pause menu, it goes back to the pause menu). Online races never pause.
const helpPause = () => {
  if (mp.on || state.paused || (state.mode !== 'racing' && state.mode !== 'countdown')) return;
  if (hambPaused) { hambPaused = false; $hambNote.classList.remove('on'); helpPaused = true; return; }   // opened from the ☰ (which closes now): the help card keeps its pause
  if (pauseMenu) return;
  pauseMenu = true; helpPaused = true; for (const k of Object.keys(keys)) keys[k] = false;
};
const closeHelp = () => { $help.style.display = 'none'; endHold(); };
const endHold = () => { if (helpPaused) { helpPaused = false; if (pauseMenu && $pause.style.display === 'none') { pauseMenu = false; heldAgain(); } } };
$help.addEventListener('pointerdown', e => { e.stopPropagation(); closeHelp(); });
addEventListener('keydown', e => { if ($help.style.display === 'flex') { closeHelp(); e.stopImmediatePropagation(); } }, true);
const showHelp = () => { helpPause(); $help.style.display = 'flex'; };
hambBtn('helpbtn', 'help', 'How to play', showHelp);
const onlineBtn = hambBtn('onlinebtn', 'users', 'Back to the room', () => {});
onlineBtn.addEventListener('pointerdown', e => e.stopPropagation()); onlineBtn.addEventListener('click', () => { if (staticHost) return goOfficial(); startAudio(); if (!mp.on && state.mode !== 'menu') { openMenu(); closeMenu(); }   // (preview 115 review) from a race vs the AI: that race ends first (it ran on behind the panel); ✕ then goes to the start menu, as from Home → Online
  if (!(mp.on && mp.inRace)) showPanel(true); onlineBtn.blur(); });
const menuBtn = hambBtn('menubtn', 'door', 'Main menu', () => {});
menuBtn.addEventListener('pointerdown', e => e.stopPropagation()); menuBtn.addEventListener('click', () => {
  menuBtn.blur();
  if (mp.inRace) {   // leaving a running online race: tap twice (a slip of the finger should not throw you out)
    if (performance.now() - leaveArmed > 3000) { leaveArmed = performance.now(); flashWarn('Tap "Leave race" again to leave', 3000, true); setTimeout(() => setHamb(true), 0); return; }
    leaveArmed = 0; setHamb(false); mpLeaveRace(); return;
  }
  if (mp.on || mp.inRace) mpLeave(); else openMenu();
});
// host only, during an online race: end it for everyone (someone is stuck or gone); tap twice
const endWrap = document.createElement('div'); endWrap.id = 'endrace';
const endBtn = document.createElement('button'); endBtn.type = 'button'; endBtn.textContent = 'End race'; endWrap.appendChild(endBtn);
endBtn.addEventListener('pointerdown', e => e.stopPropagation());
endBtn.addEventListener('click', () => {
  endBtn.blur();
  if (performance.now() - endArmed > 3000) { endArmed = performance.now(); endBtn.textContent = 'End race? Tap again'; return; }
  endArmed = 0; endBtn.textContent = 'End race'; mpAbort();
});
document.body.appendChild(endWrap);
