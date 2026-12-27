import * as THREE from 'three';
import { GLTFLoader } from '../preview202/vendor/loaders/GLTFLoader.js';
import { stormStep, strike } from './storm.js?v=547';
import { forestView, forestSpots, track, weather, THEMES, N, HALF_W, BARRIER, initWorld, setDetail, whenSceneLoaded, skyReady, worldGroup, build as buildWorld, update as updateWorld } from './world.js?v=547';
import * as PH from './physics.js?v=547';
import { TONE, LOOK, contactShadow, rearLights, rearStep, rearFree } from './look.js?v=547';
import { openCockpit, seatDriver } from './scenery.js?v=547';
import { EffectComposer } from '../preview202/vendor/postprocessing/EffectComposer.js';
import { RenderPass } from '../preview202/vendor/postprocessing/RenderPass.js';
import { UnrealBloomPass } from '../preview202/vendor/postprocessing/UnrealBloomPass.js';
import { GTAOPass } from '../preview202/vendor/postprocessing/GTAOPass.js';
import { OutputPass } from '../preview202/vendor/postprocessing/OutputPass.js';
import { ShaderPass } from '../preview202/vendor/postprocessing/ShaderPass.js';
import { standSpots } from './spectators.js?v=547';
import { startLamps } from './paddock.js?v=547';
import { wheelGeometry, wheelMaterial, setBlur, isRimPicture } from './wheels.js?v=547';
import { desertStep, desertState, putWeed } from './desert.js?v=547';
import { twigs, fireSound, flyAway, wallBreak, startAudio, setEngine, updatePlace, updateRoad, updateRivals, beep, stinger, stingerCount, crash, updateAudio, pauseAudio, setMusic, setRaceMusic, wetTyres, thunder, setRain, setVolume, setMuted, backfire } from './audio.js?v=547';
import { logEvent, eventContext, markRace } from './events.js?v=547';
import { HERE, saveHere, plainOf, putBack, keepFiles } from './resume.js?v=547';
import { railHit, railWhole, railChunk, railState } from './rail.js?v=547';
import { LAYOUTS, place } from './layouts.js?v=547';
import { keyboard, kbdStart, kbdHide, kbdWaiting, kbdLoading } from './keyboard.js?v=547';
import { keyFrame, keySummary, keyLog, keyReset, keyShow, keyWords } from './keylog.js?v=547';
import * as UI from './ui.js?v=547';
import { ACTIONS, binds, plain, keyName, actionOf, isDefault, loadBinds, setBind, keysLine, keysOf } from './binds.js?v=547';
import { mpQuiet, mp, initMP, mpSend, showPanel, mpLeave, mpLeaveRace, mpAbort, isHost, racerName, mpOrd, mpTime, mpEsc, mpRtt, mpGarage, mpHit, mpPing, mpWaits } from './mp.js?v=547';
import { fastSend, fastShift, fastState } from './fast.js?v=547';
import { flames } from './flames.js?v=547';
import * as SM from './smooth.js?v=547';   // leaves scenery out when the processor is weak or hot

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

// ---------- garage: car build + physics spec ----------
const GEAR_TOP = [0, 16, 28, 40, 52, 66, 92];            // speed (units/s) at the redline of gears 1..6
const GEAR_MUL = [0, 1.55, 1.3, 1.12, 1.0, 0.92, 0.85]; // torque multiplier of each gear (short gears pull harder)
const PAINTS = [0xd91414, 0x1e6bff, 0xffc400, 0x22b14c, 0xf2f2f2, 0x9c27b0, 0x111111, 0xff6d00];   // 8 colours = one per online player (server/room.js PAINT_COUNT)
// livery: a second colour on the car. Accent = lower sides / roof / mirrors; stripes = twin racing stripes over the top.
const LIVERIES = [['racing', 'Racing'], ['stripes', 'Stripes'], ['twotone', 'Two-tone'], ['solid', 'Solid']];
const ACCENTS = [0x1e6bff, 0xff6d00, 0xffffff, 0x111111, 0xffc400, 0x22b14c, 0x9c27b0, 0xd91414];
// the cars you can drive. cal = how the paint in that car's texture looks (so the livery shader can recolour it): ref = how strong the red is
// in the paint, sill = strength of the blue sills (0: this car has none), stripe = 0: no white stripes in its texture
const CARS = [
  { id: 'racer', name: 'Racer', blurb: 'the all-rounder', file: 'car.glb', cal: { ref: 0.40, sill: 0.085, blue: 1 },
    look: { main: 0xd91414, acc: 0x1e6bff, str: 0xf4f4f4, dot: 0xd91414 }, tune: { top: 1.0, accel: 1.0, grip: 1.0, turn: 1.0, cl: 1.0, cd: 1.0, slide: 1.0 }, good: 'Does everything well', bad: 'No single strong suit' },
  { id: 'muscle', name: 'Muscle GT', blurb: 'strong launch, loves to slide', file: 'car-muscle.glb', cal: { ref: 0.058, sill: 0.085, blue: 0 },
    look: { main: 0xf26a0f, acc: 0x14181c, str: 0x14181c, dot: 0xf26a0f }, tune: { top: 1.02, accel: 1.35, grip: 0.82, turn: 0.92, cl: 0.75, cd: 1.15, slide: 1.35 }, good: 'Hard launch, easy drifts', bad: 'Washes wide in fast corners' },
  { id: 'aurora', name: 'Aurora GT', blurb: 'highest top speed, lighter grip', file: 'car-koenigsegg.glb', cal: { ref: 0.68, sill: 0.50, blue: 1 }, noLod: true,
    look: { main: 0x74c4e8, acc: 0x1d2b44, str: 0xff6a13, dot: 0x74c4e8 }, tune: { top: 1.16, accel: 0.78, grip: 0.82, turn: 0.9, cl: 0.8, cd: 0.85, slide: 1.05 }, good: 'Highest top speed', bad: 'Little grip: brake early' },
  { id: 'vortex', name: 'Vortex P4', blurb: 'planted in corners', file: 'car-p45.glb', cal: { ref: 0.68, sill: 0.50, blue: 1 }, noLod: true,
    look: { main: 0xece9e2, acc: 0x2b2d33, str: 0xc1121f, dot: 0xece9e2 }, tune: { top: 0.96, accel: 0.88, grip: 1.22, turn: 1.1, cl: 1.25, cd: 1.05, slide: 0.85 }, good: 'Sharp and planted', bad: 'Runs out of speed on straights' },
  { id: 'lemans', name: 'Le Mans 68', blurb: 'endurance grip', file: 'car-fordgt.glb', cal: { ref: 0.60, sill: 0.15, blue: 1 }, noLod: true,
    look: { main: 0x17181d, acc: 0xd4af37, str: 0xf4f4f4, dot: 0xd4af37 }, tune: { top: 1.04, accel: 0.62, grip: 1.18, turn: 1.0, cl: 1.4, cd: 1.15, slide: 0.8 }, good: 'Huge grip at speed', bad: 'Slow to pull away, draggy' },
  { id: 'rosso', name: 'Rosso 40', blurb: 'turbo punch, loose rear', file: 'car-f40.glb', cal: { ref: 0.60, sill: 0.20, blue: 0 }, noLod: true,
    look: { main: 0x0b5c34, acc: 0xd4af37, str: 0xf0e8cd, dot: 0x1f9d55 }, tune: { top: 1.07, accel: 1.5, grip: 0.8, turn: 1.05, cl: 0.7, cd: 0.95, slide: 1.35 }, good: 'Violent turbo launch', bad: 'Rear steps out easily' },
  { id: 'azure', name: 'Azure Vision', blurb: 'most grip, lower top speed', file: 'car-alpine.glb', cal: { ref: 0.60, sill: 0.12, blue: 1 }, noLod: true,
    look: { main: 0xb8ff3d, acc: 0x5b2bb8, str: 0xf4f4f4, dot: 0x7a3ff2 }, tune: { top: 0.9, accel: 0.7, grip: 1.32, turn: 1.22, cl: 1.55, cd: 1.2, slide: 0.7 }, good: 'Takes corners flat out', bad: 'Lowest top speed, high drag' },
  { id: 'proto', name: 'Proto LM', blurb: 'fast and stable, slow off the line', file: 'car-mazda.glb', cal: { fixed: true }, noLod: true,
    look: { main: 0xf2f2f2, acc: 0x111111, str: 0xf4f4f4, dot: 0xf2f2f2 }, tune: { top: 1.1, accel: 0.48, grip: 1.15, turn: 0.95, cl: 1.45, cd: 1.0, slide: 0.75 }, good: 'Fast and very stable', bad: 'Lazy off the line' },
  { id: 'toro', name: 'Toro V12', blurb: 'big top speed', file: 'car-lambo.glb', cal: { fixed: true }, noLod: true,
    look: { main: 0xffac00, acc: 0x111111, str: 0x111111, dot: 0xffac00 }, tune: { top: 1.13, accel: 0.74, grip: 0.88, turn: 0.88, cl: 0.9, cd: 0.95, slide: 1.15 }, good: 'Big speed on long straights', bad: 'Heavy steering' },
  { id: 'ion', name: 'Ion X', blurb: 'fastest off the line, short on top end', file: 'car-future.glb', cal: { fixed: true }, noLod: true,
    look: { main: 0x9aa0a6, acc: 0x111111, str: 0xf4f4f4, dot: 0x9aa0a6 }, tune: { top: 0.92, accel: 1.85, grip: 0.98, turn: 1.18, cl: 0.7, cd: 1.1, slide: 1.15 }, good: 'Quickest off the line', bad: 'Short on top speed' },
  { id: 'apex', name: 'Apex 9', blurb: 'rear engine, sharp turn-in', file: 'car-apex.glb', cal: { fixed: true }, noLod: true,
    look: { main: 0xd5161c, acc: 0x111111, str: 0xf4f4f4, dot: 0xd5161c }, tune: { top: 1.06, accel: 1.2, grip: 1.08, turn: 1.12, cl: 1.0, cd: 0.95, slide: 1.1 }, good: 'Quick and sharp', bad: 'Tail can step out' },
  { id: 'kaze', name: 'Kaze 86', blurb: 'light hatch, born to drift', file: 'car-kaze.glb', cal: { fixed: true }, noLod: true,
    look: { main: 0xe8e8e4, acc: 0x111111, str: 0xf4f4f4, dot: 0xe8e8e4 }, tune: { top: 0.9, accel: 0.95, grip: 0.86, turn: 1.25, cl: 0.75, cd: 1.0, slide: 1.55 }, good: 'Longest, easiest drifts', bad: 'Low top speed' },
  { id: 'raijin', name: 'Raijin R', blurb: 'all-round grip', file: 'car-raijin.glb', cal: { fixed: true }, noLod: true,
    look: { main: 0x2338b8, acc: 0x111111, str: 0xf4f4f4, dot: 0x2338b8 }, tune: { top: 1.05, accel: 1.3, grip: 1.15, turn: 1.0, cl: 1.15, cd: 1.1, slide: 0.9 }, good: 'Grips out of every corner', bad: 'Draggy at speed' },
  { id: 'royale', name: 'Royale W16', blurb: 'heavy and very fast', file: 'car-royale.glb', cal: { fixed: true }, noLod: true,
    look: { main: 0x123a78, acc: 0x111111, str: 0xf4f4f4, dot: 0x123a78 }, tune: { top: 1.18, accel: 1.15, grip: 1.0, turn: 0.8, cl: 1.1, cd: 0.9, slide: 0.9 }, good: 'Enormous top speed', bad: 'Slow to turn' },
  { id: 'ember', name: 'Ember S', blurb: 'light mid-engine', file: 'car-ember.glb', cal: { fixed: true }, noLod: true,
    look: { main: 0xc9ccd0, acc: 0x111111, str: 0xf4f4f4, dot: 0xc9ccd0 }, tune: { top: 1.0, accel: 1.1, grip: 1.12, turn: 1.18, cl: 0.95, cd: 0.9, slide: 1.0 }, good: 'Nimble', bad: 'Nothing extreme' },
  { id: 'stallion', name: 'Stallion GT', blurb: 'big engine, long slides', file: 'car-stallion.glb', cal: { fixed: true }, noLod: true,
    look: { main: 0x17468c, acc: 0x111111, str: 0xf4f4f4, dot: 0x17468c }, tune: { top: 1.04, accel: 1.4, grip: 0.85, turn: 0.9, cl: 0.8, cd: 1.1, slide: 1.4 }, good: 'Strong launch', bad: 'Loose in corners' },
];
const DEFAULT_BUILD = { car: 0, gearbox: 'auto', wing: 0.3, ride: 0.5, gearing: 0.5, tyre: 0.5, diff: 0.3, boost: 0, paint: 0, livery: 0, accent: 0, cp: false, ca: false };   // cp / ca: the player picked a paint / accent of their own
const clamp01 = v => Math.max(0, Math.min(1, v));
const build = Object.assign({}, DEFAULT_BUILD, store.get('build2', {}));
for (const k of ['wing', 'ride', 'gearing', 'tyre', 'diff', 'boost']) build[k] = clamp01(Number.isFinite(+build[k]) ? +build[k] : DEFAULT_BUILD[k]);
if (!['manual', 'auto', 'cvt'].includes(build.gearbox)) build.gearbox = DEFAULT_BUILD.gearbox;
if (!Number.isInteger(build.car) || build.car < 0 || build.car >= CARS.length) build.car = 0;
if (!Number.isInteger(build.paint) || build.paint < 0 || build.paint >= PAINTS.length) build.paint = DEFAULT_BUILD.paint;   // old / corrupt save
if (!Number.isInteger(build.livery) || build.livery < 0 || build.livery >= LIVERIES.length) build.livery = DEFAULT_BUILD.livery;
if (!Number.isInteger(build.accent) || build.accent < 0 || build.accent >= ACCENTS.length) build.accent = DEFAULT_BUILD.accent;
const lookOf = b => b.car * 64 + b.livery * 16 + b.accent;   // car + livery + accent in one small number (sent online)
// your car's colours: its factory look until you pick your own in the garage
const myLook = () => { const f = CARS[build.car].look; return [build.cp ? PAINTS[build.paint] : f.main, build.livery, build.ca ? ACCENTS[build.accent] : f.acc, f.str]; };
const specOf = b => {
  const P = PH.specFor((CARS[b.car] || CARS[0]).id), T = (CARS[b.car] || CARS[0]).tune;   // each car's own handling
  const Cl = (0.15 + 1.6 * b.wing) * (1.15 - 0.45 * b.ride);        // downforce coefficient: wing angle + ground effect (low ride)
  const Cd = 0.9 + 1.7 * b.wing * b.wing + 0.25 * b.ride;          // drag grows with the SQUARE of wing angle, and with ride height
  return {
    Cl: Cl * T.cl, Cd, drag: Cd * T.cd, turn: T.turn,   // drag = what slows the car; Cd alone sets the top speed (T.top scales it)
    top: T.top * Math.pow(1.178 / Cd, 0.4) * (1 - 0.06 * (b.tyre - 0.5)) * (1 + 0.03 * b.boost),   // drag + soft-tyre rolling resistance set the top speed
    gearScale: 0.45 + 1.1 * b.gearing, gearTq: 1.55 - 1.1 * b.gearing,                     // short gearing: pull hard, hit the limiter early; long: the opposite
    grip: T.grip * (5.5 + 4.5 * b.tyre) * (1 - 0.18 * b.diff),                                      // soft tyres grip more; a locked diff understeers a little
    driftK: (1.3 - 0.9 * b.diff) * (1.25 - 0.5 * b.tyre) / T.slide,                                  // locked diff + hard tyres = long, easy slides
    roll: 0.12 * (b.tyre - 0.5), boost: b.boost, lag: 0.6 + 1.4 * b.boost,                 // bigger turbo = more power but more lag and heat
    porp: clamp01((0.2 - b.ride) / 0.2),                                                   // very low ride: scraping + porpoising
    stable: Math.pow(P.m / 1250, 0.15) * Math.pow(P.T / (2 * P.H) / 1.84, 0.3) * Math.pow(T.top, 0.8),   // how hard this body is to lift and tip over
    punch: T.accel,   // the car's own launch and mid-range pull (see punchAt)
    accel: (b.gearbox === 'cvt' ? 0.97 : 1) * (b.gearbox === 'manual' ? 1.04 : 1),
  };
};
// a car's punch works from standstill and fades out near its top speed, so it changes how fast it gets there, not how fast it goes
const punchAt = (S, v, maxV) => (1 + (S.punch - 1) * Math.max(0, 1 - v / (0.9 * maxV))) * (1 + 0.5 * (1 / airOf(S) - 1) * clamp01((v / maxV - 0.45) / 0.35));
// AIR RESISTANCE of the design against the Racer (1): drag, plus a little for the downforce it makes. A slippery car keeps pulling at high speed and
// builds speed quickly past its top speed (FLOW); a draggy, high-downforce one builds it slowly.
const airOf = S => (S.drag / 1.178) * Math.pow(Math.max(0.1, S.Cl) / 0.583, 0.2);
const flowStep = (S, n) => FLOW_BASE_S * airOf(S) * Math.pow(1 + (FLOW_GROW - 1) * airOf(S) ** 2.5, n);   // seconds of flat-out driving for the next +1 km/h
// (205) NO LIMIT (experimental, races against the computer only). player.flowTop is "your top": it rises while you drive flat out, nitro raises it for good, and after a
// drift, a brake or a corner the car pulls straight back to it. It rises evenly for ever, and a mistake costs time, not your top.
let NOLIM = false;   // set when a race starts (resetRace), so one race is never half and half
const bestKey = k => (NOLIM ? 'bestx:' : 'best:') + k;   // its lap times are kept apart from the normal ones
const NL = { rise: 2, nos: 5.3, fade: 3, keep: 0.75, dirt: 2.8, lift: 10 };   // the owner's rules: +1 km/h every 2 s, always (a slippery car a bit sooner); nitro is as strong as in the main game (a full tank:
// about +67 km/h for the Racer) but at ANY speed, and three quarters of what it added stay as your new top (200 -> 280 -> 260)
function stepNoLimit(S, c, vf, prevVf, maxV, thr, wantNos, dt) {
  const road = state.mode === 'racing' && thr && !c.brake && !player.off && !player.lockT, slide = !!c.hand;
  // nitro below your top: back to your last top at once (about half a second from any speed), and not above it: from there on it pushes as always
  if (wantNos && prevVf >= 0 && prevVf < player.flowTop - 0.5 && state.mode === 'racing' && !c.brake && !slide) return Math.max(vf, Math.min(player.flowTop, prevVf + (45 + 5.5 * (player.flowTop - prevVf)) * dt));
  if (player.off && state.mode === 'racing' && thr && !c.brake && !player.lockT && prevVf > 18) return Math.max(vf, prevVf + ((wantNos ? NL.nos : 0) - NL.dirt) * dt);   // dirt and grass: a little slower, never a wall
  if (!player.flowTop) { if (road && !slide && vf > 0.72 * maxV && (player.accel < 0.3 || wantNos)) player.flowTop = Math.min(vf, MAX_SPEED * S.top); return vf; }
  const top = player.flowTop, health = 1 - 0.6 * player.damage;
  if (!wantNos) player.nosBase = 0;
  if (road && wantNos) {
    const v = Math.max(vf, prevVf + (NL.nos * S.top + (prevVf < top && Math.abs(player.steer) < 0.55 ? 5 + 0.05 * (top - prevVf) : 0)) * dt), base = player.nosBase ||= top;
    player.flowTop = Math.max(top, base + (v - base) * NL.keep); return v;
  }
  if (!road || slide) return vf;
  if (prevVf > top - 0.5) player.flowTop += dt / (NL.rise * airOf(S)) / 3.6 * health;   // at your top (or still above it after the nitro)
  if (prevVf > top) return Math.max(top, vf, prevVf - NL.fade * dt);
  // Below your top (after a knock, a brake, a drift): straight on the car pulls back to it, in a turn it keeps the speed it has. (Without this every turn braked it like a wall of air,
  // 340 -> 236 km/h in 1.5 s, but only after a crash: at your top nothing was lost.) A damaged engine pulls as before, only your top rises more slowly.
  if (prevVf > 18) vf = Math.max(vf, Math.min(top, prevVf + (Math.abs(player.steer) < 0.55 || prevVf > top - 8 ? 5 + 0.05 * (top - prevVf) : 0) * dt));
  return vf;
}
// A slide turns speed into sideways speed and the tyres scrub that off: at 400 km/h one second of drift cost 160. In no limit a drift costs 25 km/h at most
// (all of it after about a second and a half). Only the amount of speed is held, never its direction. The brake, lifting off, the grass and any knock still slow the car.
const DRIFT_COST = 25 / 3.6;
function holdDrift(c, thr, dA, v0, v1, dt) {   // v0 = speed when this step began, v1 = after it. Returns what to multiply the speed with
  const knock = (player.driftEnd || v0) - v0; player.driftEnd = v1;
  if (!thr || c.brake || player.off || player.flip || player.loose > 0 || player.lockT > 0 || dA < 0.03) { player.driftV = 0; return 1; }
  if (!player.driftV) { player.driftV = v0; player.driftLoss = 0; }
  else if (knock > 0.5) player.driftV -= knock;   // a rail or another car took this: do not give it back
  if (c.hand) player.driftLoss = Math.min(DRIFT_COST, player.driftLoss + DRIFT_COST / 1.5 * dt);
  const want = player.driftV - player.driftLoss; if (v1 >= want || v1 < 5) return 1;
  player.driftEnd = want; return want / v1;
}
const flowGain = (S, secs) => { let n = 0; for (let t = flowStep(S, 0); t <= secs && n < 300; t += flowStep(S, n)) n++; return n; };   // km/h earned in that time
// AIR UNDER THE CAR: the speed (m/s) above which a car is light enough to flip; more downforce (wing, low ride, the car itself) raises it
// (m/s; Infinity = never). Downforce holds a car down harder than the air can lift it: from NO_LIFT on it never takes off, at any speed. Below that the
// limit is the design's own: more downforce, more weight, a wide and low body and a shape made for high speed all raise it.
const NO_LIFT = 0.72;
const flipSpeed = S => S.Cl >= NO_LIFT ? Infinity : Math.max(57 * S.top, 224 / 3.6 * Math.pow(1 - S.Cl / NO_LIFT, -0.1) * S.stable);   // (never less than 12% above the cruising speed)
const torque = r => r >= 1 ? 0 : Math.min(1, 0.7 + r * 2.2) * (1 - 0.35 * Math.max(0, r - 0.7) / 0.3); // engine torque curve; 0 at the limiter

// ---------- renderer / scene ----------
const canvas = document.getElementById('game');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
// (preview 19) laptops with built-in graphics (Intel Iris Xe / UHD, AMD "Radeon Graphics" APUs) are much weaker than a graphics card:
// they get the phone's scene budget (fewer grass tufts, trees, fans; 1024 shadow map; fewer shadow casters) with the desktop UI.
// ?lite=1 / ?lite=0 forces it either way. (Software rendering is left alone: it is only seen in test browsers.)
const GPU = (() => { try { const gl = renderer.getContext(), e = gl.getExtension('WEBGL_debug_renderer_info'); return String(gl.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : gl.RENDERER) || ''); } catch { return ''; } })();
const igpu = /\b(Intel|Iris|UHD|HD Graphics)\b|Radeon\(TM\) Graphics|Radeon Graphics|Vega \d+ Graphics|Mali|Adreno|PowerVR/i.test(GPU) && !/SwiftShader|llvmpipe/i.test(GPU);
const liteQ = new URLSearchParams(location.search).get('lite');
const lite = mobile || (liteQ != null ? liteQ === '1' : igpu);
// (205) GRAPHICS LEVEL, chosen by itself: 0 low, 1 medium (the scene every phone and laptop got so far), 2 high (all trees, grass, fans and fine shadows).
// While you race, the graphics chip's real time per frame is measured now and then (levelTimer); before the NEXT race the level goes up or down (levelPick), so nothing changes
// while you drive. The result is remembered on this device. Settings > Display > Graphics, or ?detail=low|medium|high, fixes it.
const LEVELS = ['low', 'medium', 'high'], detailQ = LEVELS.indexOf(new URLSearchParams(location.search).get('detail'));
const LV = Object.assign({ at: lite ? 1 : 2, top: 2 }, store.get('level', null)), wantLevel = () => detailQ >= 0 ? detailQ : liteQ != null ? (lite ? 1 : 2) : LEVELS.indexOf(settings.detail) >= 0 ? LEVELS.indexOf(settings.detail) : Math.min(LV.at, SM.maxLevel());
SM.probe();
let level = wantLevel();
const levelPR = () => Math.min(devicePixelRatio, level === 0 ? (mobile ? 1.25 : 1) : level === 1 && !mobile && lite ? 1.25 : lite && !mobile ? 1.5 : 2);
let basePR = levelPR();
let pr = basePR;
const PR_FLOOR = () => Math.min(1, basePR);   // (201) never below the screen's own pixels: it looked blurry   // medium and up never render below the screen's own pixels (it looked blurry)
renderer.setPixelRatio(pr);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = TONE;
renderer.toneMappingExposure = 1.05;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(65, 1, 1, 2000);   // near 1 (not 0.5): twice the depth precision, so road / kerbs / ground do not flicker through each other
const hemi = new THREE.HemisphereLight(0xffffff, 0x4a6b3a, 1.1);
const sun = new THREE.DirectionalLight(0xffffff, 2.2);
sun.castShadow = true;
sun.shadow.mapSize.setScalar(level === 2 ? 2048 : 1024);
Object.assign(sun.shadow.camera, { left: -70, right: 70, top: 70, bottom: -70, near: 1, far: 400 });
sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.04;   // no shadow acne stripes on the road
scene.add(hemi, sun, sun.target);
const headSpot = new THREE.SpotLight(0xfff0d0, 0, 90, 0.5, 0.6, 1.1);
scene.add(headSpot, headSpot.target);
const poolNow = () => track.theme.night ? 2 : track.weather === 'rain' ? 1 : 0;   // (205) every car lights the road ahead: strong at night, faint in the rain
initWorld({ scene, sun, hemi, mobile: level < 2, phone: mobile, renderer });   // (preview 19: the scene budget follows the GPU, not the touch screen)

let post = null, postLevel = 'low';
let shed = { ao: false, fx: false, shadow: false };   // effects the frame-rate governor switched off because this GPU is too slow (ambient occlusion first: it re-draws the whole scene)   // (declared before the first resize() call)
function resize() {
  // the real visible height (on phones 100vh is taller than the screen while the address bar shows): panels use --vh
  document.documentElement.style.setProperty('--vh', (window.visualViewport ? visualViewport.height : innerHeight) / 100 + 'px');
  renderer.setPixelRatio(pr);
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  if (post) { post.composer.setPixelRatio(pr); post.composer.setSize(innerWidth, innerHeight); }
}
addEventListener('resize', resize);
if (window.visualViewport) visualViewport.addEventListener('resize', resize);
document.addEventListener('fullscreenchange', () => { setTimeout(resize, 50); fullscreenNote(); });
// (preview 100, ideas 141 + 142) the browser eats Esc to leave fullscreen, so the game never sees it as "pause": leaving fullscreen with Esc during a race pauses; entering shows the keys
function fullscreenNote() {
  const inFs = !!document.fullscreenElement, own = fsOwnExit; if (!inFs) fsOwnExit = false;
  if (mobile || mp.on || (state.mode !== 'racing' && state.mode !== 'countdown')) return false;
  if (inFs) { flashWarn('Fullscreen · P pauses · Esc leaves', 2500, false); return true; }
  if (!own) { pauseNote = 'You left fullscreen, so the race was paused'; if (!togglePause(true)) pauseNote = ''; return true; }
  return false;
}
addEventListener('orientationchange', () => setTimeout(resize, 200));
addEventListener('contextmenu', e => e.preventDefault());
document.addEventListener('touchmove', e => { if (!(e.target.closest && e.target.closest('.gbox, #tracks, #msg .card, #menu, #settings, #mp, #garage'))) e.preventDefault(); }, { passive: false });   // the garage list and a tall results card must still scroll
resize();

// ---------- picture quality: post-processing (soft glow, contact shadows, film-like colour) ----------
// low = the plain render; medium = glow + colour grade + smooth edges; high = + ambient occlusion (soft dark corners where things meet)
const AUTO_GFX = 'low';   // Auto = Low everywhere (the look that runs smoothly on every device); Medium, High and Ultra stay manual choices in Settings
const GFX_PARAM = new URLSearchParams(location.search).get('gfx');   // read once (not on every frame)
let gfxFailed = false;   // (also set by renderer.debug.onShaderError below: three.js reports a shader that fails to compile on this GPU through console.error, it does not throw)   // set if an effect fails to compile / render: the game then falls back to the plain render for good
const GFX_LEVEL = () => gfxFailed ? 'low' : ['medium', 'high', 'ultra'].includes(GFX_PARAM) ? GFX_PARAM : 'low';   // this release runs the Low look only (Medium / High / Ultra are still being tuned: the Settings row says "Coming soon")
const GRADE = { uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uSpeed: { value: 0 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform float uTime; uniform float uSpeed; varying vec2 vUv;
    void main(){ vec2 off = (vUv - 0.5) * uSpeed * 0.006;   // colour fringes toward the edges when fast
      vec4 c = vec4(texture2D(tDiffuse, vUv + off).r, texture2D(tDiffuse, vUv).g, texture2D(tDiffuse, vUv - off).b, 1.0); vec3 rgb = c.rgb;
      float l = dot(rgb, vec3(0.299, 0.587, 0.114));
      rgb = mix(vec3(l), rgb, 1.12);                                   // a little more colour
      rgb = (rgb - 0.45) * 1.14 + 0.45;                                    // a little more contrast
      rgb = mix(rgb, rgb * vec3(1.04, 1.0, 0.94), smoothstep(0.5, 1.0, l));   // warm highlights
      rgb = mix(rgb, rgb * vec3(0.94, 0.99, 1.06), 1.0 - smoothstep(0.0, 0.45, l)); // cool shadows
      vec2 d = vUv - 0.5; float v = 1.0 - dot(d, d) * (0.4 + uSpeed * 0.45); rgb *= v;   // soft dark corners
      { float ang = atan(d.y, d.x), r = length(d); float n = fract(sin(floor(ang * 70.0 + uTime * 9.0) * 91.7) * 43758.5453); rgb += smoothstep(0.62, 0.97, n) * smoothstep(0.32, 0.78, r) * uSpeed * 0.16; }   // wind streaks at the edges when fast
      float g = fract(sin(dot(vUv * 913.0 + uTime, vec2(12.9898, 78.233))) * 43758.5453); rgb += (g - 0.5) * 0.012;   // fine grain hides colour banding
      gl_FragColor = vec4(clamp(rgb, 0.0, 1.0), c.a); }` };
const GODRAYS = { uniforms: { tDiffuse: { value: null }, uSun: { value: new THREE.Vector2(0.5, 0.5) }, uStrength: { value: 0 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform vec2 uSun; uniform float uStrength; varying vec2 vUv;
    void main(){ vec4 base = texture2D(tDiffuse, vUv); vec2 dir = uSun - vUv; float dist = length(dir); dir /= max(dist, 1e-4);
      float stepLen = min(dist, 0.6) / 28.0; vec3 acc = vec3(0.0); float w = 1.0; vec2 p = vUv;
      for (int i = 0; i < 28; i++) { p += dir * stepLen; vec3 c = texture2D(tDiffuse, p).rgb; float l = dot(c, vec3(0.3, 0.59, 0.11)); acc += c * smoothstep(0.7, 1.3, l) * w; w *= 0.94; }
      float f = 1.0 - smoothstep(0.0, 1.1, dist);
      gl_FragColor = vec4(base.rgb + acc / 28.0 * uStrength * f * vec3(1.0, 0.88, 0.66) * 3.2, base.a); }` };
const MOTION = { uniforms: { tDiffuse: { value: null }, uAmt: { value: 0 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform float uAmt; varying vec2 vUv;
    void main(){ vec2 d = vUv - 0.5; float m = smoothstep(0.12, 0.85, length(d)); vec3 acc = vec3(0.0);
      for (int i = 0; i < 10; i++) { float t = float(i) / 9.0; acc += texture2D(tDiffuse, vUv - d * uAmt * m * t).rgb; }
      gl_FragColor = vec4(acc / 10.0, 1.0); }` };
function buildPost(level) {
  if (post) { for (const p of post.composer.passes) if (p.dispose) p.dispose(); post.composer.dispose(); post = null; }   // (every pass owns render targets / textures: free them all)
  shed = { ao: false, fx: false }; postLevel = level; renderer.toneMapping = level === 'low' ? TONE : THREE.NeutralToneMapping;   // the painted sky keeps its colours with the neutral curve (ACES washes a blue sky out)
  const ultra = level === 'ultra', ss = ultra ? (lite ? 2048 : 4096) : (lite ? 1024 : 2048);   // sharper, softer shadows at the top level
  if (sun.shadow.mapSize.x !== ss) { if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } sun.shadow.mapSize.set(ss, ss); }
  motes.visible = ultra;
  if (level === 'low') return;
  const size = renderer.getSize(new THREE.Vector2()), pxr = renderer.getPixelRatio();
  const rt = new THREE.WebGLRenderTarget(size.x * pxr, size.y * pxr, { type: THREE.HalfFloatType, samples: ultra ? Math.min(4, renderer.capabilities.maxSamples || 4) : 4 });   // 4x at every level (2x made the car's edges jagged on Medium)
  const composer = new EffectComposer(renderer, rt); composer.setPixelRatio(pxr); composer.setSize(size.x, size.y);
  composer.addPass(new RenderPass(scene, camera));
  let ao = null, rays = null, blur = null;
  if (level === 'high' || ultra) { ao = new GTAOPass(scene, camera, size.x * pxr, size.y * pxr); ao.output = GTAOPass.OUTPUT.Default; ao.updateGtaoMaterial({ radius: ultra ? 2.2 : 1.6, distanceExponent: 1.4, thickness: ultra ? 4 : 3, scale: 1.15, samples: ultra ? 16 : 12, distanceFallOff: 1, screenSpaceRadius: false }); ao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: ultra ? 12 : 8 }); composer.addPass(ao); }
  if (ultra) { rays = new ShaderPass(GODRAYS); composer.addPass(rays); }
  const bloom = new UnrealBloomPass(new THREE.Vector2(size.x, size.y), ultra ? 0.24 : (level === 'high' ? 0.16 : 0.12), ultra ? 0.6 : 0.35, ultra ? 1.0 : 1.15); composer.addPass(bloom);
  if (ultra) { blur = new ShaderPass(MOTION); composer.addPass(blur); }
  composer.addPass(new OutputPass());
  const grade = new ShaderPass(GRADE); composer.addPass(grade);
  post = { composer, ao, bloom, grade, rays, blur };
}
// dust in the sunlight: tiny motes drifting around the camera (Ultra only)
const MOTE_N = 420, motePos = new Float32Array(MOTE_N * 3);
for (let i = 0; i < MOTE_N; i++) { motePos[i * 3] = (Math.random() - 0.5) * 60; motePos[i * 3 + 1] = Math.random() * 16; motePos[i * 3 + 2] = (Math.random() - 0.5) * 60; }
const moteGeo = new THREE.BufferGeometry(); moteGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(MOTE_N * 3), 3));
const moteTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 32; const x = c.getContext('2d'), g = x.createRadialGradient(16, 16, 0, 16, 16, 16); g.addColorStop(0, 'rgba(255,245,220,1)'); g.addColorStop(1, 'rgba(255,245,220,0)'); x.fillStyle = g; x.fillRect(0, 0, 32, 32); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
const motes = new THREE.Points(moteGeo, new THREE.PointsMaterial({ map: moteTex, size: 0.22, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending, color: 0xfff1d0 }));
motes.frustumCulled = false; motes.visible = false; scene.add(motes);
const _sunV = new THREE.Vector3(), _fwd = new THREE.Vector3();
// AIR LINES (preview 20, owner: "close to the body, like it goes over the car"): streaks of air that start at the nose, follow the
// body's real shape (over the roof and along the flanks, a few cm off the paint), leave at the tail and fade behind the car.
// The car's size is measured once from its model. Each streak is a 6-piece curve with a bright head and a fading tail (additive
// vertex colours, so black = invisible): ~36 streaks x 12 vertices, moved from JS each frame, no textures.
const AIR = { n: 36, seg: 6, mesh: null, s: [], last: 0, pos: null, col: null, dims: null, dimsOf: null };
function airDims() {   // length / width / height of the car body in its own frame (x = forward), measured from the model
  const m = player.mesh;
  if (!m || AIR.dimsOf === m.uuid) return AIR.dims;
  const p = m.position.clone(), r = m.rotation.y; m.position.set(0, 0, 0); m.rotation.y = 0; m.updateMatrixWorld(true);
  const b = new THREE.Box3().setFromObject(m.inner || m); m.position.copy(p); m.rotation.y = r; m.updateMatrixWorld(true);
  const L = b.max.x - b.min.x, W = b.max.z - b.min.z, H = b.max.y;
  AIR.dims = L > 1 && L < 12 && W > 0.8 && H > 0.4 ? { nose: b.max.x, tail: b.min.x, hw: W / 2 * 0.92, cz: (b.max.z + b.min.z) / 2, H: Math.min(H, 1.6) } : { nose: 2.3, tail: -2.3, hw: 0.95, cz: 0, H: 1.15 };
  AIR.dimsOf = m.uuid; return AIR.dims;
}
// where this car's rear-top corners really are (spoiler tips, or the edges of the boot lid), read from its own bodywork
function tipsOf(D) {
  const m = player.mesh;
  if (VTX.of === m.uuid) return VTX.tip;
  m.updateMatrixWorld(true); m.inner.updateMatrixWorld(true);
  const inv = m.inner.matrixWorld.clone().invert(), M = new THREE.Matrix4(), v = new THREE.Vector3(), pts = [];
  m.inner.traverse(o => {
    if (!o.isMesh || !o.visible || /^[drw][1-4]$/.test(o.name)) return;
    M.multiplyMatrices(inv, o.matrixWorld); const P = o.geometry.attributes.position;
    for (let i = 0; i < P.count; i++) pts.push(v.fromBufferAttribute(P, i).applyMatrix4(M).clone());
  });
  if (!pts.length) return { x: D.tail + 0.15, y: D.H * 0.86, l: D.cz - D.hw * 0.85, r: D.cz + D.hw * 0.85 };
  let tail = Infinity, nose = -Infinity; for (const p of pts) { tail = Math.min(tail, p.x); nose = Math.max(nose, p.x); }
  const back = pts.filter(p => p.x < tail + (nose - tail) * 0.16);
  let top = -Infinity; for (const p of back) top = Math.max(top, p.y);
  const high = back.filter(p => p.y > top - 0.14);
  let l = Infinity, r = -Infinity, x = 0; for (const p of high) { l = Math.min(l, p.z); r = Math.max(r, p.z); x += p.x; }
  VTX.of = m.uuid; VTX.tip = { x: x / high.length, y: top - 0.04, l: l + 0.04, r: r - 0.04 };
  return VTX.tip;
}
function airNew(a, fresh) {
  a.top = Math.random() < 0.4;                                    // over the roof, or along a flank
  a.side = Math.random() < 0.5 ? -1 : 1; a.lat = Math.random();   // roof: across the width; flank: low..high on the side
  a.v = 0.75 + Math.random() * 0.5; a.len = 0.22 + Math.random() * 0.25; a.u = fresh ? Math.random() * 1.6 - 0.2 : -0.05 - Math.random() * 0.3;
}
function airInit() {
  const nv = AIR.n * AIR.seg * 2; AIR.pos = new Float32Array(nv * 3); AIR.col = new Float32Array(nv * 3);
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(AIR.pos, 3)); geo.setAttribute('color', new THREE.BufferAttribute(AIR.col, 3));
  AIR.mesh = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending }));
  AIR.mesh.name = 'airlines'; AIR.mesh.frustumCulled = false; AIR.mesh.renderOrder = 5; AIR.mesh.visible = false; scene.add(AIR.mesh);
  for (let i = 0; i < AIR.n; i++) { const a = {}; airNew(a, true); AIR.s.push(a); }
}
// a point of streak a at u (0 = nose, 1 = tail, > 1 = in the air behind the car), in the car's frame: [forward, up, right]
function airAt(a, u, D) {
  const L = D.nose - D.tail, x = D.nose - u * L, uc = Math.min(1, Math.max(0, u)), past = Math.max(0, u - 1);
  if (a.top) {   // over the body: low at the nose, up over the cabin, down to the deck, then on past the tail
    const hump = Math.sin(Math.PI * Math.min(1, uc * 1.25)) ** 0.8, y = D.H * (0.45 + 0.55 * hump) + 0.06 - past * 0.15;
    return [x, y, D.cz + (a.lat - 0.5) * 2 * D.hw * (0.55 + 0.3 * hump)];
  }
  const bulge = Math.sin(Math.PI * uc) ** 0.6;   // along a flank: hugs the side, widest in the middle, opens out behind the car
  return [x, D.H * (0.22 + 0.42 * a.lat) * (0.85 + 0.15 * bulge), D.cz + a.side * (D.hw * (0.82 + 0.18 * bulge) + 0.05 + past * 0.35)];
}
function airStep(t) {
  if (!EXTRA_LINES) { if (AIR.mesh) AIR.mesh.visible = false; return; }
  if (!AIR.mesh) airInit();
  const dt = Math.min(0.1, Math.max(0.001, t - AIR.last)); AIR.last = t;
  const sp = Math.hypot(player.vx, player.vz), k = Math.max(0, Math.min(1, (sp - 30) / 50)) * (state.mode === 'racing' || state.mode === 'finished' ? 1 : 0) * (player.mesh && (player.mesh.visible !== false || settings.cam === 'bumper') ? 1 : 0);
  if (k < 0.02) { AIR.mesh.visible = false; return; }
  AIR.mesh.visible = true;
  const D = airDims(), fx = Math.cos(player.h), fz = -Math.sin(player.h), sx = Math.sin(player.h), sz = Math.cos(player.h), P = AIR.pos, C = AIR.col, S = AIR.seg;
  const bright = 0.22 + 0.4 * k, rate = (sp / Math.max(2, D.nose - D.tail)) * 0.32;   // the air moves past the body faster the faster you go
  AIR.s.forEach((a, i) => {
    a.u += dt * a.v * rate;
    if (a.u - a.len > 1.7) airNew(a, false);
    for (let j = 0; j < S; j++) {
      const o = (i * S + j) * 6;
      for (let e = 0; e < 2; e++) {
        const f = (j + e) / S, u = a.u - f * a.len, q = airAt(a, u, D);
        // bright at the head, fading to nothing at the tail of the streak; fades in at the nose and out far behind the car
        const al = u < 0 ? 0 : bright * (1 - f) * Math.min(1, u * 8) * Math.max(0, Math.min(1, (1.7 - u) / 0.5));
        P[o + e * 3] = player.x + fx * q[0] + sx * q[2]; P[o + e * 3 + 1] = q[1]; P[o + e * 3 + 2] = player.z + fz * q[0] + sz * q[2];
        C[o + e * 3] = C[o + e * 3 + 1] = C[o + e * 3 + 2] = al;
      }
    }
  });
  AIR.mesh.geometry.attributes.position.needsUpdate = true; AIR.mesh.geometry.attributes.color.needsUpdate = true;
}
// WING-TIP VORTICES (preview 21, owner: a trail behind the car, made for daytime): at speed the air spirals off the two tips of the
// rear wing and leaves two thin white wisps behind the car (real racing cars show this in humid air). Each is a ribbon over the
// last ~1 s of the wing tip's path, facing the camera, twisting slowly, widening and fading with age. Normal blending (white
// mist over the grey road, visible in daylight; an additive glow would vanish in the sun). 2 x 48 points, moved from JS.
const VTX = { n: 48, mesh: null, pts: [[], []], last: 0 };
function vortexInit() {
  const n = VTX.n, nv = 2 * n * 2, pos = new Float32Array(nv * 3), al = new Float32Array(nv), uu = new Float32Array(nv), idx = [];
  for (let r = 0; r < 2; r++) for (let i = 0; i < n - 1; i++) { const a = (r * n + i) * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  for (let i = 0; i < nv; i++) uu[i] = i % 2 ? 1 : -1;
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('aA', new THREE.BufferAttribute(al, 1)); geo.setAttribute('aU', new THREE.BufferAttribute(uu, 1)); geo.setIndex(idx);
  VTX.mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: 'attribute float aA; attribute float aU; varying float vA; varying float vU; void main(){ vA=aA; vU=aU; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
    fragmentShader: 'varying float vA; varying float vU; void main(){ float e=abs(vU); float a=vA*(1.0-e*e); if(a<0.005) discard; vec3 c=mix(vec3(1.0),vec3(0.86,0.92,1.0),smoothstep(0.0,0.8,e)); gl_FragColor=vec4(c,a); }' }));   // (preview 22) air cut by the wing tip: soft white, a cool edge
  VTX.mesh.name = 'vortices'; VTX.mesh.frustumCulled = false; VTX.mesh.renderOrder = 6; VTX.mesh.visible = false; scene.add(VTX.mesh);
}
const _vt = new THREE.Vector3(), _vc = new THREE.Vector3(), _vs = new THREE.Vector3();
function vortexStep(t) {
  if (!VTX.mesh) vortexInit();
  const dt = Math.min(0.1, Math.max(0.001, t - VTX.last)); VTX.last = t;
  const sp = Math.hypot(player.vx, player.vz), on = (state.mode === 'racing' || state.mode === 'finished') && player.mesh && player.mesh.visible !== false;
  const k = on && !player.flip && !player.tip ? Math.min(1, sp / 83) : 0;   // (preview 22, owner) opacity straight in proportion to speed: half opacity at ~300 km/h, never more
  const D = airDims(); if (!D) { VTX.mesh.visible = false; return; }   // (no car model yet: still loading)
  const tp = tipsOf(D), ride = player.mesh.inner.position.y;
  const fx = Math.cos(player.h), fz = -Math.sin(player.h), sx = Math.sin(player.h), sz = Math.cos(player.h), MAXAGE = 0.12;   // (preview 22, owner: "very small lines from the spoiler") only ~0.12 s of path: a few metres
  let any = false;
  for (let r = 0; r < 2; r++) {
    const P = VTX.pts[r], side = r ? 1 : -1, wx = tp.x, wl = r ? tp.r : tp.l, wy = tp.y + ride;
    const x = player.x + fx * wx + sx * wl, z = player.z + fz * wx + sz * wl;
    for (const q of P) q.age += dt;
    while (P.length && P[P.length - 1].age > MAXAGE) P.pop();
    if (P[0] && Math.hypot(x - P[0].x, z - P[0].z) > 8) P.length = 0;   // a respawn / teleport: no ribbon across the map
    const head = P[0];
    if (k > 0.1 && (!head || Math.hypot(x - head.x, z - head.z) > 0.25)) { P.unshift({ x, y: wy, z, age: 0, k, sx: sx * side, sz: sz * side, ph: Math.random() * 6.28 }); if (P.length > VTX.n - 1) P.pop(); }
    if (P.length) any = true;
  }
  VTX.mesh.visible = any; if (!any) return;
  const pos = VTX.mesh.geometry.attributes.position.array, al = VTX.mesh.geometry.attributes.aA.array, cp = camera.position;
  for (let r = 0; r < 2; r++) {
    const P = VTX.pts[r], side = r ? 1 : -1, wx = tp.x, wl = r ? tp.r : tp.l;
    // the live tip (point 0) sits on the wing; then the stored points, oldest last
    const live = { x: player.x + fx * wx + sx * wl, y: tp.y + ride, z: player.z + fz * wx + sz * wl, age: 0, k, sx: sx * side, sz: sz * side, ph: 0 };
    const L = [live, ...P];
    for (let i = 0; i < VTX.n; i++) {
      const o = (r * VTX.n + i) * 2, q = L[Math.min(i, L.length - 1)], dead = i >= L.length;
      // a slow spiral round the wake line, growing with age; the wisp also drifts outward and sinks a little
      const a = q.age, ox = 0, oz = 0, oy = 0;   // (preview 22) a clean line exactly along the wing tip's path (no spiral / spread)
      const px = q.x + ox, py = q.y + oy, pz = q.z + oz;
      const j = Math.min(i, L.length - 1), nq = j + 1 < L.length ? L[j + 1] : L[Math.max(0, j - 1)];   // the next point along the trail (or the one before, at its end)
      _vt.set(nq.x - q.x, 0, nq.z - q.z); if (_vt.lengthSq() < 1e-6) _vt.set(fx, 0, fz);
      _vc.set(cp.x - px, cp.y - py, cp.z - pz); _vs.crossVectors(_vt, _vc).normalize().multiplyScalar(0.04 * (1 - 0.6 * a / MAXAGE));   // faces the camera; thin, tapering toward the end
      pos[o * 3] = px - _vs.x; pos[o * 3 + 1] = py - _vs.y; pos[o * 3 + 2] = pz - _vs.z; pos[o * 3 + 3] = px + _vs.x; pos[o * 3 + 4] = py + _vs.y; pos[o * 3 + 5] = pz + _vs.z;
      const f = dead ? 0 : Math.min(1, q.k) * Math.min(1, (i + 1) / 2) * Math.pow(1 - Math.min(1, a / MAXAGE), 1.3) * 0.5;   // at the wing: 0.5 x speed/300 km/h (max half opacity), fading out behind
      al[o] = al[o + 1] = f;
    }
  }
  VTX.mesh.geometry.attributes.position.needsUpdate = true; VTX.mesh.geometry.attributes.aA.needsUpdate = true;
}
// SUN RAYS + LENS FLARE: when the sun is in front of the camera (clear weather, daytime) soft light shafts fan out from it, a warm glow washes
// over the view and a few faint flare ghosts line up toward the middle of the screen. A cheap 2D canvas (blended with "screen"), so it works in
// the Low level, where the heavy post-processing chain of the higher levels (god rays) does not exist.
const SUNFX = { c: null, x: null, W: 0, H: 0, on: false }, _sfv = new THREE.Vector3(), _sff = new THREE.Vector3();
function sunFxStep(t) {
  if (!SUNFX.c && !settings.sunfx) return;   // (preview 115 fix) no full-screen blend canvas while the effect is off
  if (!SUNFX.c) {
    SUNFX.c = document.createElement('canvas'); SUNFX.c.id = 'sunfx';
    SUNFX.c.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:1;mix-blend-mode:screen';
    canvas.after(SUNFX.c); SUNFX.x = SUNFX.c.getContext('2d');
    const fit = () => { SUNFX.W = SUNFX.c.width = Math.max(2, Math.round(innerWidth * 0.5)); SUNFX.H = SUNFX.c.height = Math.max(2, Math.round(innerHeight * 0.5)); };
    fit(); addEventListener('resize', fit);
  }
  const dim = !settings.sunfx || state.mode === 'loading' || track.weather === 'rain' || (track.theme && track.theme.night);   // OFF by default (it brightened the whole picture); settings.sunfx = true turns it on
  _sfv.copy(track.sunOffset).normalize(); camera.getWorldDirection(_sff);
  const facing = _sfv.dot(_sff), str = dim ? 0 : Math.max(0, Math.min(1, (facing - 0.3) / 0.5));
  if (str < 0.02) { if (SUNFX.on) { SUNFX.x.clearRect(0, 0, SUNFX.W, SUNFX.H); SUNFX.on = false; } return; }
  _sfv.multiplyScalar(1000).add(camera.position).project(camera);
  const x = SUNFX.x, W = SUNFX.W, H = SUNFX.H, sx = (_sfv.x * 0.5 + 0.5) * W, sy = (0.5 - _sfv.y * 0.5) * H;
  const edge = Math.max(0, Math.min(1, 1.7 - Math.max(Math.abs(_sfv.x), Math.abs(_sfv.y)))), a = str * edge;   // fades as the sun leaves the screen
  if (a < 0.02) { if (SUNFX.on) { x.clearRect(0, 0, W, H); SUNFX.on = false; } return; }
  SUNFX.on = true; x.clearRect(0, 0, W, H);
  const R = Math.hypot(W, H);
  let g = x.createRadialGradient(sx, sy, 0, sx, sy, R * 0.55);   // warm glow
  g.addColorStop(0, `rgba(255,238,190,${(0.5 * a).toFixed(3)})`); g.addColorStop(0.25, `rgba(255,214,150,${(0.16 * a).toFixed(3)})`); g.addColorStop(1, 'rgba(255,200,120,0)');
  x.fillStyle = g; x.fillRect(0, 0, W, H);
  for (let i = 0; i < 11; i++) {   // light shafts, drifting slowly
    const ang = i * 0.5712 + 0.4 + Math.sin(t * 0.11 + i * 1.7) * 0.07 + t * 0.012, w = 0.035 + 0.03 * ((i * 7) % 5) / 4, len = R * (0.55 + 0.4 * ((i * 3) % 4) / 3);
    const ex = sx + Math.cos(ang) * len, ey = sy + Math.sin(ang) * len, nx = -Math.sin(ang) * len * w, ny = Math.cos(ang) * len * w;
    g = x.createLinearGradient(sx, sy, ex, ey); g.addColorStop(0, `rgba(255,236,190,${(0.20 * a).toFixed(3)})`); g.addColorStop(1, 'rgba(255,236,190,0)');
    x.fillStyle = g; x.beginPath(); x.moveTo(sx, sy); x.lineTo(ex + nx, ey + ny); x.lineTo(ex - nx, ey - ny); x.closePath(); x.fill();
  }
  const cx = W / 2, cy = H / 2;   // flare ghosts along the line through the screen centre
  [[0.45, 0.05, '255,200,120'], [0.8, 0.09, '140,200,255'], [1.25, 0.04, '255,240,200'], [1.7, 0.12, '170,255,200']].forEach(([f, r, col], i) => {
    const px = sx + (cx - sx) * f, py = sy + (cy - sy) * f, rr = R * r;
    g = x.createRadialGradient(px, py, 0, px, py, rr); g.addColorStop(0, `rgba(${col},${(0.22 * a).toFixed(3)})`); g.addColorStop(0.6, `rgba(${col},${(0.07 * a).toFixed(3)})`); g.addColorStop(1, `rgba(${col},0)`);
    x.fillStyle = g; x.beginPath(); x.arc(px, py, rr, 0, 6.2832); x.fill();
  });
}
// SPEED LINES: thin tapered streaks that fly outward from the middle of the screen when the car is fast. A plain 2D canvas over the 3D one,
// so it costs almost nothing and works in every graphics level (Low has no post-processing for the shader version).
const SL = { c: null, x: null, W: 0, H: 0, lines: [], last: 0, on: false };
function speedLinesInit() {
  SL.c = document.createElement('canvas'); SL.c.id = 'speedlines';
  SL.c.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:1';
  canvas.after(SL.c); SL.x = SL.c.getContext('2d');
  { SL.spr = document.createElement('canvas'); SL.spr.width = 128; SL.spr.height = 8; const o = SL.spr.getContext('2d'), g = o.createLinearGradient(0, 0, 128, 0);   // the streak: clear at the inner end, bright at the outer end, rounded
    g.addColorStop(0, 'rgba(235,245,255,0)'); g.addColorStop(1, 'rgba(235,245,255,1)'); o.fillStyle = g; o.beginPath(); o.moveTo(0, 0); o.lineTo(124, 0); o.arc(124, 4, 4, -Math.PI / 2, Math.PI / 2); o.lineTo(0, 8); o.closePath(); o.fill(); }   // a bar as thick as the old stroked line, same fade, rounded outer end
  for (let i = 0; i < 46; i++) SL.lines.push({ a: Math.random() * 6.2832, r: 0.4 + Math.random() * 0.6, v: 0.7 + Math.random() * 0.6, l: 0.5 + Math.random() * 0.8, w: 0.6 + Math.random() * 1.1 });
  const fit = () => { SL.W = SL.c.width = Math.max(2, Math.round(innerWidth * 0.75)); SL.H = SL.c.height = Math.max(2, Math.round(innerHeight * 0.75)); };
  fit(); addEventListener('resize', fit);
}
// (preview 22, owner: "too many lines: only the 2 wing lines") the screen speed streaks and the air lines over the body are switched off;
// set this to true to bring both back
const EXTRA_LINES = false;
function speedLinesStep(t) {
  if (!EXTRA_LINES) { if (SL.on) { SL.x.clearRect(0, 0, SL.W, SL.H); SL.on = false; } return; }
  if (!SL.c) speedLinesInit();
  const dt = Math.min(0.1, Math.max(0.001, t - SL.last)); SL.last = t;
  const sp = Math.hypot(player.vx, player.vz), k = Math.max(0, Math.min(1, (sp - 34) / 52)) * (state.mode === 'racing' || state.mode === 'finished' ? 1 : 0);
  const kk = k * (player.nitroOn ? 1.35 : 1);
  if (kk < 0.02) { if (SL.on) { SL.x.clearRect(0, 0, SL.W, SL.H); SL.on = false; } return; }
  SL.on = true; const x = SL.x, W = SL.W, H = SL.H, cx = W / 2, cy = H * 0.47, R = Math.hypot(W, H) / 2;
  x.clearRect(0, 0, W, H); x.lineCap = 'round';
  for (const s of SL.lines) {
    s.r += dt * s.v * (0.55 + 1.7 * kk);
    if (s.r > 1.12) { s.r = 0.38 + Math.random() * 0.2; s.a = Math.random() * 6.2832; s.l = 0.5 + Math.random() * 0.8; }
    const len = (0.03 + 0.16 * kk) * s.l, r1 = s.r * R, r0 = Math.max(0.3 * R, (s.r - len) * R), ca = Math.cos(s.a), sa = Math.sin(s.a);
    const al = Math.min(1, (s.r - 0.38) * 4) * (1.12 - s.r > 0.1 ? 1 : (1.12 - s.r) * 10) * Math.min(0.42, 0.1 + 0.3 * kk);
    if (al < 0.004 || r1 - r0 < 0.5) continue;
    const lw = s.w * (0.8 + kk);   // (preview 13) one pre-drawn tapered streak, turned and stretched: no new gradient object per line per frame
    x.globalAlpha = al; x.setTransform(ca, sa, -sa, ca, cx + ca * r0, cy + sa * r0); x.drawImage(SL.spr, 0, -lw / 2, r1 - r0 + lw / 2, lw);
  }
  x.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = 1;
}
function updatePostFrame(t) {
  if (motes.visible) {
    const a = moteGeo.attributes.position.array;
    for (let i = 0; i < MOTE_N; i++) {
      const k = i * 3, ph = i * 1.7;
      a[k] = camera.position.x + ((motePos[k] + Math.sin(t * 0.3 + ph) * 2 + 30) % 60 + 60) % 60 - 30;
      a[k + 1] = 0.4 + ((motePos[k + 1] + t * 0.25 * (0.4 + (i % 5) * 0.15)) % 16);
      a[k + 2] = camera.position.z + ((motePos[k + 2] + Math.cos(t * 0.27 + ph) * 2 + 30) % 60 + 60) % 60 - 30;
    }
    moteGeo.attributes.position.needsUpdate = true;
  }
  speedLinesStep(t); sunFxStep(t); airStep(t); vortexStep(t);
  if (!post) return;
  post.grade.uniforms.uTime.value = t % 100;
  if (post.ao) post.ao.enabled = !shed.ao;
  const speed = Math.hypot(player.vx, player.vz), fast = Math.max(0, Math.min(1, (speed - 28) / 55));
  post.grade.uniforms.uSpeed.value = fast * (player.nitroOn ? 1.3 : 1);
  if (post.blur) { post.blur.uniforms.uAmt.value = fast * (player.nitroOn ? 0.10 : 0.06); post.blur.enabled = !shed.fx && post.blur.uniforms.uAmt.value > 0.002; }   // (a pass that has nothing to do is skipped)
  if (post.rays) {
    _sunV.copy(track.sunOffset).normalize(); camera.getWorldDirection(_fwd);
    const facing = _sunV.dot(_fwd);
    _sunV.multiplyScalar(1000).add(camera.position).project(camera);
    post.rays.uniforms.uSun.value.set(_sunV.x * 0.5 + 0.5, _sunV.y * 0.5 + 0.5);
    post.rays.uniforms.uStrength.value = Math.max(0, facing) * (state.mode === 'loading' || track.weather === 'rain' ? 0 : 1); post.rays.enabled = !shed.fx && post.rays.uniforms.uStrength.value > 0.01;
  }
}
// a far-away rival is a tiny shape: it does not need to be drawn into the shadow map as well (each car body is ~28k triangles, drawn twice otherwise)
const _shadowCars = [];
// one timer query every 20th racing frame; the answer comes a few frames later and is read without waiting
const LT = { ext: undefined, q: null, busy: false, ms: [], slow: 0, n: 0 };
function levelTimer(draw) {
  const gl = renderer.getContext(); if (LT.ext === undefined) LT.ext = detailQ < 0 && gl.getExtension('EXT_disjoint_timer_query_webgl2') || null;
  const x = LT.ext; if (!x || state.mode !== 'racing') return draw();
  if (LT.busy) { if (gl.getQueryParameter(LT.q, gl.QUERY_RESULT_AVAILABLE)) { LT.busy = false; if (!gl.getParameter(x.GPU_DISJOINT_EXT)) { LT.ms.push(gl.getQueryParameter(LT.q, gl.QUERY_RESULT) / 1e6); if (LT.ms.length > 40) LT.ms.shift(); } } return draw(); }
  if (frameId % 20) return draw();
  LT.q ||= gl.createQuery(); gl.beginQuery(x.TIME_ELAPSED_EXT, LT.q); try { draw(); } finally { gl.endQuery(x.TIME_ELAPSED_EXT); LT.busy = true; }
}
// what the next level costs, measured on built-in graphics: high = about 1.35 x medium. Phones keep a larger reserve (they slow down when they get warm).
function levelNext(at, top, gpu, slow, phone) {
  const room = phone ? 10 : 14;
  if (slow > 0.25 || gpu > 15.5) return at ? { at: at - 1, top: at - 1 } : { at, top };   // did not keep up: down, and do not try that level again
  return at < top && gpu > 0 && gpu * 1.35 < room && slow < 0.08 ? { at: at + 1, top } : { at, top };
}
// one thing less for the graphics chip; gives back how to undo it, or null when nothing is left
function gpuDown() {
  if (GFX_LEVEL() === 'ultra' && mobile) return null;   // (phones run Ultra well)
  if (post && post.ao && !shed.ao) { shed.ao = true; return () => { shed.ao = false; }; }
  if (post && (post.rays || post.blur) && !shed.fx) { shed.fx = true; return () => { shed.fx = false; }; }
  if (!shed.shadow) { shed.shadow = true; shadowSize(sun.shadow.mapSize.x / 2); return () => { if (shed.shadow) { shed.shadow = false; shadowSize(sun.shadow.mapSize.x * 2); } }; }
  const floor = SM.S.tier >= 3 ? PR_FLOOR() * 0.8 : PR_FLOOR(); if (pr > floor + 0.01) { const was = pr; pr = Math.max(floor, pr - 0.25); resize(); return () => { pr = Math.min(basePR, was); resize(); }; }
  return null;
}
// (SM11) the garage and the app's home screen: one car that turns slowly, looked at from close by. Full sharpness there; the race gets its own back
let racePR = null;
function showSharp(on) { if (on ? pr >= basePR - 0.01 || racePR != null : racePR == null) return; if (on) { racePR = pr; pr = basePR; } else { pr = racePR; racePR = null; } resize(); }
function levelPick() {
  racePR = null;
  if (LT.n >= 6 || LT.ms.length >= 12) { const m = [...LT.ms].sort((a, b) => a - b), gpu = LT.ms.length >= 12 ? m[Math.floor(m.length * 0.7)] : 0;
    if (level === LV.at) { const r = levelNext(LV.at, LV.top, gpu, LT.n ? LT.slow / LT.n : 0, mobile); if (r.at !== LV.at || r.top !== LV.top) { Object.assign(LV, r); store.set('level', { at: LV.at, top: LV.top }); } } }
  LT.ms.length = 0; LT.slow = LT.n = 0;
  shed.ao = shed.fx = false; if (pr !== basePR) { pr = basePR; resize(); }   // every race starts clean (the first half second decides again)
  const w = wantLevel(); if (w === level) { if (shed.shadow) { shed.shadow = false; shadowSize(sun.shadow.mapSize.x * 2); } return; }
  level = w; shed.shadow = false; pr = basePR = levelPR();
  setDetail(level < 2); sun.shadow.mapSize.setScalar(level === 2 ? 2048 : 1024); sun.shadow.map?.dispose(); sun.shadow.map = null; trackStale = true; resize();
}
// Shadows are drawn EVERY frame. (Drawing them every second frame to save time made the shadow of every fast car jump back and forth: at 215 km/h a car moves 1 m per frame.)
function shadowSize(n) { sun.shadow.mapSize.setScalar(n); sun.shadow.map?.dispose(); sun.shadow.map = null; }
function shadowLOD() {
  _shadowCars.length = 0;
  for (const a of ais) if (a.mesh && a.mesh.visible) _shadowCars.push(a.mesh);
  for (const r of remotes.values()) if (r.mesh && r.mesh.visible) _shadowCars.push(r.mesh);
  for (const m of [player.mesh, ..._shadowCars]) if (m && m.contact) m.contact.visible = Math.abs(m.inner.rotation.x) < 0.3 && m.inner.position.y < 0.35;   // no shadow patch under a car in the air
  for (const m of _shadowCars) {
    const dist = Math.hypot(m.position.x - camera.position.x, m.position.z - camera.position.z);
    const near = SM.S.tier >= 3 ? 0 : SM.S.tier === 2 ? 0.4 : 1; if (dist > LOD_FAR * near) bodyLod(m, true); else if (dist < LOD_NEAR * near) bodyLod(m, false);   // (preview 15) light body far away, with a gap so it does not flip back and forth
    const far = dist > 80 || SM.S.tier >= 3;   // (the soft patch under the car stays)
    if (m.userData.shFar === far) continue;
    m.userData.shFar = far; m.traverse(o => { if (o.isMesh) { if (o.userData.sc === undefined) o.userData.sc = o.castShadow; o.castShadow = far ? false : o.userData.sc; } });
  }
}
// Shaders are compiled in the background, several at once, while a loading screen is up. Before, the first picture compiled them one by one and froze the page for
// 6 to 8 seconds, and a car or effect seen for the first time in a race cost another hitch.
let drawHold = 0;
async function warmUp(draw = true) {   // draw = false: only prepare. While the start still downloads, trees and cars arrive during the wait: drawing them then would prepare their shaders one by one with the page frozen
  drawHold++;
  try {
    const level = GFX_LEVEL(); if (level !== postLevel) { try { buildPost(level); } catch { /* renderFrame() falls back to the plain render */ } }
    renderer.setRenderTarget(post ? post.composer.readBuffer : null);   // (the same material needs another shader for the screen than for the effects buffer)
    for (const n of [1, 2, 3]) if (!WIN.crowns[n]) makeCrown(n);   // the winner's crowns too
    const cars = [player.mesh, ...ais.map(a => a.mesh), ...[...remotes.values()].map(o => o.mesh)].filter(Boolean), jobs = [renderer.compileAsync(scene, camera)];
    for (const m of cars) bodyLod(m, true);   // the light body of a far car has a shader of its own
    jobs.push(renderer.compileAsync(scene, camera)); renderer.setRenderTarget(null);
    await Promise.race([Promise.all(jobs), new Promise(ok => setTimeout(ok, 15000))]); if (!draw) return;
    // then draw everything once, also what is behind the camera: pictures and shapes go to the graphics card now, not when a car first comes into view
    const idle = []; scene.traverse(o => { if (o.userData.picked && !o.visible) { o.visible = true; idle.push(o); } });   // kinds of trees and people that are not in view from here: ready too
    const off = [], crowns = WIN.on ? [] : Object.values(WIN.crowns).flatMap(c => [c.g, c.glow]); for (const c of crowns) c.visible = true;
    scene.traverse(o => { if ((o.isMesh || o.isPoints) && o.frustumCulled) { o.frustumCulled = false; off.push(o); } });
    try { for (const far of [true, false]) { for (const m of cars) bodyLod(m, far); if (post) post.composer.render(); else renderer.render(scene, camera); } } finally { for (const o of off) o.frustumCulled = true; for (const c of crowns) c.visible = false; for (const o of idle) o.visible = o.count > 0; }
  } catch (e) { console.warn('could not prepare the shaders:', e.message); } finally { drawHold--; }
}
// (SM8) A NEW DEVICE: how long does the graphics chip take for one picture of the race? Asked once, behind the loading bar, so that the first race does not stutter until the game has found out by itself.
// readPixels waits until the picture is really finished (far too slow for a race, right for this). Returns how many things less this chip needs; what was taken off is put back, resetRace() does it for good.
function shotTime() { const gl = renderer.getContext(), one = new Uint8Array(4), t = performance.now(); if (post) post.composer.render(); else renderer.render(scene, camera); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, one); return performance.now() - t; }
const S8 = { ms: [] };   // what the last timing saw, for tests
function chipNeeds(time = shotTime, clock = () => performance.now()) {
  const undo = [], t0 = clock(), look = n => { let a = []; for (let k = 0; k < n; k++) a.push(time()); return a.sort((x, y) => x - y)[n >> 1]; };
  look(4); const seen = S8.ms = [];   // (the chip wakes up first: the first pictures are always slow)
  // 11.5 ms, not 16: in a race smoke, rivals and the processor's own work come on top. Far too slow = two things at once, or the time was over before the end was found (vivo, 2026-12-27: stopped at 3, needed 5)
  for (let ms; (ms = look(3)) > 11.5 && clock() - t0 < 1100;) { seen.push(Math.round(ms)); let u = null; for (let k = ms > 19 ? 2 : 1; k > 0 && (u = gpuDown()); k--) undo.push(u); if (!u) break; time(); }
  const n = undo.length; while (undo.length) undo.pop()(); return n;
}
function firstLook() {
  if (!SM.S.on || !lite || store.get('smooth', null)) return;
  const at = camera.position.clone(), q = camera.quaternion.clone(), fx = Math.cos(player.h), fz = -Math.sin(player.h);
  camera.position.set(player.x - fx * 7, 2.6, player.z - fz * 7); camera.lookAt(player.x + fx * 20, 1, player.z + fz * 20); camera.updateMatrixWorld();
  try { store.set('smooth', { tier: 1, gpu: chipNeeds(), at: Date.now() }); } catch { /* it finds out while racing */ } finally { camera.position.copy(at); camera.quaternion.copy(q); }
}
let primeT = null;
const primeSoon = () => { clearTimeout(primeT); primeT = setTimeout(() => { if (!mp.inRace && state.mode === 'lobby') warmUp(); }, 250); };   // a friend's car came into the room
// (205) GLOSS: a material listens to its own reflection strength only when it holds the reflection picture itself (three.js), so the lacquer set in makeCar never showed.
// The cars get the picture of the sky here, stronger than the rest of the scene: about 0.15 is right for grass by day, but not for paint, glass and rims.
const glossOf = () => { const e = scene.environmentIntensity; return e < 0.3 ? 0.5 : e * 1.1; };
function carGloss() {
  const env = scene.environment, k = glossOf(); if (!env) return;
  for (const car of [player.mesh, ...ais.map(a => a.mesh), ...[...remotes.values()].map(o => o.mesh)]) {
    if (!car || (car.glossEnv === env && car.glossK === k && car.glossLod === car.lodMat)) continue;
    car.glossEnv = env; car.glossK = k; car.glossLod = car.lodMat;
    const set = m => { if (m && m.isMeshStandardMaterial) { m.envMap = env; m.envMapIntensity = k * (m.isMeshPhysicalMaterial ? 1.2 : 1); } };
    car.traverse(o => { if (o.material) [].concat(o.material).forEach(set); if (o.userData.hiMat) set(o.userData.hiMat); }); set(car.lodMat);
  }
}
function renderFrame() {
  if (drawHold) return;
  carGloss(); SM.look(camera, 0.016); forestView(camera);
  const level = GFX_LEVEL();
  shadowLOD();
  if (level !== postLevel) { try { buildPost(level); } catch (e) { console.warn('could not build the effects, using the plain render:', e); gfxFailed = true; post = null; postLevel = 'low'; renderer.toneMapping = TONE; } }
  if (!post) { updatePostFrame(performance.now() * 0.001); levelTimer(() => renderer.render(scene, camera)); return; }
  updatePostFrame(performance.now() * 0.001);
  try { post.composer.render(); } catch (e) { console.warn('post-processing failed, using the plain render:', e); gfxFailed = true; buildPost('low'); renderer.render(scene, camera); }
}
// a lost GPU context (phone tab in the background, GPU reset): stop drawing, then rebuild the effects when it is back
renderer.debug.onShaderError = () => { if (postLevel !== 'low') gfxFailed = true; };   // an effect shader failed on this GPU: fall back to the plain render
canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); });   // (the effects are rebuilt when the context is back)
canvas.addEventListener('webglcontextrestored', () => { postLevel = '?'; });

// ---------- effects: particles + skid marks ----------
// particle textures: Kenney Particle Pack (CC0), four sprites per 512 px atlas. The picture's brightness is the density (it is black around the puff).
const fxLoader = new THREE.TextureLoader(), fxTex = {};
const fxAtlas = name => fxTex[name] || (fxTex[name] = (() => { const t = fxLoader.load('../preview202/assets/fx/' + name + '.png'); t.flipY = false; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; return t; })());
function makePool(n, color, additive, atlas, fixedTile = -1) {
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(n * 3).fill(-999), size = new Float32Array(n), alpha = new Float32Array(n);
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
  geo.setAttribute('aAlpha', new THREE.BufferAttribute(alpha, 1));
  const seed = new Float32Array(n).map(() => Math.random()); geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));   // a fixed random number per particle (the puff's rotation / noise: must not change as it moves)
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    uniforms: { uColor: { value: new THREE.Color(color) }, uScale: { value: 400 }, uMap: { value: atlas ? fxAtlas(atlas) : null }, uTile: { value: fixedTile } },
    vertexShader: 'attribute float aSize; attribute float aAlpha; attribute float aSeed; varying float vA; varying float vS; uniform float uScale; void main(){ vA=aAlpha; vS=aSeed; vec4 mv=modelViewMatrix*vec4(position,1.0); gl_PointSize=min(aSize*uScale/max(0.5,-mv.z), 256.0); gl_Position=projectionMatrix*mv; }',
    fragmentShader: atlas ? 'uniform vec3 uColor; uniform sampler2D uMap; uniform float uTile; varying float vA; varying float vS; void main(){ vec2 q=gl_PointCoord-0.5; if(dot(q,q)>0.25) discard; float ang=vS*6.28318, c=cos(ang), s=sin(ang); q=mat2(c,-s,s,c)*q*0.98; vec2 uv=q+0.5; float tile=uTile>=0.0?uTile:floor(fract(vS*7.31)*4.0); vec2 o=vec2(mod(tile,2.0),floor(tile/2.0)); vec3 t=texture2D(uMap,(clamp(uv,0.0,1.0)+o)*0.5).rgb; float d=max(t.r,max(t.g,t.b)); float a=min(1.0,d*vA*1.6); if(a<0.012) discard; gl_FragColor=vec4(uColor*(0.72+0.5*d),a); }'
      : additive ? 'uniform vec3 uColor; varying float vA; varying float vS; void main(){ float d=length(gl_PointCoord-0.5)*2.0; float a=smoothstep(1.0,0.0,d)*vA; if(a<0.01) discard; gl_FragColor=vec4(uColor,a); }'
      : 'uniform vec3 uColor; varying float vA; varying float vS; float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); } float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); } void main(){ vec2 q=gl_PointCoord-0.5; float c=cos(vS*6.28), s=sin(vS*6.28); q=mat2(c,-s,s,c)*q; float d=length(q)*2.0; float t=n(q*5.0+vS*20.0)*0.6+n(q*11.0+vS*7.0)*0.4; float a=smoothstep(1.0,0.15,d+ (t-0.5)*0.9)*vA*1.15; if(a<0.01) discard; vec3 col=uColor*(0.78+0.3*t); gl_FragColor=vec4(col,a); }'
  });
  const obj = new THREE.Points(geo, mat); obj.frustumCulled = false; scene.add(obj);
  return { n, pos, size, alpha, seed, geo, mat, vel: new Float32Array(n * 3), life: new Float32Array(n), max: new Float32Array(n), grow: new Float32Array(n), base: new Float32Array(n), by: new Uint8Array(n), head: 0, grav: 0, obj, live: 0 };
}
const spray = makePool(700, 0xc3ccd6, false, 'smoke'); spray.fade = 0.2;   // (205) rain: water off the tyres, a thin veil and not white balls
function wheelSpray(x, z, fx, fz, sp, back) {   // from both rear wheels, at speed
  const n = Math.min(2, sp / 32), v = sp * 0.35;
  for (const wx of [-1, 1]) for (let k = 0; k < n; k++) { const b = back + Math.random() * sp * 0.017, w = wx * 0.95 + (Math.random() - 0.5) * 0.5; emit(spray, x - fx * b - fz * w, 0.25, z - fz * b + fx * w, fx * v + (Math.random() - 0.5) * 3, 1 + Math.random() * 2, fz * v + (Math.random() - 0.5) * 3, 0.5 + Math.random() * 0.35, 0.8, 3.4); }
}
// (205) the desert: every car pulls a trail of sand behind it. The clouds of dust take the colour of the ground
const trail = makePool(900, 0xc98458, false, 'smoke'); trail.fade = 0.20; trail.mat.uniforms.uColor.value.setRGB(0.90, 0.64, 0.47);   // (this shader writes its colour to the screen as it is)
function sandTrail(o, x, z, fx, fz, sp, back, dt) {
  if (!track.theme.dust || track.weather === 'rain' || sp < 16) return;
  o.sandAcc = (o.sandAcc || 0) + dt * 130 * Math.min(1, sp / 60); const n = Math.min(6, Math.floor(o.sandAcc)); o.sandAcc -= n;
  for (let k = 0; k < n; k++) { const b = back + Math.random() * sp * 0.03, w = (Math.random() < 0.5 ? -1 : 1) * (0.8 + Math.random() * 0.4); emit(trail, x - fx * b - fz * w, 0.25, z - fz * b + fx * w, fx * sp * 0.10 + 1.6 + (Math.random() - 0.5) * 2, 0.5 + Math.random() * 1.1, fz * sp * 0.10 + 1 + (Math.random() - 0.5) * 2, 1.0 + Math.random() * 0.7, 1.7, 5.2); }
}
const weedHit = (x, y, z) => { twigs(); buzz(20); for (let k = 0; k < 26; k++) emit(k % 2 ? rubber : trail, x + (Math.random() - 0.5) * 1.4, y + Math.random() * 0.8, z + (Math.random() - 0.5) * 1.4, player.vx * (0.3 + Math.random() * 0.5) + (Math.random() - 0.5) * 9, 1.5 + Math.random() * 5, player.vz * (0.3 + Math.random() * 0.5) + (Math.random() - 0.5) * 9, 0.9 + Math.random() * 0.5, k % 2 ? 0.11 : 0.8, k % 2 ? 0 : 2.4); };
const smoke = makePool(900, 0xe8e8e8, false, 'smoke'), dust = makePool(700, 0xb89c6c, false, 'smoke'), flame = makePool(400, 0xffa030, true, 'fire'), flameCore = makePool(300, 0xcfe6ff, true, 'fire', 3), spark = makePool(500, 0xffc35a, true, 'fire', 3);
spark.grav = -17;   // sparks fly out and fall in an arc
// (preview 20, owner's idea) tyre rubber: tiny dark crumbs thrown off the rear tyres in a slide; they fall, bounce on the road and roll to a stop
const rubber = makePool(320, 0x1a1a1a, false, null); rubber.grav = -14; rubber.bounce = true;
let smokeOf = 0;   // whose tyres make the smoke right now: 1 = you, 2 and up = the rivals, 32 and up = friends
function emit(P, x, y, z, vx, vy, vz, life, size, grow) {
  const i = P.head; P.head = (P.head + 1) % P.n;
  P.pos[i*3] = x; P.pos[i*3+1] = y; P.pos[i*3+2] = z; P.vel[i*3] = vx; P.vel[i*3+1] = vy; P.vel[i*3+2] = vz;
  P.life[i] = P.max[i] = life; P.base[i] = size; P.grow[i] = grow; P.seed[i] = Math.random(); P.by[i] = smokeOf; P.seedDirty = true; P.live = 2;
}
// SMOKE GOES AROUND CARS (SM6). A puff only knew its own way, so the car behind drove right through it and it came out of the bodywork. Now a car parts the smoke like the air does:
// from 4 m before the nose a puff in the middle rises over the bonnet and the roof, one at the side is pushed past the doors. Never the smoke of the car's own tyres.
const inSmoke = Array.from({ length: 24 }, () => ({ x: 0, z: 0, fx: 1, fz: 0, id: 0 })); let inSmokeN = 0;
function carsInSmoke() {
  inSmokeN = 0; if (!smoke.live && !dust.live) return;
  const add = (x, z, h, id) => { if (inSmokeN >= inSmoke.length || Math.hypot(x - player.x, z - player.z) > 90) return; const c = inSmoke[inSmokeN++]; c.x = x; c.z = z; c.fx = Math.cos(h); c.fz = -Math.sin(h); c.id = id; };
  if (!player.fly && !player.flip && !player.out) add(player.x, player.z, player.h, 1);
  if (mp.on || mp.inRace) { let k = 0; for (const o of remotes.values()) { if (o.mesh.visible) add(o.mesh.position.x, o.mesh.position.z, o.mesh.rotation.y, 32 + k); k++; } }
  else ais.forEach((a, k) => { if (!a.out && !a.fly && a.mesh && a.mesh.visible) add(a.x, a.z, a.h, 2 + k); });
}
const ease = t => { t = clamp01(t); return t * t * (3 - 2 * t); };
function smokeOver(P) {
  if (P.live && inSmokeN) for (let i = 0; i < P.n; i++) {
    if (P.life[i] <= 0 || P.pos[i*3+1] > 2.6) continue;
    for (let q = 0; q < inSmokeN; q++) {
      const c = inSmoke[q]; if (c.id === P.by[i]) continue;
      const dx = P.pos[i*3] - c.x, dz = P.pos[i*3+2] - c.z; if (dx * dx + dz * dz > 42) continue;
      const f = dx * c.fx + dz * c.fz, s = dz * c.fx - dx * c.fz, w = Math.abs(s), r = Math.min(1.3, P.size[i] * 0.22); if (f < -2.6 || f > 6.3 || w > 1.05 + r * 0.8) continue;
      const near = ease((6.3 - f) / 3.8);
      if (w > 0.6) { const to = (s < 0 ? -1 : 1) * (w + (1.05 + r * 0.8 - w) * near) - s; P.pos[i*3] -= c.fz * to; P.pos[i*3+2] += c.fx * to; }
      else { const top = near * (0.8 + 0.5 * ease(2 - f) + r * 0.7); if (P.pos[i*3+1] < top) { P.pos[i*3+1] = top; if (P.vel[i*3+1] < 0.4) P.vel[i*3+1] = 0.4; } }
    }
  }
}
// NITRO FLAME: lights up red, burns blue with a violet-red edge once the oxygen-rich mix is going, and turns red again as it dies.
const nosBlue = makePool(400, 0x3f6bff, true, 'fire'), nosRed = makePool(400, 0xff2f2a, true, 'fire');
// o = the car's own record. Returns how blue the flame is now (0 = red, 1 = blue), or -1 when there is no flame
const NOS_IN = 0.4, NOS_OUT = 0.45;
function nosPhase(o, on, dt) {
  if (on) { o.nosT = (o.nosT || 0) + dt; o.nosOut = NOS_OUT * Math.min(1, o.nosT / 0.3); return clamp01((o.nosT - 0.15) / NOS_IN); }
  o.nosT = 0; if (!(o.nosOut > 0)) return -1;
  o.nosOut -= dt; return 0;
}
function nitroFlame(x, z, fx, fz, sx, sz, blue, power = 1) {
  const side = Math.random() < 0.5 ? -0.45 : 0.45, back = 2.35 + Math.random() * 0.5, sp = (12 + Math.random() * 8) * power;
  const px = x - fx * back + sx * side, pz = z - fz * back + sz * side, j = () => (Math.random() - 0.5) * 1.4;
  emit(Math.random() < blue * 0.8 ? nosBlue : nosRed, px, 0.32 + Math.random() * 0.06, pz, -fx * sp + j(), Math.random() * 0.8, -fz * sp + j(), 0.24, 0.95 * power, -0.35);
  if (blue > 0.3) emit(flameCore, px, 0.33, pz, -fx * (sp + 6), Math.random() * 0.4, -fz * (sp + 6), 0.13, 0.45, -0.35);
}
// (preview 13) a pool with no live particle is skipped: no loop, no upload of its buffers to the GPU, and not drawn at all. P.live counts down
// 2 -> 1 -> 0 so the frame after the last particle dies still uploads the cleared buffers once.
function updPool(P, dt) {
  if (!P.live) { P.obj.visible = false; return; }
  let alive = 0; P.obj.visible = true;
  for (let i = 0; i < P.n; i++) {
    if (P.life[i] <= 0) { P.alpha[i] = 0; continue; }
    P.life[i] -= dt; const t = Math.max(0, P.life[i] / P.max[i]);
    if (P.grav) P.vel[i*3+1] += P.grav * dt;
    P.pos[i*3] += P.vel[i*3] * dt; P.pos[i*3+1] += P.vel[i*3+1] * dt; P.pos[i*3+2] += P.vel[i*3+2] * dt;
    if (P.bounce && P.pos[i*3+1] < 0.06) { P.pos[i*3+1] = 0.06; if (P.vel[i*3+1] < 0) P.vel[i*3+1] *= -0.35; P.vel[i*3] *= 0.75; P.vel[i*3+2] *= 0.75; }   // hits the road: a small bounce, rolls on slower
    P.size[i] = P.base[i] + P.grow[i] * (1 - t); P.alpha[i] = t * (P.fade || 0.7);
    if (P.life[i] <= 0) { P.alpha[i] = 0; P.pos[i*3+1] = -999; } else alive++;
  }
  P.live = alive ? 2 : P.live - 1;
  P.geo.attributes.position.needsUpdate = P.geo.attributes.aSize.needsUpdate = P.geo.attributes.aAlpha.needsUpdate = true;
  if (P.seedDirty) { P.geo.attributes.aSeed.needsUpdate = true; P.seedDirty = false; }
  P.mat.uniforms.uScale.value = renderer.domElement.height * 0.4;
}
// (preview 24, owner: "when you win, not a trophy picture: keep the camera circling the car, add a crown / something") WIN CELEBRATION:
// a gold crown pops up over your car, floats and turns slowly, and fireworks burst in the sky around it for a few seconds,
// while the finish camera keeps circling the car. Only when you finish 1st; cleared on the next race.
const fwk = [makePool(260, 0xffd54f, true, null), makePool(260, 0x4fc3ff, true, null), makePool(260, 0xff5c8a, true, null)];
for (const P of fwk) P.grav = -5;
const WIN = { on: false, t: 0, next: 0, place: 0, crown: null, glow: null, bursts: 0, crowns: {} };
// (owner: "1st, 2nd, 3rd a different crown each; everyone else: just the car orbit")
// 1st: tall gold crown, 5 points with balls and coloured gems, warm halo (+ fireworks)
// 2nd: silver crown, 4 points, blue gems, cool halo     3rd: bronze crown, low band with 6 small points, no gems, faint halo
const CROWN = {
  1: { color: 0xffc83a, emis: 0x6a4200, spikes: 5, h: 0.32, r: 0.1, balls: true, gems: [0xff2850, 0x2a7bff, 0x22e08a, 0xff2850, 0x2a7bff], halo: [255, 200, 80], haloK: 1, size: 1.5 },
  2: { color: 0xdfe6ee, emis: 0x2a3440, spikes: 4, h: 0.28, r: 0.1, balls: true, gems: [0x3a8bff, 0x3a8bff, 0x3a8bff, 0x3a8bff], halo: [190, 220, 255], haloK: 0.75, size: 1.4 },
  3: { color: 0xc9773a, emis: 0x3a1a05, spikes: 6, h: 0.16, r: 0.07, balls: false, gems: [], halo: [255, 160, 90], haloK: 0.5, size: 1.35 },
};
function makeCrown(place) {
  const C = CROWN[place], g = new THREE.Group(), gold = new THREE.MeshStandardMaterial({ color: C.color, metalness: 1, roughness: 0.25, emissive: C.emis, emissiveIntensity: 0.6, side: THREE.DoubleSide });
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.38, 0.26, 24, 1, true), gold); g.add(band);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.035, 8, 32).rotateX(Math.PI / 2), gold); rim.position.y = -0.13; g.add(rim);
  const top = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.025, 6, 32).rotateX(Math.PI / 2), gold); top.position.y = 0.13; g.add(top);
  for (let i = 0; i < C.spikes; i++) {
    const a = i / C.spikes * Math.PI * 2, x = Math.cos(a) * 0.4, z = Math.sin(a) * 0.4;
    const spike = new THREE.Mesh(new THREE.ConeGeometry(C.r, C.h, 8), gold); spike.position.set(x, 0.13 + C.h / 2, z); g.add(spike);
    if (C.balls) { const ball = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 8), gold); ball.position.set(x, 0.15 + C.h, z); g.add(ball); }
  }
  C.gems.forEach((col, i) => {
    const a = (i + 0.5) / C.gems.length * Math.PI * 2;
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.06), new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.8, roughness: 0.1 }));
    gem.position.set(Math.cos(a) * 0.41, 0, Math.sin(a) * 0.41); g.add(gem);
  });
  g.visible = false; scene.add(g);
  // a soft halo behind the crown (always faces the camera)
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), gr = x.createRadialGradient(32, 32, 0, 32, 32, 32), [R, G, B] = C.halo;
  gr.addColorStop(0, `rgba(${R},${G},${B},0.9)`); gr.addColorStop(0.4, `rgba(${R},${G},${B},0.35)`); gr.addColorStop(1, `rgba(${R},${G},${B},0)`); x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
  glow.scale.set(2.4, 2.4, 1); glow.visible = false; scene.add(glow);
  return WIN.crowns[place] = { g, glow, C };
}
function winStart(place) {
  if (WIN.on || !(place >= 1 && place <= 3)) return;
  const k = WIN.crowns[place] || makeCrown(place);
  WIN.top = player.mesh ? new THREE.Box3().setFromObject(player.mesh).max.y : 1.2; WIN.on = true; WIN.place = place; WIN.crown = k.g; WIN.glow = k.glow; WIN.C = k.C; WIN.t = 0; WIN.next = 0.35; WIN.bursts = place === 1 ? 0 : 99;   // fireworks for the winner only
}
function winStop() { WIN.on = false; if (WIN.crown) WIN.crown.visible = WIN.glow.visible = false; }
function firework(x, y, z) {
  const P = fwk[(Math.random() * fwk.length) | 0], n = 70, v = 7 + Math.random() * 3;
  for (let i = 0; i < n; i++) {   // an even sphere of sparks
    const u = Math.random() * 2 - 1, a = Math.random() * Math.PI * 2, r = Math.sqrt(1 - u * u), k = v * (0.85 + Math.random() * 0.3);
    emit(P, x, y, z, Math.cos(a) * r * k, u * k, Math.sin(a) * r * k, 1.1 + Math.random() * 0.5, 0.42, -0.25);
  }
}
function winStep(dt) {
  for (const P of fwk) updPool(P, dt);
  if (!WIN.on) return;
  if (state.mode !== 'finished') { winStop(); return; }
  WIN.t += dt;
  const t = WIN.t, pop = t < 0.6 ? 1 - Math.pow(1 - t / 0.6, 3) * Math.cos(t / 0.6 * 4) : 1;   // pops up with a little overshoot
  const cy = WIN.top + 0.55 + Math.sin(t * 2.2) * 0.1 + (1 - Math.min(1, t / 0.6)) * -0.6;   // just over the roof
  WIN.crown.visible = WIN.glow.visible = true;
  const M = player.mesh ? player.mesh.position : player, ox = M.x, oz = M.z;   // follows the drawn car (it still rolls on after the flag)
  WIN.crown.position.set(ox, cy, oz); WIN.crown.rotation.set(Math.sin(t * 1.3) * 0.08, t * 1.4, 0); WIN.crown.scale.setScalar(Math.max(0.01, pop) * WIN.C.size);
  WIN.glow.position.set(ox, cy + 0.12, oz); WIN.glow.material.opacity = Math.min(1, t / 0.6) * (0.7 + Math.sin(t * 3) * 0.15) * WIN.C.haloK;
  if (WIN.bursts < 14 && t >= WIN.next) {   // ~14 bursts over the first ~9 s, around and above the car
    let dx = ox - camera.position.x, dz = oz - camera.position.z; const L = Math.hypot(dx, dz) || 1; dx /= L; dz /= L;   // in the sky beyond the car, where the circling camera looks
    const r = 14 + Math.random() * 10, side = (Math.random() - 0.5) * 16;
    firework(ox + dx * r - dz * side, 7 + Math.random() * 5, oz + dz * r + dx * side);
    WIN.bursts++; WIN.next = t + 0.45 + Math.random() * 0.5; if (WIN.bursts < 4) beep(500 + Math.random() * 300, 0.08);
  }
}
const SKID_N = 1400;
// (preview 20) skid marks: each tyre lays one continuous strip (a piece from where it was last frame to where it is now), tyre-wide,
// with soft edges; before, one fixed 1.3 m box per frame left dashes with gaps at speed (looked like black bricks).
const skidAlpha = (() => { const c = document.createElement('canvas'); c.width = 32; c.height = 4; const x = c.getContext('2d'), g = x.createLinearGradient(0, 0, 32, 0);
  g.addColorStop(0, '#000'); g.addColorStop(0.25, '#bbb'); g.addColorStop(0.5, '#fff'); g.addColorStop(0.75, '#bbb'); g.addColorStop(1, '#000'); x.fillStyle = g; x.fillRect(0, 0, 32, 4); return new THREE.CanvasTexture(c); })();
const skids = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.32, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x0c0c0c, alphaMap: skidAlpha, transparent: true, opacity: 0.5, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }), SKID_N);
skids.frustumCulled = false; skids.count = 0; scene.add(skids);
let skidHead = 0;
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _up = new THREE.Vector3(0, 1, 0), _s = new THREE.Vector3(1, 1, 1);
const skidLast = new Map(), _sv = new THREE.Vector3();
function addSkid(x, z, h, key) {
  const L = key != null && skidLast.get(key), now = simT;
  if (key != null) { if (L && now - L.t < 0.15 && Math.hypot(x - L.x, z - L.z) < 0.25) return; skidLast.set(key, { x, z, t: now }); }   // (too short a piece: wait)
  let len = 1.0;
  if (L && now - L.t < 0.15) { const dx = x - L.x, dz = z - L.z, d = Math.hypot(dx, dz); if (d < 6) { len = d + 0.06; h = Math.atan2(-dz, dx); x = (x + L.x) / 2; z = (z + L.z) / 2; } }   // joins the last point of this tyre
  _q.setFromAxisAngle(_up, h + Math.PI / 2); _s.set(1, 1, len); _m.compose(_sv.set(x, 0.075, z), _q, _s); _s.set(1, 1, 1);
  skids.setMatrixAt(skidHead, _m); skidHead = (skidHead + 1) % SKID_N;
  skids.count = Math.min(SKID_N, skids.count + 1); skids.instanceMatrix.needsUpdate = true;
}

// ---------- cars ----------
function nearestIdx(x, z, from, win = 20) {
  const { pts } = track;
  let best = from, bd = 1e12;
  for (let k = -win; k <= win; k++) {
    const i = (from + k + N) % N, dx = pts[i].x - x, dz = pts[i].z - z, d = dx * dx + dz * dz;
    if (d < bd) { bd = d; best = i; }
  }
  return [best, Math.sqrt(bd)];
}

function prepWheels(model) {
  // w1..w4 = tyres, r1..r4 = rims, d1..d4 = brake discs, all three around the same centre. Each wheel becomes one shape (wheels.js) in its own pivot (steer) so it can spin around its centre.
  const found = {};
  model.traverse(o => { if (o.isMesh && /^[wrd][1-4]$/.test(o.name)) (found[o.name[1]] ||= []).push(o); });
  for (const set of Object.values(found)) {
    const main = set.find(m => m.name[0] === 'w') || set[0], piv = new THREE.Group(), parent = main.parent; let at = null;
    const parts = [main, ...set.filter(m => m !== main)].map(m => { m.updateMatrix(); m.geometry.computeBoundingBox(); const c = m.geometry.boundingBox.getCenter(new THREE.Vector3()), geo = m.geometry.clone().translate(-c.x, -c.y, -c.z); c.applyMatrix4(m.matrix); at ||= c; return { geo, mat: m.material, dz: c.z - at.z }; });
    for (const m of set) if (m !== main) m.parent.remove(m);
    main.geometry = wheelGeometry(parts, at.z < 0 ? -1 : 1); for (const q of parts) q.geo.dispose();
    main.position.set(0, 0, 0); main.quaternion.identity(); main.scale.set(1, 1, 1);
    piv.position.copy(at); piv.userData.wheel = true; piv.userData.front = at.x > 0;
    parent.add(piv); piv.add(main);
  }
}

// The car's paint is in its texture (red paint, blue sills, white stripes, black everything else). A few shader lines recolour
// those three while keeping the shading: red paint -> your colour, blue -> the accent colour (or your colour on Solid / Stripes),
// white stripes -> light / dark stripe colour (or your colour on Two-tone / Solid). Everything is done in linear colour.
function liveryMaterial(m, cal, chunk = 'map_fragment', liv = null) {   // (preview 15: chunk 'color_fragment' + the car's own uniforms = the same paint on the vertex-coloured light body)
  m.userData.liv = liv || { uLivMain: { value: new THREE.Color() }, uLivAcc: { value: new THREE.Color() }, uLivStr: { value: new THREE.Color() }, uLivStripe: { value: 1 }, uLivSill: { value: 1 }, uLivRef: { value: cal.ref }, uLivRefS: { value: cal.sill }, uLivBlue: { value: cal.blue } };
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, m.userData.liv);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uLivMain, uLivAcc, uLivStr; uniform float uLivStripe, uLivSill, uLivRef, uLivRefS, uLivBlue;')
      .replace(`#include <${chunk}>`, `#include <${chunk}>
      { vec3 c = diffuseColor.rgb; float w = min(c.g, c.b), lum = dot(c, vec3(0.299, 0.587, 0.114));
        float red = c.r - max(c.g, c.b), blue = c.b - max(c.r, c.g);
        float kRed = smoothstep(0.35, 0.60, red / (c.r + 0.02)) * smoothstep(0.004, 0.02, c.r);   // redness relative to brightness: dark (shaded) red paint counts too
        float kBlue = smoothstep(0.35, 0.60, blue / (c.b + 0.02)) * smoothstep(0.006, 0.03, c.b) * (1.0 - kRed) * uLivBlue;
        float kWhite = smoothstep(0.40, 0.60, w) * (1.0 - kRed) * (1.0 - kBlue);
        float kp = clamp(0.98 + 0.45 * ((c.r - w) / uLivRef - 1.0), 0.3, 1.4), ks = clamp(1.0 + 0.45 * ((c.b - w) / uLivRefS - 1.0), 0.3, 1.4);   // keep the shading, softer (the texture is uneven)
        vec3 paint = uLivMain * kp + vec3(w * 0.6);
        vec3 sill = mix(uLivMain, uLivAcc, uLivSill) * ks + vec3(w * 0.6);
        vec3 stripe = mix(uLivMain * 0.8, uLivStr, uLivStripe) * (lum / 0.93);
        c = mix(c, paint, kRed); c = mix(c, sill, kBlue); c = mix(c, stripe, kWhite);
        diffuseColor.rgb = c; }`);
  };
  m.customProgramCacheKey = () => 'livery-' + chunk;   // one program for every car: the calibration is in uniforms
}
// paint a car: main colour, livery (index into LIVERIES) and accent colour (hex)
function setLook(car, main, livery, accent, stripe) {
  const style = (LIVERIES[livery] || LIVERIES[0])[0], m0 = new THREE.Color(main);
  const light = m0.r * 0.3 + m0.g * 0.59 + m0.b * 0.11 > 0.6;   // white / yellow car: dark stripes
  for (const m of car.paint) {
    const L = m.userData.liv; if (!L) { m.color.setHex(main); continue; }   // a plain-colour paint (no texture): just tint it
    L.uLivMain.value.setHex(main); L.uLivAcc.value.setHex(accent); L.uLivStr.value.setHex(stripe ?? (light ? 0x151515 : 0xf4f4f4));
    L.uLivStripe.value = style === 'racing' || style === 'stripes' ? 1 : 0;
    L.uLivSill.value = style === 'racing' || style === 'twotone' ? 1 : 0;
  }
}
function makeCar(model, color) {
  const cal = model.userData.cal || CARS[0].cal;
  const g = model.clone(true);
  const tails = [], heads = [], paint = [], wheelMat = wheelMaterial();
  g.traverse(o => {
    if (!o.isMesh) return;
    o.castShadow = true;
    if (o.parent.userData.wheel) { o.material = wheelMat; return; }
    o.material = o.material.clone();
    if (o.name === 'body' && !o.material.isMeshPhysicalMaterial) { const m0 = o.material, ph = new THREE.MeshPhysicalMaterial({ name: m0.name, color: m0.color.clone(), map: m0.map, metalness: m0.metalness, roughness: m0.roughness, side: m0.side, normalMap: m0.normalMap, roughnessMap: m0.roughnessMap, metalnessMap: m0.metalnessMap }); ph.userData = { ...m0.userData }; ph.clearcoat = 1; ph.clearcoatRoughness = 0.06; ph.envMapIntensity = 1.25; o.material = ph; }   // lacquered paint: a glossy clear layer that mirrors the sky
    if (o.name === 'tl') tails.push(o.material);
    else if (o.name === 'hl1' || o.name === 'hl2') heads.push(o.material);
    else if (o.name === 'body' && (o.material.map || cal.flat) && !cal.fixed) { paint.push(o.material); o.material.userData.role = 'body'; if (o.material.map) liveryMaterial(o.material, cal); }
  });
  const root = new THREE.Group(); root.add(g); scene.add(root);
  root.inner = g; root.wheels = []; root.tails = tails; root.heads = heads; root.paint = paint;
  g.traverse(o => { if (o.userData.wheel) root.wheels.push({ piv: o, mesh: o.children[0], front: o.userData.front }); });
  root.wheelMat = wheelMat; contactShadow(root); rearLights(root, models.indexOf(model));
  if (CARS[Math.max(0, models.indexOf(model))].id === 'ion') seatDriver(g);   // (201) the open-wheel car has a driver
  root.carIdx = Math.max(0, models.indexOf(model)); root.roll = 0; root.pitch = 0; root.spin = 0;
  setLook(root, color == null ? PAINTS[0] : color, 0, ACCENTS[0]);
  return root;
}

const player = { x: 0, z: 0, h: 0, vx: 0, vz: 0, steer: 0, idx: 0, prog: 0, lap: 0, lapStart: 0, started: false, best: null, off: false, mesh: null, finished: false, lat: 0, braking: false,
  nitro: 1, nitroOn: false, drifting: false, driftScore: 0, driftTotal: 0, topSpd: 0, offT: 0, driftCombo: 1, driftIdle: 0, vf: 0, slip: 0, accel: 0, throttle: 0, newRecord: false, hitT: 0,
  draft: 0, heat: 0, overheated: false, burstT: 0, burstGap: 0, gear: 1, shiftT: 0, rpm: 0.16, spool: 0, damage: 0, deadWarned: false, driftAmt: 0, lockT: 0, flowTop: 0, flowT: 0, flowN: 0 };
const driftLit = () => player.braking || (player.driftAmt || 0) > 0.5;   // the rear lights: braking, or holding a drift (a drift brakes too). Only the lights: player.braking also feeds the physics
const ais = [];
// clock: simulated seconds (every physics step adds its dt). A local race starts at goClock (sim time); an online race at
// goAt (performance.now ms), so its countdown and race clock follow real time like the server's.
const state = { mode: 'loading', countdown: 0, raceTime: 0, finishAt: 0, paused: false, clock: 0, goClock: 3, goAt: 0, endsAt: 0 };
let bounds = { a: 0, b: 1, c: 0, d: 1 };

function gridSlot(k) { // k = 0 pole .. AI_COUNT
  const { pts, tans, nors } = track;
  const i = (N - 8 - k * 9 + N) % N, side = (k % 2 ? -1 : 1) * 4;
  return { i, x: pts[i].x + nors[i].x * side, z: pts[i].z + nors[i].z * side, h: Math.atan2(-tans[i].z, tans[i].x), prog: i - N, side };
}

function loadTrack(idx) {
  camInit = false; camSwing = 0;   // the camera starts at the car on the new track (no sweep across the map)
  weather.mode = ['clear', 'sunset', 'rain'].includes(WEATHER_PARAM) ? WEATHER_PARAM : settings.weather;   // (the visual variant is read when the track is built)
  buildWorld(idx); SM.scan(worldGroup()); if (track.theme.dust) dust.mat.uniforms.uColor.value.setRGB(...track.theme.dust); else dust.mat.uniforms.uColor.value.set(0xb89c6c);
  const { pts } = track;
  let a = 1e9, b = -1e9, c = 1e9, d = -1e9;
  for (const p of pts) { a = Math.min(a, p.x); b = Math.max(b, p.x); c = Math.min(c, p.z); d = Math.max(d, p.z); }
  bounds = { a, b, c, d };
  skids.count = 0; skidHead = 0; skidLast.clear(); VTX.pts = [[], []];
}

let resetNeedUntil = 0, offRun = 0, noProgT = 0, progMark = 0;   // (preview 115 review) when the phone's ↺ Reset button is shown (see updateHud)
function castRivals(same) {   // same: these cars, in this order (a race that comes back after a reload)
  const pool = CARS.map((c, i) => i).filter(i => models[i] && i !== build.car);
  ais.forEach((a, k) => {
    if (!pool.length) return;
    const at = same ? pool.indexOf(same[k]) : -1, i = pool.splice(at >= 0 ? at : Math.floor(Math.random() * pool.length), 1)[0], c = CARS[i], mesh = makeCar(models[i], c.look.main);
    setLook(mesh, c.look.main, 0, c.look.acc, c.look.str);
    if (a.mesh) { mesh.position.copy(a.mesh.position); mesh.rotation.copy(a.mesh.rotation); scene.remove(a.mesh); disposeCar(a.mesh); }
    a.mesh = mesh; a.car = i; AI_NAMES[k] = c.name; AI_COLORS[k] = c.look.dot;
  });
}
// (201) loading screen: while a new track builds and its sky, trees and pictures arrive; the countdown starts afterwards
const LOAD_TIPS = ['Slipstream: stay close behind a car, then pull out and pass', 'Hold drift through a long bend to fill your nitro', 'Brake before the corner, accelerate out of it', 'Kerbs are fine. Grass slows you down', 'The heavy downforce cars never take off: pick one if you hate flying'];
const $loader = document.getElementById('loader');
const loader = (on, name) => {
  const e = $loader; if (on && e.hidden) { UI.progress('loader', 0, 'Tracks are loading'); document.getElementById('ltip').textContent = LOAD_TIPS[Math.floor(performance.now()) % LOAD_TIPS.length]; }
  if (name) document.getElementById('lname').textContent = name; e.hidden = !on;
};
const painted = () => new Promise(ok => { requestAnimationFrame(() => requestAnimationFrame(ok)); setTimeout(ok, 250); });   // (a tab in the background gets no frames: go on anyway)
let scenePeak = 0;   // the most files that were missing at once: the bar shows how many of them are here now
const sceneBar = (where, from = 0) => n => { scenePeak = Math.max(scenePeak, n); UI.progress(where, from + (1 - from) * (scenePeak ? 1 - n / scenePeak : 1), n > 0 ? 'Tracks are loading' : 'Ready'); };
// The browser prepares its own drawing code the first time it meets a new kind of text, shadow or dial. In a player's very first race that cost three freezes of
// about 0.4 s in the countdown. So the race display is drawn once while the game loads, almost fully transparent.
async function primeHud() {
  const b = document.body, was = b.classList.contains('menu'), q = id => document.getElementById(id), L = [...document.querySelectorAll('#lights i')], wait = () => new Promise(ok => setTimeout(ok, 350));
  try {
    b.classList.add('prehud'); b.classList.remove('menu'); updateHud(0.016); drawMini(); lapBanner(1, 60, -0.1, true, true, false);
    $drift.innerHTML = 'DRIFT 100<small>x1.0 combo</small>'; $warn.textContent = 'NITRO BURST'; $poschg.textContent = '▲ 1st'; q('lights').classList.add('on'); q('draft').classList.add('on'); $poschg.classList.add('on', 'good');
    L.forEach((i, k) => i.classList.toggle('lit', k < 3)); msg('3', 'Get ready'); await wait();
    L.forEach(i => i.classList.remove('lit')); q('lights').classList.add('green'); $warn.classList.add('bad'); $poschg.classList.replace('good', 'bad'); $heat.classList.add('hot'); msg('GO!'); await wait();
  } catch (e) { console.warn('race display not prepared:', e.message); }
  msg(''); $drift.innerHTML = $warn.textContent = $poschg.textContent = ''; $heat.classList.remove('hot'); $warn.classList.remove('bad'); $poschg.classList.remove('on', 'good', 'bad'); q('draft').classList.remove('on'); q('lights').classList.remove('on', 'green'); $lapban.classList.remove('on'); lapBanUntil = -1;
  b.classList.remove('prehud'); if (was) b.classList.add('menu');
}
let holdNo = 0;   // (205) only the newest race may end the loading screen: an older one, left early, used to hide it too soon and set the countdown back to 3
function holdForScene() {
  const my = ++holdNo;
  loader(true, track.theme.name); scenePeak = 0;
  drawHold++;
  whenSceneLoaded(20000, sceneBar('loader')).then(() => { UI.progress('loader', 1, 'Almost ready'); return warmUp(); }).finally(() => { drawHold--; }).then(painted).then(() => { if (my !== holdNo) return; if (state.mode === 'countdown' && !mp.inRace) { state.goClock = state.clock + 3; state.countdown = 3; } loader(false); });
}
let trackStale = false;   // the weather was changed in the menu: the track is built again when a race needs it
const wantLaps = () => mp.on || mp.inRace ? 3 : LAP_CHOICES.includes(settings.laps) ? settings.laps : 3;
function resetRace(idx = track.idx) {
  const newTrack = idx !== track.idx && !!track.pts.length;
  if (!mp.on && trackOk(idx)) store.set('lastTrack', idx);   // (preview 31, idea 16) the next visit starts on the track you last raced
  raceNo++; LAPS = wantLaps(); NOLIM = !!settings.nolimit && !mp.on && !mp.inRace; savedBestStale = true;
  winStop(); SM.probe(); levelPick(); { const o = store.get('smooth', null); const soon = o && Date.now() - o.at < 20 * 60e3; SM.restart(SM.firstTier(soon ? o.tier - 1 : 0), o ? Math.max(0, (o.gpu | 0) - (soon ? 0 : 1)) : 0, gpuDown); }   // (a device that was hot a moment ago still is)
  if (idx !== track.idx || trackStale || !track.pts.length) { trackStale = false; loadTrack(idx); }
  const s = gridSlot(mp.on ? mp.slot : AI_COUNT);   // online: your grid slot comes from the room
  Object.assign(player, { stillT: 0, wrongT: 0, x: s.x, z: s.z, h: s.h, vx: 0, vz: 0, steer: 0, idx: s.i, prog: s.prog, lap: 0, lapStart: 0, started: false, best: null, finished: false, off: false,
    nitro: 1, nitroOn: false, drifting: false, driftScore: 0, driftTotal: 0, topSpd: 0, dist: 0, bestDrift: 0, offT: 0, hits: 0, passes: 0, laps: [], dirty: false, driftCombo: 1, driftIdle: 0, vf: 0, slip: 0, accel: 0, newRecord: false, braking: false, throttle: 0,
    hitT: 0, onKerb: false, draft: 0, heat: 0, overheated: false, burstT: 0, burstGap: 0, gear: 1, shiftT: 0, rpm: 0.16, spool: 0, damage: 0, deadWarned: false, driftAmt: 0, lockT: 0, flowTop: 0, nosBase: 0, flowT: 0, flowN: 0, flip: null, air: 0, light: 0, fly: null, out: false, outBy: '' });
  koCam = null; ais.forEach((a, k) => { const g = gridSlot(k); Object.assign(a, { prog: g.prog, side: g.side, lat: g.side * 0.9, speed: 0, mistake: 0, vlat: 0, stun: 0, daze: 0, spin: 0, yaw: 0, finished: false, finishT: null, touch: 0, out: false }); });
  if (!mp.on) castRivals();
  repairCar(player.mesh); for (const a of ais) { a.fly = null; repairCar(a.mesh); } railWhole(); player.burning = false; clearDebris(); player.kick = 0; player.phys = PH.newState(); player.loose = 0; player.keyV = 0; for (const c of [player, ...ais]) if (c.mesh) c.mesh.susp = null; applyBuildVisuals();
  for (const o of remotes.values()) o.touch = 0;
  skids.count = 0; skidHead = 0; skidLast.clear(); VTX.pts = [[], []]; skids.instanceMatrix.needsUpdate = true; shiftReq = 0;
  pauseMenu = false; hambPaused = false; helpPaused = false; $hambNote.classList.remove('on'); $pause.style.display = 'none'; resetNeedUntil = 0; offRun = 0; noProgT = 0; progMark = player.prog;
  lastCorner = -1e9; lastPlace = 0; lastNitro = 1; topToasted = false; topRec = NOLIM ? 0 : (store.get('profile', null) || {}).top || 0; state.mode = 'countdown'; state.countdown = 3; state.raceTime = 0; state.paused = false; document.body.classList.remove('garage'); state.goClock = state.clock + 3; state.goAt = performance.now() + 3000; state.endsAt = 0; state.raceClock = 0; player.finishT = null; player.record = false; player.last = false;
  for (const a of ais) if (a.mesh) a.mesh.visible = !mp.on;
  msg('');
  if ($tracks.classList.contains('open')) hambPauseSync(true);   // (preview 115 review) restarted with the ☰ still open (R / 1-4 keys): the new race waits too
  if (newTrack && !mp.on && !document.body.classList.contains('menu')) holdForScene();
}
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

// ---------- HUD ----------
const $info = document.getElementById('info'), $speed = document.getElementById('speed'), $msg = document.getElementById('msg');
const $spdtxt = document.getElementById('spdtxt'), $gauge = document.getElementById('gauge');
const $nlbl = document.getElementById('nitrolbl'), $heat = document.getElementById('heat'), $warn = document.getElementById('warn');
let warnUntil = 0, warnBad = false, warnTxt = '';
// (preview 29, idea 2) BACK ON TRACK (T key / the ↺ button): the car is put on the middle of the road, facing the way of the track, rolling slowly;
// the same place along the track (no progress is gained or lost, so it is fine online too). Not within 2 s of the last use.
let lastBack = -1e9;
let lastCorner = -1e9;
// angle between the track direction here and about 1.3 s ahead; a bend sharper than ~40 degrees at speed gets one alert per 3 s
function cornerAlert(i, sp) {
  if (sp < 36 || performance.now() - lastCorner < 3000) return false;
  const brake = held('brake') || touch.brake || (pad && pad.brake); if (brake) return false;
  const { tans } = track, N2 = tans.length, j = (i + Math.max(4, Math.round(sp * 1.3 / track.spacing))) % N2;
  const dot = tans[i].x * tans[j].x + tans[i].z * tans[j].z;
  if (Math.acos(Math.max(-1, Math.min(1, dot))) < 0.7) return false;
  lastCorner = performance.now(); beep(520, 0.07); flashWarn('⚠ Corner ahead', 900, false); return true;
}
function backOnTrack() {
  if (state.mode !== 'racing' || !player.started || player.out || state.paused || performance.now() - lastBack < 2000) return false;
  lastBack = performance.now(); resetNeedUntil = 0; offRun = 0; noProgT = 0; progMark = player.prog;   // (preview 115 review) the phone's ↺ Reset button goes away at once
  const { pts, tans } = track, i = player.idx, t = tans[i];
  Object.assign(player, { x: pts[i].x, z: pts[i].z, h: Math.atan2(-t.z, t.x), vx: t.x * 7, vz: t.z * 7, vf: 7, steer: 0, slip: 0, driftScore: 0, drifting: false, driftCombo: 1, wrongT: 0, off: false, lockT: 0, keyV: 0, phys: PH.newState(), loose: 0, flip: null, tip: null, wobble: 0, air: 0, light: 0, nitroOn: false });
  VTX.pts = [[], []]; skidLast.clear(); camInit = false; camYaw = null;
  beep(660, 0.08); flashWarn('↺ Back on track', 900, false);
  return true;
}
function flashWarn(t, ms, bad) { warnTxt = t; warnUntil = performance.now() + ms; warnBad = bad; }
const $fx = document.getElementById('fx'), $nitro = document.getElementById('nitro'), $drift = document.getElementById('drift');
const $hp = document.getElementById('carhp'), $hpbar = $hp.querySelector('i i'); let hpWas = 100;   // the car's health: a car and a bar
const mini = document.getElementById('mini'), mctx = mini.getContext('2d');
function msg(big, small = '', card = false) {   // card: the finish card, on a panel (the touch controls hide meanwhile)
  const inner = `<div class="big">${big}</div><div class="small">${small}</div>`;
  $msg.innerHTML = big || small ? (card ? `<div class="card">${inner}</div>` : inner) : '';
  document.body.classList.toggle('results', card);
  $msg.classList.remove('win');   // the trophy art is put back by the results only
}
// (preview 42, idea 30) km/h or mph for the speedometer and the results
const VOLS = { full: 1, mid: 0.55, low: 0.3 };
const STEER_K = { soft: 0.6, normal: 1, sharp: 1.45 };
// DRIVING: 'normal' = easy and fun, with help in corners, no flying and no spins; 'real' = no help, and the car can lift off and roll over
const realDrive = () => settings.drive === 'real';
// KEYS in Normal: one simple rule, so the hands can learn it. The same key at the same speed always turns the car the same way: nothing looks at the track,
// nothing helps, nothing has stages. A spring rounds off the start (full turn after about 0.2 s, so a tap stays small) and ends it faster (0.12 s).
function keySteer(target, dt) {
  const w = target ? 18 * Math.sqrt(STEER_K[settings.steer || "normal"]) : 42, n = Math.ceil(dt * 240) || 1, h = dt / n; let s = player.steer, u = player.keyV || 0;
  if (target * s < 0) { s *= Math.exp(-14 * dt); u = Math.min(0, u * Math.sign(s)) * Math.sign(s); }   // straight to the other side: do not wait for the old turn to die out
  for (let i = 0; i < n; i++) { u += (w * w * (target - s) - 2 * w * u) * h; s += u * h; }
  if (!target && (Math.abs(s) < 0.006 || s * player.steer <= 0)) s = u = 0;   // let go: straight, exactly
  player.keyV = u; return Math.max(-1, Math.min(1, s));
}
const UNIT_K = () => settings.unit === 'mph' ? 0.621371 : 1, UNIT_NAME = () => settings.unit === 'mph' ? 'mph' : 'km/h';
const fmt = t => { if (t == null) return '--:--.---'; const m = Math.floor(t / 60); return `${m}:${(t - m * 60).toFixed(3).padStart(6, '0')}`; };
const ord = n => n + (['th', 'st', 'nd', 'rd'][(n % 100 > 10 && n % 100 < 14) ? 0 : Math.min(n % 10, 4) % 4] || 'th');
let miniKey = '', miniStatic = null;
let miniAt = -1e9, miniCache = true;   // (preview 40, idea 37, performance) the dots move at 30 Hz: more is invisible on a 150 px map
function drawMini() {
  const nowM = performance.now(); if (miniCache && nowM - miniAt < 30 && miniKey) return; miniAt = nowM;
  const { pts } = track, W = mini.width, pad = 24, sc = Math.min((W - pad * 2) / (bounds.b - bounds.a), (W - pad * 2) / (bounds.d - bounds.c));
  const X = x => pad + (x - bounds.a) * sc, Y = z => pad + (z - bounds.c) * sc;
  // (preview 13) the track outline (700 points) is drawn ONCE into an off-screen canvas; each frame only copies it and draws the dots
  const mkey = W + '|' + bounds.a + '|' + bounds.b + '|' + bounds.c + '|' + bounds.d + '|' + pts.length + '|' + pts[0].x + '|' + pts[0].z;
  if (miniKey !== mkey) {
    miniKey = mkey; miniStatic = miniStatic || document.createElement('canvas'); miniStatic.width = miniStatic.height = W;
    const o = miniStatic.getContext('2d'); o.clearRect(0, 0, W, W);
    o.lineWidth = 8; o.strokeStyle = '#ddd'; o.lineJoin = 'round'; o.beginPath();
    pts.forEach((p, i) => i ? o.lineTo(X(p.x), Y(p.z)) : o.moveTo(X(p.x), Y(p.z))); o.closePath(); o.stroke();
  }
  mctx.clearRect(0, 0, W, W); mctx.drawImage(miniStatic, 0, 0);
  // (preview 53, idea 39) colour-blind friendly: every rival has its own SHAPE on the map (circle / square / triangle / diamond); you are the big round red dot
  const dot = (x, z, c, r, shape = 0) => {
    mctx.fillStyle = c; mctx.beginPath(); const px = X(x), py = Y(z);
    if (shape === 1) mctx.rect(px - r * 0.9, py - r * 0.9, r * 1.8, r * 1.8);
    else if (shape === 2) { mctx.moveTo(px, py - r * 1.15); mctx.lineTo(px + r * 1.05, py + r * 0.85); mctx.lineTo(px - r * 1.05, py + r * 0.85); mctx.closePath(); }
    else if (shape === 3) { mctx.moveTo(px, py - r * 1.2); mctx.lineTo(px + r * 1.2, py); mctx.lineTo(px, py + r * 1.2); mctx.lineTo(px - r * 1.2, py); mctx.closePath(); }
    else mctx.arc(px, py, r, 0, 7);
    mctx.fill();
  };
  if (mp.on) { for (const r of remotes.values()) if (r.mesh.visible) dot(r.mesh.position.x, r.mesh.position.z, '#' + (PAINTS[r.paint] ?? PAINTS[1]).toString(16).padStart(6, '0'), 7, 1 + (r.paint % 3)); }
  else ais.forEach((a, k) => { if (a.out) return; dot(a.x, a.z, '#' + AI_COLORS[k].toString(16).padStart(6, '0'), 7, 1 + (k % 3)); if (a.finished) { mctx.lineWidth = 2; mctx.strokeStyle = '#fff'; mctx.beginPath(); mctx.arc(X(a.x), Y(a.z), 9, 0, 7); mctx.stroke(); } });
  if (!player.out) dot(player.x, player.z, '#ff3030', 9);
}

// ---------- gameplay ----------
function rank() {
  if (mp.on) return 1 + [...remotes.values()].filter(r => r.racing && (r.finished ? (!player.finished || r.pos < myPos) : (!player.finished && r.prog > player.prog))).length;
  return standings().findIndex(a => a.me) + 1;
}
function rankHud() { return mp.on ? rank() : standingsHud().findIndex(a => a.me) + 1; }
const angDiff = (a, b) => { let d = a - b; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; };

// MONEY SHIFT: downshifting far too fast. The engine is spun past the redline: it screams, the rear wheels lock and slide,
// and the engine is damaged for the rest of the race (less power, lower top speed, smoke). Small over-revs are harmless.
function moneyShift(over) {
  const sev = Math.min(1, over);
  player.damage = Math.min(NOLIM ? 0.9 : 1, player.damage + 0.25 + 0.6 * sev);
  player.heat = Math.min(1.05, player.heat + 0.35 * sev);
  player.lockT = 0.35 + 0.4 * sev;
  crash(0.35 + 0.4 * sev); buzz([80, 40, 120]);
  camera.userData.hit = Math.max(camera.userData.hit || 0, 0.4);
  flashWarn(`💸 MONEY SHIFT! Car ${carPct()}%`, 2200, true);
  const fx = Math.cos(player.h), fz = -Math.sin(player.h);
  for (let k = 0; k < 14; k++) emit(smoke, player.x + fx * 1.6, 0.9, player.z + fz * 1.6, (Math.random() - 0.5) * 3, 2 + Math.random() * 2, (Math.random() - 0.5) * 3, 1.2, 1, 3);
}

// THE WRECK: a car that takes off is thrown to the outside of the turn, tumbles, smashes the ground and the rails, loses parts,
// comes to rest on its roof or side, burns for a moment, and only then is put back on the track.
// ROLLOVER. Above about 90% of the car's flip speed the air lifts it: it gets light and wobbles. Turning hard then overloads the
// outer tyres; after a short shudder the inner wheels lift and the car balances on two, a rigid body tipping about the outer tyres
// (half track T, centre of mass height H): tyre grip turns it over, its weight pulls it back. Steer back or brake and it drops.
// Past LIFT it leaves the road and flies under gravity (stepFlip).
const TIP = { T: 0.8, H: 0.5, LIFT: 0.62, SHAKE: 0.35, G: 9.81 };
function startFlip(S) {
  const T = player.tip, dir = T.dir, sx = Math.sin(player.h), sz = Math.cos(player.h);   // (sx, sz) = the car's right: a left turn throws it right
  const speed = Math.hypot(player.vx, player.vz), railHits = player.hits || 0, w = player.light || 0;
  player.vx += sx * dir * 2; player.vz += sz * dir * 2;
  player.flip = { damage: player.damage, speed, railHits, t: 0, dir, hop: 0.01, vy: 3.2 + 2 * w, roll: dir * T.phi, rollV: dir * Math.max(3.5, Math.min(5, 2.8 + 1.5 * T.om)), yaw: 0, yawV: dir * 1.2, hits: 0, down: false, rest: 0 };
  logEvent('airborne', { limit: Math.round(flipSpeed(S) * 3.6), wing: Math.round(build.wing * 100), ride: Math.round(build.ride * 100) }, 5000);
  player.tip = null; player.wobble = 0; player.flowTop = 0; player.dirty = true; buzz([60, 40, 90]); crash(0.6); flashWarn('Airborne! Steer the other way!', 1300, true);
}
function stepRoll(dt, S, sp, racing) {
  if (!realDrive() || NOLIM || player.flip || !racing || mp.inRace || performance.now() < player.saveUntil) { player.light = 0; player.wobble = 0; player.air = 0; player.tip = null; return; }
  const w = clamp01((sp / flipSpeed(S) - 0.9) / 0.14), bump = (player.onKerb ? 0.25 : 0) + (player.off ? 0.3 : 0);
  player.light = w;
  const push = d => d * (0.65 + 0.55 * w) + bump * w;   // sideways force compared with what tips the car over (1 = the limit)
  const T = player.tip, demand = push(Math.abs(player.steer));
  if (w > 0.45 && performance.now() - (player.lightT || 0) > 4000) { player.lightT = performance.now(); flashWarn('⚠ Car is getting light: do not turn hard', 1600, true); }
  if (!T) {
    player.air = Math.max(0, (player.air || 0) + (w > 0 && demand >= 1 ? dt : -2 * dt));
    if (player.air > TIP.SHAKE) { player.air = 0; player.tip = { dir: Math.sign(player.steer) || 1, phi: 0.01, om: 0.25 }; flashWarn('⚠ Two wheels! Steer back!', 900, true); buzz([30, 30, 30]); }
  } else {
    const g = TIP.G * (1 - 0.35 * w), k = push(player.steer * T.dir), a = g * TIP.T / TIP.H * k, c = Math.cos(T.phi), n = Math.sin(T.phi);
    T.om += ((a * (TIP.H * c + TIP.T * n) - g * (TIP.T * c - TIP.H * n)) / (TIP.H * TIP.H + TIP.T * TIP.T)) * dt;
    T.om *= Math.exp(-0.8 * dt); T.phi += T.om * dt;
    const side = Math.sin(player.h) * T.dir, sidez = Math.cos(player.h) * T.dir;   // sparks where the outer tyres are being crushed
    if (Math.random() < dt * 40) emit(spark, player.x + side, 0.1, player.z + sidez, player.vx * 0.5 + (Math.random() - 0.5) * 5, 0.6 + Math.random() * 2, player.vz * 0.5 + (Math.random() - 0.5) * 5, 0.3, 0.2, 0);
    if (T.phi <= 0) { player.tip = null; player.air = 0; crash(0.3); buzz(40); camera.userData.hit = 0.35; flashWarn('Saved it!', 1200, false); }
    else if (T.phi > TIP.LIFT) { startFlip(S); return; }
  }
  // the wobble: the soft body rocks at about 2 Hz; bigger the lighter the car is and the nearer it is to the limit
  const amp = w * (0.02 + 0.075 * clamp01((demand - 0.4) / 0.6)) * (player.tip ? 0.6 : 1);
  player.wobble = amp * (Math.sin(simT * 14) + 0.45 * Math.sin(simT * 23));
}
// a huge crash at speed throws the car into the air. side > 0: the thing it hit is on its right
function bigCrash(dv, side) {
  if (!realDrive() || NOLIM || flipSpeed(specOf(build)) === Infinity || dv < 13 || player.flip || mp.inRace || state.mode !== 'racing' || Math.hypot(player.vx, player.vz) < 14) return;
  player.tip = { dir: side >= 0 ? 1 : -1, phi: 0.3, om: Math.min(1.6, dv * 0.07) }; startFlip(specOf(build));
}
function flipImpact(F) {
  const car = player.mesh, fx = Math.cos(player.h), fz = -Math.sin(player.h), sx = Math.sin(player.h), sz = Math.cos(player.h);
  const front = F.hits % 2 ? 1.7 : -1.7, side = F.hits % 4 < 2 ? F.dir : -F.dir;   // a different corner takes each blow
  const px = player.x + fx * front + sx * side, pz = player.z + fz * front + sz * side;
  damageCar(car, px, pz, 22, player.vx, player.vz);   // dents, scratches, and parts (mirrors, wing, wheels) fly off
  crash(1); buzz(80); camera.userData.hit = 1;
  for (let k = 0; k < 50; k++) emit(spark, px, 0.2, pz, (Math.random() - 0.5) * 16 + player.vx * 0.4, 1 + Math.random() * 6, (Math.random() - 0.5) * 16 + player.vz * 0.4, 0.4 + Math.random() * 0.5, 0.28, 0.1);
  for (let k = 0; k < 10; k++) emit(dust, px, 0.3, pz, (Math.random() - 0.5) * 6, 1 + Math.random() * 2, (Math.random() - 0.5) * 6, 0.9, 0.8, 2.2);
  F.hits++;
}
function stepFlip(dt, held) {
  const F = player.flip, sp = Math.hypot(player.vx, player.vz); F.t += dt;
  // THE SAVE: steering against the roll while still in the air brings the car back level (too late and it is past the point of no return)
  if (!F.hits && held * F.dir < -0.5 && Math.abs(F.roll) < 2.3) { F.rollV += (-F.roll * 30 - F.rollV * 8) * dt; F.yawV *= Math.exp(-6 * dt); F.yaw *= Math.exp(-6 * dt); }
  if (!F.down) {   // tumbling: gravity, spin, a bounce on every landing
    F.vy -= TIP.G * dt; player.vx *= Math.exp(-0.12 * dt); player.vz *= Math.exp(-0.12 * dt); F.hop += F.vy * dt; F.roll += F.rollV * dt; F.yaw += F.yawV * dt;
    if (F.hop <= 0 && F.vy < 0) {
      F.hop = 0;
      if (!F.hits && Math.abs(F.roll) < 0.55) {   // landed on its wheels: no damage, the speed stays
        player.damage = F.damage; const v = F.speed; player.vx = Math.cos(player.h) * v; player.vz = -Math.sin(player.h) * v;
        player.flip = null; player.saveUntil = performance.now() + 1500; crash(0.25); buzz(40); camera.userData.hit = 0.4;
        for (let k = 0; k < 24; k++) emit(spark, player.x + (Math.random() - 0.5) * 3, 0.15, player.z + (Math.random() - 0.5) * 3, player.vx * 0.5 + (Math.random() - 0.5) * 8, 1 + Math.random() * 3, player.vz * 0.5 + (Math.random() - 0.5) * 8, 0.4, 0.24, 0);
        flashWarn('Saved it!', 1400, false); return;
      }
      if (!F.hits) { F.rollV = F.dir * 7; player.vx += Math.sin(player.h) * F.dir * 6; player.vz += Math.cos(player.h) * F.dir * 6; }   // missed: now it really tumbles
      flipImpact(F); player.vx *= 0.68; player.vz *= 0.68;
      if (sp > 11 && F.hits < 5) { F.vy = Math.max(2, -F.vy * 0.4); F.rollV *= 0.78; F.yawV *= 0.7; }
      else {   // out of energy: it drops onto its roof or its side, never back on its wheels
        F.down = true; F.vy = 0;
        let q = Math.round(F.roll / (Math.PI / 2)); if (((q % 4) + 4) % 4 === 0) q += F.dir; F.target = q * Math.PI / 2;
      }
    }
  } else {   // sliding to a stop, sparks then fire
    F.roll += (F.target - F.roll) * Math.min(1, 6 * dt); F.yaw += F.yawV * dt; F.yawV *= Math.exp(-2 * dt);
    const k = Math.exp(-1.8 * dt); player.vx *= k; player.vz *= k;
    if (sp > 4) for (let n = 0; n < 3; n++) emit(spark, player.x + (Math.random() - 0.5) * 3, 0.15, player.z + (Math.random() - 0.5) * 3, player.vx * 0.4 + (Math.random() - 0.5) * 6, 1 + Math.random() * 3, player.vz * 0.4 + (Math.random() - 0.5) * 6, 0.45, 0.24, 0);
    else F.rest += dt;
  }
  if (F.down || F.hits > 1) {   // smoke and flames from the wreck
    if (Math.random() < dt * 30) emit(smoke, player.x + (Math.random() - 0.5) * 2, 0.9, player.z + (Math.random() - 0.5) * 2, (Math.random() - 0.5) * 1.5, 2 + Math.random() * 2, (Math.random() - 0.5) * 1.5, 1.6, 0.9, 2.6);
    if (F.down && Math.random() < dt * 22) emit(flame, player.x + (Math.random() - 0.5) * 1.6, 0.7, player.z + (Math.random() - 0.5) * 1.6, 0, 1.5 + Math.random() * 1.5, 0, 0.45, 0.7, -0.3);
  }
  if (F.rest > 1.8 || F.t > 8) {   // back to the track, still damaged
    player.damage = Math.min(0.3, F.damage + 0.12); lastBack = -1e9;   // the crew patches it up: a wreck costs time, not the race
    repairCar(player.mesh);   // wheels back on
    if (!backOnTrack()) player.flip = null;
    flashWarn(`Car wrecked! Car ${carPct()}%`, 2200, true);
  }
}
function stepPlayer(dt) {
  if (player.fly) return stepFly(player, dt); if (player.out) { if (state.mode === 'racing' && (player.outT -= dt) <= 0) knockedOut(); return; }   // knocked out (no limit)
  const c = state.mode === 'racing' || state.mode === 'finished' ? inp() : {};
  const S = specOf(build), GT = GEAR_TOP.map(x => x * S.gearScale); if (NOLIM) GT[6] = Math.max(GT[6], player.flowTop * 1.15);   // sixth gear grows with you
  const fx = Math.cos(player.h), fz = -Math.sin(player.h), sx = Math.sin(player.h), sz = Math.cos(player.h);
  let vf = player.vx * fx + player.vz * fz, vl = player.vx * sx + player.vz * sz;
  const prevVf = vf, racing = state.mode === 'racing';
  if (state.mode === 'finished') { c.gas = false; c.brake = true; c.nitro = false; c.hand = false; }
  if (player.flip) { const held = tilt.on ? tilt.val : (c.left ? 1 : 0) - (c.right ? 1 : 0); for (const k of Object.keys(c)) c[k] = false; stepFlip(dt, held); }   // in the air: only the counter-steer counts
  const wreckVx = player.vx, wreckVz = player.vz;

  // --- nitro: hold NOS, or double-tap gas for a 3 s burst (then a 3 s gap). Long use heats the engine up; an overheat locks
  // nitro out for ~2-3 s (until the heat is back under OVERHEAT_RELEASE). ---
  if (player.heat >= 1) player.overheated = true; else if (player.overheated && player.heat < OVERHEAT_RELEASE) player.overheated = false;
  const nosOk = !player.overheated && racing;
  if (player.burstGap > 0) player.burstGap -= dt;
  const manualNos = !!c.nitro && nosOk && player.nitro > 0.01 && vf > -1;
  let burst = false;
  if (player.burstT > 0) {
    if (!nosOk || player.nitro <= 0.01) { player.burstT = 0; player.burstGap = BURST_GAP_S; }
    else { player.burstT -= dt; burst = true; if (player.burstT <= 0) { player.burstT = 0; player.burstGap = BURST_GAP_S; burst = false; } }
  }
  const wantNos = manualNos || burst;
  if (wantNos && !player.nitroOn) { beep(660, 0.25); buzz(40); }
  player.nitroOn = wantNos;
  if (manualNos) player.nitro = Math.max(0, player.nitro - 0.28 * dt); else if (burst) player.nitro = Math.max(0, player.nitro - 0.15 * dt);
  else if (racing) player.nitro = Math.min(1, player.nitro + NITRO_REGEN * dt);   // slow refill on its own
  const cool = player.overheated ? OVERHEAT_COOL : (Math.abs(vf) > 5 ? 0.1 : 0.06);
  player.heat = Math.max(0, Math.min(1.05, player.heat + (wantNos ? (manualNos ? 0.2 : 0.16) * (1 + 0.8 * S.boost) : -cool) * dt));

  // --- gearbox ---
  const gb = build.gearbox, sp0 = Math.abs(vf);
  let gf = 1, rpm;
  if (gb === 'cvt') {
    const tgt = sp0 < 2 && !c.gas ? 0.16 : 0.5 + 0.42 * Math.min(1, sp0 / 60) + (c.gas ? 0.06 : 0);   // (preview 20: standing still off the gas = idle; it held 3.7k before)
    player.rpm += (tgt - player.rpm) * Math.min(1, 4 * dt); rpm = player.rpm;
    gf = 1.12 * (1 - Math.max(0, sp0 - 40) / 200);
  } else {
    if (shiftReq && gb === 'manual') {
      const ng = Math.max(1, Math.min(6, player.gear + shiftReq));
      if (ng !== player.gear) {
        const over = sp0 / GT[ng] - 1;   // > 0: the lower gear forces the engine past its redline
        if (ng < player.gear && over > 0.15) moneyShift(over);
        player.gear = ng; player.shiftT = 0.12; buzz(14);   // (preview 30, idea 14) a short tick on every gear change
      }
    }
    shiftReq = 0;
    let r = sp0 / GT[player.gear];
    if (gb === 'auto') {
      if (r > 0.93 && player.gear < 6) { player.gear++; player.shiftT = 0.22; }
      else if (player.gear > 1 && sp0 < GT[player.gear - 1] * 0.62) { player.gear--; player.shiftT = 0.15; }
      r = sp0 / GT[player.gear];
    }
    player.shiftT = Math.max(0, player.shiftT - dt);
    gf = GEAR_MUL[player.gear] * S.gearTq * torque(r) * (player.shiftT > 0 ? 0 : 1);
    if (r > 1) { const k = 1 - Math.min(0.5, Math.min(1, r - 1) * 45 * dt / Math.max(20, sp0)); player.vx *= k; player.vz *= k; }  // engine braking when over-revving
    rpm = sp0 < 2 ? 0.16 + (c.gas ? 0.45 : 0) : Math.min(1.35, Math.max(0.14, r));   // > 1.05 only after a money shift
    player.rpm = rpm;
  }
  const thr = (c.gas || wantNos) ? 1 : 0;
  player.spool += (thr - player.spool) * Math.min(1, (thr ? 1 / S.lag : 3) * dt);   // turbo spool-up / lag

  updateDraft(dt);
  const dr = 1 + 0.07 * player.draft;   // slipstream: less air resistance right behind another car (local races only)
  const maxV = dr * (player.off && !NOLIM && realDrive() ? OFFROAD_MAX : (wantNos ? NITRO_MAX : MAX_SPEED)) * S.top * (player.overheated ? 0.88 : 1) * (1 - 0.1 * player.damage - (NOLIM ? 0 : 0.8) * player.damage ** 4) * (player.mesh && player.mesh.wheelsOff ? 0.95 : 1);
  const accel = (1 + 0.25 * player.draft) * (wantNos ? 62 : 30) * gf * S.accel * (1 + 0.45 * S.boost * player.spool) * (player.overheated ? 0.75 : 1) * (NOLIM ? 1 : 1 - 0.35 * player.damage - 0.6 * player.damage ** 4);   // engine 0% = dead: the car crawls to a stop (damage^4 keeps small damage gentle)
  if (thr && !(c.brake && vf >= 0)) vf += accel * PULL * punchAt(S, vf, maxV) * Math.max(0, 1 - vf / maxV) * dt * (vf < maxV ? 1 : 0);
  // MOTION: arcade handling, on purpose (the tyre model tried in 202 made the car slow in corners and hard to turn). Real physics takes over for
  // crashes (rigid boxes and impulses, physics.js), the body on its springs, and take-offs.
  const C = carSpec(build.car), ph = player.phys || (player.phys = PH.newState());
  if (state.mode === 'finished') vf = vf > 0 ? Math.max(0, vf - 12 * dt) : Math.min(0, vf + 20 * dt);   // after the flag: roll to a stop at the side, never reverse away
  else if (c.brake && c.gas && vf >= 0) vf = Math.max(0, vf - 45 * dt);   // both together: the brake wins and the car stands (first gear pulled harder than the brakes: it crept on at 43 km/h)
  else if (c.brake) vf += (vf > 0 ? -45 : -14) * dt;
  if (vf < -REVERSE_MAX) vf = -REVERSE_MAX;
  vf -= vf * (0.12 * (S.drag / 1.178) + S.roll) * dt;
  if (!c.gas && !c.brake && !wantNos) vf -= Math.sign(vf) * Math.min(Math.abs(vf), 6 * dt);
  // above what the car can hold (after a nitro boost): the extra speed bleeds off like air drag would, over a few seconds
  // (no limit: at 700 km/h that was three times as strong as the brake, just from letting go of the gas)
  if (vf > maxV) vf -= Math.min(NOLIM && !c.brake ? NL.lift * dt : 1e9, (vf - maxV) * Math.min(1, (wantNos ? 1 : 0.7) * dt));
  if (player.off && (NOLIM || realDrive())) vf -= NOLIM ? Math.sign(vf) * Math.min(Math.abs(vf), NL.dirt * dt) : vf * 0.8 * dt;
  // FLOW: flat out, on the road, no brake, no drift, no nitro, holding the top speed the car has now (not pulling any more):
  // the held top speed rises by FLOW_GAIN, each step slower than the last. It survives corners; a crash or going off the
  // road loses it. Nitro goes above it, and the extra then fades back to it (nitro speed is not earned speed).
  const flat = racing && thr && !c.brake && !player.off && !player.lockT && vf > 36 && !c.hand;
  // the earned speed holds (beats the drag); after a brake or a slow corner it comes back on the next straight, once the car is near its own top speed
  if (NOLIM) vf = stepNoLimit(S, c, vf, prevVf, maxV, thr, wantNos, dt);
  else if (flat && player.flowTop > 0 && (vf > player.flowTop - 8 || (vf > 0.72 * maxV && Math.abs(player.steer) < 0.3))) vf = Math.max(vf, Math.min(player.flowTop, prevVf + 3 / airOf(S) * dt));
  const atTop = !wantNos && (player.flowTop > 0 ? vf >= player.flowTop - 0.3 : vf > 0.72 * maxV && player.accel < 0.3);
  if (NOLIM) player.flowT = 0;
  else if (flat && atTop) {
    player.flowT += dt;
    const need = flowStep(S, player.flowN);
    if (player.flowT >= need) { player.flowT -= need; player.flowTop = (player.flowTop > 0 ? player.flowTop : vf) + FLOW_GAIN; player.flowN++; }
  } else if (!flat) player.flowT = 0;
  if (player.off && !NOLIM) {
    if (realDrive()) player.flowTop = 0;
    else {   // Normal: grass costs a share of the speed per second, the same on every computer; a short slip costs little
      const k = GRASS.keep ** dt, low = player.flowTop * k, road = player.flowTop > 0 ? Math.max(vf, Math.min(prevVf, player.flowTop)) : vf;   // (road: what the same moment on the road would leave; speed left over from nitro fades there too)
      if (prevVf > GRASS.floor) vf = thr && !c.brake && racing ? Math.max(GRASS.floor, Math.min(road, prevVf) * k) : Math.min(vf, prevVf * k); else if (vf > GRASS.floor) vf = GRASS.floor;
      if (player.flowTop) { player.flowN = Math.max(0, player.flowN - (player.flowTop - low) / FLOW_GAIN); player.flowTop = low > MAX_SPEED * S.top * 0.72 ? low : 0; }
    }
  }
  if (player.damage > 0.95) { player.flowTop = 0; player.deadT = (player.deadT || 0) + dt; if (player.deadT > 1.4 && !player.deadWarned) { player.deadWarned = true; flashWarn(mobile ? '🔧 ENGINE DEAD: 0% · ☰ to restart' : '🔧 ENGINE DEAD: 0% · hold R to restart', 3500, true); } } else player.deadT = 0;
  if (!player.flowTop) player.flowN = 0;
  player.braking = !!c.brake && vf > 1; player.throttle = thr;
  let target = (tilt.on ? tilt.val : PAD.on && PAD.val ? PAD.val : (c.left ? 1 : 0) - (c.right ? 1 : 0));   // only the driver steers: nothing else ever turns the wheel
  if (state.mode === 'finished') target = pullOver(player.x, player.z, player.h, player.idx, player.lat);   // after the flag: off the racing line
  if (realDrive() || tilt.on || state.mode === 'finished') {
    const calmer = !tilt.on && Math.abs(target) < Math.abs(player.steer) ? 1.6 : 1 / (1 + Math.max(0, sp0 - 35) / 70);   // keys are all or nothing: the faster you go the more gently the wheel turns in, and it always comes back quickly
    player.steer += (target - player.steer) * Math.min(1, (tilt.on ? 12 : 8 * calmer) * STEER_K[settings.steer || 'normal'] * dt);   // (preview 47, idea 35) steering response: Soft / Normal / Sharp
  } else player.steer = keySteer(target, dt);
  const sp = Math.abs(vf);
  player.lockT = Math.max(0, player.lockT - dt);
  const drift = (!!c.hand || player.lockT > 0) && sp > 14 && !player.off;
  // downforce grows with speed squared; very low ride at speed makes it flutter (porpoising)
  const real = realDrive(), porp = real ? S.porp * clamp01((sp - 40) / 16) : 0, ClEff = S.Cl * (1 + 0.35 * porp * Math.sin(simT * 21));
  const scrape = (player.off || player.onKerb) ? S.porp : 0;   // a low car bottoms out on the kerb / grass: sparks, and a little speed. (It was 3.5 for both: a slammed car on the kerb fell from 289 to 49 km/h
  // in half a second with the gas held, no crash and no word about it. To the owner it felt as if the up arrow had died: live log of 2026-12-26.)
  if (scrape > 0 && sp > 6) { if (!NOLIM) vf -= vf * (!player.off ? 0.06 : realDrive() ? 0.4 : 0) * scrape * dt; if (Math.random() < 0.5) emit(flame, player.x - fx * 0.5, 0.15, player.z - fz * 0.5, (Math.random() - 0.5) * 5, 1 + Math.random() * 2, (Math.random() - 0.5) * 5, 0.25, 0.35, 0.1); }
  // DRIFT BLEND: the slide does not switch on and off. It builds over ~0.12 s when the rear lets go and fades over ~0.4 s when you stop (grip comes back
  // gradually, so there is no snap), and every number below is a blend between "gripping" and "sliding" by driftAmt (0..1).
  player.driftAmt = (player.driftAmt || 0) + ((drift ? 1 : 0) - (player.driftAmt || 0)) * Math.min(1, (drift ? 16 : 2.6) * dt);
  const dA = player.driftAmt;
  // AFTER A CRASH (loose > 0) the tyres have let go for a moment: the car keeps the spin and the sideways speed the impact gave it
  player.loose = Math.max(0, (player.loose || 0) - dt); const slack = Math.min(1, player.loose * 2);
  if (!realDrive()) player.loose = 0;   // Normal: a knock never spins the car round
  ph.r *= Math.exp(-(player.loose > 0 ? 1.8 : 9) * dt);
  let yaw = player.steer * (1 - 0.6 * slack) * S.turn * 1.9 * Math.min(1, sp / 9) / (1 + (NOLIM ? Math.min(sp, 105) : sp) / ((realDrive() || tilt.on ? 70 : 109) * (1 + 0.8 * ClEff))) * (vf >= 0 ? 1 : -1) * (1 + 0.55 * dA);
  // a steady, controllable slide: the nose is gently pulled back toward where the car is really going (like a driver's counter-steer), less so
  // while you steer into the corner. Without it a slide at the wrong angle just spins out; with it you hold an angle with the steering.
  if (dA > 0.05 && sp > 8) yaw -= 0.4 * dA * (1 - 0.7 * Math.abs(player.steer)) * Math.max(-0.7, Math.min(0.7, Math.atan2(vl, Math.abs(vf))));
  player.yawV = yaw;
  { // the steered part turns the path with the car (part of the velocity stays in the old direction, or there would be no drifting) ...
    const a = yaw * dt, k0 = c.hand ? 0.4 : 0.1, k = k0 + (0.6 - k0) * dA, vl2 = vl * Math.cos(a) + vf * Math.sin(a), vf2 = vf * Math.cos(a) - vl * Math.sin(a);
    vl += k * (vl2 - vl); vf += k * (vf2 - vf);
    // ... the spin from a crash only turns the body: the car goes on in the direction it was thrown
    const b = ph.r * dt, l = vl * Math.cos(b) + vf * Math.sin(b); vf = vf * Math.cos(b) - vl * Math.sin(b); vl = l;
    if (!player.flip) player.h += a + b; }
  // sideways grip: while sliding, throttle holds the slide (the rear is pushed out), lifting off lets it straighten
  const gripDecay = (c.hand ? 3 : S.grip * (1 + ClEff * 0.55 * Math.min(2.2, (sp / 56) ** 2))) * (1 - 0.85 * slack), slideDecay = 1.6 * S.driftK * (thr ? 0.8 : 1.2);
  vl *= Math.exp(-(gripDecay + (slideDecay - gripDecay) * dA) * dt);
  if (NOLIM && dA > 0.03 && vf > 5 && Math.abs(vl) > vf * 0.84) { const v = Math.hypot(vf, vl); vf = v * 0.766; vl = Math.sign(vl) * v * 0.643; }   // never more than 40 degrees sideways: beyond that a held drift became a spin and the speed was gone
  if (NOLIM) { const k = holdDrift(c, thr, dA, Math.hypot(player.vx, player.vz), Math.hypot(vf, vl), dt); vf *= k; vl *= k; }
  const nfx = Math.cos(player.h), nfz = -Math.sin(player.h), nsx = Math.sin(player.h), nsz = Math.cos(player.h);
  player.vx = nfx * vf + nsx * vl; player.vz = nfz * vf + nsz * vl;
  if (player.flip) { player.vx = wreckVx; player.vz = wreckVz; ph.r = 0; }   // in a wreck only the ground and the rails slow the car
  player.x += player.vx * dt; player.z += player.vz * dt;
  player.vf = vf; player.slip = Math.abs(vl);
  player.accel += ((vf - prevVf) / Math.max(dt, 1e-3) - player.accel) * Math.min(1, 6 * dt);
  // what the springs feel (body roll and pitch): kept to figures a real car on slicks could reach
  ph.ax = Math.max(-20, Math.min(14, player.accel)); ph.ay = Math.max(-13, Math.min(13, yaw * sp * 0.25));
  if (dA > 0.4 && sp > 14 && !player.off && Math.random() < dt * 30 * dA) for (const side of [-0.8, 0.8]) emit(smoke, player.x - nfx * 1.6 + nsx * side, 0.25, player.z - nfz * 1.6 + nsz * side, player.vx * 0.3, 0.8, player.vz * 0.3, 0.6, 0.7, 2);

  // floor sparks: at speed the car is pressed onto the road (downforce) and the floor scrapes; low ride and big wings spark more
  if (racing && sp > 34 && !player.off) {
    const press = (sp - 34) / 20 * (0.3 + S.porp + Math.max(0, S.Cl - 0.6) * 0.8);
    for (let n = Math.random() < press * dt * 24 ? 5 + (Math.random() * 6 | 0) : 0; n > 0; n--) {
      const side = (Math.random() - 0.5) * 1.7, back = 1.5 + Math.random() * 0.6;
      emit(spark, player.x - nfx * back + nsx * side, 0.09, player.z - nfz * back + nsz * side, player.vx * 0.55 + (Math.random() - 0.5) * 5, 0.8 + Math.random() * 2.2, player.vz * 0.55 + (Math.random() - 0.5) * 5, 0.35 + Math.random() * 0.3, 0.24, 0);
    }
  }
  stepRoll(dt, S, sp, racing);
  // drift scoring -> fills nitro
  const sliding = sp > 14 && Math.abs(vl) > 4.5 && !player.off && !player.flip && state.mode === 'racing';
  if (sliding) {
    player.drifting = true; player.driftIdle = 0;
    player.driftScore += Math.abs(vl) * sp * 0.06 * player.driftCombo * dt;
    player.driftCombo = Math.min(5, player.driftCombo + 0.35 * dt);
    player.nitro = Math.min(1, player.nitro + 0.16 * dt);
  } else if (player.drifting || player.driftScore > 0) {
    player.driftIdle += dt;
    if (player.driftIdle > 0.9) {
      if (!player.off) { player.driftTotal += Math.round(player.driftScore); player.bestDrift = Math.max(player.bestDrift || 0, Math.round(player.driftScore)); if (player.driftScore > 60) beep(990, 0.12); }
      player.driftScore = 0; player.driftCombo = 1; player.drifting = false;
    }
  }

  // track position
  const { pts, tans, nors } = track;
  const [i, d] = nearestIdx(player.x, player.z, player.idx);
  let di = i - player.idx; if (di < -N / 2) di += N; if (di > N / 2) di -= N;
  player.idx = i; player.prog += di;
  player.off = d > HALF_W + 1.4; player.onKerb = d > HALF_W - 0.4 && !player.off;
  // (preview 54, idea 24) CORNER ALERT (optional, Options row): a soft tick + "⚠ Corner" when a sharp bend is ahead and you are fast and not braking
  if (settings.corner && state.mode === 'racing' && player.started && !state.paused) cornerAlert(i, Math.hypot(player.vx, player.vz));
  // (preview 41, idea 32) STUCK?: barely moving for 4 s while racing -> a hint to use back-on-track
  if (state.mode === 'racing' && player.started && !state.paused) { if (Math.hypot(player.vx, player.vz) < 1.5) { player.stillT = (player.stillT || 0) + dt; if (player.stillT > 4) { flashWarn(mobile ? 'Stuck? tap ↺ Reset' : 'Stuck? press T', 1200, false); } } else player.stillT = 0; }
  // (preview 30, idea 17) race summary numbers
  if (state.mode === 'racing' && player.started) { const sp = Math.hypot(player.vx, player.vz); if (sp > player.topSpd) player.topSpd = sp; player.dist = (player.dist || 0) + sp * dt; if (player.off) { player.offT += dt; player.dirty = true; } }
  // (preview 29, idea 1) WRONG WAY: facing against the track direction for more than 1.2 s while moving -> a clear warning (T / the button puts you back)
  { const spd = Math.hypot(player.vx, player.vz), dotT = Math.cos(player.h) * tans[i].x - Math.sin(player.h) * tans[i].z;
    if (state.mode === 'racing' && player.started && spd > 3 && dotT < -0.35) player.wrongT = (player.wrongT || 0) + dt; else player.wrongT = Math.max(0, (player.wrongT || 0) - dt * 3);
    if (player.wrongT > 1.2) { flashWarn(mobile ? '⛔ WRONG WAY · tap ↺' : '⛔ WRONG WAY · press T', 400, true); if (performance.now() - lastWrongBeep > 1500) { lastWrongBeep = performance.now(); beep(330, 0.12); } } }   // (preview 90, idea 111) soft low beep about every 1.5 s
  player.lat = (player.x - pts[i].x) * nors[i].x + (player.z - pts[i].z) * nors[i].z;

  // guard rail: the corner of the car that reaches furthest is stopped, with an impulse at that very point,
  // so a glancing blow scrapes and straightens the car while a square hit spins it
  player.hitT -= dt;
  const lim = BARRIER - 0.3;
  let worst = 0, hitX = 0, hitZ = 0, out = 0; const touching = [];
  for (const [f, w] of [[1, 1], [1, -1], [-1, 1], [-1, -1], [1, 0]]) {
    const cx = player.x + nfx * PH.HALF_LEN * f + nsx * PH.HALF_WID * w, cz = player.z + nfz * PH.HALF_LEN * f + nsz * PH.HALF_WID * w;
    const [k] = nearestIdx(cx, cz, player.idx), off = (cx - pts[k].x) * nors[k].x + (cz - pts[k].z) * nors[k].z;
    if (Math.abs(off) > lim) touching.push([cx, cz, Math.abs(off) - lim, Math.sign(off)]);
    if (Math.abs(off) - lim > worst) { worst = Math.abs(off) - lim; hitX = cx; hitZ = cz; out = Math.sign(off) * 1; player.railI = k; }
  }
  if (worst > 0) {
    { const near = touching.filter(t => t[3] === out && worst - t[2] < 0.12); hitX = near.reduce((v, t) => v + t[0], 0) / near.length; hitZ = near.reduce((v, t) => v + t[1], 0) / near.length; }
    const k = player.railI, dx = nors[k].x * out, dz = nors[k].z * out;
    player.x -= dx * worst; player.z -= dz * worst;
    const body = { x: player.x, z: player.z, vx: player.vx, vz: player.vz, r: ph.r, m: C.m };
    const res = PH.impulse(body, null, { nx: -dx, nz: -dz, px: hitX - dx * worst, pz: hitZ - dz * worst }, 0.3);
    player.vx = body.vx; player.vz = body.vz; ph.r = real ? Math.max(-6, Math.min(6, body.r)) : 0;
    const vn = res.speed;
    if (vn > (real ? 2.5 : 4) && player.hitT <= 0 && !(player.flip && !player.flip.hits)) {   // (not while it is still flying, before the first landing)
      player.hitT = 0.3; player.dirty = true; player.hits = (player.hits || 0) + 1; crash(Math.min(1, vn / 22)); buzz(vn > 10 ? [60, 30, 90] : 60);
      camera.userData.hit = Math.min(1, vn / 20); player.loose = Math.min(1.2, res.dvA * 0.12);
      jolt(player.mesh, -dx * res.dvA, -dz * res.dvA, player.h);
      for (let n = 0; n < 12; n++) emit(flame, hitX, 0.6, hitZ, (Math.random() - 0.5) * 14 - dx * 6, Math.random() * 6, (Math.random() - 0.5) * 14 - dz * 6, 0.35, 0.5, 0.2);
      for (let n = 0; n < Math.min(70, 18 + vn * 3); n++) emit(spark, hitX, 0.4 + Math.random() * 0.5, hitZ, (Math.random() - 0.5) * 16 - dx * 5 + player.vx * 0.4, 1 + Math.random() * 5, (Math.random() - 0.5) * 16 - dz * 5 + player.vz * 0.4, 0.7, 0.26, 0.1);
      damageCar(player.mesh, hitX, hitZ, res.dvA * 2.2, player.vx, player.vz);
      const broke = railHit(hitX, hitZ, k, out, vn);   if (broke > 0.12) wallBreak(broke);   // (205) the wall is damaged too
      if (broke > 0.2) for (let n = 0; n < 3 + broke * 9; n++) { const o = railChunk(); o.position.set(hitX, 0.5 + Math.random() * 0.6, hitZ); scene.add(o); debris.push({ obj: o, vx: -dx * (2 + Math.random() * 7) + player.vx * 0.35 + (Math.random() - 0.5) * 6, vy: 3 + Math.random() * 7, vz: -dz * (2 + Math.random() * 7) + player.vz * 0.35 + (Math.random() - 0.5) * 6, wx: (Math.random() - 0.5) * 14, wz: (Math.random() - 0.5) * 14, roll: false, life: 4 }); }
      if (broke) for (let n = 0; n < 6 + broke * 22; n++) emit(dust, hitX, 0.5, hitZ, -dx * Math.random() * 5 + player.vx * 0.2 + (Math.random() - 0.5) * 4, 0.6 + Math.random() * 2.5, -dz * Math.random() * 5 + player.vz * 0.2 + (Math.random() - 0.5) * 4, 1.1, 0.9, 2.4);
      const d = Math.min(hitCap(), (realDrive() ? 0.6 : 0.3) * PH.crashDamage(res.dvA), Math.max(0, maxHurt() - player.damage));   // (one hit never costs more than 15% of the engine)
      if (d > 0.01) { player.damage = Math.min(1, player.damage + d); flashWarn(`💥 Hit the rail at ${Math.round(vn * 3.6)} km/h! Car ${carPct()}%`, 1500, true); }
    }
    if ((vn < 9 || !real) && !player.flip) {   // a glancing touch: the car lines up with the rail instead of sticking to it
      const df = angDiff(Math.atan2(-tans[k].z, tans[k].x), player.h); if (Math.abs(df) < Math.PI / 2) player.h += df * Math.min(1, 5 * dt); }
    if (!player.flip) bigCrash(res.dvA, dx * nsx + dz * nsz);
    const slide = Math.hypot(player.vx, player.vz);   // scraping along the rail: a stream of sparks and the paint wears
    if (slide > 8) {
      for (let n = 0; n < 3; n++) emit(spark, hitX, 0.35 + Math.random() * 0.3, hitZ, -player.vx * 0.3 + (Math.random() - 0.5) * 6, 0.5 + Math.random() * 3, -player.vz * 0.3 + (Math.random() - 0.5) * 6, 0.5, 0.2, 0.05);
      if (player.mesh) scuff(player.mesh, Math.min(0.02, slide * 0.008 * dt));
    }
  }

  // lap logic
  if (state.mode === 'racing') {
    if (!player.started && player.prog >= 0) { player.started = true; player.lapStart = state.raceTime; }
    if (player.prog >= (player.lap + 1) * N) {
      const lt = state.raceTime - player.lapStart, prevBest = player.best; player.lapStart = state.raceTime;
      const clean = !player.dirty; player.dirty = false; (player.laps || (player.laps = [])).push({ t: lt, clean });   // (preview 32, ideas 9 + 11) clean lap badge, lap list
      if (player.best == null || lt < player.best) player.best = lt;
      const saved = store.get(bestKey(track.idx), null); let rec = false;
      if (saved == null || lt < saved) { store.set(bestKey(track.idx), lt); player.newRecord = true; savedBestStale = true; rec = saved != null; }
      player.lap++; beep(880); buzz(rec ? [30, 40, 30, 40, 80] : [30, 40, 30]);   // (preview 58, idea 46) a longer buzz for a new personal best lap   // (preview 30, idea 14) lap done
      if (player.lap < LAPS) lapBanner(player.lap, lt, prevBest == null ? null : lt - prevBest, rec, clean, player.lap === LAPS - 1);
      if (player.lap >= LAPS) finish();
    }
  }
}

// steering that takes a finished car to the edge of the road (the side it is nearer to), so it is not parked on the racing line
function pullOver(x, z, h, idx, lat) {
  const { pts, nors } = track, k = (idx + 10) % N, side = (lat >= 0 ? 1 : -1) * (HALF_W - 2.2);
  const tx = pts[k].x + nors[k].x * side, tz = pts[k].z + nors[k].z * side;
  return Math.max(-1, Math.min(1, angDiff(Math.atan2(-(tz - z), tx - x), h) * 2.5));
}
// (no limit) you are out: no time, no best time, no win; the rivals race on behind the result
function knockedOut() {
  keySend(); perfSend(); logEvent('race_finish', { secs: Math.round(state.raceTime), out: true });
  state.mode = 'finished'; player.finished = true; player.finishT = null; state.finishAt = performance.now(); showLocalResults(); stinger([392, 330, 262, 196], 0.14);
}
function finish(last = false) {   // last: all rivals are out (no limit). That is a win, but not a time to beat
  player.last = last;
  keySend(); perfSend(); logEvent('race_finish', { secs: Math.round(state.raceTime) });
  state.mode = 'finished'; player.finished = true; player.finishT = state.raceTime; state.finishAt = performance.now();
  if ((mp.on || mp.reconnecting) && mp.inRace) { sendState(true); mpSend({ t: 'finish', lap: player.lap, ct: Math.round(state.raceTime * 1000) / 1000 }); msg('Finished!', `${fmt(state.raceTime)}<br>Waiting for your friends to finish`); beep(1200, 0.4); return; }
  const prev = store.get('race:' + track.idx, null); player.prevRace = prev;   // (preview 29, idea 4) shown on the results as the delta
  player.record = player.newRecord;
  if (!last && (prev == null || state.raceTime < prev)) { store.set('race:' + track.idx, state.raceTime); player.record = true; }
  showLocalResults();
  stinger([784, 988, 1175, 1568], 0.09);   // (preview 83, idea 81)
}
// local race: cars that finished, by finish time, then the others by how far they got
// (preview 34, idea 19, performance) the HUD asked for the order three times per frame (rank twice + the timing tower), each time building
// the rows and sorting them; now the HUD shares ONE sorted list per frame. The results card still sorts fresh (the finish happens mid-frame).
let frameId = 0, stBuilt = 0, stCache = null, stCacheId = -1;
function standingsHud() { if (stCacheId !== frameId || !stCache) { stCache = standings(); stCacheId = frameId; } return stCache; }
function standings() {
  stBuilt++;
  const all = [{ me: true, name: 'You', color: '#ff3030', t: player.finished ? player.finishT : null, p: player.out ? player.outAt : player.prog, out: !!player.out },
    ...ais.map((a, k) => ({ name: AI_NAMES[k], color: '#' + AI_COLORS[k].toString(16).padStart(6, '0'), t: a.finished ? a.finishT : null, p: a.prog, out: !!a.out }))];
  return all.sort((a, b) => ((a.t == null) !== (b.t == null) ? (a.t == null ? 1 : -1) : a.t != null ? a.t - b.t : b.p - a.p));
}
// (preview 16) PODIUM: the top three on steps (2nd - 1st - 3rd) above the results table, rising in once per race; confetti when you win.
// Plain HTML/CSS. The table under it keeps updating as the rivals finish; the podium shows "racing…" for a car still on track.
let podiumRace = -1, raceNo = 0;
function podiumHtml(st, race) {   // st: the drivers in order { name, color, me, t }
  const top = [st[1], st[0], st[2]], cls = ['p2', 'p1', 'p3'], anim = podiumRace !== race; podiumRace = race;
  const steps = top.map((r, k) => r ? `<div class="pd ${cls[k]}${r.me ? ' me' : ''}"><i class="dot" style="background:${r.color}"></i><b>${r.name}${r.out ? ' (out)' : ''}</b><div class="blk">${cls[k][1]}</div></div>` : '').join('');
  const conf = st[0] && st[0].me && anim ? `<div class="confetti">${Array.from({ length: 18 }, (_, i) => `<i style="left:${(i * 37) % 100}%;background:${['#ffd54f', '#4fc3ff', '#ff5252', '#66ff99'][i % 4]};animation-delay:${(i % 6) * 0.12}s"></i>`).join('')}</div>` : '';
  return `<div class="podium${anim ? ' rise' : ''}">${steps}${conf}</div>`;
}
// (preview 45, idea 33) PROFILE STATS on the start menu: local races, wins, podiums (saved; online races are not counted)
let profileRace = -1;
function recordProfile(place) {
  if (profileRace === raceNo) return; profileRace = raceNo;
  const p = store.get('profile', { races: 0, wins: 0, podiums: 0 }); store.set('last', { place, t: player.finishT, track: track.theme.name }); store.set('streak', place === 1 ? (store.get('streak', 0) || 0) + 1 : 0); /* (preview 102, idea 146) wins in a row */ p.races++; if (place === 1) p.wins++; if (place <= 3) p.podiums++; if (!NOLIM) { const t = Math.round(player.topSpd * 3.6); if (t > (p.top || 0)) p.top = t; }   // (preview 91, idea 108) record top speed, stored in km/h
  store.set('profile', p);
  if (p.races === 1) $hamb.classList.add('hint');   // (preview 113, idea 176) after the very first race the ☰ button pulses until it is opened
}
// the finish card, the same for a race alone and online: your place, the podium, three numbers, one sentence, what to do next
function finishCard({ title, pair, place, where, order, stats = [], note = '', buttons = [], race }) {
  msg(title || (place === 1 ? 'You won!' : place ? `${ord(place)} place` : 'Race over'), `<p class="where">${where}</p>${podiumHtml(order, race)}${stats.length ? `<dl class="nums">${stats.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>` : ''}${note ? `<p class="note">${note}</p>` : ''}${buttons.length ? `<div class="btns${pair ? ' pair' : ''}">${buttons.map((b, i) => `<button type="button" id="${b[0]}" class="${i ? 'alt' : 'pri'}">${b[1]}</button>`).join('')}</div>` : ''}`, true);
  for (const [id, , act] of buttons) document.getElementById(id).onclick = act;
}
function raceNote() {   // the one thing worth saying about this race
  const prev = player.prevRace, d = prev == null ? null : player.finishT - prev;
  return player.record || (d != null && d < 0) ? '<b>New personal best!</b>' : d == null ? 'Your first finish here. Now beat your own time.' : `${d.toFixed(2)} seconds slower than your best`;
}
function showLocalResults() {
  const next = nextTrack(), out = player.out, last = player.last, again = ['retry', 'Race again', () => resetRace(track.idx)];
  finishCard({ title: out ? 'Knocked out' : last ? 'Last one standing' : '', pair: out, place: rank(), where: out ? `${ord(rank())} place. ${player.outBy} hit you while it was on fire` : last ? 'You won! All your rivals are out' : `${track.theme.name}, ${LAPS} ${LAPS === 1 ? 'lap' : 'laps'}`, order: standings(), race: raceNo, note: out || last ? '' : raceNote(),
    stats: [out ? ['You lasted', fmt(player.outClock)] : ['Your time', fmt(player.finishT)], ['Best lap', fmt(player.best)], ['Top speed', `${Math.round(player.topSpd * 3.6 * UNIT_K())} ${UNIT_NAME()}`]],
    buttons: [...(out ? [['again', again[1], again[2]]] : next === track.idx ? [again] : [['again', `Next track: ${THEMES[next].name}`, () => resetRace(next)], again]), ['tomenu', 'Main menu', () => openMenu()]] });
  $msg.classList.toggle('win', !out && rank() <= 3);   // (preview 24) top three: the card moves right so the crown over the car stays in view
  recordProfile(rank());
  if (!out) winStart(rank());   // (preview 24) 1st gold / 2nd silver / 3rd bronze crown over the car (+ fireworks for 1st); 4th and below: only the orbit
}

// ---------- crash damage: dents + scratches, parts that fly off (mirror, front lip, wing, a whole wheel) ----------
const debris = [];
const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _dq = new THREE.Quaternion();
function partsOf(car) {   // lazily find the detachable parts of one car
  if (car.parts) return car.parts;
  const inner = car.inner, at = o => inner.worldToLocal(o.getWorldPosition(new THREE.Vector3()));
  car.updateMatrixWorld(true);
  const named = n => inner.getObjectByName(n);
  const wheels = [1, 2, 3, 4].map(d => { const ps = car.wheels.filter(w => w.mesh.name.endsWith(String(d))); const c = ps.length ? at(ps[0].piv) : null; return { ps, x: c ? c.x : 0, z: c ? c.z : 0, off: false }; }).filter(w => w.ps.length);
  const mid = o => inner.worldToLocal(new THREE.Box3().setFromObject(o).getCenter(new THREE.Vector3()));   // part origins sit at the car centre: use the shape's centre
  const one = n => { const o = named(n); return o ? [{ o, p: mid(o) }] : []; };
  car.parts = { mirrors: [...one('mir1'), ...one('mir2'), ...one('mst1'), ...one('mst2')], lip: one('lipf'), wing: [...one('wing'), ...one('wing_s1'), ...one('wing_s2')], wheels,
    dentable: ['body', 'roof', 'lipf', 'grille'].map(named).filter(o => o && o.isMesh) };
  return car.parts;
}
function flyOff(car, objs, vx, vz, up, roll) {   // detach: hide the part on the car, throw a copy of it
  for (const o of objs) {
    if (!o.visible || o.userData.lost) continue;
    o.updateMatrixWorld(true);
    const c = o.clone(true); o.getWorldPosition(c.position); o.getWorldQuaternion(c.quaternion); o.getWorldScale(c.scale);
    c.traverse(m => { if (m.isMesh) m.castShadow = true; });
    scene.add(c); o.visible = false; o.userData.lost = true;
    debris.push({ obj: c, vx: vx + (Math.random() - 0.5) * 3, vy: up * (0.7 + Math.random() * 0.6), vz: vz + (Math.random() - 0.5) * 3, wx: roll ? 0 : (Math.random() - 0.5) * 9, wz: roll ? 14 : (Math.random() - 0.5) * 9, roll, life: 7, y0: c.position.y });
  }
}
function dent(car, wx, wz, depth) {   // push the bodywork in around the contact point (each car gets its own copy of the geometry)
  const cx = car.position.x, cz = car.position.z;
  for (const m of partsOf(car).dentable) {
    if (!m.visible) continue;
    if (!m.userData.origGeo) {
      m.userData.origGeo = m.geometry; m.geometry = m.geometry.clone();
      const nrm = m.geometry.attributes.normal;   // the model stores normals compactly (int8): recomputing them needs floats
      if (nrm && !(nrm.array instanceof Float32Array)) { const f = new Float32Array(nrm.count * 3); for (let i = 0; i < nrm.count; i++) { f[i * 3] = nrm.getX(i); f[i * 3 + 1] = nrm.getY(i); f[i * 3 + 2] = nrm.getZ(i); } m.geometry.setAttribute('normal', new THREE.BufferAttribute(f, 3)); }
    }
    m.updateMatrixWorld(true);
    const s = m.getWorldScale(_w).x || 1, R = 1.0 / s, D = depth / s;
    const p = m.worldToLocal(_v.set(wx, 0.65, wz)).clone(), ctr = m.worldToLocal(new THREE.Vector3(cx, 0.65, cz));
    const pos = m.geometry.attributes.position; let moved = false;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i), d = Math.hypot(x - p.x, y - p.y, z - p.z);
      if (d >= R) continue;
      const k = D * (1 - d / R) ** 2, ix = ctr.x - x, iy = ctr.y - y, iz = ctr.z - z, L = Math.hypot(ix, iy, iz) || 1;
      pos.setXYZ(i, x + ix / L * k, y + iy / L * k * 0.4, z + iz / L * k); moved = true;
    }
    if (moved) { pos.needsUpdate = true; m.geometry.computeVertexNormals(); }
  }
}
function scuff(car, amt) {   // scratches: the paint goes duller / darker with every hit
  for (const m of car.paint) { if (!m.userData.base) m.userData.base = { c: m.color.clone(), r: m.roughness }; m.color.lerp(_SCUFF, amt); m.roughness = Math.min(1, m.roughness + amt * 0.6); }
}
const _SCUFF = new THREE.Color(0x3a3a3a);
// one hit on `car` at world point (px, pz), closing speed `power` (u/s); (vx, vz) = the car's velocity (debris keeps it)
function damageCar(car, px, pz, power, vx, vz) {
  if (!car || power < 3) return;
  bodyLod(car, false);   // dents always go into the car's own body, never into the shared light one
  const P = partsOf(car); car.updateMatrixWorld(true);
  const loc = car.inner.worldToLocal(_v.set(px, 0.6, pz)), front = loc.x, side = loc.z;   // model: +x = nose, z = sideways
  // the contact point is pulled onto the bodywork (it used to sit just outside the car, which left only a faint dent)
  { const q = car.inner.localToWorld(_v.set(Math.max(-2.1, Math.min(2.1, front)), loc.y, Math.max(-0.9, Math.min(0.9, side)))); px = q.x; pz = q.z; }
  car.hits = (car.hits || 0) + power;
  dent(car, px, pz, Math.min(0.22, 0.02 + power * 0.009));
  scuff(car, Math.min(0.25, power * 0.012));
  for (let k = 0; k < Math.min(30, 8 + power * 1.5); k++) emit(spark, px, 0.5, pz, (Math.random() - 0.5) * 10 + vx * 0.5, 1 + Math.random() * 3, (Math.random() - 0.5) * 10 + vz * 0.5, 0.6, 0.24, 0.1);
  const out = (dx, dz) => { const d = _w.set(dx, 0, dz).applyQuaternion(car.getWorldQuaternion(_dq)); return [vx + d.x * 6, vz + d.z * 6]; };
  if (power > 8 && Math.abs(front) < 1.4) {   // side swipe: the mirror on that side snaps off
    const m = P.mirrors.filter(x => Math.sign(x.p.z) === Math.sign(side)); if (m.length) flyOff(car, m.map(x => x.o), ...out(0, Math.sign(side)), 4, false);
  }
  if (power > 11 && front > 1.2 && P.lip.length) flyOff(car, P.lip.map(x => x.o), ...out(1, 0), 5, false);        // nose hit: front lip / splitter flies off
  if (power > 11 && front < -1.2 && P.wing.length) { flyOff(car, P.wing.map(x => x.o), ...out(-1, 0), 6, false); }   // rear hit: the wing goes
  if (power > 16 && car.hits > 30) {   // a big hit on a corner that has taken a beating: the wheel comes off and rolls away
    const w = P.wheels.filter(x => !x.off && Math.sign(x.z) === Math.sign(side) && Math.sign(x.x) === Math.sign(front || 1))[0];
    if (w && P.wheels.filter(x => x.off).length < 2) {
      w.off = true; flyOff(car, w.ps.map(p => p.piv), ...out(0, Math.sign(side)), 3, true);
      car.rotation.order = 'YXZ'; car.sagX = (car.sagX || 0) + 0.07 * Math.sign(w.z); car.sagZ = (car.sagZ || 0) - 0.045 * Math.sign(w.x);
      car.wheelsOff = (car.wheelsOff || 0) + 1; car.rotation.x = car.sagX; car.rotation.z = car.sagZ;   // that corner sags
    }
  }
}
function repairCar(car) {
  if (!car) return;
  bodyLod(car, false);
  if (car.parts) {
    for (const m of car.parts.dentable) if (m.userData.origGeo) { m.geometry.dispose(); m.geometry = m.userData.origGeo; delete m.userData.origGeo; }
    for (const w of car.parts.wheels) w.off = false;
  }
  car.inner.traverse(o => { if (o.userData.lost) { o.userData.lost = false; o.visible = true; } });
  for (const m of car.paint) if (m.userData.base) { m.color.copy(m.userData.base.c); m.roughness = m.userData.base.r; delete m.userData.base; }
  car.hits = 0; car.hurt = 0; car.wheelsOff = 0; car.sagX = 0; car.sagZ = 0; car.rotation.x = 0; car.rotation.z = 0;
}
function stepDebris(dt) {
  for (let i = debris.length - 1; i >= 0; i--) {
    const d = debris[i], o = d.obj;
    d.life -= dt; d.vy -= 22 * dt;
    o.position.x += d.vx * dt; o.position.y += d.vy * dt; o.position.z += d.vz * dt;
    if (d.roll) { o.rotateZ(-Math.hypot(d.vx, d.vz) * dt / 0.36); } else { o.rotation.x += d.wx * dt; o.rotation.z += d.wz * dt; }
    const floor = d.roll ? 0.36 : 0.08;
    if (o.position.y < floor) {   // bounce, scrape to a stop
      o.position.y = floor; d.vy = Math.abs(d.vy) > 2 ? -d.vy * 0.35 : 0;
      const fr = Math.exp(-(d.roll ? 0.8 : 3) * dt); d.vx *= fr; d.vz *= fr; d.wx *= fr; d.wz *= fr;
    }
    if (d.life < 0) { scene.remove(o); debris.splice(i, 1); }
  }
}
function clearDebris() { for (const d of debris) scene.remove(d.obj); debris.length = 0; }

// ---------- car-to-car contact ----------
// Cars are circles of radius CAR_R. On overlap both are pushed apart and exchange an impulse along the line between them
// (restitution BUMP_E), split by mass. Changes the player's car directly (incl. a yaw jolt: the car loses its balance)
// and returns the other car's share, or null.
const CAR_R = 1.8, BUMP_E = 0.25, PLAYER_MASS = 1.15;   // about the same weight: the rammer loses speed too
function carContact(ox, oz, ovx, ovz, mSelf, mOther) {
  const dx = player.x - ox, dz = player.z - oz, dist = Math.hypot(dx, dz);
  if (dist >= 2 * CAR_R || dist < 0.01) return null;
  const nx = dx / dist, nz = dz / dist, over = 2 * CAR_R - dist, inv = 1 / mSelf + 1 / mOther;
  player.x += nx * over * (1 / mSelf) / inv; player.z += nz * over * (1 / mSelf) / inv;   // separate, the lighter car moves more
  const vrel = (player.vx - ovx) * nx + (player.vz - ovz) * nz;
  let j = 0;
  if (vrel < 0) {
    j = -(1 + BUMP_E) * vrel / inv; const dvx = nx * j / mSelf, dvz = nz * j / mSelf;
    player.vx += dvx; player.vz += dvz;
    // yaw jolt: the push lands at the contact point, off the centre of mass -> the car twists (front/rear hit, left/right push)
    const fx = Math.cos(player.h), fz = -Math.sin(player.h), lever = -(nx * fx + nz * fz) * CAR_R, side = dvx * -Math.sin(player.h) + dvz * -Math.cos(player.h);
    if (realDrive()) player.kick = Math.max(-0.6, Math.min(0.6, (player.kick || 0) + lever * side * 0.03));
  }
  const power = Math.max(0, -vrel);
  if (power > 5) { if (!NOLIM) player.flowTop = 0; }   // a real knock costs the earned speed
  if (power > 2 && player.hitT <= 0) { player.hitT = 0.3; crash(Math.min(1, 0.25 + power / 25)); camera.userData.hit = Math.min(0.5, 0.15 + power / 60); }
  const co = -over * (1 / mOther) / inv;
  return { dvx: -nx * j / mOther, dvz: -nz * j / mOther, cx: nx * co, cz: nz * co, power, nx, nz };
}

// contact bookkeeping per pair of cars (o = the other car): damage when a contact starts, or on a clearly harder new impact
// while still touching; o.touch counts down from TOUCH_S after the last frame of contact
const TOUCH_S = 0.35;
function newImpact(o, power) {
  const fresh = !(o.touch > 0) || power > (o.touchP || 0) + 6;
  o.touchP = fresh ? power : Math.max(o.touchP || 0, power) * 0.98; o.touch = TOUCH_S;
  return fresh;
}
// ---------- (202) specs, the speed each corner allows, and box-to-box crashes ----------
const carSpec = i => PH.specFor((CARS[i] || CARS[0]).id);
// the body rocks on its springs after a hit: (dvx, dvz) is the change of velocity in the world
function jolt(mesh, dvx, dvz, h) {
  if (!mesh) return;
  const s = mesh.susp || (mesh.susp = { roll: 0, vroll: 0, pitch: 0, vpitch: 0, hop: 0, vhop: 0 });
  const f = dvx * Math.cos(h) - dvz * Math.sin(h), r = dvx * Math.sin(h) + dvz * Math.cos(h), k = 0.16;
  s.vpitch += Math.max(-2, Math.min(2, f * k)); s.vroll += Math.max(-2.5, Math.min(2.5, -r * k * 1.3)); s.vhop += Math.min(2.5, Math.hypot(dvx, dvz) * 0.12);
}
function springStep(mesh, C, ax, ay, dt) {
  const s = mesh.susp || (mesh.susp = { roll: 0, vroll: 0, pitch: 0, vpitch: 0, hop: 0, vhop: 0 });
  // heavy cars sway slower; tall cars are less damped and roll further (ride frequency about 2 to 3 Hz)
  const w = 2 * Math.PI * (2.9 - (C.m - 950) / 1045), z = Math.max(0.22, Math.min(0.55, 0.3 + (0.46 - C.H) * 1.2));
  const rollT = Math.max(-0.11, Math.min(0.11, ay * C.H * 0.010)), pitchT = Math.max(-0.07, Math.min(0.07, ax * C.H * 0.006));
  const n = Math.ceil(dt * 120) || 1, h = dt / n;
  for (let i = 0; i < n; i++) {
    s.vroll += (w * w * (rollT - s.roll) - 2 * z * w * s.vroll) * h; s.roll += s.vroll * h;
    s.vpitch += (w * w * (pitchT - s.pitch) - 2 * z * w * s.vpitch) * h; s.pitch += s.vpitch * h;
    s.vhop += (-w * w * 1.6 * s.hop - 2 * z * w * 1.26 * s.vhop) * h; s.hop += s.vhop * h;
  }
  return s;
}
// Two boxes that move: at 230 km/h of difference and 20 pictures a second they overlap by 3 m at once, and the shortest way out is then sideways: no crash at all.
// So go back along the way of this picture to the moment of the first touch, and take the direction of the hit from there.
function sweepContact(A, B, dt) {
  const rx = (A.vx - B.vx) * dt, rz = (A.vz - B.vz) * dt, way = Math.hypot(rx, rz);
  if (way < 0.4 || Math.hypot(A.x - B.x, A.z - B.z) > way + 6) return PH.boxContact(A, B);
  const n = Math.min(40, Math.ceil(way / 0.25)), at = k => PH.boxContact({ ...A, x: A.x - rx * k / n, z: A.z - rz * k / n }, B);
  if (at(n)) return PH.boxContact(A, B);   // they touched before this picture already
  for (let k = n - 1; k >= 0; k--) { const c = at(k); if (c) { c.depth += Math.max(0, -(rx * c.nx + rz * c.nz)) * k / n; return c; } }
  return null;
}
function crashPair(a, b, pa, pb) {   // two AI cars
  const A = aiBody(a, pa), B = aiBody(b, pb), ct = PH.boxContact(A, B);
  if (!ct) return;
  aiPush(a, pa, ct.nx * ct.depth / 2, ct.nz * ct.depth / 2); aiPush(b, pb, -ct.nx * ct.depth / 2, -ct.nz * ct.depth / 2);
  const res = PH.impulse(A, B, ct);
  if (res.speed <= 0) return;
  aiHit(a, pa, A, res.dvA, ct, res.speed > 3); aiHit(b, pb, B, res.dvB, ct, res.speed > 3);
}
const aiAxes = i => { const { tans, nors } = track; return { tx: tans[i].x, tz: tans[i].z, nx: nors[i].x, nz: nors[i].z }; };
const aiBody = (a, p) => ({ x: a.x, z: a.z, h: a.h, vx: p.tx * a.speed + p.nx * (a.vlat || 0), vz: p.tz * a.speed + p.nz * (a.vlat || 0), r: a.spin || 0, m: carSpec(a.car).m });
function aiPush(a, p, dx, dz) { a.x += dx; a.z += dz; a.lat += dx * p.nx + dz * p.nz; a.prog += (dx * p.tx + dz * p.tz) / track.spacing; }
function aiHit(a, p, body, dv, ct, fresh, mine = false) {   // mine: you hit it (CR6), not another rival
  jolt(a.mesh, body.vx - (p.tx * a.speed + p.nx * (a.vlat || 0)), body.vz - (p.tz * a.speed + p.nz * (a.vlat || 0)), a.h);
  a.speed = Math.max(-5, body.vx * p.tx + body.vz * p.tz); a.vlat = body.vx * p.nx + body.vz * p.nz; a.spin = Math.max(-6, Math.min(6, body.r));
  if (!fresh) return;
  damageCar(a.mesh, ct.px, ct.pz, dv * 2.6, p.tx * a.speed, p.tz * a.speed);
  a.mesh.hurt = Math.min(1, (a.mesh.hurt || 0) + PH.crashDamage(dv));
  if (dv > 1.5) a.stun = Math.max(a.stun || 0, Math.min(mine ? 3 : 2.6, dv * (mine ? 0.3 : 0.25)));
  if (mine && dv > 1.5) a.daze = a.dazeOf = Math.max(a.daze || 0, Math.min(5, 0.4 + dv * 0.38));   // the time after that in which the driver fights for control
}
// ---------- (205) NO LIMIT from 400 km/h on: the car burns, and a car that is driven into is KNOCKED OUT (a rival by you, you by a burning rival): over the wall, burning, losing parts, and an explosion in the sky.
// It is out for the rest of the race (a.out; a.prog far below zero = last everywhere). ----------
const WILD = 400 / 3.6;
const KO = { fwd: 1.2, side: 23, up: 21, t: 1.65 };   // forward (times your speed), to the side and up in m/s, seconds until it bursts: it stays in your picture all the way
const flyUp = new THREE.Vector3();
// it leaves to the side on which it comes down farther from the road, so that you see it go up and burst in front of you. (vx, vz) = its speed along the road
function throwOff(o, vx, vz, p) {
  const away = s => { let d = 1e9; const x = o.x + (vx + p.nx * s * KO.side) * KO.t, z = o.z + (vz + p.nz * s * KO.side) * KO.t; for (let i = 0; i < N; i += 4) d = Math.min(d, Math.hypot(track.pts[i].x - x, track.pts[i].z - z)); return d; };
  const side = away(1) > away(-1) ? 1 : -1, turn = Math.random() < 0.5 ? -1 : 1;
  o.fly = { y: 0, vy: KO.up + Math.random() * 2, vx: vx + p.nx * side * KO.side, vz: vz + p.nz * side * KO.side, rx: 0, ry: o.h, rz: 0, wx: side * (7 + Math.random() * 5), wy: turn * (2 + Math.random() * 3), wz: turn * (6 + Math.random() * 5), t: 0, lost: 0 };
  o.out = true; crash(1); buzz([80, 40, 120]); camera.userData.hit = 0.9; flyAway(side * (Math.sin(player.h) * p.nx + Math.cos(player.h) * p.nz), 2.3);   // heard on the side it flies to
  for (let n = 0; n < 60; n++) emit(n % 3 ? spark : flame, o.x, 0.6 + Math.random(), o.z, vx * 0.75 + (Math.random() - 0.5) * 26, 2 + Math.random() * 14, vz * 0.75 + (Math.random() - 0.5) * 26, 0.7, n % 3 ? 0.3 : 0.8, 0.2);
}
const outPlace = () => -1010 + ais.filter(o => o.out).length;   // behind everybody who still drives; who goes out later is placed higher
function launch(a, p) {   // a rival goes out
  a.prog = outPlace(); throwOff(a, player.vx * KO.fwd, player.vz * KO.fwd, p);   // (much faster than you)
  a.speed = 0; a.touch = 0; a.stun = 0; a.vlat = 0; a.spin = 0; a.yaw = 0; player.vx *= 0.985; player.vz *= 0.985;
  damageCar(a.mesh, player.x, player.z, 24, a.fly.vx, a.fly.vz); damageCar(player.mesh, a.x, a.z, 9, player.vx, player.vz); player.damage = Math.max(player.damage, Math.min(maxHurt(), player.damage + 0.05)); player.dirty = true; player.cheerT = performance.now() + 4500;
  flashWarn(`💥 KNOCKOUT! ${CARS[a.car].name} is out of the race`, 2600, false);
}
// Two cars touch: who drives into whom? Only the speed of each TOWARDS the other counts (n points from the rival to you), so a car hit from behind is never the one that did it.
const rivalHitsMe = (A, B, ct, slideX, slideZ) => (B.vx + slideX) * ct.nx + (B.vz + slideZ) * ct.nz > 1 - (A.vx * ct.nx + A.vz * ct.nz);
// (owner, 2026-12-26) a burning rival that drives into you throws YOU out. The camera stays on the road and watches; after the explosion comes the result.
let koCam = null;
function knockMe(a, p) {
  player.outAt = outPlace(); player.outClock = state.raceTime; koCam = { s: player.prog - 8 / track.spacing, v: Math.max(25, a.speed * 0.98), y: 2.5 }; if (player.mesh) player.mesh.visible = true;   // (hidden in the bumper view)
  throwOff(player, p.tx * a.speed * 0.95, p.tz * a.speed * 0.95, p); damageCar(player.mesh, a.x, a.z, 24, player.fly.vx, player.fly.vz); a.speed *= 0.985;
  player.outBy = CARS[a.car].name; Object.assign(player, { vx: 0, vz: 0, vf: 0, damage: 1, nitroOn: false, burning: false, drifting: false, slip: 0, throttle: 0, driftAmt: 0, kick: 0, flowTop: 0, draft: 0 }); fireSound(0); $fx.style.opacity = '0'; camera.userData.shake = 0;
  flashWarn('💥 KNOCKED OUT! A burning car hit you', 2600, true);
}
function flyPose(o) { const F = o.fly, car = o.mesh; car.rotation.set(F.rx, F.ry, F.rz); flyUp.set(0, 0.6, 0).applyEuler(car.rotation); car.position.set(o.x - flyUp.x, F.y + 0.6 - flyUp.y, o.z - flyUp.z); }   // it turns around its middle
// the picture while you are out: on along the middle of the road, slower and slower, with the eye on your car and then on the fire
function koCamera(dt) {
  const K = koCam, F = player.fly; K.s += K.v * dt / track.spacing; K.v *= Math.exp(-(F ? 0.12 : 1.6) * dt); K.y += ((F ? 4.5 : 3.2) - K.y) * Math.min(1, 1.5 * dt);
  const i = ((Math.floor(K.s) % N) + N) % N, j = (i + 1) % N, f = K.s - Math.floor(K.s), A = track.pts[i], B = track.pts[j]; cam.lerp(_camWant.set(A.x + (B.x - A.x) * f, K.y, A.z + (B.z - A.z) * f), Math.min(1, 7 * dt));
  camera.position.copy(cam); if (F) look.set(player.x, F.y + 0.6, player.z); else look.y += (4 - look.y) * Math.min(1, 1.2 * dt);
  const hit = camera.userData.hit || 0; camera.userData.hit = Math.max(0, hit - dt * 2.5); if (hit && !settings.calm) { camera.position.x += (Math.random() - 0.5) * hit; camera.position.y += (Math.random() - 0.5) * hit; }
  camera.lookAt(look); camera.fov += (54 - camera.fov) * Math.min(1, 4 * dt); camera.updateProjectionMatrix(); camInit = false; camYaw = null; followSun(cam.x, cam.z);
}
const partGroups = car => { const P = partsOf(car); return [...P.wheels.filter(w => !w.off).map(w => () => { w.off = true; return w.ps.map(q => q.piv); }), () => P.wing.map(x => x.o), () => P.lip.map(x => x.o), () => P.mirrors.map(x => x.o)]; };
function stepFly(a, dt) {
  const F = a.fly, car = a.mesh; F.t += dt; F.vy -= 13 * dt; F.y = Math.max(0, F.y + F.vy * dt); a.x += F.vx * dt; a.z += F.vz * dt; F.rx += F.wx * dt; F.ry += F.wy * dt; F.rz += F.wz * dt;
  a.h = F.ry; flyPose(a);
  for (let n = Math.ceil(dt * 150); n > 0; n--) { const b = Math.random() * dt; emit(n % 3 ? flame : smoke, a.x - F.vx * b + (Math.random() - 0.5) * 2, F.y + 0.8 + (Math.random() - 0.5), a.z - F.vz * b + (Math.random() - 0.5) * 2, F.vx * 0.55, 1.5, F.vz * 0.55, n % 3 ? 0.5 : 1.4, n % 3 ? 2.6 : 2.4, n % 3 ? 2 : 5); }
  if (F.t > 0.3 * (F.lost + 1)) { const g = partGroups(car), k = Math.floor(Math.random() * g.length); F.lost++; if (g[k]) flyOff(car, g[k](), F.vx * 0.8, F.vz * 0.8, 6, false); }   // it comes apart on the way
  spinCar(car, 30, 0, dt); if (F.t > KO.t) burst(a);
}
// the end of it: a ball of fire in the sky, everything that was still on the car, a cloud that stays for a moment
function burst(a) {
  const F = a.fly, y = F.y + 0.8, R = (k = 1) => (Math.random() - 0.5) * 2 * k;
  for (const g of partGroups(a.mesh)) flyOff(a.mesh, g(), F.vx * 0.5 + R(16), F.vz * 0.5 + R(16), 12, false);
  // (everything keeps most of its speed, so the ball of fire hangs in front of you instead of rushing past)
  for (let n = 0; n < 9; n++) emit(flameCore, a.x + R(1.5), y + R(1.5), a.z + R(1.5), F.vx * 0.8 + R(8), 2 + R(8), F.vz * 0.8 + R(8), 0.3 + Math.random() * 0.25, 14 + Math.random() * 8, 22);
  for (let n = 0; n < 64; n++) emit(flame, a.x + R(3), y + R(3), a.z + R(3), F.vx * 0.72 + R(24), 4 + R(24), F.vz * 0.72 + R(24), 0.6 + Math.random() * 0.9, 9 + Math.random() * 9, 12);
  for (let n = 0; n < 60; n++) emit(smoke, a.x + R(5), y + R(5), a.z + R(5), F.vx * 0.6 + R(16), 6 + R(12), F.vz * 0.6 + R(16), 2 + Math.random() * 1.6, 8 + Math.random() * 7, 9);
  for (let n = 0; n < 200; n++) emit(n % 2 ? spark : fwk[0], a.x, y, a.z, F.vx * 0.75 + R(48), 10 + R(40), F.vz * 0.75 + R(48), 0.9 + Math.random() * 1.1, 1.5, 0);
  crash(0.9); wallBreak(0.8); buzz([60, 30, 160]); camera.userData.hit = Math.max(camera.userData.hit || 0, 0.5); a.fly = null; a.mesh.visible = false;
  if (a === player) { repairCar(player.mesh); player.mesh.visible = false; player.mesh.rotation.set(0, 0, 0); player.outT = 1.3; }   // (the result waits until the fire has been seen)
}
// flames from the wheels and the back, more the faster it goes
function burn(x, z, h, vx, vz, dt) {
  const sp = Math.hypot(vx, vz), hot = clamp01((sp - WILD) / 50), fx = Math.cos(h), fz = -Math.sin(h), sx = Math.sin(h), sz = Math.cos(h); let n = (260 + 420 * hot) * dt; n = Math.min(18, Math.floor(n) + (Math.random() < n % 1 ? 1 : 0));
  for (let k = 0; k < n; k++) { const wheel = Math.random() < 0.45, s = Math.random() < 0.5 ? -1 : 1, f = wheel ? (Math.random() < 0.35 ? 1.0 : -1.6) : -1.4 - Math.random() * 1.0, w = wheel ? s * 1.0 : (Math.random() - 0.5) * 1.8, back = 5 + Math.random() * (9 + 12 * hot), life = 0.2 + Math.random() * (0.22 + 0.2 * hot), o = Math.random();   // (back: how fast the flame falls behind the car)
    emit(Math.random() < 0.35 ? nosRed : flame, x + fx * f + sx * w - vx * dt * o * 0.4, wheel ? 0.4 : 0.6 + Math.random() * 0.5, z + fz * f + sz * w - vz * dt * o * 0.4, vx - fx * back + (Math.random() - 0.5) * 2, 0.8 + Math.random() * 3, vz - fz * back + (Math.random() - 0.5) * 2, life, 0.9 + 0.6 * hot + Math.random() * 0.6, -0.9); }
  if (Math.random() < dt * 26) emit(spark, x - fx * 2, 0.4, z - fz * 2, vx * 0.7 + (Math.random() - 0.5) * 8, 2 + Math.random() * 4, vz * 0.7 + (Math.random() - 0.5) * 8, 0.5, 0.2, 0);
}
function burnStep(dt, sp) {
  const hot = NOLIM && state.mode === 'racing' && !player.flip && !player.out && sp >= (player.burning ? WILD - 2 : WILD);
  if (hot && !player.burning) { backfire(1); buzz(60); if (performance.now() - (player.burnSaid || -1e9) > 20000) { player.burnSaid = performance.now(); flashWarn('🔥 So fast that you are on fire!', 1600, false); } }
  player.burning = hot; fireSound(hot && engineOn() ? Math.max(0.15, clamp01((sp - WILD) / 60)) : 0); if (hot) burn(player.x, player.z, player.h, player.vx, player.vz, dt);
}
function stepAI(dt) {
  const { pts, tans, nors, spacing } = track;
  const racing = state.mode === 'racing' || state.mode === 'finished';
  ais.forEach((a, k) => {
    if (a.fly) return stepFly(a, dt);
    if (a.out) { a.mesh.visible = false; return; }
    const i = ((Math.floor(a.prog) % N) + N) % N, j = (i + 1) % N, i2 = (i + 12) % N;
    const cur = Math.abs(Math.atan2(tans[i].x * tans[i2].z - tans[i].z * tans[i2].x, tans[i].x * tans[i2].x + tans[i].z * tans[i2].z));
    // rubber-banding keeps the race close, plus the odd mistake
    const gap = player.out ? 0 : (a.prog - player.prog) * spacing;
    const D = diffNow();   // (with Normal driving nobody loses time in the corners, so the rivals are 5% quicker too)
    let f = 1 - Math.max(-D.rubber[1], Math.min(D.rubber[0], gap / 500));
    a.mistake -= dt; if (a.mistake <= -3 && Math.random() < dt * 0.04 * D.mistakes) a.mistake = 1.1;
    if (a.mistake > 0) f *= 0.72;
    // overtake / avoid other cars: pick a clear side
    let targetLat = a.finished ? Math.sign(a.lat || a.side || 1) * (HALF_W - 2.2) : a.side * 0.9;   // finished: pull over to the edge
    const others = a.finished ? [] : [...(player.out ? [] : [{ prog: player.prog, lat: player.lat }]), ...ais.filter(o => o !== a && !o.out)];
    for (const o of others) {
      const lon = (o.prog - a.prog) * spacing;
      if (lon > -2 && lon < 11 && Math.abs(o.lat - a.lat) < 3.6) {
        const dir = a.lat >= o.lat ? 1 : -1;
        targetLat = Math.max(-(HALF_W - 3), Math.min(HALF_W - 3, o.lat + dir * 4.6));
        if (lon < 6) f *= 0.96;
      }
    }
    const prevLat = a.lat;
    // after a hit: slide sideways (tyres scrub the sideways speed off), spin, and only steer back once the driver recovers
    a.stun = Math.max(0, (a.stun || 0) - dt);
    a.vlat = (a.vlat || 0) * Math.exp(-(a.stun > 0 ? 0.6 : 2) * dt); a.lat += a.vlat * dt;   // a stunned car slides (its tyres have let go)
    // (CR6) lost: 1 = no control at all, then falling to 0 while the driver catches the car: it steers late, swings, has little grip to accelerate, and a car that stands across the road loses speed
    if (a.stun <= 0) a.daze = Math.max(0, (a.daze || 0) - dt); const lost = !(a.daze > 0) ? 0 : a.stun > 0 ? 1 : a.daze / a.dazeOf;
    a.spin = (a.spin || 0) * Math.exp(-2.5 * dt); a.yaw = (a.yaw || 0) + a.spin * dt; if (a.stun <= 0) a.yaw = Math.atan2(Math.sin(a.yaw), Math.cos(a.yaw)) * Math.exp(-(3 - 1.6 * lost) * dt) + Math.sin(simT * 5.5 + k * 2) * 0.9 * lost * Math.min(1, a.speed / 20) * dt;
    if (a.stun <= 0) a.lat += (targetLat - a.lat) * Math.min(1, (1.8 - 1.2 * lost) * dt);
    if (lost > 0) { f = Math.min(f, 1); a.speed *= Math.exp(-0.9 * Math.abs(Math.sin(a.yaw)) * dt); }
    const lim = BARRIER - 1.3;   // guard rail
    if (Math.abs(a.lat) > lim) { a.lat = Math.sign(a.lat) * lim; if (a.vlat * a.lat > 0) a.vlat *= -0.3; a.speed *= Math.exp(-1.5 * dt); }
    const offRoad = Math.abs(a.lat) > HALF_W + 1.4;
    let want = racing && !a.finished ? AI_PACE[k] * D.pace * (realDrive() ? 1 : 1.05) * RIVAL_V * f * (1 - Math.min(realDrive() ? 0.35 : 0.14, cur * D.corner)) : 0;
    if (NOLIM && want) want += Math.max(0, player.flowTop - MAX_SPEED) * D.pace * 0.9 * Math.max(0, 1 - cur * 2.5);   // (205) no limit is for everybody: on the straights the rivals grow with you
    if (a.stun > 0) want *= lost ? 0.42 : 0.55; else want *= 1 - 0.45 * lost;
    if (a.mesh.hurt) { want *= 1 - 0.3 * a.mesh.hurt; if (a.mesh.hurt > 0.2 && Math.random() < a.mesh.hurt * dt * 14) emit(smoke, a.x + Math.cos(a.h) * 1.6, 0.9, a.z - Math.sin(a.h) * 1.6, Math.random() - 0.5, 1.8, Math.random() - 0.5, 0.9, 0.8, 2.2); }
    if (a.mesh.wheelsOff) want *= Math.pow(0.78, a.mesh.wheelsOff);   // limping on a missing wheel
    const soft = offRoad && !NOLIM && !realDrive() && a.speed > GRASS.floor;   // Normal: the grass costs a rival the same 13 % a second as you
    if (offRoad) want = Math.min(want, NOLIM || realDrive() ? OFFROAD_MAX * 0.8 : GRASS.floor);
    if (soft) a.speed = Math.max(GRASS.floor, a.speed * GRASS.keep ** dt);
    else { const tune = (CARS[a.car] || CARS[0]).tune; a.speed += (want * (1 + (tune.top - 1) * 0.5) - a.speed) * Math.min(1, (a.stun > 0 || offRoad ? 0.8 : a.finished ? 0.9 : 1.5 * tune.accel * (1 - 0.6 * lost)) * dt); }
    if (a.finished && a.speed < 0.3) a.speed = 0;
    a.prog += a.speed * dt / spacing;
    if (!a.finished && racing && a.prog >= LAPS * N) {   // crossed the line after its 3rd lap: done, slow down at the side
      a.finished = true; a.finishT = state.raceClock;
      if (state.mode === 'finished' && !mp.on) showLocalResults();
    }
    // segment indices must come from the UPDATED progress, otherwise the car jumps back one segment each time it crosses a sample
    const fr = a.prog - Math.floor(a.prog), s0 = ((Math.floor(a.prog) % N) + N) % N, s1 = (s0 + 1) % N;
    const px = pts[s0].x * (1 - fr) + pts[s1].x * fr, pz = pts[s0].z * (1 - fr) + pts[s1].z * fr;
    const nx = nors[s0].x * (1 - fr) + nors[s1].x * fr, nz = nors[s0].z * (1 - fr) + nors[s1].z * fr;
    const tx = tans[s0].x * (1 - fr) + tans[s1].x * fr, tz = tans[s0].z * (1 - fr) + tans[s1].z * fr;
    a.x = px + nx * a.lat; a.z = pz + nz * a.lat;
    // nose points slightly into the lane change
    a.h = Math.atan2(-tz, tx) - Math.atan2((a.lat - prevLat) / Math.max(dt, 1e-3), Math.max(8, a.speed)) * 0.5 + a.yaw;
    a.mesh.position.set(a.x, 0, a.z); a.mesh.rotation.y = a.h;
    { const v = a.speed, turn = Math.atan2(Math.sin(a.h - (a.hPrev ?? a.h)), Math.cos(a.h - (a.hPrev ?? a.h))) / Math.max(dt, 1e-3), su = springStep(a.mesh, carSpec(a.car), (v - (a.vPrev ?? v)) / Math.max(dt, 1e-3), a.stun > 0 ? 0 : v * turn, dt);
      a.hPrev = a.h; a.vPrev = v; a.mesh.inner.rotation.x = su.roll; a.mesh.inner.rotation.z = su.pitch; a.mesh.inner.position.y = Math.max(0, su.hop * 0.25); }
    spinCar(a.mesh, a.speed, 0, dt);
    // (SM6) a rival that slides smokes and leaves marks, as you do
    { const slide = Math.abs(a.vlat) + Math.abs(Math.sin(a.yaw)) * a.speed; if (slide > 4 && a.speed > 6 && Math.hypot(a.x - player.x, a.z - player.z) < 110) {
      const amt = Math.min(1, slide / 12), ex = Math.cos(a.h), ez = -Math.sin(a.h); a.smokeAcc = (a.smokeAcc || 0) + (offRoad ? 60 : 90) * amt * dt; const n = Math.min(4, Math.floor(a.smokeAcc)); a.smokeAcc -= n; smokeOf = 2 + k;
      for (const w of [-1, 1]) { const qx = a.x - ex * 1.3 - ez * w * 0.95, qz = a.z - ez * 1.3 + ex * w * 0.95; if (!offRoad) addSkid(qx, qz, a.h, 'ai' + k + w);
        for (let q = 0; q < n; q++) emit(offRoad ? dust : smoke, qx + (Math.random() - 0.5) * 0.5, 0.2 + Math.random() * 0.25, qz + (Math.random() - 0.5) * 0.5, tx * a.speed * 0.18 + (Math.random() - 0.5) * 2.4, 0.6 + Math.random() * 1.2, tz * a.speed * 0.18 + (Math.random() - 0.5) * 2.4, 1.2 + 0.5 * amt + Math.random() * 0.6, 1.3 + Math.random() * 0.8, offRoad ? 3.4 : 4.6 + amt); }
      smokeOf = 0; } }
    const braking = a.speed > want + 2;
    if (NOLIM && a.speed > WILD && Math.hypot(a.x - player.x, a.z - player.z) < 120) burn(a.x, a.z, a.h, tx * a.speed, tz * a.speed, dt);
    for (const m of a.mesh.tails) m.emissiveIntensity = 1 + (braking ? 3 : 0);
    rearStep(a.mesh, track.theme.night || track.weather !== 'clear', track.weather === 'rain', braking, poolNow());
    if (track.weather === 'rain' && a.speed > 22 && Math.hypot(a.x - player.x, a.z - player.z) < 90) wheelSpray(a.x, a.z, Math.cos(a.h), -Math.sin(a.h), a.speed, 2);
    if (Math.hypot(a.x - player.x, a.z - player.z) < 130) sandTrail(a, a.x, a.z, Math.cos(a.h), -Math.sin(a.h), a.speed, 2, dt);
    for (const m of a.mesh.heads) m.emissiveIntensity = track.theme.night || track.weather === 'rain' || track.weather === 'sunset' ? 4 : 1.2;   // lights on in the rain / at dusk
    // contact with the player: two rigid boxes, an impulse at the point of touch (both cars move, turn and take damage)
    a.touch = Math.max(0, (a.touch || 0) - dt);
    if (racing && !a.finished && !player.finished && !player.out) {   // a car that has finished is out of the race: no contact
      const C = carSpec(build.car), ph = player.phys || (player.phys = PH.newState()), p = { tx, tz, nx, nz };
      const A = { x: player.x, z: player.z, h: player.h, vx: player.vx, vz: player.vz, r: ph.r, m: C.m }, B = aiBody(a, p), ct = sweepContact(A, B, dt);
      if (ct && NOLIM && !player.flip) {
        const side = (a.lat - prevLat) / Math.max(dt, 1e-3) - (a.vlat || 0);   // (its steering is not in its speed: a rival that turns into you drives into you)
        if (a.speed >= WILD && performance.now() - lastBack > 2000 && rivalHitsMe(A, B, ct, nx * side, nz * side)) { knockMe(a, p); return; }
        if (Math.hypot(player.vx, player.vz) >= WILD) { launch(a, p); return; }
      }
      if (ct) {
        const share = B.m / (A.m + B.m);
        player.x += ct.nx * ct.depth * share; player.z += ct.nz * ct.depth * share; aiPush(a, p, -ct.nx * ct.depth * (1 - share), -ct.nz * ct.depth * (1 - share));
        const res = PH.impulse(A, B, ct);
        if (res.speed > 0) {
          const jx = A.vx - player.vx, jz = A.vz - player.vz;
          player.vx = A.vx; player.vz = A.vz; ph.r = realDrive() ? Math.max(-6, Math.min(6, A.r)) : 0;
          const fresh = newImpact(a, res.speed);   // one contact = one hit of damage, not one per frame of pushing
          aiHit(a, p, B, res.dvB, ct, fresh, true);
          if (fresh) {
            jolt(player.mesh, jx, jz, player.h); player.loose = Math.min(1.2, res.dvA * 0.12);
            damageCar(player.mesh, ct.px, ct.pz, res.dvA * 2.6, player.vx, player.vz);
            bigCrash(res.dvA, -(ct.nx * Math.sin(player.h) + ct.nz * Math.cos(player.h)));
            const d = Math.min(hitCap(), (realDrive() ? 0.6 : 0.3) * PH.crashDamage(res.dvA), Math.max(0, maxHurt() - player.damage));   // (one hit never costs more than 15% of the engine)
            if (d > 0.01) { player.damage = Math.min(1, player.damage + d); flashWarn(`💥 Crash at ${Math.round(res.speed * 3.6)} km/h! Car ${carPct()}%`, 1500, true); }
            if (res.speed > 2) { crash(Math.min(1, 0.25 + res.speed / 25)); buzz(res.speed > 10 ? [60, 30, 90] : 40); camera.userData.hit = Math.min(0.8, 0.15 + res.dvA / 15); player.dirty = true; }
          }
        }
      }
    }
  });
  if (racing) for (let i = 0; i < ais.length; i++) for (let j = i + 1; j < ais.length; j++) if (!ais[i].finished && !ais[j].finished && !ais[i].out && !ais[j].out) {
    const at = a => aiAxes(((Math.floor(a.prog) % N) + N) % N);
    crashPair(ais[i], ais[j], at(ais[i]), at(ais[j]));
  }
  if (NOLIM && state.mode === 'racing' && !player.out && ais.length && ais.every(a => a.out && !a.fly)) finish(true);   // the last one standing, once the last explosion is over
}

// Slipstream: close behind another car, in its wake, the air pushes less: a little more top speed and pull, building up the longer you stay there.
const $draft = document.getElementById('draft');
function updateDraft(dt) {
  let target = 0;
  if (!mp.on && state.mode === 'racing' && !player.finished && !player.off) {
    const fx = Math.cos(player.h), fz = -Math.sin(player.h), sx = Math.sin(player.h), sz = Math.cos(player.h);
    for (const a of ais) {
      if (a.finished || a.out || !a.mesh.visible) continue;
      const dx = a.x - player.x, dz = a.z - player.z, along = dx * fx + dz * fz, side = Math.abs(dx * sx + dz * sz);
      if (along > 4 && along < 30 && side < 1.6 + along * 0.07) target = Math.max(target, 1 - (along - 4) / 26);
    }
  }
  player.draft += (target - player.draft) * Math.min(1, dt * (target > player.draft ? 1.6 : 2.5));
  if ($draft) $draft.classList.toggle('on', player.draft > 0.3);
}
// (preview 20) slip angle: how far the direction the car is really going is from where its nose points (radians; < 0 = going to its right)
function slipAngle(p) { const sp = Math.hypot(p.vx, p.vz); if (sp < 6) return 0; let d = Math.atan2(-p.vz, p.vx) - p.h; d = Math.atan2(Math.sin(d), Math.cos(d)); return Math.abs(d) > 1.6 ? 0 : d; }   // (going backwards: no "slide")
function spinCar(car, vf, steer, dt) {
  car.spin += vf / 0.36 * dt; setBlur(car.wheelMat, vf / 0.36);
  for (const w of car.wheels) { w.mesh.rotation.z = -car.spin; if (w.front) w.piv.rotation.y = steer * 0.5; }
}
let simT = 0;
// (201) exhaust backfire: on an upshift under power, when you lift off at high revs, and as the nitro runs out
const BF = { gear: 1, thr: 0, nos: false, t: 0, cool: 0 };
function backfireStep(dt, fx, fz, sx, sz, sp) {
  BF.cool -= dt;
  const racing = state.mode === 'racing' && !player.flip;
  const shifted = player.gear > BF.gear && player.throttle > 0.5, lifted = BF.thr > 0.5 && player.throttle < 0.2 && player.rpm > 0.55, nosEnd = BF.nos && !player.nitroOn;
  if (racing && BF.cool <= 0 && sp > 18 && (shifted || lifted || nosEnd)) { BF.t = lifted || nosEnd ? 0.3 : 0.14; BF.cool = 0.5; backfire(lifted || nosEnd ? 1 : 0.6); }
  BF.gear = player.gear; BF.thr = player.throttle; BF.nos = player.nitroOn;
  if (BF.t <= 0) return;
  BF.t -= dt;
  if (Math.random() < 0.75) for (const side of [-0.45, 0.45]) {
    const px = player.x - fx * 2.4 + sx * side, pz = player.z - fz * 2.4 + sz * side, v = 4 + Math.random() * 7;
    emit(flame, px, 0.34, pz, player.vx - fx * v, Math.random() * 1.2, player.vz - fz * v, 0.1 + Math.random() * 0.08, 0.6 + Math.random() * 0.7, -0.3);
    if (Math.random() < 0.3) emit(spark, px, 0.3, pz, player.vx * 0.6 - fx * v + (Math.random() - 0.5) * 3, Math.random() * 2, player.vz * 0.6 - fz * v + (Math.random() - 0.5) * 3, 0.3, 0.16, 0);
  }
}
function animatePlayer(dt) {
  simT += dt;
  const car = player.mesh, sp = Math.abs(player.vf), vf = player.vf;
  // (preview 20) in a slide the front wheels point where the car is going (the counter-steer you see on a real drift car), and
  // the body leans with the slide itself, not with the steering sign (which flipped the lean when you counter-steered)
  const slip = slipAngle(player), dA = player.driftAmt || 0, wheel = (player.steer * 0.5) * (1 - dA) + Math.max(-0.6, Math.min(0.6, slip)) * dA;
  spinCar(car, vf, wheel / 0.5, dt);
  const ph = player.phys, su = springStep(car, carSpec(build.car), ph ? ph.ax : 0, ph ? ph.ay : 0, dt);   // real weight transfer on springs: it overshoots and settles
  car.roll = su.roll; car.pitch = su.pitch;
  car.inner.rotation.x = car.roll; car.inner.rotation.z = car.pitch + (player.light || 0) * 0.05;   // light at speed: the nose comes up
  const rumble = (player.off ? 0.07 : 0.012) * Math.min(1, sp / 25) + (realDrive() ? specOf(build).porp * Math.min(1, Math.max(0, sp - 40) / 16) * 0.05 : 0);
  car.inner.position.y = (build.ride - 0.5) * 0.12 + Math.sin(simT * 38) * rumble + Math.sin(simT * 11) * rumble * 0.6 + su.hop * 0.25;
  const F = player.flip, T = player.tip;
  car.inner.position.x = car.inner.position.z = 0; car.inner.rotation.y = 0;
  if (!F && (T || player.wobble)) {   // wobble, or up on the outer two wheels (turning about the line where they touch the road)
    const th = (T ? T.dir * T.phi : car.roll) + (player.wobble || 0), p = Math.sign(th) * TIP.T;
    car.inner.rotation.x = th;
    if (T) { car.inner.position.y += p * Math.sin(th); car.inner.position.z = p * (1 - Math.cos(th)); }
  }
  if (F) {   // tumble about the middle of the car, resting on whatever side is down
    const sup = Math.abs(Math.cos(F.roll)) * 0.6 + Math.abs(Math.sin(F.roll)) * 1.1;
    car.inner.rotation.x = F.roll; car.inner.rotation.y = F.yaw;
    car.inner.position.y = sup + F.hop - 0.6 * Math.cos(F.roll); car.inner.position.z = -0.6 * Math.sin(F.roll);
  }
  // lights: brake lights glow when braking, headlights stronger at night
  const night = track.theme.night, dim = night || track.weather === 'rain' || track.weather === 'sunset';   // dim light: lights on
  const lit = driftLit();
  for (const m of car.tails) m.emissiveIntensity = 1 + (lit ? 3 : 0);
  rearStep(car, dim, track.weather === 'rain' && !player.flip, lit, player.flip ? 0 : poolNow());
  for (const m of car.heads) m.emissiveIntensity = dim ? 4 : 1.2;
  const fx = Math.cos(player.h), fz = -Math.sin(player.h), sx = Math.sin(player.h), sz = Math.cos(player.h);
  headSpot.intensity = night ? 140 : dim ? 60 : 0;
  headSpot.position.set(player.x + fx * 2.2, 0.8, player.z + fz * 2.2);
  headSpot.target.position.set(player.x + fx * 30, 0, player.z + fz * 30);
  if ((player.heat > 0.8 && Math.random() < 0.6) || (player.damage > 0.3 && Math.random() < player.damage * 0.25)) emit(smoke, player.x + fx * 1.6, 0.9, player.z + fz * 1.6, (Math.random() - 0.5), 1.8, (Math.random() - 0.5), 0.9, 0.8, 2.2);
  // nitro flames: a thin blue-white core inside an orange tongue that shrinks as it streams back (not a fat orange blob)
  { const b = nosPhase(player, player.nitroOn && !player.flip, dt); if (b >= 0) for (let k = 0; k < 2; k++) nitroFlame(player.x, player.z, fx, fz, sx, sz, b, player.nitroOn ? 1 : 0.4 + 0.6 * player.nosOut / NOS_OUT); }
  backfireStep(dt, fx, fz, sx, sz, sp); burnStep(dt, sp);
  // rain: a fine spray of water thrown up behind the wheels when fast
  if (track.weather === 'rain' && sp > 22 && !player.off && state.mode !== 'countdown') wheelSpray(player.x, player.z, fx, fz, sp, 1.6);
  if (!player.off && !player.flip && state.mode !== 'countdown') sandTrail(player, player.x, player.z, fx, fz, sp, 1.6, dt);
  // tyre smoke + skid marks when sliding, dust when on the grass
  const sliding = player.drifting || (player.slip > 4.5 && sp > 14);
  if ((sliding || (player.off && sp > 8)) && state.mode !== 'countdown') {
    // (preview 20) smoke per SECOND, more the harder the tyres slide (it was per frame: thin at 30 fps, too thick at 144 Hz); the puffs
    // start with a little of the car's speed and are left behind where the slide happened, so a drift leaves a trail
    const amt = player.off ? 1 : Math.max(0.35, Math.min(1, player.slip / 9)), want = (player.off ? 150 : 210) * amt * dt;
    player.smokeAcc = (player.smokeAcc || 0) + want; const n = Math.min(8, Math.floor(player.smokeAcc)); player.smokeAcc -= n;
    smokeOf = 1; for (const wx of [-1, 1]) {
      const px = player.x - fx * 1.3 + sx * wx * 0.95, pz = player.z - fz * 1.3 + sz * wx * 0.95;
      for (let k = 0; k < n; k++) emit(player.off ? dust : smoke, px + (Math.random() - 0.5) * 0.5, 0.2 + Math.random() * 0.25, pz + (Math.random() - 0.5) * 0.5, player.vx * 0.18 + (Math.random() - 0.5) * 2.4, 0.6 + Math.random() * 1.2, player.vz * 0.18 + (Math.random() - 0.5) * 2.4, (player.off ? 1.0 : 1.3 + 0.6 * amt) + Math.random() * 0.8, 1.3 + Math.random() * 0.8, player.off ? 3.4 : 4.6 + 1.6 * amt);
      if (sliding && !player.off) {
        addSkid(px, pz, player.h, 'me' + wx);
        // rubber crumbs: thrown out sideways from the tyre (away from the car) and up a little, carried along with some of the car's speed
        player.crumbAcc = (player.crumbAcc || 0) + 45 * amt * dt; const nc = Math.min(4, Math.floor(player.crumbAcc)); player.crumbAcc -= nc;
        for (let k = 0; k < nc; k++) emit(rubber, px + (Math.random() - 0.5) * 0.3, 0.12, pz + (Math.random() - 0.5) * 0.3, player.vx * 0.35 + sx * wx * (1 + Math.random() * 3) + (Math.random() - 0.5) * 2, 1.2 + Math.random() * 2.6, player.vz * 0.35 + sz * wx * (1 + Math.random() * 3) + (Math.random() - 0.5) * 2, 0.9 + Math.random() * 0.7, 0.07 + Math.random() * 0.05, 0);
      }
    } smokeOf = 0;
  }
  $fx.style.opacity = player.nitroOn ? '0.9' : '0';
  // kerb rumble: driving on the red-and-white kerb buzzes the camera a little and pulses the phone (a short tap about 7 times a second)
  const kerb = player.onKerb && !player.off && sp > 18 && state.mode === 'racing' ? Math.min(1, sp / 40) : 0;
  camera.userData.shake = player.nitroOn ? 0.06 : (player.off ? 0.04 * Math.min(1, sp / 20) : kerb * 0.03);
  if (kerb > 0 && performance.now() - (player.kerbVibT || 0) > 140) { player.kerbVibT = performance.now(); buzz(10); }
}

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

let hudCache = true, lastIkey = null, lastInfo = '', lastSpd = '', hT = null;
// the live order of the race, as a small list (like a TV timing tower)
// (preview 35, idea 13) gap in seconds to the car just ahead / behind (distance along the track at your speed); also online
function liveBoard() {
  let rows;
  if (mp.on) rows = [{ me: true, name: 'You', color: '#' + PAINTS[mpApi.paint() % PAINTS.length].toString(16).padStart(6, '0'), p: player.prog + (player.finished ? 1e6 : 0) }, ...[...remotes.values()].filter(r => r.racing).map(r => ({ name: r.name, color: '#' + (PAINTS[r.paint] ?? PAINTS[1]).toString(16).padStart(6, '0'), p: r.prog + (r.finished ? 1e6 : 0) }))].sort((a, b) => b.p - a.p);
  else rows = standingsHud();
  return rows.slice(0, 8).map((r, i) => `<div class="${r.me ? 'me' : ''}"><b>${i + 1}</b><i style="background:${r.color}"></i>${r.out ? `<s style="opacity:.55">${mpEsc(r.name)}</s> OUT` : mpEsc(r.name)}</div>`).join('');
}
// SPEEDOMETER DIAL (a rev counter): 0 to 7.5 (x1000 rpm) around 270 degrees, minor ticks, numbers, a blue arc that turns red over 6, a glowing needle.
// Cheap on phones: the fixed parts (disc, ticks, numbers, rings) are drawn ONCE into an off-screen canvas; each update only copies that picture and draws the
// arc and the needle (no blur / shadow effects: the glow is a wider, fainter line under the real one). At most ~30 updates a second, and only when the needle moved.
let gaugeKey = '', gaugeStatic = null, gaugeT = 0, gaugeGrad = null;
const $ring = document.querySelector('#touch .ring');
function drawGauge(rpmK, nitro) {
  if (!$gauge) return;
  const v = Math.max(0, Math.min(7.5, rpmK)), key = Math.round(v * 30) + (nitro ? 'n' : '');
  if (key === gaugeKey) return;
  const now = performance.now(); if (now - gaugeT < 30 && gaugeKey !== '') return; gaugeT = now; gaugeKey = key;
  const c = $gauge.getContext('2d'), S = $gauge.width, R = S * 0.43, ang = val => (-135 + val / 7.5 * 270) * Math.PI / 180, pt = (val, r) => [S / 2 + Math.sin(ang(val)) * r, S / 2 - Math.cos(ang(val)) * r];
  const arc = (x, a0, a1, col, w) => { x.strokeStyle = col; x.lineWidth = w; x.lineCap = 'butt'; x.beginPath(); x.arc(S / 2, S / 2, R, ang(a0) - Math.PI / 2, ang(a1) - Math.PI / 2); x.stroke(); };
  if (!gaugeStatic) {
    const o = document.createElement('canvas'); o.width = o.height = S; const x = o.getContext('2d');
    let g = x.createRadialGradient(S / 2, S / 2, S * 0.1, S / 2, S / 2, S * 0.5); g.addColorStop(0, 'rgba(6,14,30,.78)'); g.addColorStop(0.8, 'rgba(6,14,30,.5)'); g.addColorStop(1, 'rgba(6,14,30,0)');
    x.fillStyle = g; x.beginPath(); x.arc(S / 2, S / 2, S * 0.5, 0, 6.2832); x.fill();
    arc(x, 0, 7.5, 'rgba(255,255,255,.10)', S * 0.05);                                      // the empty track of the dial
    for (let t = 0; t <= 7.5001; t += 0.25) {                                                // ticks
      const major = Math.abs(t - Math.round(t)) < 0.01, red = t >= 6; x.strokeStyle = red ? '#ff6b6b' : '#a9e4ff'; x.lineWidth = major ? S * 0.012 : S * 0.006; x.globalAlpha = major ? 1 : 0.6;
      const [x0, y0] = pt(t, R + S * (major ? 0.045 : 0.034)), [x1, y1] = pt(t, R - S * (major ? 0.02 : 0)); x.beginPath(); x.moveTo(x0, y0); x.lineTo(x1, y1); x.stroke();
    }
    x.globalAlpha = 1; x.font = `600 ${Math.round(S * 0.07)}px system-ui, sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle';
    for (let n = 0; n <= 7; n++) { const [px, py] = pt(n, R - S * 0.085); x.fillStyle = n >= 6 ? '#ff6b6b' : '#a9e4ff'; x.fillText(String(n), px, py); }
    x.strokeStyle = 'rgba(150,215,255,.28)'; x.lineWidth = S * 0.007; for (let k = 0; k < 4; k++) { x.beginPath(); x.arc(S / 2, S / 2, S * 0.285, (k * 90 + 14) * Math.PI / 180, (k * 90 + 70) * Math.PI / 180); x.stroke(); }
    x.strokeStyle = 'rgba(150,215,255,.16)'; x.lineWidth = S * 0.004; x.beginPath(); x.arc(S / 2, S / 2, S * 0.325, 0, 6.2832); x.stroke();
    gaugeStatic = o; gaugeGrad = c.createLinearGradient(S * 0.15, S * 0.8, S * 0.5, S * 0.15); gaugeGrad.addColorStop(0, '#2c6bff'); gaugeGrad.addColorStop(1, '#5fd4ff');
  }
  c.clearRect(0, 0, S, S); c.drawImage(gaugeStatic, 0, 0);
  if (v > 0.02) { arc(c, 0, Math.min(v, 6), 'rgba(79,184,255,.22)', S * 0.085); arc(c, 0, Math.min(v, 6), gaugeGrad, S * 0.05); }   // (the wide faint pass is the glow)
  if (v > 6) { arc(c, 6, v, 'rgba(255,77,77,.25)', S * 0.085); arc(c, 6, v, '#ff4a4a', S * 0.05); }
  const [nx, ny] = pt(v, R + S * 0.02), [bx, by] = pt(v, S * 0.2); c.lineCap = 'round'; c.beginPath(); c.moveTo(bx, by); c.lineTo(nx, ny);
  c.strokeStyle = nitro ? 'rgba(255,176,64,.35)' : 'rgba(154,230,255,.35)'; c.lineWidth = S * 0.04; c.stroke();                      // needle glow
  c.strokeStyle = nitro ? '#ffd9a0' : '#e8fbff'; c.lineWidth = S * 0.014; c.stroke();
}
// (preview 14) RACE FEEL: start lights, a lap-time banner and a position-change pop-up. Plain HTML over the 3D view, changed only when
// their content changes (no per-frame layout work), so they cost nothing on the GPU.
const $lights = document.getElementById('lights'), $lapban = document.getElementById('lapban'), $poschg = document.getElementById('poschg');
let lightsKey = '', lapBanUntil = -1, posShowUntil = -1, posLast = 0, posPend = 0, posPendT = 0;
function lapBanner(lapNo, lt, delta, rec, clean, last) {
  if (last && !rec) buzz([40, 50, 40]);   // (preview 94, idea 124) a double buzz when the final lap starts
  if (!$lapban) return;
  const d = delta == null ? '' : `<b class="${delta <= 0 ? 'good' : 'bad'}">${delta <= 0 ? '−' : '+'}${Math.abs(delta).toFixed(2)}</b>`;
  $lapban.innerHTML = `<span>Lap ${lapNo}</span> ${fmt(lt)} ${d}${last ? '<em class="final">Final lap</em>' : rec ? '<em>New best lap</em>' : ''}`;
  $lapban.classList.add('on'); lapBanUntil = state.raceTime + 2.8;
}
function raceFeelHud() {
  if (!$lights) return;
  // five red lights fill up during the countdown, all turn green at GO, then the panel slides away
  let key = 'off';
  if (state.mode === 'countdown' && !state.paused) key = 'r' + (state.countdown > 3 ? 0 : Math.min(5, Math.floor((3 - state.countdown) / 0.6) + 1));
  else if (state.mode === 'racing' && state.raceTime < 1.0) key = 'go';
  startLamps(key === 'go' || (state.mode === 'racing' && state.raceTime < 7) ? 'green' : key);   // (205) the lamps on the gantry show the same; they stay green until everybody has passed below
  if (key !== lightsKey) {
    lightsKey = key; $lights.classList.toggle('on', key !== 'off'); $lights.classList.toggle('green', key === 'go');
    const lit = key[0] === 'r' ? +key.slice(1) : 0; [...$lights.children].forEach((el, i) => el.classList.toggle('lit', i < lit));
  }
  if (lapBanUntil >= 0 && (state.mode !== 'racing' || state.raceTime > lapBanUntil || state.raceTime < lapBanUntil - 3)) { $lapban.classList.remove('on'); lapBanUntil = -1; }
  // position change: shown once the new place has held for 0.4 s (two cars side by side do not make it flicker)
  if (state.mode !== 'racing' || !player.started) { posLast = 0; posPend = 0; if (posShowUntil >= 0) { $poschg.classList.remove('on'); posShowUntil = -1; } return; }
  const r = rankHud();
  if (!posLast) posLast = r;
  if (r !== posLast) { if (r !== posPend) { posPend = r; posPendT = state.raceTime; } else if (state.raceTime - posPendT >= 0.4) {
    const up = r < posLast; posLast = r; posPend = 0;
    $poschg.textContent = `${up ? '▲' : '▼'} ${ord(r)}`; $poschg.className = 'hud on ' + (up ? 'good' : 'bad'); posShowUntil = state.raceTime + 1.4;
  } } else posPend = 0;
  if (posShowUntil >= 0 && state.raceTime > posShowUntil) { $poschg.classList.remove('on'); posShowUntil = -1; }
}
// (preview 80, idea 82) "▲ 2nd place" / "▼ 3rd place" for a moment when you gain or lose a place (not within 2.5 s of the last one, never over another warning)
let lastPlace = 0, lastPlaceAt = -1e9, lastWrongBeep = -1e9, lastNitro = 1, topRec = 0, topToasted = false;
// (preview 92, idea 107) once per race: a toast when you beat your saved top-speed record (only when you already have one)
function topToast() { if (topToasted || topRec <= 0 || !player.started || player.topSpd * 3.6 <= topRec + 2 || performance.now() < warnUntil) return false; topToasted = true; flashWarn('⚡ New top speed!', 1600, false); return true; }
// (preview 90, idea 104) a soft high ping when the nitro bar is full again (an audio cue only; the nitro itself is unchanged)
function nitroPing(n) { const was = lastNitro; lastNitro = n; if (was < 0.999 && n >= 0.999 && state.mode === 'racing' && player.started) { beep(988, 0.07); return true; } return false; }
function placeToast(r) {
  const was = lastPlace; lastPlace = r;
  if (was && r < was && player.started && !player.finished) { player.passes = (player.passes || 0) + (was - r); buzz(12); }   // (preview 88, idea 101) places gained on the road, counted even while a toast is cooling down
  if (!was || r === was || !player.started || performance.now() - lastPlaceAt < 2500 || performance.now() < warnUntil) return false;
  lastPlaceAt = performance.now(); flashWarn(`${r < was ? '▲' : '▼'} ${ord(r)} place`, 1100, false); return true;
}
// (preview 93, ideas 113/114, performance) per-frame HUD writes only when the value changed (DOM / style writes cost even when nothing changes)
function setT(el, t) { if (el._t !== t) { el._t = t; el.textContent = t; } }
function setSt(el, k, v) { const key = '_s' + k; if (el[key] !== v) { el[key] = v; el.style.setProperty(k, v); } }
function updateHud(dt) {
  if (state.mode === 'racing') { placeToast(rankHud()); nitroPing(player.nitro); topToast(); }
  // the browser tab keeps its name while you race: renaming it at GO froze the picture for 0.35 s (the browser redraws its tab strip)
  raceFeelHud();
  
  const kmh = Math.round(Math.abs(player.vf || 0) * 3.6 * UNIT_K());
  const spd = `${kmh}<small class="u">${UNIT_NAME()}</small>${build.gearbox === 'manual' ? `<small class="gear">Gear ${player.gear}</small>` : ''}`; if (spd !== lastSpd) { lastSpd = spd; $spdtxt.innerHTML = spd; }
  drawGauge(player.rpm <= 0.16 ? Math.max(0, player.rpm) / 0.16 * 0.8 : 0.8 + (player.rpm - 0.16) / 0.84 * 6.3, !!player.nitroOn);   // (preview 20) idle reads ~0.8k (was 1.5k); the redline end is unchanged
  const fill = Math.min(100, kmh / 3.2), rc = kmh < 120 ? '#4fc3f7' : kmh < 220 ? '#ffb74d' : '#ff5252';   // the ring around the speed number: fills up to 320 km/h, blue -> orange -> red
  setSt($speed, '--p', fill.toFixed(1)); setSt($speed, '--rc', rc);
  setT($nlbl, document.body.classList.contains('kbd') || !mobile ? 'Nitro: ' + keysOf('nitro') : 'Nitro');   // fixed text: changing it at the first nitro froze the picture for 0.7 s
  $nitro.classList.toggle('cool', player.burstT <= 0 && player.burstGap > 0);
  setSt($heat.firstElementChild, 'transform', `scaleX(${Math.min(1, player.heat).toFixed(2)})`);
  $heat.classList.toggle('hot', player.heat > 0.7);
  const nowT = performance.now();
  // (preview 115 review, owner: clean phone screen) the ↺ Reset button shows only when it helps: stopped, facing the wrong way, long off the road
  // or no progress for a while (and 2.5 s after that); CSS hides it on a phone otherwise (a computer has the T key and no touch buttons)
  { const run = state.mode === 'racing' && player.started && !player.finished && !state.paused && !pauseMenu;
    if (run) {
      offRun = player.off ? offRun + dt : 0;
      if (player.prog > progMark + 2) { progMark = player.prog; noProgT = 0; } else noProgT += dt;
      if ((player.dist || 0) > 25 && ((player.stillT || 0) > 2.5 || (player.wrongT || 0) > 1 || offRun > 2.5 || noProgT > 5)) resetNeedUntil = nowT + 2500;
    } else if (state.mode !== 'racing' || player.finished) resetNeedUntil = 0;
    const nd = nowT < resetNeedUntil; if (backBtn._need !== nd) { backBtn._need = nd; backBtn.classList.toggle('need', nd); } }
  let wt = '', wbad = false;
  if (player.overheated) { wt = 'Engine too hot, nitro is off'; wbad = true; }
  else if (player.heat > 0.72 && player.nitroOn) { wt = 'Engine is getting hot'; wbad = true; }
  else if (nowT < warnUntil) { wt = warnTxt; wbad = warnBad; }
  else if (state.endsAt && mp.inRace && !player.finished) { const left = Math.max(0, Math.ceil((state.endsAt - nowT) / 1000)); wt = `⏱ ${left}s left to finish`; wbad = left <= 10; }
  wt = wt.replace(/[\p{Extended_Pictographic}\uFE0F]\s*/gu, '');
  setT($warn, wt); setSt($warn, 'opacity', wt ? '1' : '0'); $warn.classList.toggle('bad', wbad);
  setSt($nitro.firstElementChild, 'transform', `scaleX(${player.nitro.toFixed(2)})`);   // moved by the graphics card: a changing width redrew the text beside it, 0.7 s the first time
  $nitro.classList.toggle('low', player.nitro < 0.15);
  if (mobile) { setSt($ring, '--n', (Math.ceil(player.nitro * 25) / 25).toFixed(2)); $ring.parentNode.classList.toggle('empty', player.nitro < 0.04); }   // the ring round the nitro button is the tank, in 25 steps
  { const c = carPct(); if (c !== hpWas) { if (c < hpWas) { $hp.classList.remove('hit'); void $hp.offsetWidth; $hp.classList.add('hit'); } hpWas = c; $hp.lastElementChild.textContent = c + '%'; $hpbar.style.transform = `scaleX(${c / 100})`; $hp.dataset.is = c > 60 ? 'good' : c > 30 ? 'worn' : 'bad'; $hp.setAttribute('aria-label', `Car health ${c}%`); } }
  if (player.drifting && player.driftScore > 20) { $drift.style.opacity = 1; $drift.innerHTML = `DRIFT ${Math.round(player.driftScore)}<small>x${player.driftCombo.toFixed(1)} combo</small>`; }
  else $drift.style.opacity = 0;
  { const wv = `rotate(${(-player.steer * 95).toFixed(0)}deg)`; if ($wheel._tf !== wv) { $wheel._tf = wv; $wheel.style.transform = wv; } }
  const lap = Math.min(player.lap + 1, LAPS), cur = state.mode === 'racing' && player.started ? state.raceTime - player.lapStart : 0;
  const host = mp.inRace && isHost(); if (endWrap.classList.contains('on') !== host) endWrap.classList.toggle('on', host);
  if (endArmed && nowT - endArmed > 3000) { endArmed = 0; endBtn.textContent = 'End race'; }
  if (savedBestIdx !== track.idx || savedBestStale) { savedBest = store.get(bestKey(track.idx), null); savedBestIdx = track.idx; savedBestStale = false; }
  const saved = savedBest, best = player.best != null && (saved == null || player.best < saved) ? player.best : saved;
  // (preview 40, idea 36, performance) the panel text (incl. the timing tower) changes only when lap / order / drift total / best / damage change: compare a short key first, build the HTML only then (online keeps the old path)
  const ikey = hudCache && !mp.on ? lap + '|' + rankHud() + '|' + standingsHud().map(q => q.me ? '*' : q.name + (q.out ? '-' : '')).join(',') + '|' + player.driftTotal + '|' + best + '|' + track.idx + (NOLIM ? '|' + Math.round(player.flowTop * 3.6) : '') : null;
  if (ikey === null || ikey !== lastIkey || !hT) {
  lastIkey = ikey;
  const info = `<div class="hlap">Lap ${lap}/${LAPS}</div><div class="hpos">${ord(rankHud())} <small>of ${mp.on ? 1 + [...remotes.values()].filter(r => r.racing).length : AI_COUNT + 1}</small></div><div class="hst">${liveBoard()}</div><span>Time <i id="hT"></i>${best != null ? `<br>Best lap ${fmt(best)}` : ''}${NOLIM && player.flowTop ? `<br>Your top <b>${Math.round(player.flowTop * 3.6 * UNIT_K())} ${UNIT_NAME()}</b>` : ''}</span>`;
  if (info !== lastInfo) { lastInfo = info; $info.innerHTML = info; hT = $info.querySelector('#hT'); }
  }
  if (hT) { const a = fmt(state.raceTime); if (hT.textContent !== a) hT.textContent = a; }   // the running clock changes every frame: only its own text is rewritten
  updateAudio(player.rpm, player.throttle, player.slip, player.nitroOn, engineOn(), dt, player.spool, Math.min(NOLIM ? 9 : 1, Math.abs(player.vf) / NITRO_MAX), player.gear, build.gearbox);
  soundAround(dt);
}
// (204) tyres on the road and the two nearest rivals, for the ears
const _near = [];
function soundAround(dt) {
  const on = engineOn(), air = !!(player.tip || player.flip); setEngine(CARS[build.car].id);
  updateRoad(Math.hypot(player.vx, player.vz), player.off, player.onKerb, player.slip, on && !air);
  _near.length = 0; const cx = camera.position.x, cz = camera.position.z, e = camera.matrixWorld.elements;
  const add = (id, m, car) => {
    if (!m || !m.visible) return; const x = m.position.x, z = m.position.z, A = m.userData.snd ||= { x, z, sp: 0, d: 0, vr: 0 }, d = Math.hypot(x - cx, z - cz) + 0.01, k = Math.min(1, dt * 6);
    if (dt > 0) { A.sp += (Math.min(110, Math.hypot(x - A.x, z - A.z) / dt) - A.sp) * k; if (A.d) A.vr += (Math.max(-90, Math.min(90, (A.d - d) / dt)) - A.vr) * k; } A.x = x; A.z = z; A.d = d;
    if (d < 90) _near.push({ id, car, d, sp: A.sp, vr: A.vr, pan: ((x - cx) * e[0] + (z - cz) * e[2]) / d });
  };
  ais.forEach((a, k) => add('a' + k, a.mesh, CARS[a.car]?.id)); for (const [id, r] of remotes) add(id, r.mesh, CARS[r.mesh?.carIdx]?.id);
  _near.sort((a, b) => a.d - b.d); _near.length = Math.min(2, _near.length); updateRivals(_near, on);
  // (205) the crowd in the nearest stands and the sea, from where they are
  let cr = 0, cp = 0; for (const [x, z] of standSpots) { const dx = x - cx, dz = z - cz, d = Math.hypot(dx, dz) + 0.01, k = 1 / (1 + (Math.max(0, d - 22) / 26) ** 2); if (k > cr) { cr = k; cp = (dx * e[0] + dz * e[2]) / d; } }
  const S = THEMES[track.idx].sea, sd = S ? Math.max(0, (S.z - cz) * S.dir) : 1e9, all = state.mode === 'racing' || state.mode === 'countdown' || state.mode === 'finished';
  updatePlace(all && cr > 0.03 ? cr : 0, cp, player.drifting || performance.now() < (player.cheerT || 0) || state.mode === 'finished' || (_near.length && _near[0].d < 12) ? 1 : 0, all && S ? 1 / (1 + (sd / 45) ** 1.5) : 0, S ? S.dir * e[2] : 0);
}
// silence around the car: pause, garage
function hush() { fireSound(0); updateRoad(0, false, false, 0, false); updateRivals([], false); updatePlace(0, 0, 0, 0, 0); }

// ---------- online multiplayer: remote cars + room callbacks (lobby UI + socket live in mp.js) ----------
// Each remote car is drawn from its newest report, PREDICTED forward along its velocity for the time since it was sent
// (at most EXTRAP_S), and the drawn car follows that prediction smoothly (no freezes when a report is late, no jump when
// late reports arrive in a burst). Reports carry the sender's own clock (ts); the receiver learns the offset between the
// clocks from the fastest arrivals, so a report's age is known even when the network delay varies.
// EVENTS: what was going on, sent with every diagnostic event (events.js)
let gasOff = 'never pressed';   // why gas is not held: the player let go (keyup) or the window lost the keyboard (blur)
addEventListener('keyup', e => { if (actionOf(e.code) === 'gas') gasOff = 'keyup'; });
addEventListener('blur', () => { gasOff = 'blur'; });
const keySend = () => { const k = keySummary(); if (settings.keytrack && k.presses > 5) { logEvent('keys', { ...k, drive: settings.drive, steer: settings.steer || 'normal' }); const w = keyWords(); while (w.length) logEvent('key_trace', { w: w.splice(0, 22).join(' ') }); } keyReset(); keySentAt = performance.now(); };
let keySentAt = 0;   // after each race, or when a new one starts
eventContext(() => ({ drive: realDrive() ? 'real' : 'normal', flips: realDrive(), link: mp.on ? 'ok' : mp.reconnecting ? 'lost' : 'none', quiet: mp.on ? mpQuiet() : null, mode: state.mode, online: !!mp.inRace, track: track.idx, car: (CARS[build.car] || CARS[0]).id, kmh: Math.round(Math.hypot(player.vx, player.vz) * 3.6), eng: Math.round((1 - player.damage) * 100), wheels: player.mesh && player.mesh.wheelsOff || 0,
  off: !!player.off, kerb: !!player.onKerb, ride: +(+build.ride).toFixed(2), hits: player.hits || 0, hot: !!player.overheated, gear: player.gear, lap: player.lap, lat: Math.round(player.lat), touch: mobile, focus: document.hasFocus(), fps: fpsN > 10 ? Math.round(fpsN / fpsAcc) : null }));
// the speed falls by a third while gas is held and the brake is not: send the reason along (the numbers above)
// how smoothly the race runs: one 'perf' event per minute of racing (and at the end). slow = frames longer than 33 ms, worst = the longest one
const PF = { n: 0, ms: 0, cpu: 0, slow: 0, hitch: 0, worst: 0, top: 0, sent: 0 };
function perfFrame(ms, cpu) { if (ms > 2000) return; PF.n++; PF.ms += ms; PF.cpu += cpu; if (ms > 33) PF.slow++; if (ms > 100) PF.hitch++; PF.worst = Math.max(PF.worst, ms); PF.top = Math.max(PF.top, Math.hypot(player.vx, player.vz) * 3.6); if (PF.ms >= 60000) perfSend(); }
function perfSend() {
  if (PF.ms > 5000 && PF.sent < 40) { PF.sent++; logEvent('perf', { avgFps: Math.round(1000 * PF.n / PF.ms), slowPct: +(100 * PF.slow / PF.n).toFixed(1), hitches: PF.hitch, worstMs: Math.round(PF.worst), cpuMs: +(PF.cpu / PF.n).toFixed(1), topKmh: Math.round(PF.top), secs: Math.round(PF.ms / 1000), battery: battery ? Math.round(battery.level * 100) : null, charging: battery ? battery.charging : null, gfx: GFX_LEVEL(), cut: SM.S.tier, cuts: SM.S.steps, cpu: SM.S.cpu, ram: SM.S.ram, threads: SM.S.threads, hot: SM.S.pressure, px: renderer.domElement.width + 'x' + renderer.domElement.height, gpu: String(GPU || '').slice(0, 80) }); }
  Object.assign(PF, { n: 0, ms: 0, cpu: 0, slow: 0, hitch: 0, worst: 0, top: 0 });
}
const spd = []; let raceSeen = 0, coast = 0, coastV = 0;
setInterval(() => {
  const on = state.mode === 'racing' && !state.paused && !pauseMenu; markRace(on);
  if (on && raceSeen !== raceNo) { raceSeen = raceNo; keySend(); perfSend(); logEvent('race_start'); }
  const c = on ? inp() : {}, v = Math.hypot(player.vx, player.vz) * 3.6;
  if (on && !c.gas && !c.brake && !c.hand && !mobile && !player.flip && !player.out) {   // rolling out without gas: did the player let go, or did the key get lost?
    if (coast === 0) coastV = v; if (++coast === 6 && coastV > 90 && v < coastV * 0.8) logEvent('slowed_without_gas', { from: Math.round(coastV), why: gasOff }, 15000);
  } else coast = 0;
  if (!on || !c.gas || c.brake || c.hand || player.flip || player.out) { spd.length = 0; return; }
  spd.push({ v, hits: player.hits || 0, off: player.off }); if (spd.length > 7) spd.shift();
  const top = Math.max(...spd.map(s => s.v)); if (top > 90 && v < top * 0.67 && logEvent('slowed_with_gas', { from: Math.round(top), hit: (player.hits || 0) > spd[0].hits, wasOff: spd.some(s => s.off) }, 15000)) spd.length = 0;
}, 500);
// A report reaches the others 0.1 - 0.3 s after it was sent (player, server, friend): without counting that, every car is drawn metres behind its real place,
// both players believe they lead, and a bump is felt by one of them only. All games of a race share one zero: the moment of GO on the room's clock.
let goZero = null;
// The moment of GO reaches every game in one message. If that one was slow, this game's zero is late for the whole race: the others then draw this car too far ahead
// (7 m at 0.15 s), and it draws them too far behind. So both games tell each other how late the other's reports seem to be: one number is too big by exactly
// what the other is too small, half their sum is the real delay. (A game from before this change drops the note unread.)
function tellLate(id, o, t) {
  if (goZero === null || t < (o.lateAt || 0)) return; const d = Math.round(o.off - goZero), n = o.lateN | 0;
  o.lateAt = t + (n < 3 ? 400 : 3000); if (n > 5 && Math.abs(d - o.lateSaid) < 6) return;
  o.lateN = n + 1; o.lateSaid = d; mpSend({ t: 'sig', to: id, d: JSON.stringify({ late: d, race: mp.raceId }) });
}
function lagOf(off, late) {   // off: our clock minus the sender's, by the fastest report. Seconds the fastest report was on its way
  const rtt = mpRtt(), d = goZero === null ? -1 : off - goZero;
  if (Number.isFinite(late) && goZero !== null) return Math.max(0, Math.min(0.35, (d + late) / 2000));
  return (d > rtt / 2 - 40 && d < rtt / 2 + 500 ? Math.max(rtt / 2, Math.min(d, rtt / 2 + 200)) : Math.min(rtt, 200)) / 1000;   // (a game from before this change sends another clock: then our own way there and back is the best guess)
}
const NET_HZ = 20, EXTRAP_S = 0.4, ROLL_S = 1.6, KICK_S = 0.6, HIT_MS = 700, TURN_MS = 85, EASE = 9, SNAP_U = 15, TELEPORT_U = 150;
const models = [];   // loaded car models, same order as CARS
const modelOf = i => models[i] || models[build.car] || models.find(Boolean);
let myPos = 99, netT = null, garageFrom = null, leaveArmed = 0, endArmed = 0;
const remotes = new Map();   // id -> { mesh, label, snaps, paint, name, prog, lap, racing, finished, away, r, off, touch }
function nameTag(text) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 64; const x = c.getContext('2d');
  x.font = 'bold 34px system-ui,sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillStyle = 'rgba(0,0,0,.55)'; const w = Math.min(250, x.measureText(text).width + 28); x.fillRect(128 - w / 2, 8, w, 48);
  x.fillStyle = '#fff'; x.fillText(text, 128, 33);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true })); sp.scale.set(4.4, 1.1, 1); sp.position.y = 2.7; sp.renderOrder = 5;
  return sp;
}
function getRemote(r) {
  let o = remotes.get(r.id);
  const carIdx = Math.min(CARS.length - 1, (r.look | 0) >> 6 & 15);
  if (o && o.car !== carIdx && models[carIdx]) { o.mesh.remove(o.label); scene.remove(o.mesh); disposeCar(o.mesh); const mesh = makeCar(modelOf(carIdx), PAINTS[o.paint] ?? PAINTS[1]); mesh.add(o.label); o.mesh = mesh; o.car = carIdx; o.look = -1; primeSoon(); }
  if (!models[carIdx]) getCar(carIdx).then(() => { if (remotes.has(r.id)) getRemote(r); }).catch(() => {});   // a friend's car that is not here yet: another one stands in until it is
  if (!o && models.length) {
    const mesh = makeCar(modelOf(carIdx), PAINTS[r.paint] ?? PAINTS[1]), label = nameTag(r.name);
    mesh.add(label); o = { id: r.id, car: carIdx, look: -1, mesh, label, snaps: [], paint: r.paint | 0, name: r.name, prog: 0, lap: 0, racing: false, finished: false, away: false, r: null, off: null, touch: 0, av: 0, lvf: 0 };
    remotes.set(r.id, o); primeSoon();
  }
  const look = (r.look | 0) & 63;
  if (o && ((r.paint != null && (r.paint | 0) !== o.paint && PAINTS[r.paint | 0] != null) || look !== o.look)) {   // they picked another colour / livery
    if (PAINTS[r.paint | 0] != null) o.paint = r.paint | 0;
    o.look = look; setLook(o.mesh, PAINTS[o.paint], Math.min(LIVERIES.length - 1, look >> 4), ACCENTS[look & 15] ?? ACCENTS[0]);
  }
  return o;
}
// free the GPU memory of a car: its own (cloned) materials, the name tag texture and any dented copy of the bodywork
function disposeCar(car) {
  if (car.contact) { car.remove(car.contact); car.contact = null; }   // (shared by every car)
  rearFree(car);   // (their materials are shared)
  bodyLod(car, false);   // the light body is shared by every car: never free it with one car
  if (car.lodMat) { car.lodMat.dispose(); car.lodMat = null; }
  car.traverse(o => {
    for (const m of [].concat(o.material || [])) { if (m.map && m.map.isCanvasTexture && !isRimPicture(m.map)) m.map.dispose(); m.dispose(); }
    if (o.userData.origGeo) o.geometry.dispose();   // the dent copy; the original geometry is shared with the model
  });
}
function dropRemote(id) {
  const o = remotes.get(id); if (!o) return;
  scene.remove(o.mesh); disposeCar(o.mesh); remotes.delete(id);
}
let netN = 0;   // every second report goes to the room (10 a second), every one to the friends on the fast line
function sendState(force) {
  if (!force && state.mode !== 'racing' && state.mode !== 'finished') return;
  const p = player, f = (driftLit() ? 1 : 0) | (p.drifting || (p.slip > 4.5 && Math.abs(p.vf) > 14) ? 2 : 0) | (p.off ? 4 : 0) | (p.finished ? 8 : 0);
  const vl = p.vx * Math.sin(p.h) + p.vz * Math.cos(p.h), ts = Math.round(lastSimAt - (STEP.fast ? STEP.left * 1000 : 0) - (goZero || 0)), r = v => Math.round(v * 1000) / 1000;
  fastSend([r(p.x), r(p.z), r(p.h), r(p.vf), r(p.steer), r(p.prog), p.lap, p.nitroOn ? 1 : 0, f, r(vl), ts]);
  if (force || netN++ % 2 === 0) mpSend({ t: 'state', x: p.x, z: p.z, h: p.h, vf: p.vf, st: p.steer, pg: p.prog, lap: p.lap, n: p.nitroOn ? 1 : 0, f, vl, ts });   // the time of the frame this place belongs to, not of the sending
}
// reports go out from a timer, not from the frame loop: steady whatever the frame rate, and still going in a
// background tab (where animation frames stop: the timer then also keeps the car simulated)
// (the browser lets a hidden page's timers run once a second only; a worker's timer goes on as before)
let bgT = null;
function bgTimer() {
  const on = document.hidden && netT !== null; if (!on) { if (bgT) bgT.terminate(); bgT = null; return; }
  if (!bgT) try { const u = URL.createObjectURL(new Blob([`setInterval(() => postMessage(0), ${1000 / NET_HZ})`], { type: 'text/javascript' })); bgT = new Worker(u); URL.revokeObjectURL(u); let last = 0; bgT.onmessage = () => { const t = performance.now(); if (t - last > 30) { last = t; netTick(); } }; } catch { bgT = null; }
}
document.addEventListener('visibilitychange', bgTimer);
function netStart() { clearInterval(netT); netT = setInterval(netTick, 1000 / NET_HZ); bgTimer(); }
function netStop() { clearInterval(netT); netT = null; bgTimer(); }
function netTick() {
  if (!mp.inRace) return;
  const now = performance.now();
  if (now - lastFrameAt > 250 && state.mode !== 'loading') {
    let left = Math.min(1, (now - lastSimAt) / 1000); lastSimAt = now;
    while (left > 1e-6) { const h = Math.min(0.05, left); simulate(h, now); left -= h; }
  }
  sendState();
}
const lerpAng = (a, b, f) => a + angDiff(b, a) * f;
// where a remote car is now, predicted from its newest report
function remoteTarget(o, now) {
  const b = o.snaps, s = b[b.length - 1], p = b.length > 1 ? b.findLast(q => s.T - q.T > TURN_MS) || b[0] : null;
  const lag = s.grid ? 0 : Math.min(0.35, o.lag || 0), wait = Math.max(0, (now - s.T) / 1000), over = Math.min(ROLL_S, Math.max(0, wait - EXTRAP_S)), roll = 1 - over / ROLL_S, moving = roll > 0.2 && !o.away, e = Math.min(wait, EXTRAP_S) + over * (1 + roll) / 2 + lag;   // nothing heard for 0.4 s: it rolls on and stands after 2 s (it stopped dead at once and jumped when the next report came: stop, go, stop, go on mobile data)
  const w = p && s.T - p.T > 20 ? Math.max(-3, Math.min(3, angDiff(s.h, p.h) / ((s.T - p.T) / 1000))) : 0;
  let ac = p && s.T - p.T > 20 && s.T - p.T < 400 ? (s.vf - p.vf) / ((s.T - p.T) / 1000) : 0; ac = Math.abs(ac) > 32 ? 0 : Math.max(-25, Math.min(15, ac)) * Math.min(e, 0.25);   // speeding up or braking goes on for a moment too (more than a car can do was a crash: that does not go on)
  const turn = Math.max(-1.2, Math.min(1.2, w)) * e, vel = (h, a = 0) => [Math.cos(h) * (s.vf + a) + Math.sin(h) * s.vl, -Math.sin(h) * (s.vf + a) + Math.cos(h) * s.vl], [mx, mz] = vel(s.h + turn / 2, ac / 2), [vx, vz] = vel(s.h + turn, ac);   // along the bend, not straight on
  // bumped by us a moment ago: each push counts here at once, until a report that was sent after it (and so has it in it already) arrives. Before this the car stood in the way like a wall for the time of a round trip:
  // the same bump was felt again in every picture, almost twice as hard in all, and its drawing stopped and jumped back
  let kx = 0, kz = 0, px = 0, pz = 0;
  if (o.kicks && o.kicks.length) {
    // (does its report show the push already? A small one: both games feel it at the same moment. A big one: only when its speed has changed that way, for its game may have to be told first)
    const sent = s.T - lag * 1000, [ax, az] = vel(s.h);
    o.kicks = o.kicks.filter(k => now - k.at < KICK_S * 1000 && (sent < k.at || k.v > 3 && sent < k.at + lag * 1000 + 100 && (ax - k.fx) * k.vx + (az - k.fz) * k.vz < 0.4 * k.v * k.v));
    for (const k of o.kicks) { const t = (now - k.at) / 1000; kx += k.vx; kz += k.vz; px += k.x + k.vx * t; pz += k.z + k.vz * t; }
  }
  return { x: s.x + mx * e + px, z: s.z + mz * e + pz, h: s.h + w * e, e, vx: vx * roll + kx, vz: vz * roll + kz, vf: s.vf * roll, moving, s };
}
// looking ahead never goes through the guard rail (a friend who hit the wall was drawn 4 m inside it until the next report)
function wallStop(g) {
  const { pts, nors } = track, i0 = ((Math.round(g.s.pg ?? 0) % N) + N) % N, [i] = nearestIdx(g.x, g.z, i0), n = nors[i], off = (g.x - pts[i].x) * n.x + (g.z - pts[i].z) * n.z, a = Math.abs(Math.cos(g.h) * n.x - Math.sin(g.h) * n.z), lim = BARRIER - 0.3 - PH.HALF_LEN * a - PH.HALF_WID * Math.sqrt(Math.max(0, 1 - a * a));
  if (Math.abs(off) <= lim || Math.abs(off) > BARRIER + 12) return g;
  const d = Math.sign(off), over = Math.abs(off) - lim, v = (g.vx * n.x + g.vz * n.z) * d; g.x -= n.x * d * over; g.z -= n.z * d * over; if (v > 0) { g.vx -= n.x * d * v; g.vz -= n.z * d * v; }
  return g;
}
// how long a car has been standing (counted from GO); a car that stood long enough to be a ghost turns solid again only when it drives AND is clear of the other
const GHOST_S = 1.5;
const stillFor = (t = 0, v, gap, dt) => state.mode !== 'racing' && state.mode !== 'finished' ? 0 : Math.abs(v) < 4 ? t + dt : t > GHOST_S && gap < 2.5 * CAR_R ? t : 0;
function stepRemotes(dt, hung = false) {
  { let gap = 1e9; for (const o of remotes.values()) if (o.racing && o.r) gap = Math.min(gap, Math.hypot(player.x - o.r.x, player.z - o.r.z)); player.ghostT = stillFor(player.ghostT, player.vf, gap, dt); }
  if (hung) NW.hungAt = performance.now();
  const now = performance.now(), night = track.theme.night, dim = night || track.weather === 'rain' || track.weather === 'sunset';
  for (const o of remotes.values()) {
    if (!o.snaps.length) { o.mesh.visible = false; continue; }
    const g = wallStop(remoteTarget(o, now)), s = g.s, car = o.mesh;
    if (s.pg !== undefined) o.prog = s.pg + Math.max(0, s.vf) * g.e / track.spacing;   // who leads: compared at the same moment
    let r = o.r;
    if (!r || o.cut || hung) { o.cut = false; r = o.r = { x: g.x, z: g.z, h: g.h }; }   // (put back on the track, or this device hung: there at once, no gliding across the road)
    else {   // move with the predicted velocity, and ease out the difference to the prediction (snap only when far off)
      r.x += g.vx * dt; r.z += g.vz * dt;
      const ex = g.x - r.x, ez = g.z - r.z;
      const er = Math.hypot(ex, ez); netJump(o, er, now);
      if (er > TELEPORT_U) { r.x = g.x; r.z = g.z; r.h = g.h; }   // a real teleport / respawn far away: jump
      else if (er > SNAP_U) { const c = Math.min(er, 90 * dt) / er; r.x += ex * c; r.z += ez * c; r.h = lerpAng(r.h, g.h, Math.min(1, 10 * dt)); }   // far behind after a dead patch: catch up fast but visibly (no 30 m jump)
      else { const k = 1 - Math.exp(-EASE * dt); r.x += ex * k; r.z += ez * k; r.h = lerpAng(r.h, g.h, 1 - Math.exp(-12 * dt)); }
    }
    car.visible = o.racing; car.position.set(r.x, 0, r.z); car.rotation.y = r.h;
    spinCar(car, g.vf, s.st, dt);
    // body motion like your own car: lean into the corner, pitch under acceleration / braking, a little road rumble
    o.av += ((g.vf - o.lvf) / Math.max(dt, 1e-3) - o.av) * Math.min(1, 6 * dt); o.lvf = g.vf;
    const sp = Math.abs(g.vf), drift = g.moving && (s.f & 2) && sp > 14, off = g.moving && (s.f & 4);
    const roll = Math.max(-1, Math.min(1, s.st * Math.min(1, sp / 30))) * 0.07 + (drift ? Math.sign(s.st) * 0.05 : 0);
    const pitch = Math.max(-0.05, Math.min(0.05, o.av * 0.0016)) + (g.moving && s.n ? 0.03 : 0);
    car.roll += (roll - car.roll) * Math.min(1, 7 * dt); car.pitch += (pitch - car.pitch) * Math.min(1, 7 * dt);
    car.inner.rotation.x = car.roll; car.inner.rotation.z = car.pitch;
    const rumble = (off ? 0.07 : 0.012) * Math.min(1, sp / 25);
    car.inner.position.y = Math.sin(simT * 38 + r.x) * rumble + Math.sin(simT * 11) * rumble * 0.6;
    for (const m of car.tails) m.emissiveIntensity = 1 + (g.moving && (s.f & 1) ? 3 : 0);
    rearStep(car, dim, track.weather === 'rain', g.moving && !!(s.f & 1), poolNow());
    for (const m of car.heads) m.emissiveIntensity = dim ? 4 : 1.2;
    const fx = Math.cos(r.h), fz = -Math.sin(r.h), sx = Math.sin(r.h), sz = Math.cos(r.h);
    { const b = nosPhase(r, !!(g.moving && s.n), dt); if (b >= 0 && car.visible && Math.random() < 0.7) nitroFlame(r.x, r.z, fx, fz, Math.sin(r.h), Math.cos(r.h), b); }
    smokeOf = 32 + [...remotes.keys()].indexOf(o.id);
    if (car.visible && (drift || (off && sp > 8))) for (const wx of [-1, 1]) {
      const px = r.x - fx * 1.3 + sx * wx * 0.95, pz = r.z - fz * 1.3 + sz * wx * 0.95;
      for (let k = 0; k < 2; k++) if (Math.random() < 0.8) emit(off ? dust : smoke, px + (Math.random() - 0.5) * 0.6, 0.2 + Math.random() * 0.3, pz + (Math.random() - 0.5) * 0.6, (Math.random() - 0.5) * 3 - fx * 2.5, 0.8 + Math.random() * 1.6, (Math.random() - 0.5) * 3 - fz * 2.5, 1.0 + Math.random() * 0.6, 1.5 + Math.random() * 0.8, off ? 3.4 : 5.2);
      if (drift && !off) addSkid(px, pz, r.h, o.id + ':' + wx);
    } smokeOf = 0;
    // contact: you are pushed out of another car (each player resolves their own car, like with the AI cars). The other
    // car's velocity is the one it REPORTED, so the knock does not depend on network jitter, and both screens agree.
    o.touch = Math.max(0, o.touch - dt); const q = o.told && feelTold(o, now) ? wallStop(remoteTarget(o, now)) : g;   // (told of a bump just now: the friend's car has its push too, or the two would hit once more right here)
    const done = o.finished || (s.f & 8);
    // a car that stands still, or whose player is not heard from (still loading, bad connection), is not solid: hitting it at
    // full speed stopped you dead for no reason you could see. It is solid again once it drives and you are clear of it.
    // Both screens use the same rule for both cars, so a bump is either felt by both players or by neither.
    o.stillT = stillFor(o.stillT, s.vf, Math.hypot(player.x - g.x, player.z - g.z), dt);
    const ghost = s.grid || now - s.T > 1200 || o.stillT > GHOST_S || player.ghostT > GHOST_S;
    if (o.racing && !done && !ghost && !o.away && !player.finished && (state.mode === 'racing' || state.mode === 'finished')) {
      const hit = carContact(q.x, q.z, q.vx, q.vz, 1, 1);   // against where the car really is (predicted), not the eased drawing
      if (hit && newImpact(o, hit.power)) { damageCar(car, r.x + hit.nx * CAR_R, r.z + hit.nz * CAR_R, hit.power, g.vx, g.vz); damageCar(player.mesh, player.x - hit.nx * CAR_R, player.z - hit.nz * CAR_R, hit.power, player.vx, player.vz); }
      if (hit) {
        const c = Math.cos(s.h), n = Math.sin(s.h); if (hit.power > 3) (o.kicks ||= []).push({ at: now, vx: hit.dvx, vz: hit.dvz, v: Math.hypot(hit.dvx, hit.dvz), x: hit.cx, z: hit.cz, fx: c * s.vf + n * s.vl, fz: -n * s.vf + c * s.vl }); if (o.kicks && o.kicks.length > 90) o.kicks.shift();
        // tell the other player: with a slow connection their game often sees no contact at all, and only one of the two felt the bump
        if (hit.power > 1 && newHit(o, hit.power, now)) mpHit(o.id, [mp.raceId, hit.dvx, hit.dvz, hit.power, hit.nx, hit.nz].map(v => Math.round(v * 100) / 100));
      }
    }
  }
}
const newHit = (o, power, now) => { if (now - (o.hitAt ?? -1e9) < HIT_MS && power < (o.hitP || 0) + 6) return false; o.hitAt = now; o.hitP = power; return true; };   // one message for one bump, and one more when it gets clearly harder
// another player's game says that we two bumped. Felt already: nothing. Not felt here, and they really are next to us: take our half of it now
function bumped(id, a) {
  const o = remotes.get(id); if (o && Array.isArray(a)) { const s = o.snaps[o.snaps.length - 1], c = s ? Math.cos(s.h) : 1, n = s ? Math.sin(s.h) : 0; o.told = { at: performance.now(), a, fx: s ? c * s.vf + n * s.vl : 0, fz: s ? -n * s.vf + c * s.vl : 0 }; }   // felt when the two touch here too, see below
}
function feelTold(o, now) {
  const a = o.told.a; if (!o.racing || !o.snaps.length || o.away || o.finished || player.finished || state.mode !== 'racing') { o.told = null; return; }
  if (a.length !== 6 || !a.every(v => typeof v === 'number' && Number.isFinite(v)) || a[0] !== mp.raceId || o.stillT > GHOST_S + 0.6 || player.ghostT > GHOST_S + 0.6) { o.told = null; return; }   // (+ 0.6: the two games do not start counting at the same moment; whoever felt it saw a solid car)
  let [, dvx, dvz, power, nx, nz] = a; const v = Math.hypot(dvx, dvz), g = wallStop(remoteTarget(o, now)), gap = Math.hypot(player.x - g.x, player.z - g.z);
  if (gap > 2 * CAR_R + 0.3 && now - o.told.at < 120 && (player.vx - g.vx) * (player.x - g.x) + (player.vz - g.vz) * (player.z - g.z) < 0) return;   // still coming closer: not bouncing off thin air, wait for the touch (0.12 s at most)
  const told = o.told; o.told = null; if (gap > 2 * CAR_R + 3 + Math.hypot(player.vx - g.vx, player.vz - g.vz) * 0.35) return;   // too far away to be true
  if (v > 45) { dvx *= 45 / v; dvz *= 45 / v; } power = Math.max(0, Math.min(90, power)); if (!newHit(o, power, now)) return;
  player.vx += dvx; player.vz += dvz; if (power > 5 && !NOLIM) player.flowTop = 0;
  // the friend's car got the opposite push, about one message time ago. Without this it still seemed to come at us (or to stand in the way) and the same bump was felt again, a third harder in all
  if (power > 3) (o.kicks ||= []).push({ at: told.at - Math.min(0.35, o.lag || 0) * 1000, vx: -dvx, vz: -dvz, v: Math.hypot(dvx, dvz), x: 0, z: 0, fx: told.fx, fz: told.fz });
  if (power > 2 && player.hitT <= 0) { player.hitT = 0.3; crash(Math.min(1, 0.25 + power / 25)); camera.userData.hit = Math.min(0.5, 0.15 + power / 60); }
  if (newImpact(o, power)) { const c = o.mesh.position; damageCar(player.mesh, player.x + nx * CAR_R, player.z + nz * CAR_R, power, player.vx, player.vz); damageCar(o.mesh, c.x - nx * CAR_R, c.z - nz * CAR_R, power, g.vx, g.vz); }
  return true;
}
// online: your car shows the colour the room gave you (two players never share a colour)
function paintMine() {
  const me = mp.on && mp.lobby && mp.lobby.players.find(p => p.id === mp.id);
  if (me && player.mesh && PAINTS[me.paint] != null) setLook(player.mesh, PAINTS[me.paint], build.livery, ACCENTS[build.accent]);
}
// tell the room once this track and its scenery are here: the start waits for it
let readyFor = '';
function tellReady(idx) {
  const k = mp.id + ':' + idx; if (readyFor === k) return; readyFor = k;
  setTimeout(() => whenSceneLoaded(12000).then(warmUp).then(() => { if (readyFor === k && mp.on) mpSend({ t: 'ready', track: idx }); else if (readyFor === k) readyFor = ''; }), 0);
}
const mpApi = {
  paint: () => build.paint, look: () => lookOf(build), paintHex: i => PAINTS[i].toString(16).padStart(6, '0'),
  welcome() { readyFor = ''; },   // a new connection: the room has forgotten that this track is loaded, tell it again (it waited 15 s for nothing)
  inGarage: () => document.body.classList.contains('garage'),
  leaveGarage() { if (state.paused) toggleGarage(false); },
  clock: () => performance.now() - (goZero || 0), hit: bumped,
  late(id, m) { const o = remotes.get(id); if (o && m.race === mp.raceId && Math.abs(m.late) < 5000) o.late = m.late; },
  ding() { beep(880, 0.12); buzz(30); },
  joined(back) {   // in the room: park on the grid and wait
    if (back && state.paused) return;   // reconnected while in the garage: stay there
    closeMenu();   // (it stayed on top of the whole race for everyone who came in through Home → Online)
    for (const id of [...remotes.keys()]) dropRemote(id);
    resetRace(mp.lobby && trackOk(mp.lobby.track) ? mp.lobby.track : TRACKS_ON[0]); state.mode = 'lobby'; msg('');
  },
  lobby(L) {
    paintMine();
    if (mp.inRace) return;
    if (trackOk(L.track)) tellReady(L.track);
    for (const p of L.players) if (p.id !== mp.id) { const o = getRemote(p); if (o) o.racing = false; }
    for (const id of [...remotes.keys()]) if (!L.players.some(p => p.id === id)) dropRemote(id);
    if (state.mode === 'lobby' && trackOk(L.track) && track.idx !== L.track) { resetRace(L.track); state.mode = 'lobby'; }
  },
  start(m) {
    if (state.paused) toggleGarage(false);   // (only after a reload or a lost connection: nobody is in the garage at a normal start)
    UI.closeSettings(); closeMenu(); showPanel(false); setHamb(false); loader(false);
    for (const id of [...remotes.keys()]) if (!m.racers.some(r => r.id === id)) dropRemote(id);
    for (const r of m.racers) if (r.id !== mp.id) { const o = getRemote(r); if (o) Object.assign(o, { snaps: [], r: null, off: null, ts: null, racing: true, finished: false, away: false, prog: 0, lap: 0, touch: 0, kicks: null, told: null, late: null, lateAt: 0, lateN: 0, cut: false, jumping: false, gapAt: undefined, lastArr: undefined, hitAt: undefined, stillT: 0 }); }
    for (const o of remotes.values()) repairCar(o.mesh);
    const t0 = performance.now();   // the room's clock started now: rebuilding a track must not make this player start late
    goZero = t0 + m.in - mpRtt() / 2; resetRace(trackOk(m.track) ? m.track : TRACKS_ON[0]); state.goAt = t0 + m.in; state.countdown = Math.max(0.001, m.in / 1000); myPos = 99;
    if (m.at) {   // back after a reload: go on from the place the room last saw
      const i = ((Math.round(m.at.pg) % N) + N) % N, t = track.tans[i], run = Math.max(0, -m.in / 1000);
      Object.assign(player, { x: track.pts[i].x, z: track.pts[i].z, h: Math.atan2(-t.z, t.x), idx: i, prog: m.at.pg, lap: Math.max(0, Math.floor(m.at.pg / N)), started: m.at.pg >= 0, lapStart: run });
      camInit = false;
    }
    const now = performance.now();
    for (const r of m.racers) if (r.id !== mp.id) { const g = gridSlot(r.slot), o = remotes.get(r.id); if (o) { o.snaps = [{ T: now - 500, x: g.x, z: g.z, h: g.h, vf: 0, vl: 0, st: 0, n: 0, f: 0, grid: true }]; o.prog = g.prog; } }
    netReset(); netStart();
  },
  entered(r, at) {   // someone came back into the running race: their car waits at its last place (or on the grid) until it reports
    const old = remotes.get(r.id); if (old && old.racing) return;   // (a short drop: the car never went away)
    const o = getRemote(r); if (!o) return;
    let g = gridSlot(r.slot); if (at) { const i = ((Math.round(at.pg) % N) + N) % N, t = track.tans[i]; g = { x: at.x, z: at.z, h: Math.atan2(-t.z, t.x), prog: at.pg }; }
    Object.assign(o, { r: null, off: null, ts: null, late: null, lateAt: 0, lateN: 0, racing: true, finished: false, away: false, prog: g.prog, lap: Math.max(0, Math.floor(g.prog / N)), touch: 0, snaps: [{ T: performance.now() - 500, x: g.x, z: g.z, h: g.h, vf: 0, vl: 0, st: 0, n: 0, f: 0, grid: true }] });
    flashWarn(`🏁 ${r.name} is back in the race`, 2000, false);
  },
  states(list) {
    const t = performance.now();
    for (const [id, x, z, h, vf, st, pg, lap, n, f = 0, vl = 0, ts = null] of list) {
      if (id === mp.id) continue; const o = remotes.get(id); if (!o || !o.racing) continue;
      if (Number.isFinite(ts)) { if (o.ts != null && ts <= o.ts && ts > o.ts - 3000) continue; o.ts = ts; }   // the same report came earlier, on the fast line
      const gap = t - (o.lastArr ?? t); if (gap > 500) o.gapAt = t; if (gap > NW.quiet) NW.quiet = gap;
      let T = t;   // when the report was sent, on our clock: arrival minus (network delay - the fastest delay seen)
      if (Number.isFinite(ts)) {
        const d = t - ts;
        o.off = o.off == null || d < o.off || d > o.off + 3000 ? d : Math.min(d, o.off + 0.05 * (t - (o.lastArr || t)));   // slowly forget an old fastest
        T = ts + o.off;
      }
      o.lastArr = t; o.away = false; if (o.off != null) { const s = fastShift(id, mp.raceId); if (s === null) tellLate(id, o, t); o.lag = s === null ? lagOf(o.off, o.late) : Math.max(0, Math.min(0.35, (o.off - s) / 1000)); }   // (the fast line knows how far the two clocks are apart: then the delay is known, not guessed)
      const last = o.snaps[o.snaps.length - 1];
      if (last && last.grid) { o.snaps = []; o.r = null; }   // its first real report: draw it there at once
      else if (last && T < last.T) continue;                // older than what we have
      else if (last && last.timed && Number.isFinite(ts) && T - last.T < 1500) { const d = (T - last.T) / 1000, mx = x - last.x, mz = z - last.z, c = Math.cos(last.h), n = Math.sin(last.h), on = mx * c - mz * n, side = mx * n + mz * c, top = Math.max(last.vf, vf, 0) * d; if (on > top + 5 || on < -5 || Math.abs(side) > 5 + top * 0.5) { o.cut = true; o.snaps = []; o.kicks = null; } }
      o.snaps.push({ T, x, z, h, vf, st, pg, n, f: f | 0, vl: vl || 0, timed: Number.isFinite(ts) }); if (o.snaps.length > 12) o.snaps.shift();
      o.prog = pg; o.lap = lap;
    }
  },
  finished(m) {
    if (m.id === mp.id) { myPos = m.pos; msg(m.pos === 1 ? 'You won!' : `${mpOrd(m.pos)} place`, `${mpTime(m.time)}<br>Waiting for your friends to finish`); return; }
    const o = remotes.get(m.id); if (o) { o.finished = true; o.pos = m.pos; }
    flashWarn(`${racerName(m.id)} finished ${mpOrd(m.pos)}`, 2200, false);
  },
  deadline(ms) { state.endsAt = performance.now() + ms; },
  results(list) {
    netReport(); netStop(); state.endsAt = 0;
    const k = list.findIndex(r => r.id === mp.id), won = k >= 0 && !list[k].dnf, paint = id => PAINTS[(mp.racers.find(r => r.id === id) || {}).paint] ?? PAINTS[1];
    const rows = list.map(r => ({ me: r.id === mp.id, name: r.id === mp.id ? 'You' : mpEsc(r.name), color: '#' + paint(r.id).toString(16).padStart(6, '0'), t: r.dnf ? null : r.time }));
    finishCard({ place: won ? k + 1 : 0, where: track.theme.name, order: rows.filter(r => r.t != null), race: 'mp' + mp.raceId, note: 'Going back to the room' });
    $msg.querySelector('.podium').insertAdjacentHTML('afterend', `<table class="rtable">${rows.map((r, i) => `<tr class="${r.me ? 'me' : ''}"><td>${r.t == null ? '' : i + 1}</td><td><i class="dot" style="background:${r.color}"></i>${r.name}</td><td>${r.t == null ? 'Did not finish' : mpTime(r.t)}</td></tr>`).join('')}</table>`);
    $msg.classList.toggle('win', won && k < 3);
    if (won && k < 3) winStart(k + 1);
    if (state.mode !== 'finished') state.mode = 'lobby';
    for (const o of remotes.values()) o.racing = false;
    setTimeout(() => { if (mp.on && !mp.inRace) { showPanel(true); msg(''); state.mode = 'lobby'; } }, 7000);
  },
  raceLeft() {   // "Leave race": back on the grid, in the room
    netReport(); netStop(); for (const o of remotes.values()) o.racing = false;
    resetRace(track.idx); state.mode = 'lobby'; msg('');
  },
  gone(id) { dropRemote(id); },
  away(id) { const o = remotes.get(id); if (o) o.away = true; },   // dropped mid-race: drawn stopped until it reconnects
  event: logEvent,
  connection(ok) { if (ok) flashWarn('📶 Reconnected', 1500, false); else flashWarn('📶 Connection lost — reconnecting…', 30000, true); },
  raceOver() {   // reconnected after the race ended: the lobby (with the results) is shown
    netStop(); state.endsAt = 0; state.mode = 'lobby';
    for (const o of remotes.values()) o.racing = false;
    msg('Race over', 'It ended while you were disconnected'); showPanel(true);
  },
  left() { netStop(); state.endsAt = 0; for (const id of [...remotes.keys()]) dropRemote(id); applyBuildVisuals(); openMenu(); },   // left the room: back to the start menu
  closed() { if (!mp.on && state.mode === 'menu') openMenu(); },   // online panel closed without joining a room → back to the start menu
  pick(i) { build.paint = i; saveBuild(); },                       // colour picked in the room: also becomes your garage colour
  garage() { garageFrom = 'panel'; showPanel(false); toggleGarage(true); },
  paintCount: PAINTS.length,
};
// ---------- a slow network: say so, and keep count of what made a friend's car jump, us or the network ----------
const SLOW_MS = 200, JUMP_U = 5;   // a ping over this is slow; a friend's car drawn further off than this is a jump one can see
const NW = { t: 0, told: -1e9, tells: 0, race: 0, slowT: 0, pings: [], my_net: 0, friend: 0, my_device: 0, game: 0, quiet: 0, hungAt: -1e9, netAt: -1e9 };
// whose network is slow right now: { who: 'me' or the friend's id, ms } or null. ping: there and back to the room; waits: how long an answer is overdue; far: friends with the seconds their reports take (one way)
function slowNet({ ping, waits, far, direct }) {
  if (waits > 1200) return { who: 'me', ms: Math.round(waits) };
  if (ping > SLOW_MS && !direct) return { who: 'me', ms: Math.round(ping) };   // (every friend on a good line straight to us: the way to the room does not matter)
  const f = far.filter(f => f.lag * 1000 - ping / 2 > SLOW_MS / 2 && f.lag * 1000 > SLOW_MS * 0.8 || f.quiet > 1200).sort((a, b) => b.lag - a.lag)[0];
  return f ? { who: f.id, ms: Math.round(Math.max(f.lag * 1000, f.quiet > 1200 ? f.quiet : 0)) } : null;
}
function netWatch() {
  if (!mp.on) { NW.slowT = 0; return; }
  const now = performance.now(), ping = mpPing(), waits = mpWaits(), F = fastState(), racing = mp.inRace && state.mode === 'racing', far = [];
  if (racing && ping) NW.pings.push(ping);
  if (racing) for (const [id, o] of remotes) if (o.racing && !o.finished && !o.away && o.snaps.length && !o.snaps[0].grid) far.push({ id, lag: o.lag || 0, quiet: now - (o.lastArr || now) });
  const s = document.hidden ? null : slowNet({ ping, waits, far, direct: F.of > 0 && F.direct === F.of && !far.some(f => f.lag > 0.12) });
  if (s && s.who === 'me') NW.netAt = now;
  NW.slowT = s ? NW.slowT + 1 : 0; if (NW.slowT < 3 || now - NW.told < 60000) return;   // three seconds in a row, once a minute
  NW.told = now; const me = s.who === 'me';
  if (racing && NW.tells++ < 3) flashWarn(me ? `📶 Slow network detected: ${s.ms} ms` : `📶 Slow network: ${racerName(s.who)}`, 3500, true);
  logEvent('net_slow', { who: me ? 'me' : 'friend', ms: s.ms, ping: Math.round(ping), racing, friends: F.of, direct: F.direct }, 30000);
}
setInterval(netWatch, 1000);
// a friend's car was drawn far from where it belongs: whose fault? 'game' means ours: there the log says what was going on
function netJump(o, off, now) {
  if (off < JUMP_U) { if (off < 2) o.jumping = false; return; } if (o.jumping || !o.racing || state.mode !== 'racing' || o.snaps[0].grid) return; o.jumping = true;
  const why = now - NW.hungAt < 2000 ? 'my_device' : now - NW.netAt < 3000 || mpWaits() > 700 ? 'my_net' : now - (o.gapAt ?? -1e9) < 2000 || (o.lag || 0) > 0.2 ? 'friend' : 'game'; NW[why]++;
  if (why === 'game') logEvent('car_jump', { off: Math.round(off), kmh: Math.round(Math.hypot(o.r.vx || 0, o.r.vz || 0, o.snaps.at(-1).vf) * 3.6), bump: o.touch > 0 || now - (o.hitAt ?? -1e9) < 1500, ping: Math.round(mpPing()), lag: Math.round((o.lag || 0) * 1000), direct: fastState().direct }, 10000);
}
// one line for each race: how the network was, and what the jumps came from
function netReport() {
  if (NW.race === mp.raceId || !NW.pings.length) return; NW.race = mp.raceId; const p = [...NW.pings].sort((a, b) => a - b), F = fastState(), n = { my_net: NW.my_net, friend: NW.friend, my_device: NW.my_device, game: NW.game }, top = Object.entries(n).sort((a, b) => b[1] - a[1])[0];
  logEvent('net_race', { ping: Math.round(p[p.length >> 1]), pingMax: Math.round(p.at(-1)), friends: F.of, direct: F.direct, ...n, quiet: Math.round(NW.quiet), why: top[1] ? top[0] : 'smooth' });
}
function netReset() { Object.assign(NW, { pings: [], my_net: 0, friend: 0, my_device: 0, game: 0, quiet: 0, tells: 0, hungAt: -1e9, race: 0 }); }
addEventListener('pagehide', () => { if (mp.inRace) netReport(); });

// ---------- main loop: fixed physics steps of at most 50 ms (several per slow frame), adaptive resolution ----------
let lastSimAt = performance.now(), lastFrameAt = performance.now(), fpsAcc = 0, fpsN = 0;
let hudT = 0, hudN = 0;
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
    `render scale ${(pr / basePR * 100).toFixed(0)}% (pixel ratio ${pr.toFixed(2)} of ${basePR}, screen DPR ${devicePixelRatio})   canvas ${cv.width}×${cv.height}   left out ${SM.S.tier - 1} of 3, processor ${Math.round(SM.S.cpu * 100)}%${SM.S.pressure ? ' ' + SM.S.pressure : ''}`,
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
  if (garageHold > 0) garageHold -= dt; else garageAng += dt * 0.3 * (garageFrom === 'app' ? clamp01((REST - (performance.now() - lastInputAt)) / 4000) : 1);   // slow turn, paused while you drag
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
    } else msg(kbdWaiting() ? '' : String(c), NOLIM && !kbdWaiting() ? 'A burning car knocks out what it hits' : '');   // (205) the keys: a picture of the keyboard before the first three races (keyboard.js)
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
const REST = 20000, menuIdle = now => state.mode === 'menu' && (garageFrom === 'app' ? now - lastInputAt > REST : !state.paused && now - lastInputAt > 60000);   // (SM9) 'app' = the home screen of the Android app: the garage view, so it never rested and kept the phone warm
//   // (preview 115 review) not while the garage is open from the settings page: the car on the turntable froze after a minute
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
  const now0 = performance.now(); requestAnimationFrame(frame); frameId++;
  if (menuIdle(now)) { idleSkipped++; if (navigator.getGamepads && [...navigator.getGamepads()].some(g => g && (g.buttons.some(b => b.pressed) || g.axes.some(a => Math.abs(a) > 0.5)))) lastInputAt = now; return; }   // a gamepad wakes it too
  pad = padPoll();
  const raw = Math.max(0, (now - lastSimAt) / 1000); lastSimAt = now; const hung = now - lastFrameAt > 300; lastFrameAt = now;
  setMusic(state.mode === 'menu' || state.mode === 'lobby');   // menu tune on the start menu / online lobby, never during a race
  setRain(track.weather === 'rain' && !state.paused && !pauseMenu && (state.mode === 'countdown' || state.mode === 'racing' || state.mode === 'finished'));   // (preview 39) rain on the roof
  wetTyres(track.weather === 'rain' && state.mode === 'racing' && !state.paused && !pauseMenu && !player.off ? Math.hypot(player.vx, player.vz) : 0);
  setRaceMusic(settings.music !== false && !state.paused && !pauseMenu && (state.mode === 'countdown' || state.mode === 'racing' || state.mode === 'finished'));   // soft music while racing. Decided HERE only: off again further down meant a new start on every paused frame (800 sounds and 20 MB a second)
  if (pauseMenu && !state.paused) { hush(); updateAudio(0.14, 0, 0, false, false, raw, 0); renderFrame(); return; }   // (preview 37) pause menu: the world stands still
  showSharp(state.paused && state.mode === 'menu');
  if (state.mode === 'loading' || state.paused) { if (state.paused) { hush(); updateAudio(0.14, 0, 0, false, false, raw, 0); garageView(raw); } renderFrame(); return; }
  fpsAcc += raw; if (++fpsN >= 90) {
    const avg = fpsAcc / fpsN; fpsAcc = 0; fpsN = 0;
    slowHint(avg); capHint(avg); if (state.mode === 'racing') { LT.n++; if (avg > 0.0225 && !(avg > 0.032 && avg < 0.0345)) LT.slow++; }   // (exactly 30 fps = a battery saver, not a slow chip)
    if (state.mode === 'racing' && (SM.S.tier > 1 || SM.S.steps)) store.set('smooth', { tier: SM.S.tier, gpu: SM.S.gpu, at: Date.now() });
  }
  const tA = performance.now();
  const total = Math.min(0.25, raw), mix = stepTime(total, now);
  if (mp.on || mp.inRace) stepRemotes(total, hung);
  if (mix < 1) between(mix);   // from here on only the picture: the cars stand where they are at this very moment, between the last two steps
  const tB = performance.now();
  if (player.fly) flyPose(player);
  else { player.mesh.position.set(player.x, 0, player.z); player.mesh.rotation.y = player.h; if (!player.out) animatePlayer(total); }
  carsInSmoke(); smokeOver(smoke); smokeOver(dust); updPool(smoke, total); updPool(spray, total); updPool(trail, total); desertStep(total, player, track.pts, track.nors, BARRIER, weedHit); updPool(dust, total); updPool(flame, total); updPool(flameCore, total); updPool(nosBlue, total); updPool(nosRed, total); updPool(spark, total); updPool(rubber, total); winStep(total); stepDebris(total);
  updateCamera(total); stormStep(total, camera, settings.calm, thunder); keyFrame({ racing: state.mode === 'racing' && !player.finished && !state.paused, busy: !!player.flip || player.hitT > -0.5 || Math.abs(player.lat || 0) > BARRIER - 2 || (player.driftAmt || 0) > 0.02 || realDrive(), inp: inp(), steer: player.steer, h: player.h, view: camYaw ?? player.h, now, kmh: Math.hypot(player.vx, player.vz) * 3.6 }); if (state.mode === 'racing' && performance.now() - keySentAt > 30000) keySend(); updateWorld(total, camera, simT); hudT += total; if (++hudN > (SM.S.tier > 2 ? 2 : SM.S.tier > 1 ? 1 : 0)) { updateHud(hudT); drawMini(); hudT = hudN = 0; }   // (weak processor: every second or third picture is enough for the numbers)
 
  const tC = performance.now();
  renderFrame();
  if (mix < 1) backToStep();
  diagFrame(now, raw * 1000, tB - tA, tC - tB, performance.now() - tC);
  if (state.mode === 'racing' && !document.hidden && !drawHold) SM.tick(raw * 1000, performance.now() - now0, gpuDown, !!battery && !battery.charging);
}

// ---------- garage UI ----------
const GEARBOXES = [
  ['manual', 'Manual 6-speed', 'You shift (Q / E, or ⬇ ⬆ on phone). Hit the rev limiter and power cuts; shift too early and the engine bogs. Shift down at too high a speed and you money-shift: the rear locks up and the engine is damaged for the rest of the race. +4% punch in skilled hands.'],
  ['auto', 'Automatic', 'Shifts for you, with a short loss of power on every shift. Easy and balanced.'],
  ['cvt', 'CVT', 'No gears: smooth, steady power, engine droning at constant rpm. About 3% less peak acceleration.']];
const SLIDERS = [
  { key: 'wing', title: 'Wing angle', lo: 'flat', hi: 'steep', tip: 'More angle = more downforce (grip in fast corners) — but drag grows with the SQUARE of the angle. Too flat: the car floats and slides. Too steep: you are dragging a parachute and top speed collapses.' },
  { key: 'ride', title: 'Ride height', lo: 'slammed', hi: 'tall', tip: 'Low: ground effect adds downforce and cuts drag, but the floor scrapes on kerbs and grass and, very low, the car porpoises (flutters) at speed. High: safe and stable, but less downforce and more drag.' },
  { key: 'gearing', title: 'Final drive (gearing)', lo: 'short', hi: 'long', tip: 'Short: ferocious acceleration but you hit the rev limiter early and run out of gears. Long: high top speed on paper, but the car barely pulls away from a corner.' },
  { key: 'tyre', title: 'Tyre compound', lo: 'hard', hi: 'soft', tip: 'Soft: lots of grip, but more rolling resistance (lower top speed) and drifts are short. Hard: slides easily and lasts, but slow in corners.' },
  { key: 'diff', title: 'Rear differential', lo: 'open', hi: 'locked', tip: 'Locked: the rear steps out under power, long easy drifts — but the car pushes wide in clean corners. Open: stable and grippy, hard to drift.' },
  { key: 'boost', title: 'Turbo boost', lo: 'off', hi: 'max', tip: 'More boost = up to +45% power once spooled, but more turbo lag, and the engine heats up much faster when you use nitro.' },
];
const $garage = document.getElementById('garage'), $gopts = document.getElementById('gopts'), $gstats = document.getElementById('gstats');
function saveBuild() { store.set('build2', build); document.body.classList.toggle('manual', build.gearbox === 'manual'); applyBuildVisuals(); }
// quick numeric run of the same longitudinal model, so the garage shows honest numbers
function estimate(b) {
  const S = specOf(b), GT = GEAR_TOP.map(x => x * S.gearScale), maxV = MAX_SPEED * S.top;
  let v = 0, t = 0, gear = 1, sh = 0, spool = 0, t100 = null;
  while (t < 25) {
    const dt = 0.02; let r = v / GT[gear];
    if (b.gearbox !== 'cvt' && r > (b.gearbox === 'manual' ? 0.97 : 0.93) && gear < 6) { gear++; sh = b.gearbox === 'manual' ? 0.12 : 0.22; }
    r = v / GT[gear]; sh = Math.max(0, sh - dt);
    const gf = b.gearbox === 'cvt' ? 1.12 : GEAR_MUL[gear] * S.gearTq * torque(r) * (sh > 0 ? 0 : 1);
    spool += (1 - spool) * Math.min(1, dt / S.lag);
    v += 30 * gf * S.accel * punchAt(S, v, maxV) * (1 + 0.45 * S.boost * spool) * Math.max(0, 1 - v / maxV) * dt - v * (0.12 * (S.drag / 1.178) + S.roll) * dt;
    t += dt; if (t100 == null && v * 3.6 >= 100) t100 = t;
  }
  return { t100, top: Math.min(v, GT[6]) * 3.6 };
}
let garageTab = 'cars';
const hex6 = h => '#' + h.toString(16).padStart(6, '0');
function gEl(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
function gBtn(cls, text, on, click) { const b = gEl('button', cls + (on ? ' on' : ''), text); b.type = 'button'; b.setAttribute('aria-pressed', on ? 'true' : 'false'); b.onclick = click; return b; }
let pickWant = null;
function pickCar(step, to) {
  let i = to == null ? (pickWant ?? build.car) : to;
  if (to == null) do i = (i + step + CARS.length) % CARS.length; while (carFailed.has(i));
  pickWant = null; if (i === build.car) return;
  if (!models[i]) {   // still on its way: shown as soon as it is here, unless another one was picked meanwhile
    pickWant = i; document.getElementById('gname').textContent = `Loading ${CARS[i].name}…`;
    getCar(i).then(() => { if (pickWant !== i) return; if (mp.inRace) { pickWant = null; return; } pickCar(0, i); if (mp.on && !document.body.classList.contains('garage')) mpSend({ t: 'paint', paint: build.paint, look: lookOf(build) }); }).catch(() => { if (pickWant === i) { pickWant = null; buildGarageUI(); } }); return;
  }
  build.car = i; build.cp = build.ca = false; build.livery = 0; saveBuild(); applyBuildVisuals(); if (document.body.classList.contains('garage')) buildGarageUI(); beep(520, 0.05);
}
function buildGarageUI() {
  const keep = $gopts.scrollTop, c = CARS[build.car], redo = () => { saveBuild(); applyBuildVisuals(); buildGarageUI(); };
  $gopts.innerHTML = ''; $garage.dataset.tab = garageTab;
  for (const t of $garage.querySelectorAll('[data-tab-btn]')) t.setAttribute('aria-selected', t.dataset.tabBtn === garageTab ? 'true' : 'false');
  document.getElementById('gname').textContent = c.name;
  document.getElementById('gcount').textContent = `${build.car + 1} of ${CARS.length}`;
  const group = (title, cls = 'gbtns') => { const g = gEl('div', 'ggroup'), body = gEl('div', cls); g.append(gEl('h3', null, title), body); $gopts.appendChild(g); return body; };
  if (garageTab === 'cars') {
    const about = gEl('div', 'gabout'); about.append(gEl('p', 'gplus', c.good), gEl('p', 'gminus', c.bad), gEl('p', 'gnote')); about.lastChild.id = 'gflip'; $gopts.appendChild(about);
    const strip = gEl('div', 'gstrip');
    CARS.forEach((car, i) => {
      if (carFailed.has(i)) return;
      const b = gBtn('gcar', car.name, i === build.car, () => pickCar(0, i)); b.style.setProperty('--dot', hex6(car.look.dot)); strip.appendChild(b);
    });
    $gopts.appendChild(strip);
    const on = strip.querySelector('.on'); if (on) strip.scrollLeft = on.offsetLeft - strip.offsetLeft - strip.clientWidth / 2 + on.offsetWidth / 2;
  } else if (garageTab === 'paint') {
    if (c.cal.fixed) group('Paint').appendChild(gEl('p', 'gnote', `${c.name} keeps its own colours. Pick another car to repaint.`));
    else {
      const paint = group('Body colour');
      PAINTS.forEach((h, i) => { const b = gBtn('sw', '', build.cp && build.paint === i, () => { build.paint = i; build.cp = true; redo(); }); b.style.background = hex6(h); b.setAttribute('aria-label', 'Body colour ' + (i + 1)); paint.appendChild(b); });
      paint.appendChild(gBtn('opt', 'Factory colours', !build.cp && !build.ca, () => { build.cp = build.ca = false; build.livery = 0; redo(); }));
      const liv = group('Livery');
      LIVERIES.forEach(([, label], i) => liv.appendChild(gBtn('opt', label, build.livery === i, () => { build.livery = i; redo(); })));
      if ((LIVERIES[build.livery] || LIVERIES[0])[0] !== 'solid') {
        const acc = group('Livery colour');
        ACCENTS.forEach((h, i) => { const b = gBtn('sw', '', build.ca && build.accent === i, () => { build.accent = i; build.ca = true; redo(); }); b.style.background = hex6(h); b.setAttribute('aria-label', 'Livery colour ' + (i + 1)); acc.appendChild(b); });
      }
    }
  } else {
    const grid = gEl('div', 'gsetup'); $gopts.appendChild(grid);
    const gb = gEl('div', 'ggroup'), gbw = gEl('div', 'gbtns'); gb.append(gEl('h3', null, 'Gearbox'), gbw);
    for (const [val, label] of GEARBOXES) gbw.appendChild(gBtn('opt', label, build.gearbox === val, () => { build.gearbox = val; player.gear = 1; redo(); }));
    gb.appendChild(gEl('p', 'gnote', GEARBOXES.find(o => o[0] === build.gearbox)[2])); grid.appendChild(gb);
    for (const sl of SLIDERS) {
      const row = gEl('label', 'ggroup'); row.title = sl.tip;
      row.innerHTML = `<h3>${sl.title} <em>${Math.round(build[sl.key] * 100)}%</em></h3><div class="sl"><span>${sl.lo}</span><input type="range" min="0" max="100" value="${Math.round(build[sl.key] * 100)}"><span>${sl.hi}</span></div>${sl.key === 'gearing' ? '<div id="gearwarn" class="gwarn"></div>' : ''}`;
      const inp = row.querySelector('input'), em = row.querySelector('em');
      inp.addEventListener('input', () => { build[sl.key] = inp.value / 100; em.textContent = inp.value + '%'; saveBuild(); renderStats(); });
      grid.appendChild(row);
    }
    grid.appendChild(gBtn('opt', 'Reset setup and paint', false, () => { const car = build.car; Object.assign(build, DEFAULT_BUILD, { car }); redo(); }));
  }
  $gopts.scrollTop = keep;
  renderStats();
}
function carNumbers(b) {
  const S = specOf(b), e = estimate(b);
  return { top: e.top, t100: e.t100 == null ? 25 : e.t100, handling: S.grip * S.turn / 7.33, down: S.Cl * 100, drag: S.drag * 100, gain: flowGain(S, 600) };
}
const STATS = [['top', 'Top speed', v => Math.round(v) + ' km/h', 1], ['t100', '0–100 km/h', v => v >= 25 ? 'never' : v.toFixed(1) + ' s', -1],
  ['handling', 'Handling', v => Math.round(v * 70), 1], ['down', 'Downforce', v => Math.round(v), 1], ['drag', 'Drag', v => Math.round(v), 1], ['gain', 'Build-up', v => '+' + Math.round(v) + ' km/h', 1]];
function renderStats() {
  const mine = carNumbers(build), field = CARS.map((c, i) => carFailed.has(i) ? null : carNumbers({ ...build, car: i })).filter(Boolean);
  const S = specOf(build), cap = GEAR_TOP[6] * S.gearScale * 3.6, warn = cap < NITRO_MAX * S.top * 3.6 - 8;
  $gstats.innerHTML = STATS.filter(x => garageTab === 'setup' || x[0] !== 'drag' && x[0] !== 'gain').map(([k, label, show, dir]) => {
    const all = [...field.map(x => x[k]), mine[k]], lo = Math.min(...all), hi = Math.max(...all), at = v => { const f = hi > lo ? (v - lo) / (hi - lo) : 1; return Math.round(10 + 90 * (dir < 0 ? 1 - f : f)); };
    const avg = field.reduce((a, x) => a + x[k], 0) / field.length;
    return `<div class="gstat${k === 'drag' ? ' neg' : ''}"><span>${label}</span><i><b style="width:${at(mine[k])}%"></b><u style="left:${at(avg)}%"></u></i><em>${show(mine[k])}</em></div>`;
  }).join('') + '<p class="gnote">The white mark is the average car.</p>';
  const fl = document.getElementById('gflip'); if (fl) fl.textContent = !realDrive() ? '' : flipSpeed(S) < Infinity ? `Can lift off in a hard turn above ${Math.round(flipSpeed(S) * 3.6)} km/h` : 'Stays on the road at any speed';
  const gw = document.getElementById('gearwarn'); if (gw) gw.textContent = warn ? `Top speed capped at ${Math.round(cap)} km/h, even with nitro. Move toward long.` : '';
}

function applyBuildVisuals() {
  if (!player.mesh) return;
  if (player.mesh.carIdx !== build.car && models[build.car]) {   // another car picked in the garage
    const old = player.mesh, mesh = makeCar(modelOf(build.car), myLook()[0]);
    mesh.position.copy(old.position); mesh.rotation.copy(old.rotation); scene.remove(old); disposeCar(old); player.mesh = mesh;
  }
  setLook(player.mesh, ...myLook());
  player.mesh.inner.traverse(o => { if (o.name === 'wing' || o.name === 'wing_s1' || o.name === 'wing_s2') o.visible = build.wing > 0.1 && !o.userData.lost; });
}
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

// ---------- boot ----------
const carParts = [], carJobs = [], carFailed = new Set();   // how much of each car file is here, the running downloads, the ones that did not work
const getCar = i => carJobs[i] ??= loadCar(i).catch(err => { carFailed.add(i); carJobs[i] = null; throw err; });
const loadCar = i => new Promise((ok, no) => new GLTFLoader().load(`../preview202/assets/${CARS[i].file}?v=190`, gltf => {
  const model = gltf.scene; model.userData.cal = CARS[i].cal; prepWheels(model); if (CARS[i].id === 'ion') openCockpit(model); models[i] = model; carParts[i] = 1; carFailed.delete(i); ok();
  loadLodBody(i);   // (not awaited: until it arrives, every car keeps its full body)
}, e => { if (e.total) carParts[i] = Math.min(0.98, e.loaded / e.total); }, no));
// (preview 15) LIGHT CAR BODY for rivals far from the camera. Made offline: the body mesh welded by position (ignoring its UV seams), simplified with
// meshoptimizer (~28k -> ~3k triangles, shape error under ~5 cm) and the texture's colour baked into every vertex (linear light). Its material runs
// the same paint / livery shader on those colours, with the car's own uniforms, so paint, stripes and scuffs match. File: header [magic 'CLD2', verts,
// indices], float32 positions, uint16 linear colours (4-wide), uint16 / uint32 indices.
const lodBodies = [];
async function loadLodBody(i) {
  if (CARS[i].noLod) return;   // no light body made for this car: it keeps the full one far away
  try {
    const buf = await (await fetch(`../preview202/assets/${CARS[i].file.replace('.glb', '-lod.bin')}?v=190`)).arrayBuffer(), h = new Uint32Array(buf, 0, 3);
    if (h[0] !== 0x32444c43) throw new Error('not a light-body file');
    const nv = h[1], ni = h[2]; let o = 12;
    const pos = new Float32Array(buf.slice(o, o + nv * 12)); o += nv * 12;
    const c4 = new Uint16Array(buf, o, nv * 4), col = new Uint16Array(nv * 3); o += nv * 8; for (let k = 0; k < nv; k++) { col[k * 3] = c4[k * 4]; col[k * 3 + 1] = c4[k * 4 + 1]; col[k * 3 + 2] = c4[k * 4 + 2]; }
    const idx = nv < 65536 ? new Uint16Array(buf.slice(o, o + ni * 2)) : new Uint32Array(buf.slice(o, o + ni * 4));
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3, true)); geo.setIndex(new THREE.BufferAttribute(idx, 1));
    geo.computeVertexNormals(); geo.computeBoundingSphere(); geo.computeBoundingBox(); geo.userData.lodBody = true; lodBodies[i] = geo;
  } catch (e) { console.warn('light car body not available, far cars keep the full body:', e.message); }
}
// its material: a copy of the car's own body material without textures (they need UVs), vertex colours on, the same colour object and paint uniforms
function lodMaterial(car, hi) {
  if (car.lodMat) return car.lodMat;
  const m = hi.clone(); for (const k of Object.keys(m)) if (m[k] && m[k].isTexture && k !== 'envMap') m[k] = null;
  m.vertexColors = true; m.color = hi.color;   // (shared: scuffs and plain paints show on the light body too)
  if (hi.userData.liv) liveryMaterial(m, null, 'color_fragment', hi.userData.liv); else { m.onBeforeCompile = () => {}; m.customProgramCacheKey = () => 'lodbody'; }
  return (car.lodMat = m);
}
// swap a car's body to the light one (far) or back to its own (near). Its own geometry is kept, dents included; the light geometry is shared.
const LOD_FAR = 65, LOD_NEAR = 55;
function bodyLod(car, far) {
  if (!car || !car.inner) return;
  const b = car.bodyMesh || (car.bodyMesh = car.inner.getObjectByName('body') || null); if (!b) return;
  if (far && !car.lodOn && !car.hits) { const lg = lodBodies[car.carIdx]; if (!lg) return; const lm = lodMaterial(car, b.material); lm.roughness = b.material.roughness;
    b.userData.hiGeo = b.geometry; b.userData.hiMat = b.material; b.geometry = lg; b.material = lm; car.lodOn = true; }
  else if (!far && car.lodOn) { b.geometry = b.userData.hiGeo; b.material = b.userData.hiMat; delete b.userData.hiGeo; delete b.userData.hiMat; car.lodOn = false; }
}
// Only your own car and one for each rival are needed to start (4 of 16 files). The others follow while you are in the menus; not while you drive, a new car would cost a frame.
const firstCars = (() => { if (!CARS[build.car]) build.car = 0; const was = HERE && HERE.page === 'race' && HERE.race; if (was && CARS[was.car] && was.car !== build.car) { ownCar = build.car; build.car = was.car; }   // (a quick race only borrowed its car)
  const o = CARS.map((c, i) => i).filter(i => i !== build.car); for (let k = o.length - 1; k > 0; k--) { const j = Math.floor(Math.random() * (k + 1)); [o[k], o[j]] = [o[j], o[k]]; } const back = was ? (was.rivals || []).filter(i => o.includes(i)) : []; return [build.car, ...back, ...o.filter(i => !back.includes(i))]; })();
// (205) where the player is now, for a reload (resume.js)
function whereAmI() {
  if (state.mode === 'loading' || !document.getElementById('title').hidden) return undefined;   // not there yet: keep what is written down
  if (mp.on || mp.inRace) return null;   // (an online seat has its own way back)
  const b = document.body.classList;
  if (b.contains('garage')) return { page: 'garage', from: garageFrom, tab: garageTab };
  if ((state.mode === 'racing' || state.mode === 'countdown') && !player.out && !(b.contains('menu') && !picking)) return { page: 'race', race: { track: track.idx, laps: LAPS, car: build.car, rivals: ais.map(a => a.car), mode: state.mode, clock: state.raceClock || 0, me: { ...plainOf(player), flip: null, lockT: 0 }, them: ais.map(plainOf) } };
  if (state.mode === 'menu') return $m('mtracks').style.display !== 'none' ? { page: 'tracks', chosen } : { page: 'home' };
  return { page: 'tracks', chosen: track.idx };   // the race is over
}
const noteHere = () => { const h = whereAmI(); if (h !== undefined) saveHere(h); };
setInterval(noteHere, 1500); addEventListener('pagehide', noteHere); document.addEventListener('visibilitychange', () => { if (document.hidden) noteHere(); });
function comeBack(h) {
  leaveTitle();
  if (h.page === 'race' && h.race && trackOk(h.race.track)) {
    const r = h.race; closeMenu(); applySettings(); resetRace(r.track); castRivals(r.rivals);
    if (r.mode === 'racing') {
      LAPS = LAP_CHOICES.includes(r.laps) ? r.laps : LAPS; putBack(player, r.me); ais.forEach((a, k) => putBack(a, (r.them || [])[k]));
      state.mode = 'racing'; state.raceClock = state.raceTime = +r.clock || 0; lastPlace = 0; camInit = false; progMark = player.prog; msg('');
    }
    let n = 4; const hold = () => { if (--n > 0) return requestAnimationFrame(hold); if (togglePause(true)) { pauseNote = 'Welcome back, your race waited for you'; $pause.querySelector('#pinfo').innerHTML = pauseInfo(); } }; requestAnimationFrame(hold);   // a few frames first: car, camera and display must stand in their places behind the pause menu
  } else if (h.page === 'garage') { menuPage('home'); garageFrom = h.from === 'play' ? 'play' : null; garageTab = typeof h.tab === 'string' ? h.tab : 'cars'; if (garageFrom) { closeMenu(); toggleGarage(true); } }
  else { menuPage(h.page === 'tracks' ? 'tracks' : 'home'); if (h.page === 'tracks' && TRACKS_ON.includes(h.chosen)) choose(h.chosen); }
}

async function loadRest() {
  if (SM.lowRam()) return;   // little memory: the other cars come when they are picked in the garage
  for (const i of firstCars) { if (models[i]) continue; while ((state.mode === 'racing' || state.mode === 'countdown') && !state.paused) await new Promise(ok => setTimeout(ok, 1000)); await getCar(i).catch(() => {}); }
}
const NEED = AI_COUNT + 1; let bootDone = false;
(function bootBar() { if (bootDone) return; const got = firstCars.slice(0, NEED).reduce((a, i) => a + (carParts[i] || 0), 0), n = models.filter(Boolean).length; if (n < NEED) UI.progress('title', 0.7 * got / NEED, 'Cars are loading'); setTimeout(bootBar, 120); })();
// (205) The first track is built while the cars are still on their way, and its shaders are prepared meanwhile. Before, the graphics card waited for the last car, then did everything at once.
const firstTrack = () => { const q = parseInt(new URLSearchParams(location.search).get('track'), 10), last = store.get('lastTrack', null); return trackOk(q - 1) ? q - 1 : trackOk(last) ? last : TRACKS_ON[0]; };
let early = null;
(async () => {
  const cars = Promise.all(firstCars.slice(0, NEED).map(i => getCar(i).catch(() => {})));
  await new Promise(ok => setTimeout(ok, 0)); drawHold++; loadTrack(firstTrack()); early = skyReady(2500).then(() => warmUp(false));
  await cars;
  for (const i of firstCars) { if (models.filter(Boolean).length >= NEED) break; if (!models[i]) await getCar(i).catch(() => {}); }   // one did not load: take another
  if (!models.some(Boolean)) throw new Error('no car could be downloaded');
})().then(async () => {
  bootDone = true;
  if (!models[build.car]) build.car = models.findIndex(Boolean);
  player.mesh = makeCar(modelOf(build.car), null);
  for (let k = 0; k < AI_COUNT; k++) ais.push({ mesh: null, car: 0, x: 0, z: 0, h: 0, prog: 0, speed: 0, side: 0, lat: 0, mistake: 0 });
  castRivals();
  applyBuildVisuals();
  resetRace(firstTrack());
  state.mode = 'loading';   // resetRace() above started a countdown; hold it until the scene has arrived
  const hudDone = primeHud();
  const carsToo = warmUp(false);   // the shaders known so far compile while the pictures still download
  await whenSceneLoaded(20000, sceneBar('title', 0.7));   // sky, hills, grass, trees: the game starts only once they are all here
  UI.progress('title', 1, 'Almost ready'); await early; await carsToo; await warmUp(); firstLook(); await hudDone; drawHold--; await painted();
  state.mode = 'menu'; msg('');
  $m('mlocal').disabled = $m('mnolimit').disabled = $m('mfast').disabled = $m('monline').disabled = false; applyButtons(); setMuted(settings.sound === false); document.getElementById('title').classList.add('ready'); document.querySelector('#title p').textContent = mobile ? 'Tap to play' : 'Click or press any key to play'; loadRest();
  initMP(mpApi);
  if (staticHost) $m('monline').querySelector('small').textContent = 'Opens the online server';
  if (mp.wantRoom) { menuNext = 'online'; leaveTitle(); closeMenu(); applySettings(); }   // an invite link skips the Settings page: apply the saved ones (auto-accelerate, tilt) anyway
  else if (QS.get('online') === '1' && !staticHost) { menuNext = 'online'; leaveTitle(); menuPage('home'); playOnline(); }   // arrived from the GitHub Pages copy
  else if (HERE) comeBack(HERE);
  else menuPage('home');   // (201) title screen first, then home; a ?room= invite link goes straight to the online panel
}).catch(err => { bootDone = true; console.warn('boot failed', err); const t = document.querySelector('#title p'); t.textContent = 'The game could not load. Check your internet, then tap to try again'; document.getElementById('title').onclick = () => location.reload(); });
keepFiles('v=547'.slice(2));
requestAnimationFrame(frame);
if (location.hash === '#debug') window.__sr = { FIRE, SM, chipNeeds, S8, showSharp, menuIdle, get idleAt() { return lastInputAt; }, set idleAt(v) { lastInputAt = v; }, set garageFrom(v) { garageFrom = v; }, netWatch, NW, gpuDown, forestSpots, forestView, desertState, putWeed, trail, dust, railState, railHit, launch, layButtons, PAD, goHome, WILD, stormStep, strike, noteHere, setWeather, levelNext, levelPick, LV, LT, NL, get NOLIM() { return NOLIM; }, get level() { return level; }, get shed() { return shed; }, sun, setBind, get binds() { return binds; }, keyWords, keySummary, keyLog, keyReset, nosRed, nosBlue, flowGain, stepPlayer, startFlip, flipSpeed, specOf, pickCar, OPT_DEFAULTS, helpPausedNow: () => helpPaused, resetNeed: () => backBtn.classList.contains('need'), restartTap, cursorHide, resultsWith: (h, o) => { player.hits = h; player.offT = o; if (player.finishT == null) player.finishT = 60; showLocalResults(); }, menuNudge, pauseNoteOf: () => pauseNote, fullscreenNote, padResults, topToast, setTopRec: v => { topRec = v; topToasted = false; }, nitroPing, fsCalls: () => fsCalls, stingerCount: () => stingerCount, placeToast, slowHint, resetOptions, clickCount: () => clicks, syncWake, wakeInfo: () => ({ held: !!wakeLock, tries: wakeTries }), rumble, leaveGuard, storageOk, menuIdle, idleSkipped: () => idleSkipped, pauseInfo, cornerAlert, VOLS, padState, STEER_K, recordProfile, settings, setHudCache: v => { hudCache = v; miniCache = v; lastIkey = null; }, updateHud, drawMini, RESTART_HOLD_MS, togglePause, isPaused: () => pauseMenu, stBuilt: () => stBuilt, backOnTrack, WIN, fwk, winStart, VTX, rubber, airDims, skids, lite, GPU, fpsWin: () => fpsN, DIAG, diagToggle, cycleCam, updateCamera, showLocalResults, lodBodies, UI, mpApi, getCar, carsLeft: () => CARS.length - models.filter(Boolean).length - carFailed.size, bodyLod, LOD_FAR, disposeCar, buzz, lapBanner, rank, renderStats, drawGauge, flameCore, spark, dust, updateDraft, getPost: () => post, emit, smoke, flame, CARS, models, camera, renderer, scene, setLook, LIVERIES, ACCENTS, sun, player, state, track, THEMES, ais, resetRace, buildWorld, store, N, build, toggleGarage, tryBurst, estimate, specOf, mp, remotes, settings, openMenu, tilt, PAINTS, engineOn, debris, partsOf, damageCar, HALF_W, BARRIER };
