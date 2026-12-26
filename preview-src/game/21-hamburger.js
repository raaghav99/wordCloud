const $tracks = document.getElementById('tracks'), $hamb = document.getElementById('hamb');
// ☰ button (top-left): tracks, garage, online and menu live in one small drop-down instead of a bar across the screen
// (preview 141, owner) opening the ☰ menu in a race vs the AI PAUSES the race (world, clock, rivals stand still); closing it resumes. Online races never pause.
var hambPaused = false, helpPaused = false;   // (helpPaused: the How-to-play card holds the race, see helpPause)
const $hambNote = document.createElement('div'); $hambNote.id = 'hambnote'; $hambNote.textContent = '⏸ Race paused · close ☰ to continue'; document.body.appendChild($hambNote);   // (preview 115, UX) say why the world stands still (styled in index.html: below the nitro bar on a computer)
function hambPauseSync(open) {
  if (!open) $hambNote.classList.remove('on');   // (preview 115 review) never left on screen once the ☰ is closed
  if (!hambPaused && !open) return;
  if (open) {
    if (hambPaused || mp.on || state.paused || pauseMenu || (state.mode !== 'countdown' && state.mode !== 'racing')) return;
    hambPaused = true; $hambNote.classList.add('on'); pauseMenu = true; for (const k of Object.keys(keys)) keys[k] = false;
  } else { hambPaused = false; if (pauseMenu && $pause.style.display === 'none') { pauseMenu = false; heldAgain(); } }
}
// (preview 115 review) buttons that do nothing online (tracks, weather, pause; Online during an online race) are hidden there
const setHamb = open => { hambPauseSync(open); if (open) { $hamb.classList.remove('hint'); document.body.classList.toggle('mpon', !!mp.on); menuBtn.lastChild.textContent = mp.inRace ? 'Leave race' : mp.on ? 'Leave room' : 'Main menu'; onlineBtn.style.display = mp.on && mp.inRace ? 'none' : ''; hRaceBtn.style.display = !mp.on && (state.mode === 'racing' || state.mode === 'countdown') ? '' : 'none'; hBackBtn.style.display = state.mode === 'racing' && player.started && !player.finished ? '' : 'none'; syncTogs(); } $tracks.classList.toggle('open', open); $hamb.classList.toggle('on', open); if (open) $tracks.scrollTop = 0; };   // (preview 79, idea 98) always opens at the top
$hamb.addEventListener('pointerdown', e => e.stopPropagation());
$hamb.addEventListener('click', () => { setHamb(!$tracks.classList.contains('open')); $hamb.blur(); });
$tracks.addEventListener('click', e => { if (e.target.closest('button')) setHamb(false); });
addEventListener('pointerdown', e => { if ($tracks.classList.contains('open') && !e.target.closest('#tracks, #hamb')) setHamb(false); }, { capture: true });
const hambBtn = (id, ic, text, act) => { const b = document.createElement('button'); b.id = id; b.type = 'button'; b.innerHTML = UI.icon(ic); b.append(text); b.addEventListener('pointerdown', e => e.stopPropagation()); b.addEventListener('click', e => { startAudio(); act(e); b.blur(); }); $tracks.appendChild(b); return b; };
hambBtn('hresume', 'play', 'Continue', () => {}).classList.add('first');
// the look of the painted tracks: clear, sunset, rain (Settings → Race). Not during a race: the track has to be built again
function setWeather(w) { if (mp.on || settings.weather === w) return; settings.weather = w; WEATHER_PARAM = null; trackStale = true; saveSettings(); }
// (preview 17) camera choice: Chase (the TV chase shot), Far (higher, further back: more of the road ahead), Bumper (low on the nose; your own car is
// not drawn, which also saves its ~28k triangles). The C key or the ☰ button cycles; remembered.
const CAMS = { chase: 'Chase', far: 'Far', bumper: 'Bumper' };
if (!CAMS[settings.cam]) settings.cam = 'chase';
function cycleCam() { const o = Object.keys(CAMS); settings.cam = o[(o.indexOf(settings.cam) + 1) % o.length]; saveSettings(); camInit = false; UI.refresh(); }
const nextTrack = () => TRACKS_ON[(TRACKS_ON.indexOf(track.idx) + 1) % TRACKS_ON.length] ?? TRACKS_ON[0];
