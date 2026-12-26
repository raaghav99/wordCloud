
// ---------- constants ----------
let LAPS = 3;   // picked on the track screen or in Settings (online races are always 3: the server counts on it)
const LAP_CHOICES = [1, 2, 3, 5, 10, 20];
const REVERSE_MAX = 12;     // units / s (~43 km/h)
const MAX_SPEED = 62;        // units / s (x3.6 = km/h shown). (preview 18: 56 -> 62, the default car now cruises at ~175 km/h instead of ~159)
const MAX_HURT = 0.4;        // crashes take the engine down to 60% at most (about 10 km/h slower): online nothing repairs it, so the car got slower and slower until it stood
const PULL = 1.3;            // how hard every car accelerates (1 = as in preview 201)
// the car's health as the player sees it: 100 = whole, 5 = as weak as a car can get in this mode (it still drives)
const carPct = () => player.damage > 0 ? Math.max(5, Math.min(99, Math.round((1 - player.damage / maxHurt()) * 100))) : 100;
const maxHurt = () => NOLIM ? 0.9 : MAX_HURT, hitCap = () => NOLIM ? 0.3 : 0.15;   // no limit: down to 10%, up to 30% in one hit
const OFFROAD_MAX = 26;   // grass in Realistic
const GRASS = { keep: 0.87, floor: 120 / 3.6 };   // grass in Normal (owner, 2026-12-27): 13 % of the speed gone every second, down to 120 km/h, and the earned top speed goes down by the same share
const NITRO_MAX = 82;
// top speed: about 175 km/h on its own (preview 18; it was 159); clean flat-out driving then earns +1 km/h at a time (FLOW). No limit, but each
// next km/h takes FLOW_GROW times longer than the last (1.6 s, 1.8 s, 2.0 s, ... about 26 s for +10, 108 s for +20).
const FLOW_BASE_S = 1.6, FLOW_GROW = 1.12, FLOW_GAIN = 1 / 3.6;
const AI_COUNT = 3;
const AI_COLORS = [0x2979ff, 0xffc107, 0x43a047];
const RIVAL_V = 54;   // u/s: what the rivals' pace is measured against
const AI_PACE = [0.94, 0.9, 0.86];
// AI difficulty: pace = top-speed multiplier, corner = how much the AI slows for bends (lower = braver), rubber = [slow-down when far ahead,
// speed-up when far behind], mistakes = how often a driver slips. Medium is the old behaviour.
const DIFFS = {
  easy:   { name: 'Easy',   pace: 0.88, corner: 0.62, rubber: [0.10, 0.04], mistakes: 2.2 },
  medium: { name: 'Medium', pace: 1.0,  corner: 0.5,  rubber: [0.07, 0.08], mistakes: 1 },
  hard:   { name: 'Hard',   pace: 1.08, corner: 0.36, rubber: [0.02, 0.15], mistakes: 0.25 },
};
const diffNow = () => DIFFS[settings.diff] || DIFFS.medium;
const AI_NAMES = ['Blue', 'Yellow', 'Green'];
// tracks you can race on (world.js THEMES). Only Green Valley for now: Desert Dusk and Neon Night are kept for later.
const TRACKS_ON = [0, 3, 4, 5, 6, 7, 8, 9, 10], ONLINE = TRACKS_ON.filter(k => k < 10);   // (the online server does not know track 10 yet)
const trackOk = i => TRACKS_ON.includes(i);
document.getElementById('mptrack').replaceChildren(...ONLINE.map(k => new Option(THEMES[k].name + (THEMES[k].near ? ` (${THEMES[k].near})` : ''), k)));
const mobile = matchMedia('(pointer: coarse)').matches;
// Online play needs the Cloudflare server. On a plain static copy (GitHub Pages) the Online buttons send you to the official site.
const OFFICIAL = 'https://sculta-racer.temp66081.workers.dev/';
const QS = new URLSearchParams(location.search);
const staticHost = QS.get('static') === '1';   // (GitHub Pages has rooms of its own now, see DOORS in mp.js)
const goOfficial = (q = 'online=1') => location.assign(OFFICIAL + '?' + q);
if (staticHost && /^[A-Za-z0-9]{3,12}$/.test(QS.get('room') || '')) location.replace(OFFICIAL + '?room=' + QS.get('room'));   // invite link opened on the static copy

// ---------- tiny persistence (best times, stored in the browser) ----------
const store = {
  get(k, d) { try { const v = localStorage.getItem('sr:' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem('sr:' + k, JSON.stringify(v)); } catch { /* ignore */ } },
};
// (preview 65, idea 69) can this browser save at all? (private mode / full storage / blocked): then the menu says progress will not be kept
const storageOk = () => { try { localStorage.setItem('sr:probe', '1'); localStorage.removeItem('sr:probe'); return true; } catch { return false; } };
for (let k = 0; k < 3; k++) try { localStorage.removeItem('sr:ghost:' + k); } catch { /* ignore */ }   // the ghost car is gone: drop old saved laps

// player settings (start menu → Settings page); tilt is a phone-only feature
const REDUCED_MOTION = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;   // (preview 74, idea 94) first run: Calm cam if the system asks for less motion
const settings = Object.assign({ tilt: false, auto: false, music: true, gfx: 'auto', weather: 'clear', diff: 'medium', haptics: true, cam: 'chase', calm: REDUCED_MOTION, minhud: mobile, unit: 'kmh' }, store.get('settings', {}));   // (preview 115 review, owner: clean phone screen) a phone starts with the minimal HUD (no timing tower); ☰ → Options → HUD switches it back
// (preview 14) every phone buzz goes through here, so Settings can switch vibration off
const rumble = p => { try { const ms = Array.isArray(p) ? p.reduce((a, b, k) => a + (k % 2 ? 0 : b), 0) : p; for (const g of navigator.getGamepads ? navigator.getGamepads() : []) if (g && g.vibrationActuator && g.vibrationActuator.playEffect) g.vibrationActuator.playEffect('dual-rumble', { duration: Math.min(300, ms * 3), strongMagnitude: 0.6, weakMagnitude: 0.4 }).catch(() => {}); } catch { /* no rumble */ } };   // (preview 67, idea 78)
const buzz = p => { if (settings.haptics !== false) { if (navigator.vibrate) navigator.vibrate(p); rumble(p); } };
addEventListener('gamepadconnected', e => { flashWarn('🎮 Controller connected', 1800, false); });   // (preview 67, idea 77)
if (!['clear', 'sunset', 'rain'].includes(settings.weather)) settings.weather = 'clear';
let WEATHER_PARAM = new URLSearchParams(location.search).get('weather');   // (a button press overrides it for the rest of the visit)
if (!['auto', 'low', 'medium', 'high', 'ultra'].includes(settings.gfx)) settings.gfx = 'auto';
loadBinds(settings.binds);   // the player's own keys
const saveSettings = () => store.set('settings', { nolimit: !!settings.nolimit, detail: settings.detail, sound: settings.sound !== false, ...(settings.buttons == null ? {} : { buttons: !!settings.buttons }), laps: settings.laps, tilt: !!settings.tilt, auto: !!settings.auto, music: settings.music !== false, gfx: settings.gfx, weather: settings.weather, diff: settings.diff, haptics: settings.haptics !== false, cam: settings.cam, calm: !!settings.calm, drive: settings.drive === 'real' ? 'real' : 'normal', corner: !!settings.corner, vol: settings.vol in VOLS ? settings.vol : 'full', big: !!settings.big, steer: settings.steer in STEER_K ? settings.steer : 'normal', minhud: !!settings.minhud, unit: settings.unit === 'mph' ? 'mph' : 'kmh', keytrack: !!settings.keytrack, ...(isDefault() ? {} : { binds }) });   // (preview 17: difficulty and vibration were not saved before)
