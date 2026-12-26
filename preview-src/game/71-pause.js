// (preview 37, idea 3) PAUSE MENU (single player, countdown or racing): P / Esc or the ⏸ Pause button; Resume (P / Esc / Enter), Restart (R). Not online: the room cannot wait.
let pauseMenu = false;
const $pause = document.createElement('div'); $pause.id = 'pausebox';
$pause.style.cssText = 'position:fixed;inset:0;z-index:60;display:none;align-items:center;justify-content:center;background:rgba(8,14,28,.55);font-family:system-ui,sans-serif;color:#fff';
$pause.innerHTML = `<div style="padding:16px 24px;width:min(380px,92vw);box-sizing:border-box;max-height:calc(100vh - 16px);overflow-y:auto"><h2 style="margin:0;font-size:26px;font-weight:900;font-style:italic">Paused</h2><div id="pinfo" style="font-size:14px;line-height:1.45;color:var(--mute);margin:4px 0 6px"></div><button id="presume" class="go pri" type="button">${UI.icon('play')}Continue</button><div class="srow plaps"><div class="stxt"><span>Laps</span><small id="plapnote"></small></div><div class="seg" id="plaps"></div></div><button id="ptrack" class="go" type="button">${UI.icon('flag')}Change track</button><button id="prestart" class="go" type="button">Restart race</button><div style="display:flex;justify-content:space-between;margin:6px -10px 0"><button id="psettings" class="quiet" type="button">${UI.icon('gear')}Settings</button><button id="pmenu" class="quiet" type="button">${UI.icon('door')}Main menu</button></div></div>`;
document.body.appendChild($pause);
let pauseNote = '';   // (preview 103, idea 149) why the game paused itself
function pauseInfo() {
  return `${track.theme.name}, lap ${Math.min(player.lap + 1, LAPS)} of ${LAPS}${pauseNote ? '<br>' + pauseNote : ''}`;
}
// (205) laps can change in the middle of a race: any number that is still ahead of everybody. Once a rival is home the length is fixed.
const lapsFixed = () => mp.on || mp.inRace || ais.some(a => a.finished) || player.finished;
const lapOk = n => !lapsFixed() && n > player.lap && ais.every(a => a.prog < n * N);
function setLaps(n) { if (!LAP_CHOICES.includes(n) || !lapOk(n)) return false; settings.laps = LAPS = n; saveSettings(); return true; }
function drawLaps() {
  $pause.querySelector('#plapnote').textContent = lapsFixed() ? 'A rival has already finished' : '';
  $pause.querySelector('#plaps').replaceChildren(...LAP_CHOICES.map(n => { const b = document.createElement('button'); b.type = 'button'; b.textContent = n; b.className = n === LAPS ? 'on' : ''; b.disabled = n !== LAPS && !lapOk(n); b.setAttribute('aria-pressed', n === LAPS); b.setAttribute('aria-label', n + (n === 1 ? ' lap' : ' laps'));
    b.onclick = () => { if (setLaps(n)) { $pause.querySelector('#pinfo').innerHTML = pauseInfo(); drawLaps(); $pause.querySelector('#plaps .on').focus({ preventScroll: true }); } }; return b; }));
}
// (205) "Change track" from a paused race: the normal track screen on top, the race waits under it until another track is tapped
let picking = false;
function pickTrack(on) {
  picking = on; $pause.style.display = on ? 'none' : 'flex'; $menu.style.display = on ? 'flex' : 'none'; document.body.classList.toggle('menu', on);
  $m('mtrkback').lastChild.textContent = on ? 'Back to race' : 'Back to garage'; $m('mtrkhome').style.display = on ? 'none' : '';
  if (on) { chosen = null; menuPage('tracks'); $m('mtrkback').focus({ preventScroll: true }); } else { setLaps(settings.laps); $pause.querySelector('#pinfo').innerHTML = pauseInfo(); drawLaps(); $pause.querySelector('#presume').focus({ preventScroll: true }); }
}
function togglePause(on) {
  if (!on && picking) { pickTrack(false); return true; }   // Esc, P or Start on the track screen: one step back, to the pause menu
  if (on) { if (mp.on || state.paused || (state.mode !== 'countdown' && state.mode !== 'racing')) return false; }
  else if (!pauseMenu) return false;
  if ($tracks.classList.contains('open')) setHamb(false);   // (preview 115 review) P / gamepad Start / leaving the tab with the ☰ open: one clear state (before, P could not resume and Start resumed under the open ☰)
  pauseMenu = on; $pause.style.display = on ? 'flex' : 'none';
  if (!on) { pauseNote = ''; heldAgain(); }
  if (on) { $pause.querySelector('#pinfo').innerHTML = pauseInfo(); drawLaps(); }
  if (on) { for (const k of Object.keys(keys)) keys[k] = false; $pause.querySelector('#presume').focus({ preventScroll: true }); }   // (preview 89, idea 119) keyboard: Resume has focus
  return true;
}
$pause.querySelector('#ptrack').onclick = () => pickTrack(true);
$pause.querySelector('#psettings').onclick = () => UI.openSettings();
$pause.querySelector('#pmenu').onclick = () => { togglePause(false); openMenu(); };   // (preview 75, idea 95)
$pause.querySelector('#presume').onclick = () => togglePause(false);
// (preview 114, idea 168) the Restart button needs a second tap within 3 s (the R key still restarts at once)
let restartArmed = 0;
const $prs = $pause.querySelector('#prestart'), prsLabel = $prs.textContent;
function restartTap(now = performance.now()) { if (restartArmed && now - restartArmed < 3000) { restartArmed = 0; $prs.textContent = prsLabel; togglePause(false); resetRace(track.idx); return true; } restartArmed = now; $prs.textContent = 'Tap again to restart'; setTimeout(() => { if (restartArmed === now) { restartArmed = 0; $prs.textContent = prsLabel; } }, 3000); return false; }
$prs.onclick = () => restartTap();
$pause.addEventListener('pointerdown', e => e.stopPropagation());
const GDONE_LABEL = document.getElementById('gdone').textContent;
function toggleGarage(open) {
  if (state.mode === 'loading') return;
  if (open) { document.body.classList.toggle('fromplay', garageFrom === 'play'); if ($tracks.classList.contains('open')) setHamb(false); document.getElementById('gdone').textContent = garageFrom === 'play' ? 'Choose track' : mp.on ? 'Back to the room' : GDONE_LABEL; $garage.style.display = 'block'; state.paused = true; document.body.classList.add('garage'); garageAng = -player.h + 0.75; garageHold = 3;
    if (state.mode === 'menu') { applyBuildVisuals(); if (player.mesh) { player.mesh.position.set(player.x, 0, player.z); player.mesh.rotation.set(0, player.h, 0); } }   // (opened before the first frame: put the car on the road)
    buildGarageUI(); if (mp.on) mpGarage(); }   // (preview 115 review) the G key with the ☰ open: the ☰ closes first
  else if (state.paused) {
    $garage.style.display = 'none'; state.paused = false; document.body.classList.remove('garage'); applyBuildVisuals();
    const from = garageFrom; garageFrom = null;
    if (mp.on && !mp.inRace) { mpSend({ t: 'paint', paint: build.paint, look: lookOf(build) }); mpGarage(); paintMine(); showPanel(true); }
    else if (from === 'play') { $menu.style.display = 'flex'; document.body.classList.add('menu'); menuPage('tracks'); }   // (201) car chosen: now the track
    else if (from === 'panel' && !mp.on) showPanel(true);   // opened from the online panel before joining a room: back to it
    else if (!mp.on) resetRace(track.idx);
  }
}
// the garage pauses the game: never during an online race (your car would freeze for everyone, and you could re-tune mid-race)
function openGarage() {
  if (mp.inRace) { flashWarn('🔧 The garage is closed during an online race', 1800, true); return; }
  toggleGarage(!state.paused);
}
hambBtn('hbackbtn', 'back', 'Back on track', () => backOnTrack());
const hBackBtn = document.getElementById('hbackbtn');
let hRestartAt = 0;
hambBtn('hrestart', 'back', 'Restart race', e => { const t = e.currentTarget.lastChild; if (performance.now() - hRestartAt > 3000) { hRestartAt = performance.now(); t.textContent = 'Press again to restart'; setTimeout(() => { t.textContent = 'Restart race'; }, 3000); e.stopPropagation(); return; } hRestartAt = 0; if (!mp.on) resetRace(track.idx); });
const hRaceBtn = hambBtn('hrace', 'flag', 'Laps and track', () => setTimeout(() => togglePause(true), 0));   // (205) after the ☰ has closed
hambBtn('garagebtn', 'wrench', 'Garage', () => { if (!state.paused) openGarage(); }).dataset.garage = 1;
hambBtn('hsettings', 'gear', 'Settings', () => { helpPause(); UI.openSettings(null, endHold); });
