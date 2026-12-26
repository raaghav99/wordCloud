
// ---------- start menu: Local / Online → Settings (tilt, auto accelerate) → Play ----------
const $menu = document.getElementById('menu'), $m = id => document.getElementById(id);
let menuNext = 'local';
// (201) screen buttons: on by default on phones, off on computers
function buttonsOn() { return settings.buttons == null ? mobile : settings.buttons; }
function applyButtons() { document.body.classList.toggle('nobtn', !buttonsOn()); document.body.classList.toggle('showbtn', buttonsOn()); }
let chosen = null;   // (205, owner) choosing a track only marks it; the race starts with the Start race button
function choose(k) { chosen = k; [...$m('mtrklist').children].forEach((b, i) => { const on = TRACKS_ON[i] === k; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); }); $m('mgo').querySelector('small').textContent = THEMES[k].name; UI.refresh(); }
function menuPage(p) {
  for (const [id, name] of [['mhome', 'home'], ['mtracks', 'tracks']]) $m(id).style.display = p === name ? '' : 'none';
  if (p === 'tracks') {
    $m('mtracks').classList.toggle('danger', !!settings.nolimit); $m('mtracks').querySelector('h2').textContent = settings.nolimit ? 'No limit: choose your track' : 'Choose your track';
    $m('mtrklist').replaceChildren(...TRACKS_ON.map(k => {
      const best = store.get((settings.nolimit ? 'bestx:' : 'best:') + k, null), b = gBtn('trk', '', false, () => choose(k)), t = gEl('span', '', THEMES[k].name);
      b.innerHTML = UI.outline(THEMES[k].ctrl); t.appendChild(gEl('small', '', best != null ? 'Best lap ' + fmt(best) : THEMES[k].near ? `Inspired by ${THEMES[k].near}` : 'Sculta original')); b.append(t); return b;
    }));
    if (!$m('mrace').children.length) $m('mrace').append(UI.row('laps'), UI.row('diff'), UI.row('weather'), UI.row('nolimit'));
    choose(TRACKS_ON.includes(chosen) ? chosen : TRACKS_ON.includes(track.idx) ? track.idx : TRACKS_ON[0]);
  }
  UI.refresh();
}
// (205, owner) from the car or the track screen straight back to the main menu
function goHome() {
  if (picking) return; if (state.paused) { $garage.style.display = 'none'; state.paused = false; document.body.classList.remove('garage'); applyBuildVisuals(); }
  garageFrom = null; document.body.classList.remove('fromplay'); document.body.classList.add('menu'); $menu.style.display = 'flex'; menuPage('home'); $m('mlocal').focus({ preventScroll: true });
}
function openMenu(page = 'home') {
  if (state.mode === 'loading') return;
  kbdHide(); chosen = null;
  if (state.paused) { $garage.style.display = 'none'; state.paused = false; document.body.classList.remove('garage'); applyBuildVisuals(); }
  if (ownCar != null) { build.car = ownCar; ownCar = null; applyBuildVisuals(); }   // fast play only borrowed a car
  showPanel(false); setHamb(false); resetRace(track.idx); state.mode = 'menu'; msg('');
  document.body.classList.add('menu'); $menu.style.display = 'flex'; menuPage(page);
}
function closeMenu() {   // (also when it is already closed)
  document.body.classList.remove('menu'); $menu.style.display = 'none'; }
async function applySettings() {
  setMuted(settings.sound === false); applyButtons();
  setAuto(LAYOUT ? !!LAYOUT.auto : !!settings.auto || (mobile && !buttonsOn()));   // a phone without buttons has no other way to accelerate
  const tiltWant = LAYOUT ? !!LAYOUT.tilt : settings.tilt; if (mobile && tiltWant && !tilt.on) await setTilt(true); else if (!tiltWant && tilt.on) await setTilt(false); layButtons();
}
async function startRace(idx) {
  if (picking) { pickTrack(false); togglePause(false); }
  startAudio(); closeMenu(); menuNext = 'local';
  loader(true, THEMES[idx].name);
  await applySettings();
  await painted();   // let the loading screen draw before the build freezes the page
  resetRace(idx); if (!mobile) { const n = store.get('kbd', 0); kbdStart(n); if (n < 3) store.set('kbd', n + 1); }
  holdForScene();
}
let ownCar = null;
function fastPlay() {
  const cars = CARS.map((c, i) => i).filter(i => models[i] && i !== build.car);
  if (cars.length) { ownCar ??= build.car; build.car = cars[Math.floor(Math.random() * cars.length)]; applyBuildVisuals(); }
  startRace(TRACKS_ON[Math.floor(Math.random() * TRACKS_ON.length)]);
}
async function playOnline() {
  if (staticHost) return goOfficial();
  startAudio(); menuNext = 'online';
  await applySettings();
  showPanel(true, 'pick');   // stays in 'menu' mode (car parked) until a room is joined
}
function leaveTitle() { const t = document.getElementById('title'); if (t.hidden || !t.classList.contains('ready')) return; t.hidden = true; startAudio(); setMuted(settings.sound === false); }
$menu.addEventListener('pointerdown', e => e.stopPropagation());
const setNoLimit = v => { if (settings.nolimit !== v) { settings.nolimit = v; saveSettings(); } };   // the start menu decides; the track screen can still change it
$m('mlocal').onclick = () => { setNoLimit(false); toCars(); };
$m('mnolimit').onclick = () => { setNoLimit(true); toCars(); };
const toCars = () => { startAudio(); menuNext = 'local'; garageFrom = 'play'; garageTab = 'cars'; $menu.style.display = 'none'; document.body.classList.remove('menu'); toggleGarage(true); };
const FIRE = flames($m('mnolimit'), REDUCED_MOTION, $m('monline'));   // (205, owner) fire comes out of the No limit button
$m('mgo').onclick = () => startRace(chosen);
$m('mfast').onclick = () => { setNoLimit(false); fastPlay(); };
$m('monline').onclick = () => playOnline();
$m('msetbtn').onclick = () => { startAudio(); UI.openSettings(); };
$m('mhelp').onclick = () => { startAudio(); showHelp(); };
$m('mtrkback').onclick = () => picking ? pickTrack(false) : toCars();
$m('mtrkhome').onclick = $m('ghome').onclick = () => goHome();
addEventListener('keydown', e => { if (e.code === 'Escape' && !picking && state.mode === 'menu' && !state.paused && $m('settings').hidden && $m('mtracks').style.display !== 'none' && $menu.style.display !== 'none') { e.stopImmediatePropagation(); toCars(); } }, true);   // one step back
// (204) phones: the first tap on the title or on any button hides the browser's address bar (full screen, sideways). Once per visit: whoever leaves full screen is left alone.
function phoneFull(e) {
  if (e.target.closest('input, select, a')) return; removeEventListener('click', phoneFull, true);
  const d = document.documentElement; if (!mobile || document.fullscreenElement || !d.requestFullscreen || matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches) return;
  try { d.requestFullscreen({ navigationUI: 'hide' }).then(() => screen.orientation?.lock?.('landscape')).catch(() => {}); } catch { /* not allowed here */ }
}
addEventListener('click', phoneFull, true);
document.getElementById('title').addEventListener('click', leaveTitle);
document.getElementById('title').addEventListener('pointerdown', e => e.stopPropagation());
addEventListener('keydown', e => { if (document.getElementById('title').hidden) return; e.stopImmediatePropagation(); e.preventDefault(); leaveTitle(); }, true);
// install as an app (Chrome: "Add to Home screen"): it then opens full screen, without the browser's address bar
let installEvt = null;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; $m('minstall').style.display = ''; });
addEventListener('appinstalled', () => { installEvt = null; $m('minstall').style.display = 'none'; $m('mtip').textContent = ''; });
$m('minstall').onclick = async () => { if (!installEvt) return; installEvt.prompt(); try { await installEvt.userChoice; } catch { /* ignore */ } installEvt = null; $m('minstall').style.display = 'none'; };
const installed = matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches || navigator.standalone;
if (!storageOk()) { $m('mtip').textContent = 'This browser does not allow saving (private window?): your lap times and settings will be lost'; $m('mtip').classList.add('warn'); }
else if (mobile && !installed) $m('mtip').textContent = 'Add the game to your home screen from the browser menu to play without the address bar';
// ---------- garage wiring: tabs, arrows, arrow keys ----------
for (const t of $garage.querySelectorAll('[data-tab-btn]')) t.onclick = () => { garageTab = t.dataset.tabBtn; $gopts.scrollTop = 0; buildGarageUI(); };
document.getElementById('gprev').onclick = () => { startAudio(); pickCar(-1); };
document.getElementById('gnext').onclick = () => { startAudio(); pickCar(1); };
addEventListener('keydown', e => {
  if ($garage.style.display !== 'block' || (e.target && e.target.tagName === 'INPUT')) return;   // (a slider keeps its own arrow keys)
  if (e.code === 'ArrowLeft' || e.code === 'KeyA') pickCar(-1); else if (e.code === 'ArrowRight' || e.code === 'KeyD') pickCar(1); else return;
  e.preventDefault(); e.stopImmediatePropagation();
}, true);
document.getElementById('gdone').addEventListener('click', () => toggleGarage(false));
$garage.addEventListener('pointerdown', e => e.stopPropagation());
// look at your car: buttons for Front / 3/4 / Side / Rear (angle measured from the nose), and drag on the free area to turn it
document.querySelectorAll('#gview button').forEach(b => b.addEventListener('click', () => { garageAng = -player.h + parseFloat(b.dataset.a); garageHold = 8; }));
let gdrag = null;
$garage.addEventListener('pointerdown', e => { if (e.target.closest('.gdock, button')) return; gdrag = e.clientX; garageHold = 8; try { $garage.setPointerCapture(e.pointerId); } catch { /* ignore */ } });
$garage.addEventListener('pointermove', e => { if (gdrag == null) return; garageAng -= (e.clientX - gdrag) * 0.012; gdrag = e.clientX; garageHold = 8; });
for (const ev of ['pointerup', 'pointercancel']) $garage.addEventListener(ev, () => { gdrag = null; });
document.body.classList.toggle('manual', build.gearbox === 'manual');
