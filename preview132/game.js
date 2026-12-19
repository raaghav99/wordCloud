import * as THREE from 'three';
import { GLTFLoader } from './vendor/loaders/GLTFLoader.js';
import { track, weather, THEMES, N, HALF_W, BARRIER, initWorld, whenSceneLoaded, build as buildWorld, update as updateWorld } from './world.js?v=206';
import { EffectComposer } from './vendor/postprocessing/EffectComposer.js';
import { RenderPass } from './vendor/postprocessing/RenderPass.js';
import { UnrealBloomPass } from './vendor/postprocessing/UnrealBloomPass.js';
import { GTAOPass } from './vendor/postprocessing/GTAOPass.js';
import { OutputPass } from './vendor/postprocessing/OutputPass.js';
import { ShaderPass } from './vendor/postprocessing/ShaderPass.js';
import { startAudio, toggleMute, beep, stinger, stingerCount, crash, updateAudio, pauseAudio, setMusic, setRaceMusic, setRain, setVolume } from './audio.js?v=206';
import { mp, initMP, mpSend, showPanel, mpLeave, mpAbort, isHost, racerName, mpOrd, mpTime, mpEsc } from './mp.js?v=206';

// ---------- constants ----------
const LAPS = 3;
const REVERSE_MAX = 12;     // units / s (~43 km/h)
const MAX_SPEED = 62;        // units / s (x3.6 = km/h shown). (preview 18: 56 -> 62, the default car now cruises at ~175 km/h instead of ~159)
const OFFROAD_MAX = 26;
const NITRO_MAX = 82;
// top speed: about 175 km/h on its own (preview 18; it was 159); clean flat-out driving then earns +1 km/h at a time (FLOW). No limit, but each
// next km/h takes FLOW_GROW times longer than the last (1.6 s, 1.8 s, 2.0 s, ... about 26 s for +10, 108 s for +20).
const FLOW_BASE_S = 1.6, FLOW_GROW = 1.12, FLOW_GAIN = 1 / 3.6;
const AI_COUNT = 3;
const AI_COLORS = [0x2979ff, 0xffc107, 0x43a047];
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
const TRACKS_ON = [0, 3];
const trackOk = i => TRACKS_ON.includes(i);
const mobile = matchMedia('(pointer: coarse)').matches;
// Online play needs the Cloudflare server. On a plain static copy (GitHub Pages) the Online buttons send you to the official site.
const OFFICIAL = 'https://sculta-racer.temp66081.workers.dev/';
const QS = new URLSearchParams(location.search);
const staticHost = /\.github\.io$/i.test(location.hostname) || QS.get('static') === '1';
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
const settings = Object.assign({ tilt: false, auto: false, music: true, gfx: 'auto', weather: 'clear', diff: 'medium', haptics: true, cam: 'chase', calm: REDUCED_MOTION, minhud: false, unit: 'kmh' }, store.get('settings', {}));
// (preview 14) every phone buzz goes through here, so Settings can switch vibration off
const rumble = p => { try { const ms = Array.isArray(p) ? p.reduce((a, b, k) => a + (k % 2 ? 0 : b), 0) : p; for (const g of navigator.getGamepads ? navigator.getGamepads() : []) if (g && g.vibrationActuator && g.vibrationActuator.playEffect) g.vibrationActuator.playEffect('dual-rumble', { duration: Math.min(300, ms * 3), strongMagnitude: 0.6, weakMagnitude: 0.4 }).catch(() => {}); } catch { /* no rumble */ } };   // (preview 67, idea 78)
const buzz = p => { if (settings.haptics !== false) { if (navigator.vibrate) navigator.vibrate(p); rumble(p); } };
addEventListener('gamepadconnected', e => { flashWarn('🎮 Controller connected', 1800, false); });   // (preview 67, idea 77)
if (!['clear', 'sunset', 'rain'].includes(settings.weather)) settings.weather = 'clear';
let WEATHER_PARAM = new URLSearchParams(location.search).get('weather');   // (a button press overrides it for the rest of the visit)
if (!['auto', 'low', 'medium', 'high', 'ultra'].includes(settings.gfx)) settings.gfx = 'auto';
const saveSettings = () => store.set('settings', { tilt: !!settings.tilt, auto: !!settings.auto, music: settings.music !== false, gfx: settings.gfx, weather: settings.weather, diff: settings.diff, haptics: settings.haptics !== false, cam: settings.cam, calm: !!settings.calm, corner: !!settings.corner, vol: settings.vol in VOLS ? settings.vol : 'full', big: !!settings.big, steer: settings.steer in STEER_K ? settings.steer : 'normal', minhud: !!settings.minhud, unit: settings.unit === 'mph' ? 'mph' : 'kmh' });   // (preview 17: difficulty and vibration were not saved before)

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
  { id: 'racer', name: 'Racer', blurb: 'light and nimble', file: 'car.glb', cal: { ref: 0.40, sill: 0.085, blue: 1 } },
  { id: 'muscle', name: 'Muscle GT', blurb: 'big wing, dark stripes', file: 'car-muscle.glb', cal: { ref: 0.058, sill: 0.085, blue: 0 } },
];
const DEFAULT_BUILD = { car: 0, gearbox: 'auto', wing: 0.3, ride: 0.5, gearing: 0.5, tyre: 0.5, diff: 0.3, boost: 0, paint: 0, livery: 0, accent: 0 };
const clamp01 = v => Math.max(0, Math.min(1, v));
const build = Object.assign({}, DEFAULT_BUILD, store.get('build2', {}));
for (const k of ['wing', 'ride', 'gearing', 'tyre', 'diff', 'boost']) build[k] = clamp01(Number.isFinite(+build[k]) ? +build[k] : DEFAULT_BUILD[k]);
if (!['manual', 'auto', 'cvt'].includes(build.gearbox)) build.gearbox = DEFAULT_BUILD.gearbox;
if (!Number.isInteger(build.car) || build.car < 0 || build.car >= CARS.length) build.car = 0;
if (!Number.isInteger(build.paint) || build.paint < 0 || build.paint >= PAINTS.length) build.paint = DEFAULT_BUILD.paint;   // old / corrupt save
if (!Number.isInteger(build.livery) || build.livery < 0 || build.livery >= LIVERIES.length) build.livery = DEFAULT_BUILD.livery;
if (!Number.isInteger(build.accent) || build.accent < 0 || build.accent >= ACCENTS.length) build.accent = DEFAULT_BUILD.accent;
const lookOf = b => b.car * 64 + b.livery * 16 + b.accent;   // car + livery + accent in one small number (sent online)
const specOf = b => {
  const Cl = (0.15 + 1.6 * b.wing) * (1.15 - 0.45 * b.ride);        // downforce coefficient: wing angle + ground effect (low ride)
  const Cd = 0.9 + 1.7 * b.wing * b.wing + 0.25 * b.ride;          // drag grows with the SQUARE of wing angle, and with ride height
  return {
    Cl, Cd,
    top: Math.pow(1.178 / Cd, 0.4) * (1 - 0.06 * (b.tyre - 0.5)) * (1 + 0.03 * b.boost),   // drag + soft-tyre rolling resistance set the top speed
    gearScale: 0.45 + 1.1 * b.gearing, gearTq: 1.55 - 1.1 * b.gearing,                     // short gearing: pull hard, hit the limiter early; long: the opposite
    grip: (5.5 + 4.5 * b.tyre) * (1 - 0.18 * b.diff),                                      // soft tyres grip more; a locked diff understeers a little
    driftK: (1.3 - 0.9 * b.diff) * (1.25 - 0.5 * b.tyre),                                  // locked diff + hard tyres = long, easy slides
    roll: 0.12 * (b.tyre - 0.5), boost: b.boost, lag: 0.6 + 1.4 * b.boost,                 // bigger turbo = more power but more lag and heat
    porp: clamp01((0.2 - b.ride) / 0.2),                                                   // very low ride: scraping + porpoising
    accel: (b.gearbox === 'cvt' ? 0.97 : 1) * (b.gearbox === 'manual' ? 1.04 : 1),
  };
};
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
const basePR = Math.min(devicePixelRatio, lite && !mobile ? 1.25 : 2);   // (preview 19: a laptop on built-in graphics renders at most 1.25x)   // full sharpness (max-quality build): the frame-rate governor below is off at the Ultra level
let pr = basePR;
const PR_FLOOR = () => GFX_LEVEL() === 'low' ? 0.6 : Math.min(1, basePR);   // medium and up never render below the screen's own pixels (it looked blurry)
renderer.setPixelRatio(pr);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(65, 1, 1, 2000);   // near 1 (not 0.5): twice the depth precision, so road / kerbs / ground do not flicker through each other
const hemi = new THREE.HemisphereLight(0xffffff, 0x4a6b3a, 1.1);
const sun = new THREE.DirectionalLight(0xffffff, 2.2);
sun.castShadow = true;
sun.shadow.mapSize.set(lite ? 1024 : 2048, lite ? 1024 : 2048);
Object.assign(sun.shadow.camera, { left: -70, right: 70, top: 70, bottom: -70, near: 1, far: 400 });
sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.04;   // no shadow acne stripes on the road
scene.add(hemi, sun, sun.target);
const headSpot = new THREE.SpotLight(0xfff0d0, 0, 90, 0.5, 0.6, 1.1);
scene.add(headSpot, headSpot.target);
initWorld({ scene, sun, hemi, mobile: lite, renderer });   // (preview 19: the scene budget follows the GPU, not the touch screen)

let post = null, postLevel = 'low';
let shed = { ao: false, fx: false };   // effects the frame-rate governor switched off because this GPU is too slow (ambient occlusion first: it re-draws the whole scene)   // (declared before the first resize() call)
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
document.addEventListener('touchmove', e => { if (!(e.target.closest && e.target.closest('.gbox, #tracks'))) e.preventDefault(); }, { passive: false });   // the garage list must still scroll
resize();

// ---------- picture quality: post-processing (soft glow, contact shadows, film-like colour) ----------
// low = the plain render; medium = glow + colour grade + smooth edges; high = + ambient occlusion (soft dark corners where things meet)
const AUTO_GFX = 'low';   // Auto = Low everywhere (the look that runs smoothly on every device); Medium, High and Ultra stay manual choices in Settings
const GFX_PARAM = new URLSearchParams(location.search).get('gfx');   // read once (not on every frame)
let gfxFailed = false;   // (also set by renderer.debug.onShaderError below: three.js reports a shader that fails to compile on this GPU through console.error, it does not throw)   // set if an effect fails to compile / render: the game then falls back to the plain render for good
const GFX_LEVEL = () => 'low';   // this release runs the Low look only (Medium / High / Ultra are still being tuned: the Settings row says "Coming soon")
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
  shed = { ao: false, fx: false }; postLevel = level; renderer.toneMapping = level === 'low' ? THREE.ACESFilmicToneMapping : THREE.NeutralToneMapping;   // the painted sky keeps its colours with the neutral curve (ACES washes a blue sky out)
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
  const k = on ? Math.min(1, sp / 83) : 0;   // (preview 22, owner) opacity straight in proportion to speed: half opacity at ~300 km/h, never more
  const D = airDims(); if (!D) { VTX.mesh.visible = false; return; }   // (no car model yet: still loading)
  const fx = Math.cos(player.h), fz = -Math.sin(player.h), sx = Math.sin(player.h), sz = Math.cos(player.h), MAXAGE = 0.12;   // (preview 22, owner: "very small lines from the spoiler") only ~0.12 s of path: a few metres
  let any = false;
  for (let r = 0; r < 2; r++) {
    const P = VTX.pts[r], side = r ? 1 : -1, wx = D.tail + 0.15, wl = D.cz + side * D.hw * 0.92, wy = D.H * 0.86;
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
    const P = VTX.pts[r], side = r ? 1 : -1, wx = D.tail + 0.15, wl = D.cz + side * D.hw * 0.92;
    // the live tip (point 0) sits on the wing; then the stored points, oldest last
    const live = { x: player.x + fx * wx + sx * wl, y: D.H * 0.86, z: player.z + fz * wx + sz * wl, age: 0, k, sx: sx * side, sz: sz * side, ph: 0 };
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
function shadowLOD() {
  _shadowCars.length = 0;
  for (const a of ais) if (a.mesh && a.mesh.visible) _shadowCars.push(a.mesh);
  for (const r of remotes.values()) if (r.mesh && r.mesh.visible) _shadowCars.push(r.mesh);
  for (const m of _shadowCars) {
    const dist = Math.hypot(m.position.x - camera.position.x, m.position.z - camera.position.z);
    if (dist > LOD_FAR) bodyLod(m, true); else if (dist < LOD_NEAR) bodyLod(m, false);   // (preview 15) light body far away, with a gap so it does not flip back and forth
    const far = dist > 80;
    if (m.userData.shFar === far) continue;
    m.userData.shFar = far; m.traverse(o => { if (o.isMesh) { if (o.userData.sc === undefined) o.userData.sc = o.castShadow; o.castShadow = far ? false : o.userData.sc; } });
  }
}
function renderFrame() {
  const level = GFX_LEVEL();
  shadowLOD();
  if (level !== postLevel) { try { buildPost(level); } catch (e) { console.warn('could not build the effects, using the plain render:', e); gfxFailed = true; post = null; postLevel = 'low'; renderer.toneMapping = THREE.ACESFilmicToneMapping; } }
  if (!post) { updatePostFrame(performance.now() * 0.001); renderer.render(scene, camera); return; }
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
const fxAtlas = name => fxTex[name] || (fxTex[name] = (() => { const t = fxLoader.load('./assets/fx/' + name + '.png'); t.flipY = false; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; return t; })());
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
  return { n, pos, size, alpha, seed, geo, mat, vel: new Float32Array(n * 3), life: new Float32Array(n), max: new Float32Array(n), grow: new Float32Array(n), base: new Float32Array(n), head: 0, grav: 0, obj, live: 0 };
}
const smoke = makePool(900, 0xe8e8e8, false, 'smoke'), dust = makePool(700, 0xb89c6c, false, 'smoke'), flame = makePool(400, 0xffa030, true, 'fire'), flameCore = makePool(300, 0xcfe6ff, true, 'fire', 3), spark = makePool(500, 0xffc35a, true, 'fire', 3);
spark.grav = -17;   // sparks fly out and fall in an arc
// (preview 20, owner's idea) tyre rubber: tiny dark crumbs thrown off the rear tyres in a slide; they fall, bounce on the road and roll to a stop
const rubber = makePool(320, 0x1a1a1a, false, null); rubber.grav = -14; rubber.bounce = true;
function emit(P, x, y, z, vx, vy, vz, life, size, grow) {
  const i = P.head; P.head = (P.head + 1) % P.n;
  P.pos[i*3] = x; P.pos[i*3+1] = y; P.pos[i*3+2] = z; P.vel[i*3] = vx; P.vel[i*3+1] = vy; P.vel[i*3+2] = vz;
  P.life[i] = P.max[i] = life; P.base[i] = size; P.grow[i] = grow; P.seed[i] = Math.random(); P.seedDirty = true; P.live = 2;
}
function nitroFlame(x, z, fx, fz, sx, sz, k, dt) {
  const side = Math.random() < 0.5 ? -0.45 : 0.45, back = 2.35 + Math.random() * 0.5, sp = 12 + Math.random() * 8;
  const px = x - fx * back + sx * side, pz = z - fz * back + sz * side, j = () => (Math.random() - 0.5) * 1.4;
  emit(flame, px, 0.32 + Math.random() * 0.06, pz, -fx * sp + j(), Math.random() * 0.8, -fz * sp + j(), 0.24, 0.95, -0.35);
  emit(flameCore, px, 0.33, pz, -fx * (sp + 6), Math.random() * 0.4, -fz * (sp + 6), 0.15, 0.6, -0.45);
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
    P.size[i] = P.base[i] + P.grow[i] * (1 - t); P.alpha[i] = t * 0.7;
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
  // w1..w4 = tyres, r1..r4 = rims, d1..d4 = brake discs. Each is moved into its own pivot (steer) so it can spin around its centre.
  const found = [];
  model.traverse(o => { if (o.isMesh && /^[wrd][1-4]$/.test(o.name)) { o.geometry.computeBoundingBox(); found.push(o); } });
  for (const m of found) {
    const c = new THREE.Vector3(); m.geometry.boundingBox.getCenter(c);
    m.updateMatrix();
    m.geometry = m.geometry.clone().translate(-c.x, -c.y, -c.z);
    const parent = m.parent, piv = new THREE.Group();
    c.applyMatrix4(m.matrix);
    m.position.set(0, 0, 0); m.quaternion.identity(); m.scale.set(1, 1, 1);
    piv.position.copy(c); piv.userData.wheel = true; piv.userData.front = c.x > 0;
    parent.add(piv); piv.add(m);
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
function setLook(car, main, livery, accent) {
  const style = (LIVERIES[livery] || LIVERIES[0])[0], m0 = new THREE.Color(main);
  const light = m0.r * 0.3 + m0.g * 0.59 + m0.b * 0.11 > 0.6;   // white / yellow car: dark stripes
  for (const m of car.paint) {
    const L = m.userData.liv; if (!L) { m.color.setHex(main); continue; }   // a plain-colour paint (no texture): just tint it
    L.uLivMain.value.setHex(main); L.uLivAcc.value.setHex(accent); L.uLivStr.value.setHex(light ? 0x151515 : 0xf4f4f4);
    L.uLivStripe.value = style === 'racing' || style === 'stripes' ? 1 : 0;
    L.uLivSill.value = style === 'racing' || style === 'twotone' ? 1 : 0;
  }
}
function makeCar(model, color) {
  const cal = model.userData.cal || CARS[0].cal;
  const g = model.clone(true);
  const tails = [], heads = [], paint = [];
  g.traverse(o => {
    if (!o.isMesh) return;
    o.castShadow = true;
    o.material = o.material.clone();
    if (o.name === 'body' && !o.material.isMeshPhysicalMaterial) { const m0 = o.material, ph = new THREE.MeshPhysicalMaterial({ name: m0.name, color: m0.color.clone(), map: m0.map, metalness: m0.metalness, roughness: m0.roughness, side: m0.side, normalMap: m0.normalMap, roughnessMap: m0.roughnessMap, metalnessMap: m0.metalnessMap }); ph.userData = { ...m0.userData }; ph.clearcoat = 1; ph.clearcoatRoughness = 0.06; ph.envMapIntensity = 1.25; o.material = ph; }   // lacquered paint: a glossy clear layer that mirrors the sky
    if (o.name === 'tl') tails.push(o.material);
    else if (o.name === 'hl1' || o.name === 'hl2') heads.push(o.material);
    else if (o.name === 'body' && (o.material.map || cal.flat)) { paint.push(o.material); o.material.userData.role = 'body'; if (o.material.map) liveryMaterial(o.material, cal); }
  });
  const root = new THREE.Group(); root.add(g); scene.add(root);
  root.inner = g; root.wheels = []; root.tails = tails; root.heads = heads; root.paint = paint;
  g.traverse(o => { if (o.userData.wheel) root.wheels.push({ piv: o, mesh: o.children[0], front: o.userData.front }); });
  root.carIdx = Math.max(0, models.indexOf(model)); root.roll = 0; root.pitch = 0; root.spin = 0;
  setLook(root, color == null ? PAINTS[0] : color, 0, ACCENTS[0]);
  return root;
}

const player = { x: 0, z: 0, h: 0, vx: 0, vz: 0, steer: 0, idx: 0, prog: 0, lap: 0, lapStart: 0, started: false, best: null, off: false, mesh: null, finished: false, lat: 0, braking: false,
  nitro: 1, nitroOn: false, drifting: false, driftScore: 0, driftTotal: 0, topSpd: 0, offT: 0, driftCombo: 1, driftIdle: 0, vf: 0, slip: 0, accel: 0, throttle: 0, newRecord: false, hitT: 0,
  draft: 0, heat: 0, overheated: false, burstT: 0, burstGap: 0, gear: 1, shiftT: 0, rpm: 0.16, spool: 0, damage: 0, deadWarned: false, driftAmt: 0, lockT: 0, flowTop: 0, flowT: 0, flowN: 0 };
const ais = [];
// ===== EXPERIMENT (preview 117): BLAST (IDEAS X52). Key B / the 💥 button: a shockwave throws every rival in range away. Always on, offline races only. =====
const BLAST = { r: 22, cd: 12, at: -99, count: 0 };
const blastTargets = () => ais.filter(a => !a.finished && Math.hypot(a.x - player.x, a.z - player.z) < BLAST.r);
const blastReady = () => powerOn('blast') && state.mode === 'racing' && !state.paused && !pauseMenu && state.raceTime - BLAST.at >= BLAST.cd;
function doBlast() {
  if (!blastReady()) return false;
  const hit = blastTargets(); if (!hit.length) return false;
  BLAST.at = state.raceTime; BLAST.count++;
  for (const a of hit) { const side = Math.sign(a.lat - player.lat) || 1; a.vlat = side * 26; a.spin = side * 8; a.stun = 1.8; a.speed *= 0.4; }
  crash(0.6); beep(150, 0.3); buzz([60, 30, 90]); camera.userData.hit = Math.max(camera.userData.hit || 0, 0.8);
  flashWarn(`💥 BLAST! ${hit.length} car${hit.length > 1 ? 's' : ''} thrown away`, 1800, false);
  blastRing(); return true;
}
let ringMesh = null, ringT = -1;
function blastRing() {
  if (!ringMesh) { ringMesh = new THREE.Mesh(new THREE.RingGeometry(0.88, 1, 64), new THREE.MeshBasicMaterial({ color: 0xffb347, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending })); ringMesh.rotation.x = -Math.PI / 2; scene.add(ringMesh); }
  ringMesh.position.set(player.x, 0.35, player.z); ringT = performance.now(); ringMesh.visible = true;
}
let $blast = null;
function blastTick() {
  if (ringMesh && ringMesh.visible) { const k = (performance.now() - ringT) / 500; if (k >= 1) ringMesh.visible = false; else { ringMesh.scale.setScalar(2 + BLAST.r * k); ringMesh.material.opacity = 1 - k; } }
  if (!$blast) { $blast = document.createElement('button'); $blast.id = 'blastbtn'; $blast.type = 'button'; $blast.style.cssText = 'display:none;padding:6px 16px;border-radius:14px;border:2px solid #ffb347;background:rgba(40,22,6,.85);color:#fff;font:800 16px system-ui'; if (mobile) $blast.style.cssText += ';width:46px;height:46px;padding:0;border-radius:50%;font-size:11px;line-height:1.1;touch-action:manipulation';   /* phone: a round thumb button above NOS */ $blast.addEventListener('pointerdown', e => { e.stopPropagation(); e.preventDefault(); doBlast(); }); powerBar().appendChild($blast); }
  const cool = Math.max(0, BLAST.cd - (state.raceTime - BLAST.at)), racing = !mp.on && state.mode === 'racing';
  const ready = blastReady(), near = ready && blastTargets().length > 0;
  const txt = near ? `💥 BLAST${mobile ? '' : ' (B)'}` : (racing && cool > 0 && BLAST.at > -50 ? `💥 ${Math.ceil(cool)} s` : '');
  if ($blast.textContent !== txt) $blast.textContent = txt;
  $blast.style.display = txt ? 'block' : 'none'; $blast.style.opacity = near ? '1' : '0.5'; $blast.dataset.ready = near ? '1' : '';
}
// ===== EXPERIMENT (preview 118): TUNNEL RUSH (IDEAS X53). Key X / the ⚡ button: for 3.5 s you are faster than nitro and plough through the pack; cars are flung aside and the road cracks and breaks behind you. Always on, offline only. =====
const RUSH = { t: 0, dur: 3.5, cd: 18, at: -99, count: 0, top: 105 };
const rushReady = () => powerOn('rush') && state.mode === 'racing' && !state.paused && !pauseMenu && RUSH.t <= 0 && state.raceTime - RUSH.at >= RUSH.cd;
function doRush() {
  if (!rushReady()) return false;
  RUSH.t = RUSH.dur; RUSH.at = state.raceTime; RUSH.count++;
  beep(110, 0.5); buzz([80, 30, 80, 30, 120]); flashWarn('⚡ TUNNEL RUSH!', 1600, false);
  return true;
}
const _chunkGeo = new THREE.BoxGeometry(1, 0.6, 0.8), _chunkMat = new THREE.MeshStandardMaterial({ color: 0x4a4a50, roughness: 1 });
function rushStep(dt) {   // called every physics step of the player
  if (RUSH.t <= 0) return; RUSH.t -= dt;
  const fx = Math.cos(player.h), fz = -Math.sin(player.h), sx = Math.sin(player.h), sz = Math.cos(player.h);
  camera.userData.hit = Math.max(camera.userData.hit || 0, 0.35);
  for (const a of ais) {   // every car in the way is flung aside
    if (a.finished || a.flungT > 0 && state.raceTime - a.flungT < 1) continue;
    const dx = a.x - player.x, dz = a.z - player.z, along = dx * fx + dz * fz, side = dx * sx + dz * sz;
    if (along > -4 && along < 9 && Math.abs(side) < 4.5) { const sg = Math.sign(side) || 1; a.vlat = sg * 36; a.spin = sg * 12; a.stun = 2.4; a.speed *= 0.25; a.flungT = state.raceTime; RUSH.flung = (RUSH.flung || 0) + 1; crash(0.4); }
  }
  for (let k = 0; k < 2; k++) {   // the road cracks open behind the car
    const back = 3 + Math.random() * 12, lat = (Math.random() - 0.5) * 2 * (HALF_W - 1);
    addSkid(player.x - fx * back + sx * lat, player.z - fz * back + sz * lat, Math.random() * Math.PI, null);
  }
  if (Math.random() < dt * 24 && debris.length < 70) {   // asphalt chunks fly up
    const o = new THREE.Mesh(_chunkGeo, _chunkMat), sc = 0.4 + Math.random() * 0.9; o.scale.setScalar(sc);
    o.position.set(player.x - fx * (2 + Math.random() * 5) + sx * (Math.random() - 0.5) * 8, 0.2, player.z - fz * (2 + Math.random() * 5) + sz * (Math.random() - 0.5) * 8);
    o.castShadow = true; scene.add(o);
    debris.push({ obj: o, vx: -fx * 6 + (Math.random() - 0.5) * 10, vy: 8 + Math.random() * 9, vz: -fz * 6 + (Math.random() - 0.5) * 10, wx: (Math.random() - 0.5) * 12, wz: (Math.random() - 0.5) * 12, roll: false, life: 2.8, y0: 0.2 });
  }
  for (let k = 0; k < 3; k++) emit(smoke, player.x - fx * (2 + Math.random() * 6), 0.4, player.z - fz * (2 + Math.random() * 6), (Math.random() - 0.5) * 6, 1 + Math.random() * 3, (Math.random() - 0.5) * 6, 1.1, 1.6, 3);   // dust
}
let $rush = null;
function rushTick() {
  if (!$rush) { $rush = document.createElement('button'); $rush.id = 'rushbtn'; $rush.type = 'button'; $rush.style.cssText = 'display:none;padding:6px 16px;border-radius:14px;border:2px solid #7df0ff;background:rgba(6,26,40,.85);color:#fff;font:800 16px system-ui'; if (mobile) $rush.style.cssText += ';width:46px;height:46px;padding:0;border-radius:50%;font-size:11px;line-height:1.1;touch-action:manipulation';   /* phone: a round thumb button above NOS */ $rush.addEventListener('pointerdown', e => { e.stopPropagation(); e.preventDefault(); doRush(); }); powerBar().appendChild($rush); }
  const racing = powerOn('rush') && state.mode === 'racing', cool = Math.max(0, RUSH.cd - (state.raceTime - RUSH.at));
  const ready = rushReady(), active = racing && RUSH.t > 0;
  const txt = active ? `⚡ ${RUSH.t.toFixed(1)} s` : ready ? `⚡ RUSH${mobile ? '' : ' (X)'}` : racing && RUSH.at > -50 && cool > 0 ? `⚡ ${Math.ceil(cool)} s` : '';
  if ($rush.textContent !== txt) $rush.textContent = txt;
  $rush.style.display = txt ? 'block' : 'none'; $rush.style.opacity = ready || active ? '1' : '0.5'; $rush.dataset.ready = ready ? '1' : '';
}
// ===== EXPERIMENT (preview 119): SHADOW WORLD / ZOMBIE CARS (IDEAS X54). Key Z / the 👻 button: the world turns to shadow for 6 s and three zombie cars rise behind you and ram the rivals ahead. Always on, offline only. =====
const SHADOW = { t: 0, dur: 6, cd: 25, at: -99, count: 0, rammed: 0, zs: [] };
const shadowReady = () => powerOn('shadow') && state.mode === 'racing' && !state.paused && !pauseMenu && SHADOW.t <= 0 && state.raceTime - SHADOW.at >= SHADOW.cd;
function killZombie(z) { if (!z.mesh) return; for (let k = 0; k < 6; k++) emit(smoke, z.mesh.position.x, 0.6, z.mesh.position.z, (Math.random() - 0.5) * 6, 1 + Math.random() * 3, (Math.random() - 0.5) * 6, 1.2, 1.8, 3); scene.remove(z.mesh); disposeCar(z.mesh); z.mesh = null; z.alive = false; }
function clearShadow() { for (const z of SHADOW.zs) killZombie(z); SHADOW.zs.length = 0; SHADOW.t = 0; document.body.classList.remove('shadow'); }
function doShadow() {
  if (!shadowReady()) return false;
  SHADOW.t = SHADOW.dur; SHADOW.at = state.raceTime; SHADOW.count++;
  const sp = track.spacing;
  for (let k = 0; k < 3; k++) {
    const mesh = makeCar(modelOf(0), 0x39ff6a); mesh.traverse(m => { if (m.isMesh && m.material) { m.material = m.material.clone(); m.material.transparent = true; m.material.opacity = 0.72; if (m.material.emissive) { m.material.emissive.set(0x1aff55); m.material.emissiveIntensity = 0.7; } } });
    scene.add(mesh); SHADOW.zs.push({ mesh, prog: player.prog - (10 + k * 9) / sp, lat: (k - 1) * 3.4, alive: true });
  }
  document.body.classList.add('shadow'); beep(90, 0.6); buzz([60, 40, 60, 40, 140]); flashWarn('👻 SHADOW WORLD: zombie cars rise!', 1800, false);
  return true;
}
function shadowStep(dt) {   // every physics step of the player
  if (SHADOW.t <= 0) return; SHADOW.t -= dt;
  const { pts, tans, nors, spacing } = track;
  for (const z of SHADOW.zs) {
    if (!z.alive) continue;
    let tgt = null, best = 1e9;
    for (const a of ais) { if (a.finished) continue; const gap = (a.prog - z.prog) * spacing; if (gap > -4 && gap < best) { best = gap; tgt = a; } }
    if (tgt) z.lat += (tgt.lat - z.lat) * Math.min(1, 3 * dt);
    z.prog += (74 * dt) / spacing;
    const i = ((Math.floor(z.prog) % N) + N) % N, j = (i + 1) % N, fr = z.prog - Math.floor(z.prog);
    const px = pts[i].x * (1 - fr) + pts[j].x * fr, pz = pts[i].z * (1 - fr) + pts[j].z * fr, nx = nors[i].x * (1 - fr) + nors[j].x * fr, nz = nors[i].z * (1 - fr) + nors[j].z * fr, tx = tans[i].x * (1 - fr) + tans[j].x * fr, tz = tans[i].z * (1 - fr) + tans[j].z * fr;
    z.mesh.position.set(px + nx * z.lat, 0, pz + nz * z.lat); z.mesh.rotation.y = Math.atan2(-tz, tx);
    for (const a of ais) {
      if (a.finished) continue;
      if (Math.abs((a.prog - z.prog) * spacing) < 3.6 && Math.abs(a.lat - z.lat) < 2.8) {
        const sg = Math.sign(a.lat - z.lat) || 1; a.vlat = sg * 30; a.spin = sg * 10; a.stun = 2.4; a.speed *= 0.3; SHADOW.rammed++; crash(0.45); killZombie(z); break;
      }
    }
  }
  if (SHADOW.t <= 0) clearShadow();
}
let $shadow = null;
function shadowTick() {
  if (!$shadow) { $shadow = document.createElement('button'); $shadow.id = 'shadowbtn'; $shadow.type = 'button'; $shadow.style.cssText = 'display:none;padding:6px 16px;border-radius:14px;border:2px solid #9b6bff;background:rgba(20,8,40,.88);color:#fff;font:800 16px system-ui'; if (mobile) $shadow.style.cssText += ';width:46px;height:46px;padding:0;border-radius:50%;font-size:11px;line-height:1.1;touch-action:manipulation';   /* phone: a round thumb button above NOS */ $shadow.addEventListener('pointerdown', e => { e.stopPropagation(); e.preventDefault(); doShadow(); }); powerBar().appendChild($shadow); }
  const racing = powerOn('shadow') && state.mode === 'racing', cool = Math.max(0, SHADOW.cd - (state.raceTime - SHADOW.at)), ready = shadowReady(), active = racing && SHADOW.t > 0;
  const txt = active ? `👻 ${SHADOW.t.toFixed(1)} s` : ready ? `👻 SHADOW${mobile ? '' : ' (Z)'}` : racing && SHADOW.at > -50 && cool > 0 ? `👻 ${Math.ceil(cool)} s` : '';
  if ($shadow.textContent !== txt) $shadow.textContent = txt;
  $shadow.style.display = txt ? 'block' : 'none'; $shadow.style.opacity = ready || active ? '1' : '0.5'; $shadow.dataset.ready = ready ? '1' : '';
}
// clock: simulated seconds (every physics step adds its dt). A local race starts at goClock (sim time); an online race at
// goAt (performance.now ms), so its countdown and race clock follow real time like the server's.
// ===== EXPERIMENT (preview 124): OIL DROP (IDEAS X57). Key O / the 🛢 button: leaves a black oil slick on the road behind you (12 s, max 3). A rival that drives
// into it spins out (stunned, spun, slowed). Cooldown 8 s. Always on, offline races only. =====
const OIL = { r: 5, life: 12, cd: 8, at: -99, drops: 0, hits: 0, slicks: [] };
const oilReady = () => powerOn('oil') && state.mode === 'racing' && !state.paused && !pauseMenu && state.raceTime - OIL.at >= OIL.cd;
function doOil() {
  if (!oilReady()) return false;
  const fx = Math.cos(player.h), fz = -Math.sin(player.h);
  const s = OIL.slicks.length >= 3 ? OIL.slicks.shift() : { mesh: null };
  if (!s.mesh) { s.mesh = new THREE.Mesh(new THREE.CircleGeometry(OIL.r, 28), new THREE.MeshBasicMaterial({ color: 0x07080c, transparent: true, opacity: 0.9, depthWrite: false })); s.mesh.rotation.x = -Math.PI / 2; scene.add(s.mesh); }
  s.x = player.x - fx * 6; s.z = player.z - fz * 6; s.t = OIL.life; s.mesh.position.set(s.x, 0.09, s.z); s.mesh.visible = true;
  OIL.slicks.push(s); OIL.at = state.raceTime; OIL.drops++;
  beep(180, 0.2); buzz(30); flashWarn('🛢 Oil slick dropped', 1200, false); return true;
}
function oilTick(dt) {
  for (const s of OIL.slicks) { if (s.t <= 0) continue; s.t -= dt; s.mesh.material.opacity = 0.9 * Math.min(1, s.t / 2); if (s.t <= 0) s.mesh.visible = false; }
  if (mp.on || state.mode !== 'racing') { oilButton(); return; }
  for (const a of ais) {
    if (a.finished) continue; a.oilT = Math.max(0, (a.oilT || 0) - dt);
    if (a.oilT > 0) continue;
    for (const s of OIL.slicks) if (s.t > 0 && Math.hypot(a.x - s.x, a.z - s.z) < OIL.r + 1.2) {
      const side = Math.sign(a.lat - player.lat) || (Math.random() < 0.5 ? 1 : -1);
      a.spin = side * 10; a.vlat = side * 14; a.stun = 1.6; a.speed *= 0.45; a.oilT = 3; OIL.hits++; beep(120, 0.15); flashWarn('🛢 A rival slipped on your oil!', 1400, false); break;
    }
  }
  oilButton();
}
function oilClear() { for (const s of OIL.slicks) { s.t = 0; if (s.mesh) s.mesh.visible = false; } OIL.at = -99; OIL.drops = 0; OIL.hits = 0; }
let $oil = null;
function oilButton() {
  if (!$oil) {
    $oil = document.createElement('button'); $oil.id = 'oilbtn'; $oil.type = 'button';
    $oil.style.cssText = 'display:none;padding:6px 16px;border-radius:14px;border:2px solid #8a8f99;background:rgba(14,16,22,.88);color:#fff;font:800 16px system-ui';
    if (mobile) $oil.style.cssText += ';width:46px;height:46px;padding:0;border-radius:50%;font-size:11px;line-height:1.1;touch-action:manipulation';
    $oil.addEventListener('pointerdown', e => { e.stopPropagation(); e.preventDefault(); doOil(); }); powerBar().appendChild($oil);
  }
  const racing = powerOn('oil') && state.mode === 'racing', cool = Math.max(0, OIL.cd - (state.raceTime - OIL.at));
  const txt = !racing ? '' : oilReady() ? `🛢 OIL${mobile ? '' : ' (O)'}` : OIL.at > -50 && cool > 0 ? `🛢 ${Math.ceil(cool)} s` : '';
  if ($oil.textContent !== txt) $oil.textContent = txt;
  $oil.style.display = txt ? 'block' : 'none'; $oil.style.opacity = oilReady() ? '1' : '0.5';
}
const oilLine = () => !mp.on && OIL.drops ? `<br>🛢 Oil: ${OIL.drops} slick${OIL.drops > 1 ? 's' : ''} · ${OIL.hits} rival spin-out${OIL.hits === 1 ? '' : 's'}` : '';
// ===== EXPERIMENT (preview 125): TIME-SLOW BUBBLE (IDEAS X59). Key V / the ⏳ button: for 3.5 s every rival inside 35 units of you moves at 40 % pace
// (you at full speed); the world turns blue-grey, a glass bubble shows the radius. Cooldown 20 s. Always on, offline races only. =====
const SLOW = { r: 35, dur: 3.5, cd: 20, f: 0.4, at: -99, t: 0, count: 0, caught: 0, seen: new Set() };
const slowReady = () => powerOn('slow') && state.mode === 'racing' && !state.paused && !pauseMenu && SLOW.t <= 0 && state.raceTime - SLOW.at >= SLOW.cd;
const slowK = a => SLOW.t > 0 && !mp.on && Math.hypot(a.x - player.x, a.z - player.z) < SLOW.r ? SLOW.f : 1;
let bubble = null;
function doSlow() {
  if (!slowReady()) return false;
  SLOW.at = state.raceTime; SLOW.t = SLOW.dur; SLOW.count++; SLOW.seen = new Set();
  document.body.classList.add('slowmo'); beep(300, 0.5); buzz([30, 20, 30]);
  if (!bubble) { bubble = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 16), new THREE.MeshBasicMaterial({ color: 0x4fb4ff, transparent: true, opacity: 0.12, depthWrite: false, side: THREE.DoubleSide })); scene.add(bubble); }
  bubble.visible = true; flashWarn('⏳ TIME SLOW! rivals at 40 %', 1600, false); return true;
}
function slowStop() { SLOW.t = 0; document.body.classList.remove('slowmo'); if (bubble) bubble.visible = false; }
let $slow = null;
function slowTick(dt) {
  if (SLOW.t > 0) {
    if (mp.on || state.mode !== 'racing') slowStop();
    else {
      SLOW.t -= dt; for (const a of ais) if (!a.finished && slowK(a) < 1) SLOW.seen.add(a);
      if (bubble) { bubble.position.set(player.x, 1, player.z); bubble.scale.setScalar(SLOW.r * (0.85 + 0.15 * Math.sin(performance.now() / 120))); }
      if (SLOW.t <= 0) { SLOW.caught += SLOW.seen.size; slowStop(); beep(520, 0.2); }
    }
  }
  if (!$slow) {
    $slow = document.createElement('button'); $slow.id = 'slowbtn'; $slow.type = 'button';
    $slow.style.cssText = 'display:none;padding:6px 16px;border-radius:14px;border:2px solid #4fb4ff;background:rgba(6,20,40,.88);color:#fff;font:800 16px system-ui';
    if (mobile) $slow.style.cssText += ';width:46px;height:46px;padding:0;border-radius:50%;font-size:11px;line-height:1.1;touch-action:manipulation';
    $slow.addEventListener('pointerdown', e => { e.stopPropagation(); e.preventDefault(); doSlow(); }); powerBar().appendChild($slow);
  }
  const racing = powerOn('slow') && state.mode === 'racing', cool = Math.max(0, SLOW.cd - (state.raceTime - SLOW.at));
  const txt = !racing ? '' : SLOW.t > 0 ? `⏳ ${SLOW.t.toFixed(1)} s` : slowReady() ? `⏳ TIME${mobile ? '' : ' (V)'}` : SLOW.at > -50 && cool > 0 ? `⏳ ${Math.ceil(cool)} s` : '';
  if ($slow.textContent !== txt) $slow.textContent = txt;
  $slow.style.display = txt ? 'block' : 'none'; $slow.style.opacity = slowReady() || SLOW.t > 0 ? '1' : '0.5';
}
const slowLine = () => !mp.on && SLOW.count ? `<br>⏳ Time slow: ${SLOW.count} use${SLOW.count > 1 ? 's' : ''} · ${SLOW.caught} rival${SLOW.caught === 1 ? '' : 's'} caught in the bubble` : '';
// ===== EXPERIMENT (preview 126): GRAVITY HOP (IDEAS X61). Key J / the 🦘 button: the car hops 3 units into the air for 0.9 s and sails over rivals (no contact while
// it is in the air); landing kicks up dust. Cooldown 5 s. Always on, offline races only. =====
const HOP = { dur: 0.9, h: 3.2, cd: 5, at: -99, t: 0, count: 0, over: new Set(), jumped: 0 };
const hopY = () => HOP.t > 0 ? HOP.h * Math.sin(Math.PI * (1 - HOP.t / HOP.dur)) : 0;
const hopReady = () => powerOn('hop') && state.mode === 'racing' && !state.paused && !pauseMenu && HOP.t <= 0 && state.raceTime - HOP.at >= HOP.cd;
function doHop() {
  if (!hopReady()) return false;
  HOP.t = HOP.dur; HOP.at = state.raceTime; HOP.count++; HOP.over = new Set(); beep(500, 0.12); buzz(30); return true;
}
function hopTick(dt) {
  if (HOP.t > 0) {
    if (mp.on || state.mode !== 'racing') HOP.t = 0;
    else {
      for (const a of ais) if (!a.finished && Math.hypot(a.x - player.x, a.z - player.z) < 4.2 && hopY() > 0.6) HOP.over.add(a);
      HOP.t -= dt;
      if (HOP.t <= 0) { HOP.t = 0; HOP.jumped += HOP.over.size; if (HOP.over.size) flashWarn(`🦘 Jumped over ${HOP.over.size} car${HOP.over.size > 1 ? 's' : ''}!`, 1400, false); beep(180, 0.15); camera.userData.hit = Math.max(camera.userData.hit || 0, 0.25); for (let i = 0; i < 10; i++) emit(dust, player.x + (Math.random() - 0.5) * 2, 0.2, player.z + (Math.random() - 0.5) * 2, (Math.random() - 0.5) * 6, 1.5, (Math.random() - 0.5) * 6, 0.6, 1.4, 1); }
    }
  }
  hopButton();
}
let $hop = null;
function hopButton() {
  if (!$hop) {
    $hop = document.createElement('button'); $hop.id = 'hopbtn'; $hop.type = 'button';
    $hop.style.cssText = 'display:none;padding:6px 16px;border-radius:14px;border:2px solid #7dff9a;background:rgba(6,30,14,.88);color:#fff;font:800 16px system-ui';
    if (mobile) $hop.style.cssText += ';width:46px;height:46px;padding:0;border-radius:50%;font-size:11px;line-height:1.1;touch-action:manipulation';
    $hop.addEventListener('pointerdown', e => { e.stopPropagation(); e.preventDefault(); doHop(); }); powerBar().appendChild($hop);
  }
  const racing = powerOn('hop') && state.mode === 'racing', cool = Math.max(0, HOP.cd - (state.raceTime - HOP.at));
  const txt = !racing ? '' : HOP.t > 0 ? '🦘' : hopReady() ? `🦘 HOP${mobile ? '' : ' (J)'}` : HOP.at > -50 && cool > 0 ? `🦘 ${Math.ceil(cool)} s` : '';
  if ($hop.textContent !== txt) $hop.textContent = txt;
  $hop.style.display = txt ? 'block' : 'none'; $hop.style.opacity = hopReady() || HOP.t > 0 ? '1' : '0.5';
}
const hopLine = () => !mp.on && HOP.count ? `<br>🦘 Hops: ${HOP.count} · jumped over ${HOP.jumped} car${HOP.jumped === 1 ? '' : 's'}` : '';
// ===== EXPERIMENT (preview 127): FREEZE RAY (IDEAS X58). Key K / the ❄ button (shows when a rival is ahead within 70 units): the nearest rival ahead is encased in ice for
// 1.8 s (can't steer, crawls at 35 % pace, an ice block shows). Cooldown 10 s. Always on, offline races only. =====
const FREEZE = { range: 70, dur: 1.8, cd: 10, at: -99, count: 0, ice: [] };
const freezeTarget = () => { let best = null, bd = 1e9; const fx = Math.cos(player.h), fz = -Math.sin(player.h); for (const a of ais) { if (a.finished || a.frozen > 0) continue; const dx = a.x - player.x, dz = a.z - player.z, d = Math.hypot(dx, dz); if (d < FREEZE.range && d > 2 && dx * fx + dz * fz > 0 && d < bd) { bd = d; best = a; } } return best; };
const freezeReady = () => powerOn('freeze') && state.mode === 'racing' && !state.paused && !pauseMenu && state.raceTime - FREEZE.at >= FREEZE.cd;
function doFreeze() {
  if (!freezeReady()) return false;
  const a = freezeTarget(); if (!a) return false;
  FREEZE.at = state.raceTime; FREEZE.count++; a.frozen = FREEZE.dur; a.stun = Math.max(a.stun || 0, FREEZE.dur); a.speed *= 0.35; a.vlat = 0; a.spin = 0;
  let ice = FREEZE.ice.find(x => !x.visible);
  if (!ice) { ice = new THREE.Mesh(new THREE.BoxGeometry(5.4, 2.4, 3), new THREE.MeshBasicMaterial({ color: 0x9fe8ff, transparent: true, opacity: 0.5, depthWrite: false })); scene.add(ice); FREEZE.ice.push(ice); }
  ice.userData.car = a; ice.visible = true;
  beep(1200, 0.25); buzz(40); flashWarn('❄ FROZEN! rival stuck for 1.8 s', 1600, false); return true;
}
function freezeTick(dt) {
  for (const ice of FREEZE.ice) {
    if (!ice.visible) continue; const a = ice.userData.car;
    if (!a || mp.on || state.mode !== 'racing' || !(a.frozen > 0)) { ice.visible = false; if (a) a.frozen = 0; continue; }
    a.frozen -= dt; a.stun = Math.max(a.stun || 0, 0.2); a.vlat = 0; a.spin = 0;   // no steering sideways while frozen
    ice.position.set(a.x, 1.1, a.z); ice.rotation.y = a.mesh ? a.mesh.rotation.y : 0; ice.material.opacity = 0.25 + 0.3 * Math.min(1, a.frozen / 0.6);
    if (a.frozen <= 0) { ice.visible = false; a.frozen = 0; beep(700, 0.15); }
  }
  freezeButton();
}
function freezeClear() { for (const ice of FREEZE.ice) { if (ice.userData.car) ice.userData.car.frozen = 0; ice.visible = false; } for (const a of ais) a.frozen = 0; FREEZE.at = -99; FREEZE.count = 0; }
let $frz = null;
function freezeButton() {
  if (!$frz) {
    $frz = document.createElement('button'); $frz.id = 'freezebtn'; $frz.type = 'button';
    $frz.style.cssText = 'display:none;padding:6px 16px;border-radius:14px;border:2px solid #9fe8ff;background:rgba(6,26,40,.88);color:#fff;font:800 16px system-ui';
    if (mobile) $frz.style.cssText += ';width:46px;height:46px;padding:0;border-radius:50%;font-size:11px;line-height:1.1;touch-action:manipulation';
    $frz.addEventListener('pointerdown', e => { e.stopPropagation(); e.preventDefault(); doFreeze(); }); document.body.appendChild($frz);
  }
  const racing = powerOn('freeze') && state.mode === 'racing', cool = Math.max(0, FREEZE.cd - (state.raceTime - FREEZE.at));
  const near = racing && freezeReady() && !!freezeTarget();
  const txt = near ? `❄ FREEZE${mobile ? '' : ' (K)'}` : racing && FREEZE.at > -50 && cool > 0 ? `❄ ${Math.ceil(cool)} s` : '';
  if ($frz.textContent !== txt) $frz.textContent = txt;
  $frz.style.display = txt ? 'block' : 'none'; $frz.style.opacity = near ? '1' : '0.5';
}
const freezeLine = () => !mp.on && FREEZE.count ? `<br>❄ Freeze ray: ${FREEZE.count} rival${FREEZE.count > 1 ? 's' : ''} frozen` : '';
// ===== EXPERIMENT (preview 128): SHIELD (IDEAS X62). Key U / the 🛡 button: a golden bubble for 8 s. The next rival that touches you is BOUNCED BACK (thrown away and
// stunned) and you take no knock and no damage; the shield is used up by that hit. Cooldown 15 s. Always on, offline races only. =====
const SHIELD = { dur: 8, cd: 15, at: -99, t: 0, count: 0, reflected: 0 };
const shieldReady = () => powerOn('shield') && state.mode === 'racing' && !state.paused && !pauseMenu && SHIELD.t <= 0 && state.raceTime - SHIELD.at >= SHIELD.cd;
let shieldMesh = null;
function doShield() {
  if (!shieldReady()) return false;
  SHIELD.at = state.raceTime; SHIELD.t = SHIELD.dur; SHIELD.count++;
  if (!shieldMesh) { shieldMesh = new THREE.Mesh(new THREE.SphereGeometry(3.4, 24, 14), new THREE.MeshBasicMaterial({ color: 0xffd54a, transparent: true, opacity: 0.22, depthWrite: false })); scene.add(shieldMesh); }
  shieldMesh.visible = true; beep(660, 0.2); buzz(30); flashWarn('🛡 SHIELD on: the next hit bounces back', 1600, false); return true;
}
function shieldOff() { SHIELD.t = 0; if (shieldMesh) shieldMesh.visible = false; }
function shieldTick(dt) {
  if (SHIELD.t > 0) {
    if (mp.on || state.mode !== 'racing') shieldOff();
    else {
      SHIELD.t -= dt;
      if (shieldMesh) { shieldMesh.position.set(player.x, 1.1, player.z); const k = SHIELD.t < 2 ? (Math.floor(SHIELD.t * 6) % 2 ? 1 : 0.3) : 1; shieldMesh.material.opacity = (0.18 + 0.06 * Math.sin(performance.now() / 150)) * k; }
      if (SHIELD.t <= 0) { shieldOff(); beep(300, 0.15); }
    }
  }
  shieldButton();
}
let $shd = null;
function shieldButton() {
  if (!$shd) {
    $shd = document.createElement('button'); $shd.id = 'shieldbtn'; $shd.type = 'button';
    $shd.style.cssText = 'display:none;padding:6px 16px;border-radius:14px;border:2px solid #ffd54a;background:rgba(40,30,4,.88);color:#fff;font:800 16px system-ui';
    if (mobile) $shd.style.cssText += ';width:46px;height:46px;padding:0;border-radius:50%;font-size:11px;line-height:1.1;touch-action:manipulation';
    $shd.addEventListener('pointerdown', e => { e.stopPropagation(); e.preventDefault(); doShield(); }); document.body.appendChild($shd);
  }
  const racing = powerOn('shield') && state.mode === 'racing', cool = Math.max(0, SHIELD.cd - (state.raceTime - SHIELD.at));
  const txt = !racing ? '' : SHIELD.t > 0 ? `🛡 ${SHIELD.t.toFixed(0)} s` : shieldReady() ? `🛡 SHIELD${mobile ? '' : ' (U)'}` : SHIELD.at > -50 && cool > 0 ? `🛡 ${Math.ceil(cool)} s` : '';
  if ($shd.textContent !== txt) $shd.textContent = txt;
  $shd.style.display = txt ? 'block' : 'none'; $shd.style.opacity = shieldReady() || SHIELD.t > 0 ? '1' : '0.5';
}
const shieldLine = () => !mp.on && SHIELD.count ? `<br>🛡 Shield: ${SHIELD.count} use${SHIELD.count > 1 ? 's' : ''} · ${SHIELD.reflected} hit${SHIELD.reflected === 1 ? '' : 's'} bounced back` : '';
// ===== EXPERIMENT (preview 129): DRIFT BOMB (IDEAS X64). Every second of drifting charges a bomb (full after 3 s). When the drift ENDS the charge is released as a shockwave
// round your car: rivals inside are thrown away and stunned (bigger charge = bigger radius and longer stun). No button: just drift. Always on, offline races only. =====
const DBOMB = { charge: 0, was: false, released: 0, hit: 0, best: 0, full: 3, ring: null, ringT: -1, ringR: 0 };
const dbombRadius = c => 10 + 24 * c;
function dbombRelease() {
  const c = DBOMB.charge; DBOMB.charge = 0;
  if (c < 0.25) return 0;
  const R = dbombRadius(c); let n = 0;
  for (const a of ais) {
    if (a.finished || Math.hypot(a.x - player.x, a.z - player.z) > R) continue;
    const side = Math.sign(a.lat - player.lat) || 1; a.vlat = side * (14 + 14 * c); a.spin = side * (5 + 5 * c); a.stun = Math.max(a.stun || 0, 0.8 + 1.4 * c); a.speed *= 1 - 0.5 * c; n++;
  }
  DBOMB.released++; DBOMB.hit += n; DBOMB.best = Math.max(DBOMB.best, Math.round(c * 100));
  if (!DBOMB.ring) { DBOMB.ring = new THREE.Mesh(new THREE.RingGeometry(0.88, 1, 64), new THREE.MeshBasicMaterial({ color: 0xff7a2e, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending })); DBOMB.ring.rotation.x = -Math.PI / 2; scene.add(DBOMB.ring); }
  DBOMB.ring.position.set(player.x, 0.3, player.z); DBOMB.ringT = performance.now(); DBOMB.ringR = R; DBOMB.ring.visible = true;
  crash(0.3 + 0.5 * c); beep(120 + 80 * c, 0.3); buzz([40, 30, 60]); camera.userData.hit = Math.max(camera.userData.hit || 0, 0.3 + 0.5 * c);
  flashWarn(`💣 DRIFT BOMB ${Math.round(c * 100)}%${n ? ' · ' + n + ' car' + (n > 1 ? 's' : '') + ' thrown' : ''}`, 1600, false); return n;
}
let $dbomb = null;
function dbombTick(dt) {
  if (DBOMB.ring && DBOMB.ring.visible) { const k = (performance.now() - DBOMB.ringT) / 500; if (k >= 1) DBOMB.ring.visible = false; else { DBOMB.ring.scale.setScalar(2 + DBOMB.ringR * k); DBOMB.ring.material.opacity = 1 - k; } }
  if (!$dbomb) { $dbomb = document.createElement('div'); $dbomb.id = 'dbomb'; $dbomb.style.cssText = 'position:fixed;left:50%;top:48px;transform:translateX(-50%);z-index:5;font:700 12px system-ui;color:#fff;background:rgba(14,22,42,.75);border:1px solid rgba(255,255,255,.3);border-radius:12px;padding:3px 10px;pointer-events:none;white-space:nowrap;display:none'; document.body.appendChild($dbomb); }
  const on = powerOn('dbomb') && state.mode === 'racing' && !state.paused;
  if (!on) { if (DBOMB.charge > 0 && (mp.on || state.mode !== 'racing')) DBOMB.charge = 0; $dbomb.style.display = 'none'; DBOMB.was = false; return; }
  const sliding = player.drifting && player.driftIdle < 0.2 && !player.off;
  if (sliding) DBOMB.charge = Math.min(1, DBOMB.charge + dt / DBOMB.full);
  else if (DBOMB.charge > 0 && (player.driftIdle >= 0.35 || !player.drifting || player.off)) dbombRelease();
  if (DBOMB.charge > 0.03) { const c = DBOMB.charge, n = Math.round(c * 10); $dbomb.style.display = 'block'; $dbomb.innerHTML = `💣 DRIFT BOMB <span style="letter-spacing:1px;color:${c >= 1 ? '#ff6b3d' : '#ffd166'}">${'▮'.repeat(n)}${'▯'.repeat(10 - n)}</span> ${Math.round(c * 100)}%`; } else $dbomb.style.display = 'none';
}
const dbombLine = () => !mp.on && DBOMB.released ? `<br>💣 Drift bombs: ${DBOMB.released} · ${DBOMB.hit} car${DBOMB.hit === 1 ? '' : 's'} thrown · best ${DBOMB.best}%` : '';
// ===== EXPERIMENT (preview 130): MAGNET (IDEAS X55). Key Y / the 🧲 button (shows when a rival is ahead within 60 units): a magnetic beam locks the nearest rival ahead for up to 4 s:
// you are PULLED towards it (a slingshot, +30 u/s^2) and it is dragged back (pace -45 %). The beam breaks when you are 6 units from it. Cooldown 14 s. Always on, offline races only. =====
const MAG = { range: 60, dur: 4, cd: 14, at: -99, t: 0, target: null, count: 0, locked: 0, beam: null };
const magTarget = () => { let best = null, bd = 1e9; const fx = Math.cos(player.h), fz = -Math.sin(player.h); for (const a of ais) { if (a.finished) continue; const dx = a.x - player.x, dz = a.z - player.z, d = Math.hypot(dx, dz); if (d < MAG.range && d > 7 && dx * fx + dz * fz > 0 && d < bd) { bd = d; best = a; } } return best; };
const magReady = () => powerOn('mag') && state.mode === 'racing' && !state.paused && !pauseMenu && MAG.t <= 0 && state.raceTime - MAG.at >= MAG.cd;
function doMagnet() {
  if (!magReady()) return false;
  const a = magTarget(); if (!a) return false;
  MAG.at = state.raceTime; MAG.t = MAG.dur; MAG.target = a; MAG.count++;
  if (!MAG.beam) { const g = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3)); MAG.beam = new THREE.Line(g, new THREE.LineBasicMaterial({ color: 0xff4fd8, transparent: true, opacity: 0.9, depthTest: false })); MAG.beam.frustumCulled = false; MAG.beam.renderOrder = 9; scene.add(MAG.beam); }
  MAG.beam.visible = true; beep(250, 0.3); buzz(40); flashWarn('🧲 MAGNET LOCK! slingshot', 1500, false); return true;
}
function magOff() { MAG.t = 0; MAG.target = null; if (MAG.beam) MAG.beam.visible = false; }
let $mag = null;
function magTick(dt) {
  if (MAG.t > 0) {
    const a = MAG.target;
    if (mp.on || state.mode !== 'racing' || !a || a.finished) magOff();
    else {
      MAG.t -= dt; const dx = a.x - player.x, dz = a.z - player.z, d = Math.hypot(dx, dz) || 1;
      player.vx += dx / d * 30 * dt; player.vz += dz / d * 30 * dt;   // pulled towards it
      a.speed *= 1 - 0.45 * dt;                                        // dragged back
      const pa = MAG.beam.geometry.attributes.position; pa.setXYZ(0, player.x, 1, player.z); pa.setXYZ(1, a.x, 1, a.z); pa.needsUpdate = true;
      if (d < 6 || MAG.t <= 0) { if (d < 6) { MAG.locked++; flashWarn('🧲 Slingshot!', 1200, false); } magOff(); beep(500, 0.15); }
    }
  }
  if (!$mag) {
    $mag = document.createElement('button'); $mag.id = 'magbtn'; $mag.type = 'button';
    $mag.style.cssText = 'display:none;padding:6px 16px;border-radius:14px;border:2px solid #ff4fd8;background:rgba(40,6,34,.88);color:#fff;font:800 16px system-ui';
    if (mobile) $mag.style.cssText += ';width:46px;height:46px;padding:0;border-radius:50%;font-size:11px;line-height:1.1;touch-action:manipulation';
    $mag.addEventListener('pointerdown', e => { e.stopPropagation(); e.preventDefault(); doMagnet(); }); powerBar().appendChild($mag);
  }
  const racing = powerOn('mag') && state.mode === 'racing', cool = Math.max(0, MAG.cd - (state.raceTime - MAG.at));
  const near = racing && magReady() && !!magTarget();
  const txt = !racing ? '' : MAG.t > 0 ? `🧲 ${MAG.t.toFixed(1)} s` : near ? `🧲 MAGNET${mobile ? '' : ' (Y)'}` : MAG.at > -50 && cool > 0 ? `🧲 ${Math.ceil(cool)} s` : '';
  if ($mag.textContent !== txt) $mag.textContent = txt;
  $mag.style.display = txt ? 'block' : 'none'; $mag.style.opacity = near || MAG.t > 0 ? '1' : '0.5';
}
const magLine = () => !mp.on && MAG.count ? `<br>🧲 Magnet: ${MAG.count} lock${MAG.count > 1 ? 's' : ''} · ${MAG.locked} slingshot${MAG.locked === 1 ? '' : 's'}` : '';
// ===== EXPERIMENT (preview 131): CLONE DECOYS (IDEAS X60). Key L / the 👥 button: two translucent clones of your car appear beside you and race ahead for 6 s. Rivals that
// come within 20 units of a clone are FOOLED (they brake to 55 % for a moment, "following the wrong car"). Cooldown 16 s. Always on, offline races only. =====
const DECOY = { dur: 6, cd: 16, at: -99, t: 0, count: 0, fooled: 0, cars: [] };
const decoyReady = () => powerOn('decoy') && state.mode === 'racing' && !state.paused && !pauseMenu && DECOY.t <= 0 && state.raceTime - DECOY.at >= DECOY.cd;
function decoyClear() { for (const d of DECOY.cars) { if (d.mesh) { scene.remove(d.mesh); disposeCar(d.mesh); } } DECOY.cars.length = 0; DECOY.t = 0; }
function doDecoy() {
  if (!decoyReady()) return false;
  decoyClear(); DECOY.t = DECOY.dur; DECOY.at = state.raceTime; DECOY.count++;
  for (let k = 0; k < 2; k++) {
    const mesh = makeCar(modelOf(0), 0x4fd1ff);
    mesh.traverse(m => { if (m.isMesh && m.material) { m.material = m.material.clone(); m.material.transparent = true; m.material.opacity = 0.55; if (m.material.emissive) { m.material.emissive.set(0x2a9bff); m.material.emissiveIntensity = 0.6; } } });
    scene.add(mesh); DECOY.cars.push({ mesh, prog: player.prog + 2 / track.spacing, lat: (k ? 1 : -1) * 4.2, fooled: new Set() });
  }
  beep(760, 0.15); beep(980, 0.15); buzz(30); flashWarn('👥 DECOYS! two clones race ahead', 1500, false); return true;
}
function decoyTick(dt) {
  if (DECOY.t > 0) {
    if (mp.on || state.mode !== 'racing') decoyClear();
    else {
      DECOY.t -= dt; const { pts, tans, nors, spacing } = track, spd = Math.max(40, Math.hypot(player.vx, player.vz) * 1.05);
      for (const d of DECOY.cars) {
        d.prog += spd * dt / spacing; const i = ((Math.floor(d.prog) % N) + N) % N, j = (i + 1) % N, fr = d.prog - Math.floor(d.prog);
        const px = pts[i].x * (1 - fr) + pts[j].x * fr, pz = pts[i].z * (1 - fr) + pts[j].z * fr, nx = nors[i].x * (1 - fr) + nors[j].x * fr, nz = nors[i].z * (1 - fr) + nors[j].z * fr, tx = tans[i].x * (1 - fr) + tans[j].x * fr, tz = tans[i].z * (1 - fr) + tans[j].z * fr;
        d.mesh.position.set(px + nx * d.lat, 0, pz + nz * d.lat); d.mesh.rotation.y = Math.atan2(-tz, tx); d.mesh.visible = DECOY.t > 1 || Math.floor(DECOY.t * 8) % 2 === 0;
        for (const a of ais) {
          if (a.finished || a.fooledT > 0) continue;
          if (Math.hypot(a.x - d.mesh.position.x, a.z - d.mesh.position.z) < 20) { a.fooledT = 1.2; a.speed *= 0.55; if (!d.fooled.has(a)) { d.fooled.add(a); DECOY.fooled++; } flashWarn('👥 A rival followed a decoy!', 1200, false); }
        }
      }
      if (DECOY.t <= 0) decoyClear();
    }
  }
  for (const a of ais) if (a.fooledT > 0) a.fooledT -= dt;
  decoyButton();
}
let $dcy = null;
function decoyButton() {
  if (!$dcy) {
    $dcy = document.createElement('button'); $dcy.id = 'decoybtn'; $dcy.type = 'button';
    $dcy.style.cssText = 'display:none;padding:6px 16px;border-radius:14px;border:2px solid #4fd1ff;background:rgba(6,24,40,.88);color:#fff;font:800 16px system-ui';
    if (mobile) $dcy.style.cssText += ';width:46px;height:46px;padding:0;border-radius:50%;font-size:11px;line-height:1.1;touch-action:manipulation';
    $dcy.addEventListener('pointerdown', e => { e.stopPropagation(); e.preventDefault(); doDecoy(); }); powerBar().appendChild($dcy);
  }
  const racing = powerOn('decoy') && state.mode === 'racing', cool = Math.max(0, DECOY.cd - (state.raceTime - DECOY.at));
  const txt = !racing ? '' : DECOY.t > 0 ? `👥 ${DECOY.t.toFixed(0)} s` : decoyReady() ? `👥 DECOY${mobile ? '' : ' (L)'}` : DECOY.at > -50 && cool > 0 ? `👥 ${Math.ceil(cool)} s` : '';
  if ($dcy.textContent !== txt) $dcy.textContent = txt;
  $dcy.style.display = txt ? 'block' : 'none'; $dcy.style.opacity = decoyReady() || DECOY.t > 0 ? '1' : '0.5';
}
const decoyLine = () => !mp.on && DECOY.count ? `<br>👥 Decoys: ${DECOY.count} use${DECOY.count > 1 ? 's' : ''} · ${DECOY.fooled} rival${DECOY.fooled === 1 ? '' : 's'} fooled` : '';
// ===== (preview 132) POWERS FRAMEWORK: all single-player powers in ONE preview. Pick which powers are on (pause card -> ⚡ Powers), or turn on TESTING MODE (every power on, no cooldowns). Offline only.
const POWERS = [
  { id: 'oil', icon: '🛢', name: 'Oil drop', key: 'O', grp: 'Arcade', obj: () => OIL },
  { id: 'slow', icon: '⏳', name: 'Time-slow bubble', key: 'V', grp: 'Arcade', obj: () => SLOW },
  { id: 'hop', icon: '🦘', name: 'Gravity hop', key: 'J', grp: 'Arcade', obj: () => HOP },
  { id: 'freeze', icon: '❄', name: 'Freeze ray', key: 'K', grp: 'Arcade', obj: () => FREEZE },
  { id: 'shield', icon: '🛡', name: 'Shield', key: 'U', grp: 'Arcade', obj: () => SHIELD },
  { id: 'dbomb', icon: '💣', name: 'Drift bomb (auto)', key: '', grp: 'Arcade', obj: () => null },
  { id: 'mag', icon: '🧲', name: 'Magnet', key: 'Y', grp: 'Arcade', obj: () => MAG },
  { id: 'decoy', icon: '👥', name: 'Clone decoys', key: 'L', grp: 'Arcade', obj: () => DECOY },
  { id: 'blast', icon: '💥', name: 'Blast', key: 'B', grp: 'Anime-style', obj: () => BLAST },
  { id: 'rush', icon: '⚡', name: 'Tunnel Rush', key: 'X', grp: 'Anime-style', obj: () => RUSH },
  { id: 'shadow', icon: '👻', name: 'Shadow World', key: 'Z', grp: 'Anime-style', obj: () => SHADOW },
];
const PW = { test: store.get('powersTest', false) === true, on: store.get('powers', {}) || {}, announced: false };
const powerOn = id => !mp.on && (PW.test || PW.on[id] !== false);
const powerSave = () => { store.set('powers', PW.on); store.set('powersTest', PW.test); };
let $pbar = null, $phint = null;
function powerBar() {
  if (!$pbar) {
    $pbar = document.createElement('div'); $pbar.id = 'powerbar';
    $pbar.style.cssText = 'position:fixed;left:50%;top:56px;transform:translateX(-50%);z-index:6;display:flex;gap:6px;flex-wrap:wrap;justify-content:center;max-width:60vw;pointer-events:none';
    if (mobile) $pbar.style.cssText += ';left:126px;right:126px;top:58px;transform:none;max-width:none;gap:4px';
    $pbar.addEventListener('pointerdown', e => { if (e.target !== $pbar) e.stopPropagation(); });
    document.body.appendChild($pbar);
  }
  return $pbar;
}
const activePowers = () => POWERS.filter(p => powerOn(p.id));
function powerReset() { PW.announced = false; }
function powerTick() {
  if ((mp.on || state.mode !== 'racing') && SHADOW.zs.length) clearShadow();
  if (mp.on) return;
  if (PW.test && state.mode === 'racing') for (const p of POWERS) { const o = p.obj(); if (o && !(o.t > 0)) o.at = -99; }
  if (state.mode === 'racing' && !PW.announced && state.raceTime > 0.3) {
    PW.announced = true; const a = activePowers();
    if (!$phint) { $phint = document.createElement('div'); $phint.style.cssText = 'order:99;flex-basis:100%;text-align:center;pointer-events:none;font:700 12px system-ui;color:#fff;text-shadow:0 1px 3px #000'; powerBar().appendChild($phint); }
    $phint.textContent = `⚡ Powers: ${a.map(p => p.icon + (mobile || !p.key ? '' : p.key)).join(' ') || 'none'}${PW.test ? ' · TESTING MODE' : ''} (pause → ⚡ Powers)`; $phint.style.display = 'block'; setTimeout(() => { $phint.style.display = 'none'; }, 4500);
  }
}
const $pp = document.createElement('div'); $pp.id = 'powerpanel';
$pp.style.cssText = 'position:fixed;inset:0;z-index:62;display:none;align-items:center;justify-content:center;background:rgba(8,14,28,.7);font-family:system-ui,sans-serif;color:#fff';
function powerPanelFill() {
  const rows = grp => POWERS.filter(p => p.grp === grp).map(p => `<label style="display:flex;align-items:center;gap:6px;padding:3px 4px;font-size:13px;white-space:nowrap"><input type="checkbox" data-p="${p.id}" ${PW.test || PW.on[p.id] !== false ? 'checked' : ''} ${PW.test ? 'disabled' : ''}> ${p.icon} ${p.name}${p.key ? ` <span style="opacity:.6">(${p.key})</span>` : ''}</label>`).join('');
  $pp.innerHTML = `<div style="background:rgba(14,22,42,.96);border:1px solid rgba(255,255,255,.2);border-radius:14px;padding:8px 14px;max-height:92vh;overflow:auto;max-width:96vw"><div style="display:flex;justify-content:space-between;align-items:center;gap:10px;margin-bottom:4px"><div style="font-weight:800;font-size:17px">⚡ Powers <span style="font-size:11px;opacity:.7">(offline only)</span></div><button id="pclose" type="button" style="padding:7px 20px;border-radius:12px;border:0;background:#2e7bff;color:#fff;font:700 15px system-ui;touch-action:manipulation">Done</button></div><label style="display:flex;align-items:center;gap:6px;font-size:13px;font-weight:700;padding:3px 4px;color:#ffd24a"><input type="checkbox" id="ptest" ${PW.test ? 'checked' : ''}> 🧪 Testing mode: every power on, no cooldowns</label><div style="display:flex;gap:18px;flex-wrap:wrap"><div><div style="font-size:11px;opacity:.7;margin:4px 0 0">Arcade</div><div style="${mobile ? 'columns:2;column-gap:12px' : ''}">${rows('Arcade')}</div></div><div><div style="font-size:11px;opacity:.7;margin:4px 0 0">Anime-style</div><div style="${mobile ? 'columns:2;column-gap:12px' : ''}">${rows('Anime-style')}</div></div></div></div>`;
  $pp.querySelector('#ptest').onchange = e => { PW.test = e.target.checked; powerSave(); powerPanelFill(); };
  for (const c of $pp.querySelectorAll('input[data-p]')) c.onchange = () => { PW.on[c.dataset.p] = c.checked; powerSave(); };
  $pp.querySelector('#pclose').onclick = () => { $pp.style.display = 'none'; };
}
$pp.addEventListener('pointerdown', e => e.stopPropagation());
document.body.appendChild($pp);

const state = { mode: 'loading', countdown: 0, raceTime: 0, finishAt: 0, paused: false, clock: 0, goClock: 3, goAt: 0, endsAt: 0 };
let bounds = { a: 0, b: 1, c: 0, d: 1 };
addEventListener('keydown', e => { if (e.code === 'KeyO' && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey && !(e.target && e.target.matches && e.target.matches('input, select, textarea'))) doOil(); });   // (preview 124) Oil drop
addEventListener('keydown', e => { if (e.code === 'KeyV' && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey && !(e.target && e.target.matches && e.target.matches('input, select, textarea'))) doSlow(); });   // (preview 125) Time slow
addEventListener('keydown', e => { if (e.code === 'KeyJ' && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey && !(e.target && e.target.matches && e.target.matches('input, select, textarea'))) doHop(); });   // (preview 126) Hop
addEventListener('keydown', e => { if (e.code === 'KeyK' && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey && !(e.target && e.target.matches && e.target.matches('input, select, textarea'))) doFreeze(); });   // (preview 127) Freeze ray
addEventListener('keydown', e => { if (e.code === 'KeyU' && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey && !(e.target && e.target.matches && e.target.matches('input, select, textarea'))) doShield(); });   // (preview 128) Shield
addEventListener('keydown', e => { if (e.code === 'KeyY' && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey && !(e.target && e.target.matches && e.target.matches('input, select, textarea'))) doMagnet(); });   // (preview 130) Magnet
addEventListener('keydown', e => { if (e.code === 'KeyL' && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey && !(e.target && e.target.matches && e.target.matches('input, select, textarea'))) doDecoy(); });   // (preview 131) Decoys

function gridSlot(k) { // k = 0 pole .. AI_COUNT
  const { pts, tans, nors } = track;
  const i = (N - 8 - k * 9 + N) % N, side = (k % 2 ? -1 : 1) * 4;
  return { i, x: pts[i].x + nors[i].x * side, z: pts[i].z + nors[i].z * side, h: Math.atan2(-tans[i].z, tans[i].x), prog: i - N, side };
}

function loadTrack(idx) {
  camInit = false; camSwing = 0;   // the camera starts at the car on the new track (no sweep across the map)
  weather.mode = ['clear', 'sunset', 'rain'].includes(WEATHER_PARAM) ? WEATHER_PARAM : settings.weather;   // (the visual variant is read when the track is built)
  buildWorld(idx);
  const { pts } = track;
  let a = 1e9, b = -1e9, c = 1e9, d = -1e9;
  for (const p of pts) { a = Math.min(a, p.x); b = Math.max(b, p.x); c = Math.min(c, p.z); d = Math.max(d, p.z); }
  bounds = { a, b, c, d };
  skids.count = 0; skidHead = 0; skidLast.clear(); VTX.pts = [[], []];
}

const GRID_TIPS = ['Tip: tap the brake before a corner, then gas out of it', 'Tip: sit behind a car to get a slipstream boost', 'Tip: hold DRIFT through a bend to build a combo', 'Tip: kerbs are fine, the grass slows you down', 'Tip: stuck or facing backwards? T puts you back on the road', 'Tip: watch the brake boards before a hard corner'];
function resetRace(idx = track.idx) {
  if (!mp.on && trackOk(idx)) store.set('lastTrack', idx);   // (preview 31, idea 16) the next visit starts on the track you last raced
  raceNo++;
  winStop();
  if (idx !== track.idx || !track.pts.length) loadTrack(idx);
  const s = gridSlot(mp.on ? mp.slot : AI_COUNT);   // online: your grid slot comes from the room
  Object.assign(player, { x: s.x, z: s.z, h: s.h, vx: 0, vz: 0, steer: 0, idx: s.i, prog: s.prog, lap: 0, lapStart: 0, started: false, best: null, finished: false, off: false,
    nitro: 1, nitroOn: false, drifting: false, driftScore: 0, driftTotal: 0, topSpd: 0, dist: 0, bestDrift: 0, offT: 0, hits: 0, passes: 0, laps: [], dirty: false, driftCombo: 1, driftIdle: 0, vf: 0, slip: 0, accel: 0, newRecord: false, braking: false, throttle: 0,
    hitT: 0, onKerb: false, draft: 0, heat: 0, overheated: false, burstT: 0, burstGap: 0, gear: 1, shiftT: 0, rpm: 0.16, spool: 0, damage: 0, deadWarned: false, driftAmt: 0, lockT: 0, flowTop: 0, flowT: 0, flowN: 0 });
  ais.forEach((a, k) => { const g = gridSlot(k); Object.assign(a, { prog: g.prog, side: g.side, lat: g.side * 0.9, speed: 0, mistake: 0, vlat: 0, stun: 0, spin: 0, yaw: 0, finished: false, finishT: null, touch: 0 }); });
  repairCar(player.mesh); for (const a of ais) repairCar(a.mesh); clearDebris(); player.kick = 0; applyBuildVisuals();
  for (const o of remotes.values()) o.touch = 0;
  skids.count = 0; skidHead = 0; skidLast.clear(); VTX.pts = [[], []]; skids.instanceMatrix.needsUpdate = true; shiftReq = 0;
  flashWarn(GRID_TIPS[raceNo % GRID_TIPS.length], 3400, false);   // (preview 33, idea 10) one short tip per race while the lights count down
  pauseMenu = false; $pause.style.display = 'none';
  lastCorner = -1e9; lastPlace = 0; lastNitro = 1; topToasted = false; topRec = (store.get('profile', null) || {}).top || 0; state.mode = 'countdown'; state.countdown = 3; state.raceTime = 0; state.paused = false; document.body.classList.remove('garage'); state.goClock = state.clock + 3; state.goAt = performance.now() + 3000; state.endsAt = 0; state.raceClock = 0; player.finishT = null; player.record = false;
  for (const a of ais) if (a.mesh) a.mesh.visible = !mp.on;
  msg(''); oilClear(); slowStop(); SLOW.at = -99; SLOW.count = 0; SLOW.caught = 0; HOP.t = 0; HOP.at = -99; HOP.count = 0; HOP.jumped = 0; freezeClear(); shieldOff(); SHIELD.at = -99; SHIELD.count = 0; SHIELD.reflected = 0; DBOMB.charge = 0; DBOMB.released = 0; DBOMB.hit = 0; DBOMB.best = 0; if (DBOMB.ring) DBOMB.ring.visible = false; magOff(); MAG.at = -99; MAG.count = 0; MAG.locked = 0; decoyClear(); DECOY.at = -99; DECOY.count = 0; DECOY.fooled = 0; powerReset();
  BLAST.at = -99; BLAST.count = 0;   // (preview 117) Blast is ready again
  RUSH.t = 0; RUSH.at = -99; RUSH.count = 0; RUSH.flung = 0;   // (preview 118) Tunnel Rush is ready again
  clearShadow(); SHADOW.at = -99; SHADOW.count = 0; SHADOW.rammed = 0;   // (preview 119)
}
const $tracks = document.getElementById('tracks'), $hamb = document.getElementById('hamb');
// ☰ button (top-left): tracks, garage, online and menu live in one small drop-down instead of a bar across the screen
const markBest = () => { for (const b of $tracks.children) if (b.dataset.i != null && !b.dataset.w) { const t = store.get('best:' + b.dataset.i, null); if (t) b.dataset.best = fmt(t); else delete b.dataset.best; } };   // (preview 110, idea 173) the saved best lap shows after each track name
const setHamb = open => { if (open) { markBest(); $hamb.classList.remove('hint'); } $tracks.classList.toggle('open', open); $hamb.classList.toggle('on', open); if (open) $tracks.scrollTop = 0; };   // (preview 79, idea 98) always opens at the top
$hamb.addEventListener('pointerdown', e => e.stopPropagation());
$hamb.addEventListener('click', () => { setHamb(!$tracks.classList.contains('open')); $hamb.blur(); });
$tracks.addEventListener('click', e => { if (e.target.closest('button')) setHamb(false); });
addEventListener('pointerdown', e => { if ($tracks.classList.contains('open') && !e.target.closest('#tracks, #hamb')) setHamb(false); }, { capture: true });
['☀️ Valley', '🌅 Desert', '🌃 Night', '🏁 Eifel Ring'].forEach((label, i) => {
  if (!trackOk(i)) return;
  const b = document.createElement('button'); b.textContent = label; b.dataset.i = i;
  b.addEventListener('pointerdown', e => e.stopPropagation());
  b.addEventListener('click', () => { startAudio(); if (!mp.on) resetRace(i); b.blur(); });
  $tracks.appendChild(b);
});
// weather buttons (in the ☰ list): Clear / Sunset / Rain change how the painted tracks look; not while online (it would rebuild the track mid-race)
function setWeather(w) {
  if (mp.on || settings.weather === w) return;
  settings.weather = w; WEATHER_PARAM = null; saveSettings(); loadTrack(track.idx); resetRace(track.idx);
}
for (const [w, label] of [['clear', '☀️ Clear'], ['sunset', '🌇 Sunset'], ['rain', '🌧 Rain']]) {
  const b = document.createElement('button'); b.textContent = label; b.dataset.w = w; b.className = 'wbtn';
  b.addEventListener('pointerdown', e => e.stopPropagation());
  b.addEventListener('click', () => { startAudio(); setWeather(w); b.blur(); });
  $tracks.appendChild(b);
}
// (preview 17) camera choice: Chase (the TV chase shot), Far (higher, further back: more of the road ahead), Bumper (low on the nose; your own car is
// not drawn, which also saves its ~28k triangles). The C key or the ☰ button cycles; remembered.
const CAMS = { chase: '🎥 Camera: Chase', far: '🎥 Camera: Far', bumper: '🎥 Camera: Bumper' };
const $camBtn = document.createElement('button'); $camBtn.id = 'cambtn'; $camBtn.type = 'button';
const camLabel = () => { if (!CAMS[settings.cam]) settings.cam = 'chase'; $camBtn.textContent = CAMS[settings.cam]; };
function cycleCam() { const o = Object.keys(CAMS); settings.cam = o[(o.indexOf(settings.cam) + 1) % o.length]; saveSettings(); camLabel(); camInit = false; }
$camBtn.addEventListener('pointerdown', e => e.stopPropagation()); $camBtn.addEventListener('click', () => { cycleCam(); $camBtn.blur(); });
camLabel(); $tracks.appendChild($camBtn);
const nextTrack = () => TRACKS_ON[(TRACKS_ON.indexOf(track.idx) + 1) % TRACKS_ON.length] ?? TRACKS_ON[0];
const nextLabel = () => (nextTrack() === track.idx ? '🔁 Race again' : `Next: ${THEMES[nextTrack()].name}`);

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
// (preview 86, idea 83) F = fullscreen on and off (desktop; not while typing in a text field)
let fsCalls = 0;
let fsOwnExit = false;
const toggleFullscreen = () => { fsCalls++; try { if (document.fullscreenElement) { fsOwnExit = true; document.exitFullscreen(); } else if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(() => {}); } catch { /* not allowed here */ } };
addEventListener('keydown', e => { if (e.code === 'KeyF' && !mobile && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey && !(e.target && e.target.matches && e.target.matches('input, select, textarea'))) toggleFullscreen(); });
// (preview 98, idea 125) H or ? shows / hides the controls card (desktop and keyboards)
addEventListener('keydown', e => { if (e.code === 'KeyB' && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey && !(e.target && e.target.matches && e.target.matches('input, select, textarea'))) doBlast(); });   // (preview 117) Blast
addEventListener('keydown', e => { if (e.code === 'KeyX' && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey && !(e.target && e.target.matches && e.target.matches('input, select, textarea'))) doRush(); });   // (preview 118) Tunnel Rush
addEventListener('keydown', e => { if (e.code === 'KeyZ' && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey && !(e.target && e.target.matches && e.target.matches('input, select, textarea'))) doShadow(); });   // (preview 119) Shadow World
addEventListener('keydown', e => { if ((e.code === 'KeyH' || e.key === '?') && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey && !(e.target && e.target.matches && e.target.matches('input, select, textarea'))) { startAudio(); $help.style.display = $help.style.display === 'flex' ? 'none' : 'flex'; } });
let rHold = 0; const RESTART_HOLD_MS = 800;
addEventListener('keydown', e => {
  if (pauseMenu) { startAudio(); if (e.code === 'KeyP' || e.code === 'Escape' || e.code === 'Enter') togglePause(false); else if (e.code === 'KeyR') { togglePause(false); resetRace(track.idx); } else if (e.code === 'KeyM') toggleMute(); return; }
  if (e.code === 'Escape' && $tracks.classList.contains('open')) { setHamb(false); return; }   // (preview 74, idea 99) Esc closes the ☰ panel first
  if ((e.code === 'KeyP' || e.code === 'Escape') && !state.paused) { if (togglePause(true) || e.code !== 'Escape' || state.mode !== 'finished') return; }
  if (state.paused) {   // garage open: only close / mute
    startAudio(); if (e.code === 'KeyM') toggleMute();
    if (e.code === 'KeyG' || e.code === 'Escape') toggleGarage(false);
    return;
  }
  if (state.mode === 'menu') { startAudio(); if (e.code === 'KeyM') toggleMute(); else if (e.code === 'Enter' && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey && !(e.target && e.target.matches && e.target.matches('input, select, textarea, button, a'))) { const b = document.getElementById('mlocal'); if (b && !b.disabled && b.offsetParent !== null) b.click(); } return; }   // (preview 104, idea 158) Enter on the start menu = Local race (a focused button keeps its own Enter)   // start menu open: the race has not started
  keys[e.code] = true; startAudio();
  if (e.code === 'KeyM') toggleMute();
  if ((e.code === 'ArrowUp' || e.code === 'KeyW') && !e.repeat) gasTap();
  if (e.code === 'KeyE') shiftReq = 1;
  if (e.code === 'KeyQ') shiftReq = -1;
  if (e.code === 'KeyG') openGarage();
  if (e.code === 'KeyC') cycleCam();
  if (e.code === 'KeyT') backOnTrack();
  if (mp.on) return;   // online: the room decides track and start
  if ((e.code === 'Digit1' || e.code === 'Digit2' || e.code === 'Digit3' || e.code === 'Digit4') && trackOk(+e.code.slice(-1) - 1)) resetRace(+e.code.slice(-1) - 1);
  // (preview 38, idea 15) restart during a race: HOLD R for 0.8 s (never by accident); a short tap only shows the hint
  if (e.code === 'KeyR' && (state.mode === 'racing' || state.mode === 'countdown') && !e.ctrlKey && !e.metaKey) {
    if (!e.repeat) { rHold = performance.now(); flashWarn('Hold R to restart…', 900, false); }
    else if (rHold && performance.now() - rHold >= RESTART_HOLD_MS) { rHold = 0; resetRace(track.idx); }
    return;
  }
  if (state.mode === 'finished') { if (e.code === 'Enter' || (e.code === 'KeyN' && !mp.on && !e.ctrlKey && !e.metaKey && !e.altKey)) resetRace(nextTrack()); if (e.code === 'KeyR') resetRace(track.idx); if (e.code === 'Escape' && !mp.on) openMenu(); }   // (preview 89, ideas 103, 120) N = next track, Esc = back to the menu
  if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault();
});
addEventListener('keyup', e => { keys[e.code] = false; if (e.code === 'KeyR') rHold = 0; });
// (preview 28) a keyboard in use = a laptop / desktop: hide the touch buttons; a finger on the screen shows them again
addEventListener('keydown', e => { if (/^(Arrow|Key[WASDN]|Space|Shift)/.test(e.code) && !document.body.classList.contains('kbd')) { document.body.classList.add('kbd'); for (const k in touch) touch[k] = false; } });
addEventListener('touchstart', () => document.body.classList.remove('kbd'), { passive: true });
const clearInput = () => { for (const k in keys) keys[k] = false; for (const k in touch) touch[k] = false; document.querySelectorAll('#touch button.on').forEach(b => b.classList.remove('on')); };
addEventListener('blur', () => clearInput());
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
document.addEventListener('visibilitychange', () => { if (document.hidden) { clearInput(); if (!mp.on && (state.mode === 'racing' || state.mode === 'countdown')) { pauseNote = 'You switched away, so the race was paused'; if (!togglePause(true)) pauseNote = ''; } } pauseAudio(document.hidden); });   // (preview 63, idea 61) a single-player race pauses when you switch app / tab   // the frame loop stops in a hidden tab, so the engine would drone on
const touch = {};
document.querySelectorAll('#touch button[data-k]').forEach(b => {
  const k = b.dataset.k;
  b.addEventListener('pointerdown', e => { touch[k] = true; b.classList.add('on'); startAudio(); try { b.setPointerCapture(e.pointerId); } catch { /* the finger is already gone */ } if (k === 'gas') gasTap(); if (k === 'shiftup') shiftReq = 1; if (k === 'shiftdn') shiftReq = -1; });
  const up = () => { touch[k] = false; b.classList.remove('on'); };
  b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); b.addEventListener('lostpointercapture', up);   // (also when the buttons are hidden mid-press: no stuck gas / steering)
});
let auto = false;
const autoBtn = document.getElementById('autobtn');
function setAuto(on) { auto = on; autoBtn.textContent = auto ? '⚡ Auto: on' : '⚡ Auto: off'; }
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
const inp = () => ({
  gas: keys.ArrowUp || keys.KeyW || touch.gas || (pad && pad.gas) || (auto && !(keys.ArrowDown || keys.KeyS || touch.brake || (pad && pad.brake))),   // auto accelerate lets go while you brake / reverse
  brake: keys.ArrowDown || keys.KeyS || touch.brake || (pad && pad.brake),
  left: keys.ArrowLeft || keys.KeyA || touch.left || (pad && pad.left),
  right: keys.ArrowRight || keys.KeyD || touch.right || (pad && pad.right),
  hand: keys.Space || touch.drift || (pad && pad.drift),
  nitro: keys.ShiftLeft || keys.ShiftRight || keys.KeyN || touch.nitro || (pad && pad.nitro),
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
      try { if (await DeviceOrientationEvent.requestPermission() !== 'granted') { tiltBtn.textContent = '🎮 Denied'; return; } } catch { return; }
    }
    addEventListener('deviceorientation', onOrient);
  } else { removeEventListener('deviceorientation', onOrient); tilt.val = 0; }
  tilt.on = on; document.body.classList.toggle('tilt', on);
  tiltBtn.textContent = on ? '🎮 Tilt: on' : '🎮 Tilt: off';
}
tiltBtn.addEventListener('click', async () => { startAudio(); await setTilt(!tilt.on); settings.tilt = tilt.on; saveSettings(); });
tiltBtn.addEventListener('pointerdown', e => e.stopPropagation());

addEventListener('pointerdown', e => { if (mp.on || mobile || (e.target.closest && e.target.closest('#touch, button'))) return;   // (preview 28) phones: only the Next button goes on (a touch on the card to read / scroll it started the next race)
  if (state.mode === 'finished' && performance.now() - state.finishAt > 1500) resetRace(nextTrack()); });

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
  const brake = keys.ArrowDown || keys.KeyS || touch.brake || (pad && pad.brake); if (brake) return false;
  const { tans } = track, N2 = tans.length, j = (i + Math.max(4, Math.round(sp * 1.3 / track.spacing))) % N2;
  const dot = tans[i].x * tans[j].x + tans[i].z * tans[j].z;
  if (Math.acos(Math.max(-1, Math.min(1, dot))) < 0.7) return false;
  lastCorner = performance.now(); beep(520, 0.07); flashWarn('⚠ Corner ahead', 900, false); return true;
}
function backOnTrack() {
  if (state.mode !== 'racing' || !player.started || state.paused || performance.now() - lastBack < 2000) return false;
  lastBack = performance.now();
  const { pts, tans } = track, i = player.idx, t = tans[i];
  Object.assign(player, { x: pts[i].x, z: pts[i].z, h: Math.atan2(-t.z, t.x), vx: t.x * 7, vz: t.z * 7, vf: 7, steer: 0, slip: 0, driftScore: 0, drifting: false, driftCombo: 1, wrongT: 0, off: false, lockT: 0, nitroOn: false });
  VTX.pts = [[], []]; skidLast.clear(); camInit = false; camYaw = null;
  beep(660, 0.08); flashWarn('↺ Back on track', 900, false);
  return true;
}
function flashWarn(t, ms, bad) { warnTxt = t; warnUntil = performance.now() + ms; warnBad = bad; }
const $fx = document.getElementById('fx'), $nitro = document.getElementById('nitro'), $drift = document.getElementById('drift');
const mini = document.getElementById('mini'), mctx = mini.getContext('2d');
function msg(big, small = '', button = '', retry = false) {
  // results (with a table or a button) come in a compact card that fits a phone screen; the touch controls hide meanwhile
  const card = !!button || small.includes('rtable');
  const inner = `<div class="big">${big}</div><div class="small">${small}</div>${button ? `<div class="btns">${retry ? `<button id="retry" class="alt">↻ Retry${mobile ? '' : ' (R)'}</button>` : ''}<button id="again">${button}</button></div>` : ''}`;   // (preview 28, owner) Retry = the same track again
  $msg.innerHTML = big || small ? (card ? `<div class="card">${inner}</div>` : inner) : '';
  document.body.classList.toggle('results', card && !!(big || small));
  $msg.classList.remove('win');   // the trophy art is put back by the 1st-place results only
  if (button) document.getElementById('again').onclick = () => resetRace(nextTrack());
  if (button && retry) document.getElementById('retry').onclick = () => resetRace(track.idx);
}
// (preview 42, idea 30) km/h or mph for the speedometer and the results
const VOLS = { full: 1, mid: 0.55, low: 0.3 }, VOL_ORDER = ['full', 'mid', 'low'];
const STEER_K = { soft: 0.6, normal: 1, sharp: 1.45 }, STEER_ORDER = ['soft', 'normal', 'sharp'];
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
  if (mp.on) { for (const r of remotes.values()) if (r.mesh.visible) dot(r.mesh.position.x, r.mesh.position.z, '#' + PAINTS[r.paint].toString(16).padStart(6, '0'), 7, 1 + (r.paint % 3)); }
  else ais.forEach((a, k) => { dot(a.x, a.z, '#' + AI_COLORS[k].toString(16).padStart(6, '0'), 7, 1 + (k % 3)); if (a.finished) { mctx.lineWidth = 2; mctx.strokeStyle = '#fff'; mctx.beginPath(); mctx.arc(X(a.x), Y(a.z), 9, 0, 7); mctx.stroke(); } });
  dot(player.x, player.z, '#ff3030', 9);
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
  player.damage = Math.min(1, player.damage + 0.25 + 0.6 * sev);
  player.heat = Math.min(1.05, player.heat + 0.35 * sev);
  player.lockT = 0.35 + 0.4 * sev;
  crash(0.35 + 0.4 * sev); buzz([80, 40, 120]);
  camera.userData.hit = Math.max(camera.userData.hit || 0, 0.4);
  flashWarn(`💸 MONEY SHIFT! Engine ${Math.round((1 - player.damage) * 100)}%`, 2200, true);
  const fx = Math.cos(player.h), fz = -Math.sin(player.h);
  for (let k = 0; k < 14; k++) emit(smoke, player.x + fx * 1.6, 0.9, player.z + fz * 1.6, (Math.random() - 0.5) * 3, 2 + Math.random() * 2, (Math.random() - 0.5) * 3, 1.2, 1, 3);
}

function stepPlayer(dt) {
  rushStep(dt);
  shadowStep(dt);
  const c = state.mode === 'racing' || state.mode === 'finished' ? inp() : {};
  const S = specOf(build), GT = GEAR_TOP.map(x => x * S.gearScale);
  const fx = Math.cos(player.h), fz = -Math.sin(player.h), sx = Math.sin(player.h), sz = Math.cos(player.h);
  let vf = player.vx * fx + player.vz * fz, vl = player.vx * sx + player.vz * sz;
  const prevVf = vf, racing = state.mode === 'racing';
  if (state.mode === 'finished') { c.gas = false; c.brake = true; c.nitro = false; c.hand = false; }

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
    if (r > 1) vf -= Math.sign(vf) * Math.min(1, r - 1) * 45 * dt;  // engine braking when over-revving
    rpm = sp0 < 2 ? 0.16 + (c.gas ? 0.45 : 0) : Math.min(1.35, Math.max(0.14, r));   // > 1.05 only after a money shift
    player.rpm = rpm;
  }
  const thr = (c.gas || wantNos) ? 1 : 0;
  player.spool += (thr - player.spool) * Math.min(1, (thr ? 1 / S.lag : 3) * dt);   // turbo spool-up / lag

  updateDraft(dt);
  const dr = 1 + 0.07 * player.draft;   // slipstream: less air resistance right behind another car (local races only)
  let maxV = dr * (player.off ? OFFROAD_MAX : (wantNos ? NITRO_MAX : MAX_SPEED)) * S.top * (player.overheated ? 0.88 : 1) * (1 - 0.1 * player.damage - 0.8 * player.damage ** 4) * (player.mesh && player.mesh.wheelsOff ? 0.86 : 1);
  const accel = (1 + 0.25 * player.draft) * (wantNos ? 62 : 30) * gf * S.accel * (1 + 0.45 * S.boost * player.spool) * (player.overheated ? 0.75 : 1) * (1 - 0.35 * player.damage - 0.6 * player.damage ** 4);   // engine 0% = dead: the car crawls to a stop (damage^4 keeps small damage gentle)
  if (thr) vf += accel * Math.max(0, 1 - vf / maxV) * dt * (vf < maxV ? 1 : 0);
  if (RUSH.t > 0) vf = Math.min(RUSH.top, vf + 220 * dt);   // (preview 118) Tunnel Rush pulls the car forward
  // gas + brake together = handbrake-style drift (no separate button needed)
  const driftBrake = !!(keys.ArrowUp || keys.KeyW || touch.gas) && !!c.brake && sp0 > 14 && !player.off;
  if (state.mode === 'finished') vf = vf > 0 ? Math.max(0, vf - 12 * dt) : Math.min(0, vf + 20 * dt);   // after the flag: roll to a stop at the side, never reverse away
  else if (c.brake) vf += (vf > 0 ? (driftBrake ? -8 : -55) : -14) * dt;
  if (vf < -REVERSE_MAX) vf = -REVERSE_MAX;
  vf -= vf * (0.12 * (S.Cd / 1.178) + S.roll) * dt;
  if (!c.gas && !c.brake && !wantNos) vf -= Math.sign(vf) * Math.min(Math.abs(vf), 6 * dt);
  // above what the car can hold (after a nitro boost): the extra speed bleeds off like air drag would, over a few seconds
  if (vf > maxV) vf -= (vf - maxV) * Math.min(1, (wantNos ? 1 : 0.7) * dt);
  if (player.off) vf -= vf * 0.8 * dt;
  // FLOW: flat out, on the road, no brake, no drift, no nitro, holding the top speed the car has now (not pulling any more):
  // the held top speed rises by FLOW_GAIN, each step slower than the last. It survives corners; a crash or going off the
  // road loses it. Nitro goes above it, and the extra then fades back to it (nitro speed is not earned speed).
  const flat = racing && thr && !c.brake && !player.off && !player.lockT && vf > 36 && !(c.hand || driftBrake);
  if (flat && player.flowTop > 0 && vf > player.flowTop - 8) vf = Math.max(vf, Math.min(player.flowTop, prevVf + 3 * dt));   // the earned speed holds (beats the drag)
  const atTop = !wantNos && (player.flowTop > 0 ? vf >= player.flowTop - 0.3 : player.accel < 1.2);
  if (flat && atTop) {
    player.flowT += dt;
    const need = FLOW_BASE_S * Math.pow(FLOW_GROW, player.flowN);
    if (player.flowT >= need) { player.flowT -= need; player.flowTop = (player.flowTop > 0 ? player.flowTop : vf) + FLOW_GAIN; player.flowN++; }
  } else if (!flat) player.flowT = 0;
  if (player.off) player.flowTop = 0;
  if (player.damage > 0.95) { player.flowTop = 0; player.deadT = (player.deadT || 0) + dt; if (player.deadT > 1.4 && !player.deadWarned) { player.deadWarned = true; flashWarn('🔧 ENGINE DEAD: 0%', 2600, true); } } else player.deadT = 0;
  if (!player.flowTop) player.flowN = 0;
  player.braking = !!c.brake && vf > 1; player.throttle = thr;
  const pull = player.mesh && player.mesh.wheelsOff ? 0.12 * Math.sign(player.mesh.sagX || 1) : 0;   // a missing wheel drags the car to that side
  let target = (tilt.on ? tilt.val : (c.left ? 1 : 0) - (c.right ? 1 : 0)) + (sp0 > 3 ? pull : 0);
  if (state.mode === 'finished') target = pullOver(player.x, player.z, player.h, player.idx, player.lat);   // after the flag: off the racing line
  player.steer += (target - player.steer) * Math.min(1, (tilt.on ? 12 : 8) * STEER_K[settings.steer || 'normal'] * dt);   // (preview 47, idea 35) steering response: Soft / Normal / Sharp
  const sp = Math.abs(vf);
  player.lockT = Math.max(0, player.lockT - dt);
  const drift = (!!c.hand || driftBrake || player.lockT > 0) && sp > 14 && !player.off;
  // downforce grows with speed squared; very low ride at speed makes it flutter (porpoising)
  const porp = S.porp * clamp01((sp - 40) / 16), ClEff = S.Cl * (1 + 0.35 * porp * Math.sin(simT * 21));
  const scrape = (player.off || player.onKerb) ? S.porp : 0;   // low car bottoms out on the kerb / grass
  if (scrape > 0 && sp > 6) { vf -= vf * 3.5 * scrape * dt; if (Math.random() < 0.5) emit(flame, player.x - fx * 0.5, 0.15, player.z - fz * 0.5, (Math.random() - 0.5) * 5, 1 + Math.random() * 2, (Math.random() - 0.5) * 5, 0.25, 0.35, 0.1); }
  // DRIFT BLEND: the slide does not switch on and off. It builds over ~0.12 s when the rear lets go and fades over ~0.4 s when you stop (grip comes back
  // gradually, so there is no snap), and every number below is a blend between "gripping" and "sliding" by driftAmt (0..1).
  player.driftAmt = (player.driftAmt || 0) + ((drift ? 1 : 0) - (player.driftAmt || 0)) * Math.min(1, (drift ? 16 : 2.6) * dt);
  const dA = player.driftAmt;
  let yaw = player.steer * 1.9 * Math.min(1, sp / 9) / (1 + sp / (70 * (1 + 0.8 * ClEff))) * (vf >= 0 ? 1 : -1) * (1 + 0.55 * dA);
  // a steady, controllable slide: the nose is gently pulled back toward where the car is really going (like a driver's counter-steer), less so
  // while you steer into the corner. Without it a slide at the wrong angle just spins out; with it you hold an angle with the steering.
  if (dA > 0.05 && sp > 8) yaw -= 0.4 * dA * (1 - 0.7 * Math.abs(player.steer)) * Math.max(-0.7, Math.min(0.7, Math.atan2(vl, Math.abs(vf))));
  player.h += yaw * dt;
  // part of the velocity stays in the old direction when the nose turns (all of it would be ice, none of it = no drifting)
  { const a = yaw * dt, k0 = c.hand ? 0.4 : 0.1, k = k0 + (0.6 - k0) * dA, vl2 = vl * Math.cos(a) + vf * Math.sin(a), vf2 = vf * Math.cos(a) - vl * Math.sin(a);
    vl += k * (vl2 - vl); vf += k * (vf2 - vf); }
  // sideways grip: while sliding, throttle holds the slide (the rear is pushed out), lifting off lets it straighten
  const gripDecay = c.hand ? 3 : S.grip * (1 + ClEff * 0.55 * Math.min(2.2, (sp / 56) ** 2)), slideDecay = 1.6 * S.driftK * (thr ? 0.8 : 1.2);
  vl *= Math.exp(-(gripDecay + (slideDecay - gripDecay) * dA) * dt);
  const nfx = Math.cos(player.h), nfz = -Math.sin(player.h), nsx = Math.sin(player.h), nsz = Math.cos(player.h);
  player.vx = nfx * vf + nsx * vl; player.vz = nfz * vf + nsz * vl;
  player.x += player.vx * dt; player.z += player.vz * dt;
  player.vf = vf; player.slip = Math.abs(vl);
  player.accel += ((vf - prevVf) / Math.max(dt, 1e-3) - player.accel) * Math.min(1, 6 * dt);

  // drift scoring -> fills nitro
  const sliding = sp > 14 && Math.abs(vl) > 4.5 && !player.off && state.mode === 'racing';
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

  // guard rail collision
  player.hitT -= dt;
  const lim = BARRIER - 1.3;
  if (d > lim) {
    const dx = (player.x - pts[i].x) / d, dz = (player.z - pts[i].z) / d;
    player.x = pts[i].x + dx * lim; player.z = pts[i].z + dz * lim;
    const vn = player.vx * dx + player.vz * dz;
    if (vn > 0) {
      player.vx -= 1.3 * vn * dx; player.vz -= 1.3 * vn * dz; player.vx *= 0.9; player.vz *= 0.9;
      const ht = Math.atan2(-tans[i].z, tans[i].x), df = angDiff(ht, player.h);
      const along = Math.abs(df) < Math.PI / 2 ? df : angDiff(ht + Math.PI, player.h);
      player.h += along * Math.min(1, 6 * dt); // slide along the rail instead of sticking
      if (vn > 3 && player.hitT <= 0) {   // a hit: crunch, sparks, dents + scratches on that side; a hard one costs engine power
        player.hitT = 0.3; player.flowTop = 0; player.dirty = true; player.hits = (player.hits || 0) + 1; crash(Math.min(1, vn / 22)); buzz(vn > 10 ? [60, 30, 90] : 60);
        camera.userData.hit = Math.min(1, vn / 20);
        const cx = player.x + dx * 1.1, cz = player.z + dz * 1.1;
        for (let k = 0; k < 12; k++) emit(flame, cx, 0.6, cz, (Math.random() - 0.5) * 14 - dx * 6, Math.random() * 6, (Math.random() - 0.5) * 14 - dz * 6, 0.35, 0.5, 0.2);
        for (let k = 0; k < Math.min(70, 18 + vn * 3); k++) emit(spark, cx, 0.4 + Math.random() * 0.5, cz, (Math.random() - 0.5) * 16 - dx * 5 + player.vx * 0.4, 1 + Math.random() * 5, (Math.random() - 0.5) * 16 - dz * 5 + player.vz * 0.4, 0.7, 0.26, 0.1);
        damageCar(player.mesh, cx, cz, vn * 1.3, player.vx, player.vz);
        if (vn > 12) { player.damage = Math.min(1, player.damage + Math.min(0.15, 0.02 + 0.012 * (vn - 12))); flashWarn(`💥 Hit the rail! Engine ${Math.round((1 - player.damage) * 100)}%`, 1500, true); }
      }
    } else { player.vx *= 1 - 0.5 * dt; player.vz *= 1 - 0.5 * dt; }
    // scraping along the rail: a stream of sparks and the paint wears
    const along = Math.hypot(player.vx, player.vz);
    if (along > 8) {
      for (let k = 0; k < 3; k++) emit(spark, player.x + dx * 1.1, 0.35 + Math.random() * 0.3, player.z + dz * 1.1, -player.vx * 0.3 + (Math.random() - 0.5) * 6, 0.5 + Math.random() * 3, -player.vz * 0.3 + (Math.random() - 0.5) * 6, 0.5, 0.2, 0.05);
      if (player.mesh) scuff(player.mesh, Math.min(0.02, along * 0.0004 * dt * 20));
    }
  }

  // lap logic
  if (state.mode === 'racing') {
    if (!player.started && player.prog >= 0) { player.started = true; player.lapStart = state.raceTime; }
    if (player.prog >= (player.lap + 1) * N) {
      const lt = state.raceTime - player.lapStart, prevBest = player.best; player.lapStart = state.raceTime;
      const clean = !player.dirty; player.dirty = false; (player.laps || (player.laps = [])).push({ t: lt, clean });   // (preview 32, ideas 9 + 11) clean lap badge, lap list
      if (player.best == null || lt < player.best) player.best = lt;
      const saved = store.get('best:' + track.idx, null); let rec = false;
      if (saved == null || lt < saved) { store.set('best:' + track.idx, lt); player.newRecord = true; savedBestStale = true; rec = saved != null; }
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
function finish() {
  state.mode = 'finished'; player.finished = true; player.finishT = state.raceTime; state.finishAt = performance.now();
  if ((mp.on || mp.reconnecting) && mp.inRace) { sendState(true); mpSend({ t: 'finish', lap: player.lap, ct: Math.round(state.raceTime * 1000) / 1000 }); msg('🏁 Finished!', `Time ${fmt(state.raceTime)} · Best lap ${fmt(player.best)}<br>Waiting for the others…`); beep(1200, 0.4); return; }
  const prev = store.get('race:' + track.idx, null); player.prevRace = prev;   // (preview 29, idea 4) shown on the results as the delta
  player.record = player.newRecord;
  if (prev == null || state.raceTime < prev) { store.set('race:' + track.idx, state.raceTime); player.record = true; }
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
  const all = [{ me: true, name: 'You', color: '#ff3030', t: player.finished ? player.finishT : null, p: player.prog },
    ...ais.map((a, k) => ({ name: AI_NAMES[k], color: '#' + AI_COLORS[k].toString(16).padStart(6, '0'), t: a.finished ? a.finishT : null, p: a.prog }))];
  return all.sort((a, b) => ((a.t == null) !== (b.t == null) ? (a.t == null ? 1 : -1) : a.t != null ? a.t - b.t : b.p - a.p));
}
// (preview 16) PODIUM: the top three on steps (2nd - 1st - 3rd) above the results table, rising in once per race; confetti when you win.
// Plain HTML/CSS. The table under it keeps updating as the rivals finish; the podium shows "racing…" for a car still on track.
let podiumRace = -1, raceNo = 0;
function podiumHtml() {
  const st = standings(), top = [st[1], st[0], st[2]], cls = ['p2', 'p1', 'p3'], anim = podiumRace !== raceNo; podiumRace = raceNo;
  const steps = top.map((r, k) => r ? `<div class="pd ${cls[k]}${r.me ? ' me' : ''}"><i class="dot" style="background:${r.color}"></i><b>${r.name}</b><small>${r.t == null ? 'racing…' : fmt(r.t)}</small><div class="blk">${cls[k][1]}</div></div>` : '').join('');
  const conf = st[0] && st[0].me && anim ? `<div class="confetti">${Array.from({ length: 18 }, (_, i) => `<i style="left:${(i * 37) % 100}%;background:${['#ffd54f', '#4fc3ff', '#ff5252', '#66ff99'][i % 4]};animation-delay:${(i % 6) * 0.12}s"></i>`).join('')}</div>` : '';
  return `<div class="podium${anim ? ' rise' : ''}">${steps}${conf}</div>`;
}
// (preview 45, idea 33) PROFILE STATS on the start menu: local races, wins, podiums (saved; online races are not counted)
let profileRace = -1;
function recordProfile(place) {
  if (profileRace === raceNo) return; profileRace = raceNo;
  const p = store.get('profile', { races: 0, wins: 0, podiums: 0 }); store.set('last', { place, t: player.finishT, track: track.theme.name }); store.set('streak', place === 1 ? (store.get('streak', 0) || 0) + 1 : 0); /* (preview 102, idea 146) wins in a row */ p.races++; if (place === 1) p.wins++; if (place <= 3) p.podiums++; { const t = Math.round(player.topSpd * 3.6); if (t > (p.top || 0)) p.top = t; }   // (preview 91, idea 108) record top speed, stored in km/h
  store.set('profile', p); showProfile();
  if (p.races === 1) $hamb.classList.add('hint');   // (preview 113, idea 176) after the very first race the ☰ button pulses until it is opened
}
function bestLapsLine() { return TRACKS_ON.map(k => { const b = store.get('best:' + k, null); return b == null ? '' : `${THEMES[k].name} ${fmt(b)}`; }).filter(Boolean).join(' · '); }   // (preview 82, idea 85) saved best laps on the start menu
function showProfile() { const p = store.get('profile', null), e = document.getElementById('mstats'); if (!e) return; const a = p && p.races ? `Races ${p.races} · Wins ${p.wins} · Podiums ${p.podiums}${p.top ? ' · Top ' + Math.round(p.top * UNIT_K()) + ' ' + UNIT_NAME() : ''}` : '', b = bestLapsLine(); const l = store.get('last', null), sk = store.get('streak', 0) || 0, c = l && l.place && l.t > 0 ? `Last: ${ord(l.place)} · ${fmt(l.t)} · ${l.track}${sk >= 2 ? ' · Streak ' + sk : ''}` : ''; e.textContent = [a, b && 'Best laps: ' + b, c].filter(Boolean).join('  |  '); }
// (preview 32, idea 11) every lap of this race with its clean mark
function lapList() { const L = player.laps || [], bi = L.length > 1 ? L.reduce((b, l, k) => l.t < L[b].t ? k : b, 0) : -1; return L.length ? 'Laps ' + L.map((l, k) => fmt(l.t) + (l.clean ? ' ✓' : '') + (k === bi ? ' ⭐' : bi >= 0 && l.t - L[bi].t >= 0.005 ? ` (+${(l.t - L[bi].t).toFixed(2)})` : '')).join(' · ') + '<br>' : ''; }   // (preview 59, idea 45) ⭐ marks the fastest lap
// (preview 29, idea 4) your race time against your saved best on this track
// (preview 101, ideas 145 + 148) a short goal for the next race, and a tip after a bumpy one (text only)
function nextGoal() {
  const b = store.get('best:' + track.idx, null), t = (player.hits || 0) >= 3 ? ' · Tip: avoid walls' : '';
  return (b != null ? ` · Goal: under ${fmt(Math.floor((b - 0.001) * 2) / 2)}` : '') + t;
}
// (preview 95, idea 122) coaching: how much faster your best lap was than your first one
function lapCoach() {
  const L = player.laps || []; if (L.length < 2) return '';
  const bi = L.reduce((b, l, k) => l.t < L[b].t ? k : b, 0), gain = L[0].t - L[bi].t;
  return bi > 0 && gain >= 0.05 ? ` · Lap ${bi + 1} was ${gain.toFixed(2)} s faster than lap 1` : '';
}
// (preview 112, idea 163) 3+ laps all within 0.8 s of each other: a consistency line
function consistency() { const L = player.laps || []; if (L.length < 3) return ''; const ts = L.map(l => l.t), d = Math.max(...ts) - Math.min(...ts); return d <= 0.8 ? ` · Consistent: laps within ${d.toFixed(2)} s` : ''; }
function raceDelta() {
  const prev = player.prevRace;
  if (prev == null) return 'First finish on this track';
  const d = player.finishT - prev;
  return d < 0 ? `<span class="good">−${(-d).toFixed(2)} s</span> vs your best` : `+${d.toFixed(2)} s vs your best`;
}
// (preview 70, idea 68) a small 📋 button on the results copies a one-line summary (to share)
function resultText() { return `Sculta Racer · ${track.theme.name} · ${ord(rank())} place · Race ${fmt(player.finishT)} · Best lap ${fmt(player.best)} · ${diffNow().name}${player.passes ? ' · Overtakes ' + player.passes : ''}${player.bestDrift > 0 ? ' · Best drift ' + player.bestDrift : ''}`; }   // (preview 95, idea 138)
function addCopyBtn() {
  const btns = $msg.querySelector('.btns'); if (!btns || !(navigator.clipboard || (mobile && navigator.share))) return;
  const b = document.createElement('button'); b.id = 'copybtn'; b.type = 'button'; b.className = 'alt'; b.textContent = '📋'; b.title = 'Copy result'; b.setAttribute('aria-label', 'Copy result');
  b.onclick = () => (mobile && navigator.share ? navigator.share({ text: resultText() }) : navigator.clipboard.writeText(resultText())).then(() => { b.textContent = '✓'; }).catch(e => { if (!e || e.name !== 'AbortError') b.textContent = '✗'; });   // (preview 97) cancelling the share sheet is not an error
  btns.appendChild(b);
}
// (preview 81, idea 93) how far behind the winner you finished (only when the winner has a time and it is not you)
function gapToWinner() { const w = standings()[0]; return w && !w.me && w.t != null && player.finishT != null ? ` (+${(player.finishT - w.t).toFixed(2)} s)` : ''; }
function showLocalResults() {
  const rows = standings().map((r, i) => `<tr class="${r.me ? 'me' : ''}"><td>${r.t == null ? '…' : ord(i + 1)}</td><td><i class="dot" style="background:${r.color}"></i>${r.name}</td><td>${r.t == null ? 'racing…' : fmt(r.t)}</td></tr>`).join('');
  const first = rank() === 1;
  msg(`${first ? '🏆 ' : ''}${ord(rank())} place`, `${podiumHtml()}<table class="rtable">${rows}</table>Race ${fmt(player.finishT)}${gapToWinner()} · Best lap ${fmt(player.best)} · Drift ${player.driftTotal}${player.bestDrift > 0 && player.bestDrift < player.driftTotal ? ' (best ' + player.bestDrift + ')' : ''} · ${diffNow().name}<br>Top ${Math.round(player.topSpd * 3.6 * UNIT_K())}${player.finishT > 0 && player.dist > 0 ? ' (avg ' + Math.round(player.dist / player.finishT * 3.6 * UNIT_K()) + ')' : ''} ${UNIT_NAME()} · off-road ${player.offT.toFixed(1)} s · ${(player.hits || 0) === 0 && player.offT < 0.05 ? '✨ Perfect race' : (player.hits || 0) === 0 ? '<span class="good">Hits 0</span>' : 'Hits ' + (player.hits || 0)}${player.passes ? ' · Overtakes ' + player.passes : ''}<br>${lapList()}${raceDelta()}${lapCoach()}${consistency()}${nextGoal()}${BLAST.count ? ' · 💥 Blasts ' + BLAST.count : ''}${RUSH.count ? ' · ⚡ Rushes ' + RUSH.count + (RUSH.flung ? ' (flung ' + RUSH.flung + ')' : '') : ''}${SHADOW.count ? ' · 👻 Zombie hits ' + SHADOW.rammed : ''}${oilLine()}${slowLine()}${hopLine()}${freezeLine()}${shieldLine()}${dbombLine()}${magLine()}${decoyLine()}${player.record ? ' · 🏆 New personal record!' : ''}${mobile ? '' : '<br>'}${mobile ? '' : nextTrack() === track.idx ? 'Enter / R: race again · Esc: menu' : `Enter: race on ${THEMES[nextTrack()].name} · R: retry · Esc: menu`}`, nextLabel(), nextTrack() !== track.idx);
  addCopyBtn();   // (preview 70, idea 68)
  $msg.classList.toggle('win', rank() <= 3);   // (preview 24) top three: the card moves right so the crown over the car stays in view
  recordProfile(rank());
  winStart(rank());   // (preview 24) 1st gold / 2nd silver / 3rd bronze crown over the car (+ fireworks for 1st); 4th and below: only the orbit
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
  car.hits = 0; car.wheelsOff = 0; car.sagX = 0; car.sagZ = 0; car.rotation.x = 0; car.rotation.z = 0;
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
  if (hopY() > 0.5) return null;   // (preview 126) in the air: sails over the rivals
  const dx = player.x - ox, dz = player.z - oz, dist = Math.hypot(dx, dz);
  if (dist >= 2 * CAR_R || dist < 0.01) return null;
  const nx = dx / dist, nz = dz / dist, over = 2 * CAR_R - dist, inv = 1 / mSelf + 1 / mOther;
  if (SHIELD.t > 0 && !mp.on) {   // (preview 128) shield: no knock for you, the rival is thrown back and the shield is used up
    SHIELD.t = 0; SHIELD.reflected++; if (shieldMesh) shieldMesh.visible = false; beep(880, 0.2); buzz(50); camera.userData.hit = Math.max(camera.userData.hit || 0, 0.3); flashWarn('🛡 BOUNCED BACK!', 1400, false);
    return { dvx: -nx * 22, dvz: -nz * 22, cx: -nx * over, cz: -nz * over, power: 12, nx, nz, shield: true };
  }
  player.x += nx * over * (1 / mSelf) / inv; player.z += nz * over * (1 / mSelf) / inv;   // separate, the lighter car moves more
  const vrel = (player.vx - ovx) * nx + (player.vz - ovz) * nz;
  let j = 0;
  if (vrel < 0) {
    j = -(1 + BUMP_E) * vrel / inv; const dvx = nx * j / mSelf, dvz = nz * j / mSelf;
    player.vx += dvx; player.vz += dvz;
    // yaw jolt: the push lands at the contact point, off the centre of mass -> the car twists (front/rear hit, left/right push)
    const fx = Math.cos(player.h), fz = -Math.sin(player.h), lever = -(nx * fx + nz * fz) * CAR_R, side = dvx * -Math.sin(player.h) + dvz * -Math.cos(player.h);
    player.kick = Math.max(-0.6, Math.min(0.6, (player.kick || 0) + lever * side * 0.03));
  }
  const power = Math.max(0, -vrel);
  if (power > 5) player.flowTop = 0;   // a real knock costs the earned speed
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
function stepAI(dt) {
  const { pts, tans, nors, spacing } = track;
  const racing = state.mode === 'racing' || state.mode === 'finished';
  ais.forEach((a, k) => {
    const i = ((Math.floor(a.prog) % N) + N) % N, j = (i + 1) % N, i2 = (i + 12) % N;
    const cur = Math.abs(Math.atan2(tans[i].x * tans[i2].z - tans[i].z * tans[i2].x, tans[i].x * tans[i2].x + tans[i].z * tans[i2].z));
    // rubber-banding keeps the race close, plus the odd mistake
    const gap = (a.prog - player.prog) * spacing;
    const D = diffNow();
    let f = 1 - Math.max(-D.rubber[1], Math.min(D.rubber[0], gap / 500));
    a.mistake -= dt; if (a.mistake <= -3 && Math.random() < dt * 0.04 * D.mistakes) a.mistake = 1.1;
    if (a.mistake > 0) f *= 0.72;
    // overtake / avoid other cars: pick a clear side
    let targetLat = a.finished ? Math.sign(a.lat || a.side || 1) * (HALF_W - 2.2) : a.side * 0.9;   // finished: pull over to the edge
    const others = a.finished ? [] : [{ prog: player.prog, lat: player.lat }, ...ais.filter(o => o !== a)];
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
    a.spin = (a.spin || 0) * Math.exp(-2.5 * dt); a.yaw = (a.yaw || 0) + a.spin * dt; if (a.stun <= 0) a.yaw *= Math.exp(-3 * dt);
    if (a.stun <= 0) a.lat += (targetLat - a.lat) * Math.min(1, 1.8 * dt);
    const lim = BARRIER - 1.3;   // guard rail
    if (Math.abs(a.lat) > lim) { a.lat = Math.sign(a.lat) * lim; if (a.vlat * a.lat > 0) a.vlat *= -0.3; a.speed *= Math.exp(-1.5 * dt); }
    const offRoad = Math.abs(a.lat) > HALF_W + 1.4;
    let want = racing && !a.finished ? AI_PACE[k] * D.pace * 54 * f * (1 - Math.min(0.35, cur * D.corner)) : 0;
    if (a.stun > 0) want *= 0.55;
    want *= slowK(a);   // (preview 125) time-slow bubble
    if (a.mesh.wheelsOff) want *= Math.pow(0.78, a.mesh.wheelsOff);   // limping on a missing wheel
    if (offRoad) want = Math.min(want, OFFROAD_MAX * 0.8);
    a.speed += (want - a.speed) * Math.min(1, (a.stun > 0 || offRoad ? 0.8 : a.finished ? 0.9 : 1.5) * dt);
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
    spinCar(a.mesh, a.speed, 0, dt);
    const braking = a.speed > want + 2;
    for (const m of a.mesh.tails) m.emissiveIntensity = 1 + (braking ? 3 : 0);
    for (const m of a.mesh.heads) m.emissiveIntensity = track.theme.night || track.weather === 'rain' || track.weather === 'sunset' ? 4 : 1.2;   // lights on in the rain / at dusk
    // contact with the player: a real knock both ways (the player's car counts as heavier, so ramming works and costs little speed)
    a.touch = Math.max(0, (a.touch || 0) - dt);
    if (racing && !a.finished && !player.finished) {   // a car that has finished is out of the race: no contact
      const hit = RUSH.t > 0 ? null : carContact(a.x, a.z, tx * a.speed + nx * a.vlat, tz * a.speed + nz * a.vlat, PLAYER_MASS, 1);   // (preview 118) no knock while rushing: the others are flung away instead
      if (hit) {
        const { dvx, dvz, cx, cz, power } = hit;   // velocity change and position shift for the AI car
        if (newImpact(a, power)) {   // one contact = one hit of damage, not one per frame of pushing
          damageCar(a.mesh, a.x + hit.nx * CAR_R, a.z + hit.nz * CAR_R, power, tx * a.speed, tz * a.speed);
          if (!hit.shield) damageCar(player.mesh, player.x - hit.nx * CAR_R, player.z - hit.nz * CAR_R, power, player.vx, player.vz);
        }
        a.speed = Math.max(-5, a.speed + dvx * tx + dvz * tz);
        a.vlat += dvx * nx + dvz * nz;
        a.lat += cx * nx + cz * nz; a.prog += (cx * tx + cz * tz) / spacing;
        if (power > 5) {   // a proper hit: the driver loses it for a moment, the car yaws round
          const lever = (player.x - a.x) * tx + (player.z - a.z) * tz;   // + = hit on the front half
          a.stun = Math.max(a.stun, Math.min(2.6, 0.4 + power * 0.1));
          a.spin = Math.max(-4, Math.min(4, a.spin + lever * (dvx * nx + dvz * nz) * 0.12));
        }
      }
    }
  });
}

// Slipstream: close behind another car, in its wake, the air pushes less: a little more top speed and pull, building up the longer you stay there.
const $draft = document.getElementById('draft');
function updateDraft(dt) {
  let target = 0;
  if (!mp.on && state.mode === 'racing' && !player.finished && !player.off) {
    const fx = Math.cos(player.h), fz = -Math.sin(player.h), sx = Math.sin(player.h), sz = Math.cos(player.h);
    for (const a of ais) {
      if (a.finished || !a.mesh.visible) continue;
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
  car.spin += vf / 0.36 * dt;
  for (const w of car.wheels) { w.mesh.rotation.z = -car.spin; if (w.front) w.piv.rotation.y = steer * 0.5; }
}
let simT = 0;
function animatePlayer(dt) {
  simT += dt;
  const car = player.mesh, sp = Math.abs(player.vf), vf = player.vf;
  // (preview 20) in a slide the front wheels point where the car is going (the counter-steer you see on a real drift car), and
  // the body leans with the slide itself, not with the steering sign (which flipped the lean when you counter-steered)
  const slip = slipAngle(player), dA = player.driftAmt || 0, wheel = (player.steer * 0.5) * (1 - dA) + Math.max(-0.6, Math.min(0.6, slip)) * dA;
  spinCar(car, vf, wheel / 0.5, dt);
  const lat = Math.max(-1, Math.min(1, player.steer * Math.min(1, sp / 30)));
  const roll = Math.max(-0.12, Math.min(0.12, lat * 0.09 * (1 - dA) - slip * 0.14 * Math.min(1, sp / 25)));   // the outside of the car dips (max ~7 degrees)
  const pitch = Math.max(-0.07, Math.min(0.07, player.accel * 0.0022)) + (player.nitroOn ? 0.035 : 0);   // nose dives under braking, squats under power
  car.roll += (roll - car.roll) * Math.min(1, 7 * dt); car.pitch += (pitch - car.pitch) * Math.min(1, 7 * dt);
  car.inner.rotation.x = car.roll; car.inner.rotation.z = car.pitch;
  const rumble = (player.off ? 0.07 : 0.012) * Math.min(1, sp / 25) + specOf(build).porp * Math.min(1, Math.max(0, sp - 40) / 16) * 0.05;
  car.inner.position.y = (build.ride - 0.5) * 0.12 + Math.sin(simT * 38) * rumble + Math.sin(simT * 11) * rumble * 0.6;
  // lights: brake lights glow when braking, headlights stronger at night
  const night = track.theme.night, dim = night || track.weather === 'rain' || track.weather === 'sunset';   // dim light: lights on
  for (const m of car.tails) m.emissiveIntensity = 1 + (player.braking ? 3 : 0);
  for (const m of car.heads) m.emissiveIntensity = dim ? 4 : 1.2;
  const fx = Math.cos(player.h), fz = -Math.sin(player.h), sx = Math.sin(player.h), sz = Math.cos(player.h);
  headSpot.intensity = night ? 140 : dim ? 60 : 0;
  headSpot.position.set(player.x + fx * 2.2, 0.8, player.z + fz * 2.2);
  headSpot.target.position.set(player.x + fx * 30, 0, player.z + fz * 30);
  if ((player.heat > 0.8 && Math.random() < 0.6) || (player.damage > 0.3 && Math.random() < player.damage * 0.25)) emit(smoke, player.x + fx * 1.6, 0.9, player.z + fz * 1.6, (Math.random() - 0.5), 1.8, (Math.random() - 0.5), 0.9, 0.8, 2.2);
  // nitro flames: a thin blue-white core inside an orange tongue that shrinks as it streams back (not a fat orange blob)
  if (player.nitroOn) for (let k = 0; k < 2; k++) nitroFlame(player.x, player.z, fx, fz, sx, sz, 1, dt);
  // rain: a fine spray of water thrown up behind the wheels when fast
  if (track.weather === 'rain' && sp > 22 && !player.off && state.mode !== 'countdown') for (const wx of [-1, 1]) for (let k = 0; k < 2; k++)
    emit(smoke, player.x - fx * 1.5 + sx * wx * 0.95 + (Math.random() - 0.5) * 0.5, 0.15, player.z - fz * 1.5 + sz * wx * 0.95 + (Math.random() - 0.5) * 0.5, (Math.random() - 0.5) * 2 - fx * sp * 0.12, 0.6 + Math.random() * 1.2, (Math.random() - 0.5) * 2 - fz * sp * 0.12, 0.45 + Math.random() * 0.35, 0.7, 2.2);
  // tyre smoke + skid marks when sliding, dust when on the grass
  const sliding = player.drifting || (player.slip > 4.5 && sp > 14);
  if ((sliding || (player.off && sp > 8)) && state.mode !== 'countdown') {
    // (preview 20) smoke per SECOND, more the harder the tyres slide (it was per frame: thin at 30 fps, too thick at 144 Hz); the puffs
    // start with a little of the car's speed and are left behind where the slide happened, so a drift leaves a trail
    const amt = player.off ? 1 : Math.max(0.35, Math.min(1, player.slip / 9)), want = (player.off ? 150 : 210) * amt * dt;
    player.smokeAcc = (player.smokeAcc || 0) + want; const n = Math.min(8, Math.floor(player.smokeAcc)); player.smokeAcc -= n;
    for (const wx of [-1, 1]) {
      const px = player.x - fx * 1.3 + sx * wx * 0.95, pz = player.z - fz * 1.3 + sz * wx * 0.95;
      for (let k = 0; k < n; k++) emit(player.off ? dust : smoke, px + (Math.random() - 0.5) * 0.5, 0.2 + Math.random() * 0.25, pz + (Math.random() - 0.5) * 0.5, player.vx * 0.18 + (Math.random() - 0.5) * 2.4, 0.6 + Math.random() * 1.2, player.vz * 0.18 + (Math.random() - 0.5) * 2.4, (player.off ? 1.0 : 1.3 + 0.6 * amt) + Math.random() * 0.8, 1.3 + Math.random() * 0.8, player.off ? 3.4 : 4.6 + 1.6 * amt);
      if (sliding && !player.off) {
        addSkid(px, pz, player.h, 'me' + wx);
        // rubber crumbs: thrown out sideways from the tyre (away from the car) and up a little, carried along with some of the car's speed
        player.crumbAcc = (player.crumbAcc || 0) + 45 * amt * dt; const nc = Math.min(4, Math.floor(player.crumbAcc)); player.crumbAcc -= nc;
        for (let k = 0; k < nc; k++) emit(rubber, px + (Math.random() - 0.5) * 0.3, 0.12, pz + (Math.random() - 0.5) * 0.3, player.vx * 0.35 + sx * wx * (1 + Math.random() * 3) + (Math.random() - 0.5) * 2, 1.2 + Math.random() * 2.6, player.vz * 0.35 + sz * wx * (1 + Math.random() * 3) + (Math.random() - 0.5) * 2, 0.9 + Math.random() * 0.7, 0.07 + Math.random() * 0.05, 0);
      }
    }
  }
  $fx.style.opacity = player.nitroOn ? '0.9' : '0';
  // kerb rumble: driving on the red-and-white kerb buzzes the camera a little and pulses the phone (a short tap about 7 times a second)
  const kerb = player.onKerb && !player.off && sp > 18 && state.mode === 'racing' ? Math.min(1, sp / 40) : 0;
  camera.userData.shake = player.nitroOn ? 0.09 : (player.off ? 0.04 * Math.min(1, sp / 20) : kerb * 0.03);
  if (kerb > 0 && performance.now() - (player.kerbVibT || 0) > 140) { player.kerbVibT = performance.now(); buzz(10); }
}

const cam = new THREE.Vector3(), look = new THREE.Vector3();
let camInit = false;
let finOrbit = 0, camSwing = 0, camYaw = null; const CAM_SWING_SIGN = 1;
const _camWant = new THREE.Vector3();   // (preview 60, idea 49) reused every frame instead of a new Vector3
function updateCamera(dt) {
  // (preview 20) the chase camera follows where the car is GOING, part-way between its nose and its direction of travel, so in a drift
  // you see the car sideways in front of you (before, the camera stayed glued behind the nose and the whole world spun round)
  const slip = slipAngle(player), dA = player.driftAmt || 0, yawWant = player.h + Math.max(-0.75, Math.min(0.75, slip)) * (0.35 + 0.4 * dA);
  if (camYaw == null || !camInit) camYaw = yawWant; else { const d = Math.atan2(Math.sin(yawWant - camYaw), Math.cos(yawWant - camYaw)); camYaw += d * Math.min(1, 5 * dt); }
  const bumperNow = settings.cam === 'bumper' && (state.mode === 'racing' || state.mode === 'countdown');
  const fx = Math.cos(bumperNow ? player.h : camYaw), fz = -Math.sin(bumperNow ? player.h : camYaw), sp = Math.hypot(player.vx, player.vz);
  const nos = player.nitroOn ? 2.2 : 0;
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
    const swing = settings.calm ? 0 : player.steer * 0.45 * (1 - dA) * Math.min(1, sp / 30);   // (a drift's side view now comes from following the travel direction)
    camSwing += (swing - camSwing) * Math.min(1, 3 * dt); want.x += -fz * camSwing * CAM_SWING_SIGN; want.z += fx * camSwing * CAM_SWING_SIGN;
  }   // close behind the car, like a TV chase shot
  if (!camInit || bumper) { cam.copy(want); camInit = true; }   // (the bumper view is fixed to the car: no lag)
  cam.lerp(want, Math.min(1, 6 * dt));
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
  if (!settings.calm) camera.rotateZ((-player.steer * 0.035 * (1 - dA) + slip * 0.05) * Math.min(1, sp / 30));   // a slight tilt with the slide (no flip when you counter-steer)
  camera.fov += (((settings.calm ? (bumper ? 62 : 54) : (bumper ? 60 + sp * 0.22 : 50 + sp * 0.3) + (player.nitroOn ? 14 : 0))) - camera.fov) * Math.min(1, 4 * dt);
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

let hudCache = true, lastIkey = null, lastInfo = '', lastSpd = '', hT = null, hL = null, hG = null, gapTxt = '';
// the live order of the race, as a small list (like a TV timing tower)
// (preview 35, idea 13) gap in seconds to the car just ahead / behind (distance along the track at your speed); also online
// (preview 46, idea 27) the running lap time turns green when you are ahead of your best lap's pace at this point of the lap, red when behind
// (pace = best lap x the fraction of the lap done; none before the first lap is done or before the line)
function lapPace(cur, best) {
  if (best == null || !(cur > 1) || state.mode !== 'racing' || !player.started) return '';
  const frac = ((player.prog % N) + N) % N / N; if (frac < 0.03) return '';
  return cur <= best * frac ? 'good' : 'bad';
}
function raceGaps() {
  if (state.mode !== 'racing' || !player.started) return '';
  let ahead = 1e9, behind = 1e9; const p = player.prog;
  const see = q => { const d = q - p; if (d > 0) { if (d < ahead) ahead = d; } else if (-d < behind) behind = -d; };
  if (mp.on) { for (const r of remotes.values()) if (r.racing && !r.finished && r.prog != null) see(r.prog); } else for (const a of ais) if (!a.finished) see(a.prog);
  const v = Math.max(15, Math.hypot(player.vx, player.vz)), sec = d => (d * track.spacing / v).toFixed(1);
  return (ahead < 1e8 ? `▲ ${sec(ahead)}s ` : '') + (behind < 1e8 ? `▼ ${sec(behind)}s` : '');
}
function liveBoard() {
  let rows;
  if (mp.on) rows = [{ me: true, name: 'You', color: '#' + PAINTS[mpApi.paint() % PAINTS.length].toString(16).padStart(6, '0'), p: player.prog + (player.finished ? 1e6 : 0) }, ...[...remotes.values()].filter(r => r.racing).map(r => ({ name: r.name, color: '#' + (PAINTS[r.paint] ?? PAINTS[1]).toString(16).padStart(6, '0'), p: r.prog + (r.finished ? 1e6 : 0) }))].sort((a, b) => b.p - a.p);
  else rows = standingsHud();
  return rows.slice(0, 8).map((r, i) => `<div class="${r.me ? 'me' : ''}"><b>${i + 1}</b><i style="background:${r.color}"></i>${mpEsc(String(r.name).toUpperCase())}</div>`).join('');
}
// SPEEDOMETER DIAL (a rev counter): 0 to 7.5 (x1000 rpm) around 270 degrees, minor ticks, numbers, a blue arc that turns red over 6, a glowing needle.
// Cheap on phones: the fixed parts (disc, ticks, numbers, rings) are drawn ONCE into an off-screen canvas; each update only copies that picture and draws the
// arc and the needle (no blur / shadow effects: the glow is a wider, fainter line under the real one). At most ~30 updates a second, and only when the needle moved.
let gaugeKey = '', gaugeStatic = null, gaugeT = 0, gaugeGrad = null;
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
  const d = delta == null ? '' : `<b class="${delta <= 0 ? 'good' : 'bad'}">${delta <= 0 ? '−' : '+'}${Math.abs(delta).toFixed(3)}</b>`;
  $lapban.innerHTML = `<span>LAP ${lapNo}</span> ${fmt(lt)} ${d}${rec ? '<em>★ NEW BEST LAP</em>' : clean ? '<em>✓ CLEAN LAP</em>' : ''}${last ? '<em class="final">🏁 FINAL LAP</em>' : ''}`;
  $lapban.classList.add('on'); lapBanUntil = state.raceTime + 2.8;
}
function raceFeelHud() {
  if (!$lights) return;
  // five red lights fill up during the countdown, all turn green at GO, then the panel slides away
  let key = 'off';
  if (state.mode === 'countdown' && !state.paused) key = 'r' + (state.countdown > 3 ? 0 : Math.min(5, Math.floor((3 - state.countdown) / 0.6) + 1));
  else if (state.mode === 'racing' && state.raceTime < 1.0) key = 'go';
  if (key !== lightsKey) {
    lightsKey = key; $lights.classList.toggle('on', key !== 'off'); $lights.classList.toggle('go', key === 'go');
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
const BASE_TITLE = document.title; let lastTitle = BASE_TITLE;
function setTitle(t) { if (t !== lastTitle) { lastTitle = t; document.title = t; } }   // (preview 63, idea 62) tab title: live position and lap during a race
// (preview 93, ideas 113/114, performance) per-frame HUD writes only when the value changed (DOM / style writes cost even when nothing changes)
function setT(el, t) { if (el._t !== t) { el._t = t; el.textContent = t; } }
function setW(el, v) { if (el._w !== v) { el._w = v; el.style.width = v; } }
function setSt(el, k, v) { const key = '_s' + k; if (el[key] !== v) { el[key] = v; el.style.setProperty(k, v); } }
let lastTabs = '';
function updateHud(dt) {
  if (state.mode === 'racing') { placeToast(rankHud()); nitroPing(player.nitro); topToast(); }
  setTitle(pauseMenu ? `⏸ Paused · ${BASE_TITLE}` : state.mode === 'finished' && player.finished ? `🏁 P${rank()} · Race done · ${BASE_TITLE}` : state.mode === 'racing' ? `P${rankHud()} · Lap ${Math.min(player.lap + 1, LAPS)}/${LAPS} · ${BASE_TITLE}` : BASE_TITLE);
  raceFeelHud();
  const tabsKey = track.idx + '|' + track.weather + '|' + !!track.theme.img + '|' + $tracks.children.length;
  if (tabsKey !== lastTabs) { lastTabs = tabsKey; for (const b of $tracks.children) { if (b.dataset.w) { b.classList.toggle('on', b.dataset.w === track.weather); b.style.display = track.theme.img ? '' : 'none'; } else b.classList.toggle('on', +b.dataset.i === track.idx); } }   // (weather only exists on the tracks with painted scenery)
  const kmh = Math.round(Math.abs(player.vf || 0) * 3.6 * UNIT_K());
  const gl = build.gearbox === 'cvt' ? 'CVT' : (build.gearbox === 'manual' ? 'M' : 'D') + player.gear;
  const flowK = Math.round(player.flowTop * 3.6), flowTxt = flowK > 160 ? `<small class="flow">🔥 ${flowK}</small> ` : '';
  const spd = `${kmh}<small class="u">${UNIT_NAME()}</small>${flowTxt}<small class="gear">⚙ ${gl}</small>`; if (spd !== lastSpd) { lastSpd = spd; $spdtxt.innerHTML = spd; }
  drawGauge(player.rpm <= 0.16 ? Math.max(0, player.rpm) / 0.16 * 0.8 : 0.8 + (player.rpm - 0.16) / 0.84 * 6.3, !!player.nitroOn);   // (preview 20) idle reads ~0.8k (was 1.5k); the redline end is unchanged
  const fill = Math.min(100, kmh / 3.2), rc = kmh < 120 ? '#4fc3f7' : kmh < 220 ? '#ffb74d' : '#ff5252';   // the ring around the speed number: fills up to 320 km/h, blue -> orange -> red
  setSt($speed, '--p', fill.toFixed(1)); setSt($speed, '--rc', rc);
  setT($nlbl, player.burstT > 0 ? `NITRO BURST ${player.burstT.toFixed(1)}s` : player.burstGap > 0 ? `NITRO COOLDOWN ${Math.ceil(player.burstGap)}s` : 'NITRO · double-tap ▲');
  setW($heat.firstElementChild, Math.min(100, player.heat * 100).toFixed(0) + '%');
  $heat.classList.toggle('hot', player.heat > 0.7);
  const nowT = performance.now();
  let wt = '', wbad = false;
  if (player.overheated) { wt = '🔥 OVERHEATED — nitro off, power down'; wbad = true; }
  else if (player.heat > 0.72 && player.nitroOn) { wt = '⚠ ENGINE TOO HOT'; wbad = true; }
  else if (nowT < warnUntil) { wt = warnTxt; wbad = warnBad; }
  else if (state.endsAt && mp.inRace && !player.finished) { const left = Math.max(0, Math.ceil((state.endsAt - nowT) / 1000)); wt = `⏱ ${left}s left to finish`; wbad = left <= 10; }
  setT($warn, wt); setSt($warn, 'opacity', wt ? '1' : '0'); $warn.classList.toggle('bad', wbad);
  setW($nitro.firstElementChild, (player.nitro * 100).toFixed(0) + '%');
  $nitro.classList.toggle('low', player.nitro < 0.15);
  if (player.drifting && player.driftScore > 20) { $drift.style.opacity = 1; $drift.innerHTML = `DRIFT ${Math.round(player.driftScore)}<small>x${player.driftCombo.toFixed(1)} combo</small>`; }
  else $drift.style.opacity = 0;
  { const wv = `rotate(${(-player.steer * 95).toFixed(0)}deg)`; if ($wheel._tf !== wv) { $wheel._tf = wv; $wheel.style.transform = wv; } }
  const lap = Math.min(player.lap + 1, LAPS), cur = state.mode === 'racing' && player.started ? state.raceTime - player.lapStart : 0;
  const host = mp.inRace && isHost(); if (endWrap.classList.contains('on') !== host) endWrap.classList.toggle('on', host);
  if (endArmed && nowT - endArmed > 3000) { endArmed = 0; endBtn.textContent = '⏹ End race'; }
  const ml = mp.inRace ? '🚪 Leave race' : '🏠 Main menu'; if (menuBtn.textContent !== ml) menuBtn.textContent = ml;
  if (savedBestIdx !== track.idx || savedBestStale) { savedBest = store.get('best:' + track.idx, null); savedBestIdx = track.idx; savedBestStale = false; }
  const saved = savedBest, best = player.best != null && (saved == null || player.best < saved) ? player.best : saved;
  // (preview 40, idea 36, performance) the panel text (incl. the timing tower) changes only when lap / order / drift total / best / damage change: compare a short key first, build the HTML only then (online keeps the old path)
  const ikey = hudCache && !mp.on ? lap + '|' + rankHud() + '|' + standingsHud().map(q => q.me ? '*' : q.name).join(',') + '|' + player.driftTotal + '|' + best + '|' + (player.damage > 0 ? Math.round((1 - player.damage) * 100) : 0) + '|' + track.idx : null;
  if (ikey === null || ikey !== lastIkey || !hT) {
  lastIkey = ikey;
  const info = `<div class="hlap">Lap ${lap}/${LAPS}</div><div class="hpos">${ord(rankHud())} <small>of ${mp.on ? 1 + [...remotes.values()].filter(r => r.racing).length : AI_COUNT + 1}${mp.on ? ` · 🌐 ${mp.code}` : ''}</small></div><div class="hst">${liveBoard()}</div><span><em class="nm">${track.theme.name}<br>Drift ${player.driftTotal}<br></em>Time <i id="hT"></i><br>Lap <i id="hL"></i><br><i id="hG" style="display:block"></i>Best ${fmt(best)}${player.damage > 0 ? `<br>🔧 Engine ${Math.round((1 - player.damage) * 100)}%` : ''}</span>`;
  if (info !== lastInfo) { lastInfo = info; $info.innerHTML = info; hT = $info.querySelector('#hT'); hL = $info.querySelector('#hL'); hG = $info.querySelector('#hG'); }
  }
  if (hT) { const a = fmt(state.raceTime), b = fmt(cur); if (hT.textContent !== a) hT.textContent = a; if (hL.textContent !== b) hL.textContent = b; const lc = lapPace(cur, best); if (hL.className !== lc) hL.className = lc; }   // the two running clocks change every frame: only their own text is rewritten, not the whole panel
  if (hG) { const g = gapTxt = raceGaps(); if (hG.textContent !== g) hG.textContent = g; }
  updateAudio(player.rpm, player.throttle, player.slip, player.nitroOn, engineOn(), dt, player.spool, Math.min(1, Math.abs(player.vf) / NITRO_MAX), player.gear, build.gearbox);
}

// ---------- online multiplayer: remote cars + room callbacks (lobby UI + socket live in mp.js) ----------
// Each remote car is drawn from its newest report, PREDICTED forward along its velocity for the time since it was sent
// (at most EXTRAP_S), and the drawn car follows that prediction smoothly (no freezes when a report is late, no jump when
// late reports arrive in a burst). Reports carry the sender's own clock (ts); the receiver learns the offset between the
// clocks from the fastest arrivals, so a report's age is known even when the network delay varies.
const NET_HZ = 10, EXTRAP_S = 0.4, SNAP_U = 15, TELEPORT_U = 150;
const models = [];   // loaded car models, same order as CARS
const modelOf = i => models[i] || models[0];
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
  const carIdx = Math.min(CARS.length - 1, (r.look | 0) >> 6 & 3);
  if (o && o.car !== carIdx && models[carIdx]) { o.mesh.remove(o.label); scene.remove(o.mesh); disposeCar(o.mesh); const mesh = makeCar(modelOf(carIdx), PAINTS[o.paint] ?? PAINTS[1]); mesh.add(o.label); o.mesh = mesh; o.car = carIdx; o.look = -1; }
  if (!o && models.length) {
    const mesh = makeCar(modelOf(carIdx), PAINTS[r.paint] ?? PAINTS[1]), label = nameTag(r.name);
    mesh.add(label); o = { car: carIdx, look: -1, mesh, label, snaps: [], paint: r.paint | 0, name: r.name, prog: 0, lap: 0, racing: false, finished: false, away: false, r: null, off: null, touch: 0, av: 0, lvf: 0 };
    remotes.set(r.id, o);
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
  bodyLod(car, false);   // the light body is shared by every car: never free it with one car
  if (car.lodMat) { car.lodMat.dispose(); car.lodMat = null; }
  car.traverse(o => {
    for (const m of [].concat(o.material || [])) { if (m.map && m.map.isCanvasTexture) m.map.dispose(); m.dispose(); }
    if (o.userData.origGeo) o.geometry.dispose();   // the dent copy; the original geometry is shared with the model
  });
}
function dropRemote(id) {
  const o = remotes.get(id); if (!o) return;
  scene.remove(o.mesh); disposeCar(o.mesh); remotes.delete(id);
}
function sendState(force) {
  if (!force && state.mode !== 'racing' && state.mode !== 'finished') return;
  const p = player, f = (p.braking ? 1 : 0) | (p.drifting || (p.slip > 4.5 && Math.abs(p.vf) > 14) ? 2 : 0) | (p.off ? 4 : 0) | (p.finished ? 8 : 0);
  mpSend({ t: 'state', x: p.x, z: p.z, h: p.h, vf: p.vf, st: p.steer, pg: p.prog, lap: p.lap, n: p.nitroOn ? 1 : 0,
    f, vl: p.vx * Math.sin(p.h) + p.vz * Math.cos(p.h), ts: Math.round(performance.now()) });
}
// reports go out from a timer, not from the frame loop: steady 10/s whatever the frame rate, and still going in a
// background tab (where animation frames stop: the timer then also keeps the car simulated)
function netStart() { clearInterval(netT); netT = setInterval(netTick, 1000 / NET_HZ); }
function netStop() { clearInterval(netT); netT = null; }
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
  const b = o.snaps, s = b[b.length - 1], p = b.length > 1 ? b[b.length - 2] : null;
  const age = Math.max(0, (now - s.T) / 1000), moving = age <= EXTRAP_S && !o.away, e = Math.min(age, EXTRAP_S);
  const vx = Math.cos(s.h) * s.vf + Math.sin(s.h) * s.vl, vz = -Math.sin(s.h) * s.vf + Math.cos(s.h) * s.vl;
  const w = p && s.T - p.T > 20 ? Math.max(-3, Math.min(3, angDiff(s.h, p.h) / ((s.T - p.T) / 1000))) : 0;
  return { x: s.x + vx * e, z: s.z + vz * e, h: s.h + w * e, vx: moving ? vx : 0, vz: moving ? vz : 0, vf: moving ? s.vf : 0, moving, s };
}
function stepRemotes(dt) {
  const now = performance.now(), night = track.theme.night, dim = night || track.weather === 'rain' || track.weather === 'sunset';
  for (const o of remotes.values()) {
    if (!o.snaps.length) { o.mesh.visible = false; continue; }
    const g = remoteTarget(o, now), s = g.s, car = o.mesh;
    let r = o.r;
    if (!r) r = o.r = { x: g.x, z: g.z, h: g.h };
    else {   // move with the predicted velocity, and ease out the difference to the prediction (snap only when far off)
      r.x += g.vx * dt; r.z += g.vz * dt;
      const ex = g.x - r.x, ez = g.z - r.z;
      const er = Math.hypot(ex, ez);
      if (er > TELEPORT_U) { r.x = g.x; r.z = g.z; r.h = g.h; }   // a real teleport / respawn far away: jump
      else if (er > SNAP_U) { const c = Math.min(er, 90 * dt) / er; r.x += ex * c; r.z += ez * c; r.h = lerpAng(r.h, g.h, Math.min(1, 10 * dt)); }   // far behind after a dead patch: catch up fast but visibly (no 30 m jump)
      else { const k = Math.min(1, 5 * dt); r.x += ex * k; r.z += ez * k; r.h = lerpAng(r.h, g.h, Math.min(1, 10 * dt)); }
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
    for (const m of car.heads) m.emissiveIntensity = dim ? 4 : 1.2;
    const fx = Math.cos(r.h), fz = -Math.sin(r.h), sx = Math.sin(r.h), sz = Math.cos(r.h);
    if (car.visible && g.moving && s.n && Math.random() < 0.7) nitroFlame(r.x, r.z, fx, fz, Math.sin(r.h), Math.cos(r.h), 1, dt);
    if (car.visible && (drift || (off && sp > 8))) for (const wx of [-1, 1]) {
      const px = r.x - fx * 1.3 + sx * wx * 0.95, pz = r.z - fz * 1.3 + sz * wx * 0.95;
      for (let k = 0; k < 2; k++) if (Math.random() < 0.8) emit(off ? dust : smoke, px + (Math.random() - 0.5) * 0.6, 0.2 + Math.random() * 0.3, pz + (Math.random() - 0.5) * 0.6, (Math.random() - 0.5) * 3 - fx * 2.5, 0.8 + Math.random() * 1.6, (Math.random() - 0.5) * 3 - fz * 2.5, 1.0 + Math.random() * 0.6, 1.5 + Math.random() * 0.8, off ? 3.4 : 5.2);
      if (drift && !off) addSkid(px, pz, r.h, o.id + ':' + wx);
    }
    // contact: you are pushed out of another car (each player resolves their own car, like with the AI cars). The other
    // car's velocity is the one it REPORTED, so the knock does not depend on network jitter, and both screens agree.
    o.touch = Math.max(0, o.touch - dt);
    const done = o.finished || (s.f & 8);
    if (o.racing && !done && !o.away && !player.finished && (state.mode === 'racing' || state.mode === 'finished')) {
      const hit = carContact(g.x, g.z, g.vx, g.vz, 1, 1);   // against where the car really is (predicted), not the eased drawing
      if (hit && newImpact(o, hit.power)) { damageCar(car, r.x + hit.nx * CAR_R, r.z + hit.nz * CAR_R, hit.power, g.vx, g.vz); damageCar(player.mesh, player.x - hit.nx * CAR_R, player.z - hit.nz * CAR_R, hit.power, player.vx, player.vz); }
    }
  }
}
// online: your car shows the colour the room gave you (two players never share a colour)
function paintMine() {
  const me = mp.on && mp.lobby && mp.lobby.players.find(p => p.id === mp.id);
  if (me && player.mesh && PAINTS[me.paint] != null) setLook(player.mesh, PAINTS[me.paint], build.livery, ACCENTS[build.accent]);
}
const mpApi = {
  paint: () => build.paint, look: () => lookOf(build), paintHex: i => PAINTS[i].toString(16).padStart(6, '0'),
  joined() {   // in the room: park on the grid and wait
    for (const id of [...remotes.keys()]) dropRemote(id);
    resetRace(mp.lobby && trackOk(mp.lobby.track) ? mp.lobby.track : TRACKS_ON[0]); state.mode = 'lobby'; msg('');
  },
  lobby(L) {
    paintMine();
    if (mp.inRace) return;
    for (const p of L.players) if (p.id !== mp.id) { const o = getRemote(p); if (o) o.racing = false; }
    for (const id of [...remotes.keys()]) if (!L.players.some(p => p.id === id)) dropRemote(id);
    if (state.mode === 'lobby' && trackOk(L.track) && track.idx !== L.track) { resetRace(L.track); state.mode = 'lobby'; }
  },
  start(m) {
    if (state.paused) toggleGarage(false);
    for (const id of [...remotes.keys()]) if (!m.racers.some(r => r.id === id)) dropRemote(id);
    for (const r of m.racers) if (r.id !== mp.id) { const o = getRemote(r); if (o) Object.assign(o, { snaps: [], r: null, off: null, racing: true, finished: false, away: false, prog: 0, lap: 0, touch: 0 }); }
    for (const o of remotes.values()) repairCar(o.mesh);
    const t0 = performance.now();   // the room's clock started now: rebuilding a track must not make this player start late
    resetRace(trackOk(m.track) ? m.track : TRACKS_ON[0]); state.goAt = t0 + m.in; state.countdown = m.in / 1000; myPos = 99;
    const now = performance.now();
    for (const r of m.racers) if (r.id !== mp.id) { const g = gridSlot(r.slot), o = remotes.get(r.id); if (o) { o.snaps = [{ T: now - 500, x: g.x, z: g.z, h: g.h, vf: 0, vl: 0, st: 0, n: 0, f: 0, grid: true }]; o.prog = g.prog; } }
    netStart();
  },
  states(list) {
    const t = performance.now();
    for (const [id, x, z, h, vf, st, pg, lap, n, f = 0, vl = 0, ts = null] of list) {
      if (id === mp.id) continue; const o = remotes.get(id); if (!o) continue;
      let T = t;   // when the report was sent, on our clock: arrival minus (network delay - the fastest delay seen)
      if (Number.isFinite(ts)) {
        const d = t - ts;
        o.off = o.off == null || d < o.off || d > o.off + 3000 ? d : Math.min(d, o.off + 0.05 * (t - (o.lastArr || t)));   // slowly forget an old fastest
        T = ts + o.off;
      }
      o.lastArr = t; o.away = false;
      const last = o.snaps[o.snaps.length - 1];
      if (last && last.grid) { o.snaps = []; o.r = null; }   // its first real report: draw it there at once
      else if (last && T < last.T) continue;                // older than what we have
      o.snaps.push({ T, x, z, h, vf, st, n, f: f | 0, vl: vl || 0 }); if (o.snaps.length > 8) o.snaps.shift();
      o.prog = pg; o.lap = lap;
    }
  },
  finished(m) {
    if (m.id === mp.id) { myPos = m.pos; msg(`🏁 ${mpOrd(m.pos)} place!`, `Time ${mpTime(m.time)} · Best lap ${fmt(player.best)}<br>Waiting for the others…`); return; }
    const o = remotes.get(m.id); if (o) { o.finished = true; o.pos = m.pos; }
    flashWarn(`🏁 ${racerName(m.id)} finished ${mpOrd(m.pos)}`, 2200, false);
  },
  deadline(ms) { state.endsAt = performance.now() + ms; },
  results(list) {
    netStop(); state.endsAt = 0;
    const rows = list.map((r, i) => `<tr class="${r.id === mp.id ? 'me' : ''}"><td>${r.dnf ? '—' : mpOrd(i + 1)}</td><td>${mpEsc(r.name)}</td><td>${mpTime(r.time)}${r.left ? ' (left)' : ''}</td></tr>`).join('');
    msg(list[0] && list[0].id === mp.id && !list[0].dnf ? '🏆 You won!' : '🏁 Results', `<table class="rtable">${rows}</table>${isHost() ? '<br>Pick the next track and start from the 🌐 Online panel' : '<br>Waiting for the host to start the next race'}`);
    $msg.classList.toggle('win', !!(list[0] && list[0].id === mp.id && !list[0].dnf));
    { const k = list.findIndex(r => r.id === mp.id); if (k >= 0 && k < 3 && !list[k].dnf) winStart(k + 1); }
    if (state.mode !== 'finished') state.mode = 'lobby';
    for (const o of remotes.values()) o.racing = false;
    setTimeout(() => { if (mp.on && !mp.inRace) { showPanel(true); msg(''); state.mode = 'lobby'; } }, 4000);
  },
  gone(id) { dropRemote(id); },
  away(id) { const o = remotes.get(id); if (o) o.away = true; },   // dropped mid-race: drawn stopped until it reconnects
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

// ---------- main loop: fixed physics steps of at most 50 ms (several per slow frame), adaptive resolution ----------
let lastSimAt = performance.now(), lastFrameAt = performance.now(), fpsAcc = 0, fpsN = 0;
const gov = { good: 0, raised: false, locked: false };
// (preview 19) diagnostics: F3 (or the ` key) shows/hides it while playing; ?diag or ?fps opens it at start. It is read at run time
// and can be copied (📋) to send to the developer. Updated twice a second (cheap: a few numbers and one text node).
const DIAG = { on: /[?&](diag|fps)\b/.test(location.search), el: null, ft: new Float32Array(240), fi: 0, fn: 0, cpu: [0, 0, 0, 0], cpuN: 0, hitch: [], next: 0, txt: '' };
const liteWhy = mobile ? 'light (touch screen)' : liteQ != null ? (lite ? 'light (?lite=1)' : 'full (?lite=0)') : lite ? 'light (built-in GPU)' : 'full';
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
addEventListener('keydown', e => { if (e.code === 'F3' || e.code === 'Backquote') { e.preventDefault(); diagToggle(); } });
// one frame: its length (ms) and where the CPU spent it: physics, world (camera/scenery/HUD), render (draw calls sent to the GPU)
function diagFrame(now, rawMs, tSim, tWorld, tRender) {
  const D = DIAG; D.ft[D.fi] = rawMs; D.fi = (D.fi + 1) % D.ft.length; D.fn = Math.min(D.fn + 1, D.ft.length);
  if (rawMs > 50) D.hitch.push(now);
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
    `render scale ${(pr / basePR * 100).toFixed(0)}% (pixel ratio ${pr.toFixed(2)} of ${basePR}, screen DPR ${devicePixelRatio})   canvas ${cv.width}×${cv.height}   governor ${gov.locked ? 'locked' : 'free'}`,
    `scene ${liteWhy}   ${(I.render.triangles / 1000).toFixed(0)}k triangles   ${I.render.calls} draw calls   ${I.memory.geometries} geometries   ${I.memory.textures} textures   shadow ${sun.shadow.mapSize.x}`,
    `GPU: ${GPU || 'unknown'}`,
    `${navigator.hardwareConcurrency || '?'} CPU threads${mem ? `   JS heap ${(mem.usedJSHeapSize / 1048576).toFixed(0)} MB` : ''}   track ${track.idx + 1}   weather ${settings.weather}   build v124   ${navigator.userAgent.replace(/^Mozilla\/5\.0 /, '').slice(0, 90)}`,
  ].join('\n');
  D.cpu = [0, 0, 0, 0]; D.cpuN = 0;
  diagEl().firstChild.textContent = D.txt;
}
if (DIAG.on) diagToggle(true);
// garage open: the camera circles your real car slowly; the car sits right of the panel (we look at a point left of it)
let garageAng = 0.6, garageHold = 0; const _gf = new THREE.Vector3(), _gr = new THREE.Vector3(), _gt = new THREE.Vector3();
function garageView(dt) {
  if (player.mesh) player.mesh.visible = true;   // (the bumper camera hides it while racing)
  if (garageHold > 0) garageHold -= dt; else garageAng += dt * 0.35;   // slow turn, paused while you pick a view or drag
  const cx = player.x, cz = player.z, vf = 38, aspect = innerWidth / innerHeight, side = innerWidth > 700;   // wide screen: panel left, car right
  const panelR = side ? Math.min(640, 0.58 * innerWidth) + 0.02 * innerWidth : 0, free = innerWidth - panelR;
  const tanH = Math.tan(vf * Math.PI / 360) * aspect;                                   // half the view width / distance
  const R = side ? Math.max(8, Math.min(24, 5.6 * innerWidth / (free * 0.92) / (2 * tanH))) : 9;   // far enough that the whole car fits in the free part
  const shift = side ? ((panelR + innerWidth) / 2 - innerWidth / 2) / (innerWidth / 2) * R * tanH : 0;   // metres to look to the left, so the car sits in the free part
  camera.position.set(cx + Math.cos(garageAng) * R, 0.55 + R * 0.2, cz + Math.sin(garageAng) * R);
  _gf.set(cx - camera.position.x, 0, cz - camera.position.z).normalize(); _gr.set(-_gf.z, 0, _gf.x);   // screen right
  _gt.set(cx, 0.55, cz).addScaledVector(_gr, -shift);
  camera.fov = vf; camera.updateProjectionMatrix(); camera.lookAt(_gt);
}
// one physics step: countdown, race clock, your car, the AI cars
function simulate(dt, now) {
  state.clock += dt;
  if (state.mode === 'countdown') {
    const prev = Math.ceil(state.countdown);
    state.countdown = Math.max(0, mp.inRace ? (state.goAt - now) / 1000 : state.goClock - state.clock);   // online: real time, like the room
    const c = Math.ceil(state.countdown);
    if (c !== prev) { if (c > 0) beep(c === 1 ? 523 : 440); else stinger([659, 784, 1047]); buzz(c > 0 ? 15 : [40, 30, 40]); }   // (preview 77, idea 92) a tick on each countdown number, a double on GO
    if (state.countdown <= 0) {
      state.mode = 'racing'; state.raceClock = state.raceTime = Math.max(0, mp.inRace ? (now - state.goAt) / 1000 : state.clock - state.goClock);
      if (!store.get('seen', false)) store.set('seen', true); msg('GO!'); setTimeout(() => state.mode === 'racing' && msg(''), 900);
    } else msg(String(c), (mobile ? '<span class="hlp">Hold ▲ to go · DRIFT to slide · NOS = nitro · tap 🎮 Tilt to steer with your phone<br>' + track.theme.name + targetLine() + '</span>' : 'Arrows / WASD drive · Space = drift · Shift = nitro · M = mute<br>' + track.theme.name + targetLine()));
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
const menuIdle = now => state.mode === 'menu' && now - lastInputAt > 60000;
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
function frame(now) {
  requestAnimationFrame(frame); frameId++;
  if (menuIdle(now)) { idleSkipped++; if (navigator.getGamepads && [...navigator.getGamepads()].some(g => g && (g.buttons.some(b => b.pressed) || g.axes.some(a => Math.abs(a) > 0.5)))) lastInputAt = now; return; }   // a gamepad wakes it too
  pad = padPoll();
  const raw = Math.max(0, (now - lastSimAt) / 1000); lastSimAt = now; lastFrameAt = now;
  setMusic(state.mode === 'menu' || state.mode === 'lobby');   // menu tune on the start menu / online lobby, never during a race
  setRain(track.weather === 'rain' && !state.paused && !pauseMenu && (state.mode === 'countdown' || state.mode === 'racing' || state.mode === 'finished'));   // (preview 39) rain on the roof
  setRaceMusic(settings.music !== false && !state.paused && (state.mode === 'countdown' || state.mode === 'racing' || state.mode === 'finished'));   // soft music while racing
  if (pauseMenu && !state.paused) { updateAudio(0.14, 0, 0, false, false, raw, 0); setRaceMusic(false); renderFrame(); return; }   // (preview 37) pause menu: the world stands still
  if (state.mode === 'loading' || state.paused) { if (state.paused) { updateAudio(0.14, 0, 0, false, false, raw, 0); garageView(raw); } renderFrame(); return; }
  fpsAcc += raw; if (++fpsN >= 90) {
    const avg = fpsAcc / fpsN; fpsAcc = 0; fpsN = 0;
    slowHint(avg);
    if (GFX_LEVEL() === 'ultra' && mobile) { /* phones run Ultra well: no governor */ }   // computers: the governor lowers the resolution when the GPU is too slow
    else if (avg > 0.026 && post && post.ao && !shed.ao) { shed.ao = true; }          // too slow: first drop ambient occlusion (the heaviest effect),
    else if (avg > 0.026 && post && (post.rays || post.blur) && !shed.fx) { shed.fx = true; }   // then god rays + motion blur,
    else if (avg > 0.026 && pr > PR_FLOOR()) { pr = Math.max(PR_FLOOR(), pr - 0.2); resize(); if (gov.raised) gov.locked = true; gov.good = 0; gov.raised = false; }
    // (preview 19) going back up needs 4 good windows in a row (~6 s), and after a raise that had to be undone it stays down for good:
    // before, a 60 Hz screen could flip between two sizes every 1.5 s, and every resize is a visible hitch
    else if (avg < 0.0185 && pr < basePR && !gov.locked) { if (++gov.good >= 4) { pr = Math.min(basePR, pr + 0.1); resize(); gov.good = 0; gov.raised = true; } }
    else gov.good = 0;
  }
  // a slow frame runs several steps, so the game keeps real time down to 4 fps (a longer stall, e.g. a background tab, is skipped)
  const tA = performance.now();
  const total = Math.min(0.25, raw), steps = Math.max(1, Math.ceil(total / 0.05 - 1e-6)), h = total / steps;
  for (let k = 0; k < steps; k++) simulate(h, now);
  if (mp.on || mp.inRace) stepRemotes(total);
  const tB = performance.now();
  player.mesh.position.set(player.x, hopY(), player.z);
  player.mesh.rotation.y = player.h;
  animatePlayer(total);
  updPool(smoke, total); updPool(dust, total); updPool(flame, total); updPool(flameCore, total); updPool(spark, total); updPool(rubber, total); winStep(total); stepDebris(total);
  updateCamera(total); updateWorld(total, camera, simT); updateHud(total); drawMini(); blastTick(); rushTick(); shadowTick(); oilTick(total); slowTick(total); hopTick(total); freezeTick(total); shieldTick(total); dbombTick(total); magTick(total); decoyTick(total); powerTick();
  const tC = performance.now();
  renderFrame();
  diagFrame(now, raw * 1000, tB - tA, tC - tB, performance.now() - tC);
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
    v += 30 * gf * S.accel * (1 + 0.45 * S.boost * spool) * Math.max(0, 1 - v / maxV) * dt - v * (0.12 * (S.Cd / 1.178) + S.roll) * dt;
    t += dt; if (t100 == null && v * 3.6 >= 100) t100 = t;
  }
  return { t100, top: Math.min(v, GT[6]) * 3.6 };
}
function buildGarageUI() {
  $gopts.innerHTML = '';
  const row0 = document.createElement('div'); row0.className = 'grow'; row0.innerHTML = '<h3>Gearbox</h3>';
  const wrap0 = document.createElement('div'); wrap0.className = 'gbtns';
  for (const [val, label] of GEARBOXES) { const bt = document.createElement('button'); bt.type = 'button'; bt.textContent = label; bt.className = 'opt' + (build.gearbox === val ? ' on' : ''); bt.onclick = () => { build.gearbox = val; player.gear = 1; saveBuild(); buildGarageUI(); }; wrap0.appendChild(bt); }
  row0.appendChild(wrap0); const p0 = document.createElement('p'); p0.textContent = GEARBOXES.find(o => o[0] === build.gearbox)[2]; row0.appendChild(p0); $gopts.appendChild(row0);
  for (const s of SLIDERS) {
    const row = document.createElement('div'); row.className = 'grow';
    row.innerHTML = `<h3>${s.title} <em>${Math.round(build[s.key] * 100)}%</em></h3><div class="sl"><span>${s.lo}</span><input type="range" min="0" max="100" value="${Math.round(build[s.key] * 100)}"><span>${s.hi}</span></div>${s.key === 'gearing' ? '<div id="gearwarn" class="gwarn"></div>' : ''}<p>${s.tip}</p>`;
    const inp = row.querySelector('input'), em = row.querySelector('em');
    inp.addEventListener('input', () => { build[s.key] = inp.value / 100; em.textContent = inp.value + '%'; saveBuild(); renderStats(); });
    $gopts.appendChild(row);
  }
  const crow = document.createElement('div'); crow.className = 'grow'; crow.id = 'gcars'; crow.innerHTML = '<h3>Car</h3>';
  const cw = document.createElement('div'); cw.className = 'gbtns';
  CARS.forEach((c, i) => { if (!models[i]) return; const bt = document.createElement('button'); bt.type = 'button'; bt.textContent = c.name; bt.title = c.blurb; bt.className = 'opt' + (build.car === i ? ' on' : ''); bt.onclick = () => { build.car = i; saveBuild(); buildGarageUI(); }; cw.appendChild(bt); });
  crow.appendChild(cw); $gopts.insertBefore(crow, $gopts.firstChild);
  const prow = document.createElement('div'); prow.className = 'grow'; prow.innerHTML = '<h3>Paint</h3>';
  const sw = document.createElement('div'); sw.className = 'gbtns';
  PAINTS.forEach((hex, i) => { const bt = document.createElement('button'); bt.type = 'button'; bt.className = 'sw' + (build.paint === i ? ' on' : ''); bt.style.background = '#' + hex.toString(16).padStart(6, '0'); bt.onclick = () => { build.paint = i; saveBuild(); buildGarageUI(); }; sw.appendChild(bt); });
  const reset = document.createElement('button'); reset.type = 'button'; reset.className = 'opt'; reset.textContent = '↺ Reset all'; reset.onclick = () => { Object.assign(build, DEFAULT_BUILD); saveBuild(); buildGarageUI(); };
  sw.appendChild(reset); prow.appendChild(sw); $gopts.appendChild(prow);
  // livery + accent colour
  const lrow = document.createElement('div'); lrow.className = 'grow'; lrow.innerHTML = '<h3>Livery</h3>';
  const lw = document.createElement('div'); lw.className = 'gbtns';
  LIVERIES.forEach(([, label], i) => { const bt = document.createElement('button'); bt.type = 'button'; bt.textContent = label; bt.className = 'opt' + (build.livery === i ? ' on' : ''); bt.onclick = () => { build.livery = i; saveBuild(); buildGarageUI(); }; lw.appendChild(bt); });
  lrow.appendChild(lw);
  const aw = document.createElement('div'); aw.className = 'gbtns'; aw.style.marginTop = '6px';
  ACCENTS.forEach((hex, i) => { const bt = document.createElement('button'); bt.type = 'button'; bt.title = 'Accent colour'; bt.className = 'sw acc' + (build.accent === i ? ' on' : ''); bt.style.background = '#' + hex.toString(16).padStart(6, '0'); bt.onclick = () => { build.accent = i; saveBuild(); buildGarageUI(); }; aw.appendChild(bt); });
  if ((LIVERIES[build.livery] || LIVERIES[0])[0] !== 'solid') lrow.appendChild(aw);
  $gopts.insertBefore(lrow, prow);   // above Paint, so "Reset all" stays the last button
  for (const h of $gopts.querySelectorAll('.grow > h3')) h.onclick = () => h.parentElement.classList.toggle('open');   // tap a title: show / hide its explanation
  renderStats();
}
function renderStats() {
  const S = specOf(build), e = estimate(build), gripAt = v => S.grip * (1 + S.Cl * 0.55 * Math.min(2.2, (v / 3.6 / 56) ** 2)) / 7.33;
  const rows = [
    ['Top speed', `${Math.round(e.top)} km/h`], ['0–100 km/h', e.t100 == null ? 'never (too long a gearing)' : e.t100.toFixed(1) + ' s'],
    ['Downforce', `${Math.round(S.Cl * 100)}`], ['Drag', `${Math.round(S.Cd * 100)}`],
    ['Grip at 100 km/h', `${Math.round(gripAt(100) * 100)}%`], ['Grip at 200 km/h', `${Math.round(gripAt(200) * 100)}%`],
  ];
  // (preview 14) a short gearing caps the speed at 6th gear's redline, even with nitro: say so (this is the "stuck at ~150 km/h" case)
  const cap = GEAR_TOP[6] * S.gearScale * 3.6, could = NITRO_MAX * S.top * 3.6;
  const warn = cap < could - 8 ? `<div class="srow gwarn">⚠ Final drive is short: the car tops out at ${Math.round(cap)} km/h at the rev limit, even with nitro. Move "Final drive" toward <i>long</i> for more top speed.</div>` : '';
  $gstats.innerHTML = rows.map(([n, v]) => `<div class="srow"><span>${n}</span><b>${v}</b></div>`).join('') + warn;
  const gw = document.getElementById('gearwarn'); if (gw) gw.textContent = warn ? `⚠ Top speed capped at ${Math.round(cap)} km/h, even with nitro` : '';   // (next to the slider too: the stats are further down)
}

function applyBuildVisuals() {
  if (!player.mesh) return;
  if (player.mesh.carIdx !== build.car && models[build.car]) {   // another car picked in the garage
    const old = player.mesh, mesh = makeCar(modelOf(build.car), PAINTS[build.paint]);
    mesh.position.copy(old.position); mesh.rotation.copy(old.rotation); scene.remove(old); disposeCar(old); player.mesh = mesh;
  }
  setLook(player.mesh, PAINTS[build.paint], build.livery, ACCENTS[build.accent]);
  player.mesh.inner.traverse(o => { if (o.name === 'wing' || o.name === 'wing_s1' || o.name === 'wing_s2') o.visible = build.wing > 0.1 && !o.userData.lost; });
}
// (preview 37, idea 3) PAUSE MENU (single player, countdown or racing): P / Esc or the ⏸ Pause button; Resume (P / Esc / Enter), Restart (R). Not online: the room cannot wait.
let pauseMenu = false;
const $pause = document.createElement('div'); $pause.id = 'pausebox';
$pause.style.cssText = 'position:fixed;inset:0;z-index:60;display:none;align-items:center;justify-content:center;background:rgba(8,14,28,.55);font-family:system-ui,sans-serif;color:#fff';
$pause.innerHTML = '<div style="background:rgba(14,22,42,.94);border:1px solid rgba(255,255,255,.18);border-radius:16px;padding:10px 22px;text-align:center;min-width:220px"><div style="font-size:22px;font-weight:800;margin-bottom:2px">⏸ Paused</div><div id="pinfo" style="font-size:13px;opacity:.85;margin-bottom:6px"></div><button id="presume" type="button" style="display:block;width:100%;margin:4px 0;padding:8px 16px;border-radius:12px;border:0;background:#e8383d;color:#fff;font:700 16px system-ui">▶ Resume</button><button id="prestart" type="button" style="display:block;width:100%;margin:4px 0;padding:7px 16px;border-radius:12px;border:1px solid rgba(255,255,255,.3);background:transparent;color:#fff;font:600 15px system-ui">↻ Restart race</button><div style="display:flex;gap:6px;margin:4px 0"><button id="pmusic" type="button" style="flex:1;padding:6px 8px;border-radius:12px;border:1px solid rgba(255,255,255,.3);background:transparent;color:#fff;font:600 13px system-ui"></button><button id="pmenu" type="button" style="flex:1;padding:6px 8px;border-radius:12px;border:1px solid rgba(255,255,255,.3);background:transparent;color:#fff;font:600 13px system-ui">🏠 Menu</button></div><div style="font-size:11px;opacity:.7;margin-top:4px">P / Esc resume · R restart · hold R in a race · M mute · H help</div></div>';
document.body.appendChild($pause);
let pauseNote = '';   // (preview 103, idea 149) why the game paused itself
function pauseInfo() {
  if (state.mode !== 'racing') return 'Get ready…';
  const sb = store.get('best:' + track.idx, null);   // (preview 75, idea 86) your saved best lap
  return `${track.theme.name} · ${track.weather === 'rain' ? '🌧 ' : track.weather === 'sunset' ? '🌇 ' : ''}${diffNow().name}${sb != null ? ' · best ' + fmt(sb) : ''}<br>Lap ${Math.min(player.lap + 1, LAPS)}/${LAPS} · P${rankHud()} · ${fmt(state.raceTime)}${player.damage > 0 ? ' · 🔧 ' + Math.round((1 - player.damage) * 100) + '%' : ''}${pauseNote ? '<br><i>' + pauseNote + '</i>' : ''}${(player.laps || []).length ? '<br>Laps ' + player.laps.map(l => fmt(l.t)).join(' · ') : ''}`;   // (preview 96, idea 129) laps so far   // (preview 64, idea 65) + track and difficulty
}
// (preview 100, idea 144) countdown goal: your saved best lap on this track
function targetLine() { const b = store.get('best:' + track.idx, null); return b != null ? ' · beat ' + fmt(b) : ''; }
function togglePause(on) {
  if (on) { if (mp.on || state.paused || (state.mode !== 'countdown' && state.mode !== 'racing')) return false; }
  else if (!pauseMenu) return false;
  pauseMenu = on; $pause.style.display = on ? 'flex' : 'none';
  if (!on) pauseNote = '';
  if (on) setTitle(`⏸ Paused · ${BASE_TITLE}`);   // (preview 94, idea 130) the HUD loop does not run while paused: set it here; resuming lets updateHud restore the race title
  if (on) { $pause.querySelector('#pinfo').innerHTML = pauseInfo(); $pause.querySelector('#pmusic').textContent = settings.music === false ? '🎵 Music: off' : '🎵 Music: on'; }   // (preview 56, idea 42)
  if (on) { for (const k of Object.keys(keys)) keys[k] = false; $pause.querySelector('#presume').focus({ preventScroll: true }); }   // (preview 89, idea 119) keyboard: Resume has focus
  return true;
}
$pause.querySelector('#pmusic').onclick = e => { settings.music = settings.music === false; saveSettings(); e.target.textContent = settings.music === false ? '🎵 Music: off' : '🎵 Music: on'; };   // (preview 64, idea 66)
$pause.querySelector('#pmenu').onclick = () => { togglePause(false); openMenu(); };   // (preview 75, idea 95)
$pause.querySelector('#presume').onclick = () => togglePause(false);
const $pwbtn = document.createElement('button'); $pwbtn.id = 'ppowers'; $pwbtn.type = 'button'; $pwbtn.textContent = '⚡ Powers';
{ const ref = $pause.querySelector('#pmenu'); $pwbtn.className = ref.className; $pwbtn.style.cssText = ref.style.cssText; ref.before($pwbtn); }
$pwbtn.onclick = () => { powerPanelFill(); $pp.style.display = 'flex'; };
// (preview 114, idea 168) the Restart button needs a second tap within 3 s (the R key still restarts at once)
let restartArmed = 0;
const $prs = $pause.querySelector('#prestart'), prsLabel = $prs.textContent;
function restartTap(now = performance.now()) { if (restartArmed && now - restartArmed < 3000) { restartArmed = 0; $prs.textContent = prsLabel; togglePause(false); resetRace(track.idx); return true; } restartArmed = now; $prs.textContent = '↻ Tap again to restart'; setTimeout(() => { if (restartArmed === now) { restartArmed = 0; $prs.textContent = prsLabel; } }, 3000); return false; }
$prs.onclick = () => restartTap();
$pause.addEventListener('pointerdown', e => e.stopPropagation());
function toggleGarage(open) {
  if (state.mode === 'loading') return;
  if (open) { buildGarageUI(); $garage.style.display = 'flex'; state.paused = true; document.body.classList.add('garage'); }
  else if (state.paused) {
    $garage.style.display = 'none'; state.paused = false; document.body.classList.remove('garage'); applyBuildVisuals();
    const from = garageFrom; garageFrom = null;
    if (mp.on && !mp.inRace) { mpSend({ t: 'paint', paint: build.paint, look: lookOf(build) }); paintMine(); showPanel(true); }
    else if (from === 'panel' && !mp.on) showPanel(true);   // opened from the online panel before joining a room: back to it
    else if (!mp.on) resetRace(track.idx);
  }
}
// the garage pauses the game: never during an online race (your car would freeze for everyone, and you could re-tune mid-race)
function openGarage() {
  if (mp.inRace) { flashWarn('🔧 The garage is closed during an online race', 1800, true); return; }
  toggleGarage(!state.paused);
}
const garageBtn = document.createElement('button'); garageBtn.textContent = '🔧 Garage'; garageBtn.dataset.garage = 1;
garageBtn.addEventListener('pointerdown', e => e.stopPropagation()); garageBtn.addEventListener('click', () => { startAudio(); garageBtn.blur(); if (!state.paused) openGarage(); });
document.getElementById('tracks').appendChild(garageBtn);
// (preview 42) Calm camera + speed unit live in the ☰ panel (the Settings page has no room left on a landscape phone)
const calmBtn = document.createElement('button'), unitBtn = document.createElement('button'), hudBtn = document.createElement('button'); calmBtn.id = 'calmbtn'; unitBtn.id = 'unitbtn'; hudBtn.id = 'hudbtn'; const bigBtn = document.createElement('button'); bigBtn.id = 'bigbtn'; const volBtn = document.createElement('button'); volBtn.id = 'volbtn'; const cornerBtn = document.createElement('button'); cornerBtn.id = 'cornerbtn'; const steerBtn = document.createElement('button'); steerBtn.id = 'steerbtn';
const showCalmUnit = () => { document.body.classList.toggle('calm', !!settings.calm); cornerBtn.textContent = settings.corner ? '🔔 Corner alert: on' : '🔔 Corner alert: off'; volBtn.textContent = '🔊 Volume: ' + ({ full: 'full', mid: 'medium', low: 'low' }[settings.vol] || 'full'); setVolume(VOLS[settings.vol] || 1); document.body.classList.toggle('bighud', !!settings.big); bigBtn.textContent = settings.big ? '🔠 HUD size: large' : '🔠 HUD size: normal'; steerBtn.textContent = '🎯 Steering: ' + ({ soft: 'soft', sharp: 'sharp' }[settings.steer] || 'normal'); document.body.classList.toggle('minhud', !!settings.minhud); hudBtn.textContent = settings.minhud ? '🧹 HUD: minimal' : '🧹 HUD: full'; calmBtn.textContent = settings.calm ? '🌿 Calm cam: on' : '🌿 Calm cam: off'; unitBtn.textContent = settings.unit === 'mph' ? '📏 Speed: mph' : '📏 Speed: km/h'; };
steerBtn.addEventListener('click', () => { const o = STEER_ORDER, k = o[(o.indexOf(settings.steer || 'normal') + 1) % o.length]; settings.steer = k; saveSettings(); showCalmUnit(); steerBtn.blur(); });
// (preview 49, idea 21) HUD SIZE: large = the left panel, the speedometer and the map are 1.25x bigger
bigBtn.addEventListener('click', () => { settings.big = !settings.big; saveSettings(); showCalmUnit(); bigBtn.blur(); });
cornerBtn.addEventListener('click', () => { settings.corner = !settings.corner; saveSettings(); showCalmUnit(); cornerBtn.blur(); });
volBtn.addEventListener('click', () => { const o = VOL_ORDER; settings.vol = o[(o.indexOf(settings.vol || 'full') + 1) % o.length]; saveSettings(); showCalmUnit(); startAudio(); volBtn.blur(); beep(660, 0.1); });   // (preview 52, idea 23)
for (const b of [calmBtn, unitBtn, hudBtn, steerBtn, bigBtn, volBtn, cornerBtn]) b.addEventListener('pointerdown', e => e.stopPropagation());
// (preview 44, idea 31) MINIMAL HUD: the timing tower is hidden, position, lap, times and speed stay
hudBtn.addEventListener('click', () => { settings.minhud = !settings.minhud; saveSettings(); showCalmUnit(); hudBtn.blur(); });
calmBtn.addEventListener('click', () => { settings.calm = !settings.calm; saveSettings(); showCalmUnit(); calmBtn.blur(); });
unitBtn.addEventListener('click', () => { settings.unit = settings.unit === 'mph' ? 'kmh' : 'mph'; saveSettings(); lastSpd = ''; showCalmUnit(); unitBtn.blur(); });
showCalmUnit(); // (preview 50) the five comfort options sit behind one "⚙ More options" row, so the ☰ panel stays short on a phone
// (preview 71, idea 72) RESET OPTIONS: back to the defaults of the seven comfort options; asks for a second tap within 3 s
const resetBtn = document.createElement('button'); resetBtn.id = 'resetbtn'; let resetArm = 0;
const OPT_DEFAULTS = { calm: false, corner: false, vol: 'full', big: false, steer: 'normal', minhud: false, unit: 'kmh' };
const resetOptions = () => { Object.assign(settings, OPT_DEFAULTS); saveSettings(); lastSpd = ''; showCalmUnit(); };
const showReset = () => { resetBtn.textContent = resetArm && performance.now() - resetArm < 3000 ? '♻ Tap again to reset' : '♻ Reset options'; };
resetBtn.addEventListener('click', () => { if (resetArm && performance.now() - resetArm < 3000) { resetArm = 0; resetOptions(); } else resetArm = performance.now(); showReset(); resetBtn.blur(); });
resetBtn.addEventListener('pointerdown', e => e.stopPropagation()); showReset();
// (preview 84, idea 89) FPS / frame-time box on phones too (desktop: F3 or `); not saved, off at every start
const fpsBtn = document.createElement('button'); fpsBtn.id = 'fpsbtn';
const showFps = () => { fpsBtn.textContent = DIAG.on ? '📈 FPS: on' : '📈 FPS: off'; };
fpsBtn.addEventListener('click', () => { diagToggle(); showFps(); fpsBtn.blur(); }); fpsBtn.addEventListener('pointerdown', e => e.stopPropagation()); showFps();
addEventListener('keydown', e => { if (e.code === 'F3' || e.code === 'Backquote') showFps(); });
const moreBtn = document.createElement('button'); moreBtn.id = 'morebtn'; const optBtns = [volBtn, cornerBtn, calmBtn, unitBtn, hudBtn, steerBtn, bigBtn, fpsBtn, resetBtn];
let moreOpen = false;
const showMore = () => { moreBtn.textContent = moreOpen ? '⚙ Options ▴' : '⚙ Options ▾'; for (const b of optBtns) b.style.display = moreOpen ? '' : 'none'; };
moreBtn.addEventListener('pointerdown', e => e.stopPropagation()); moreBtn.addEventListener('click', e => { e.stopPropagation(); moreOpen = !moreOpen; showMore(); moreBtn.blur(); });
showMore();
// (preview 73, idea 73) tooltips: what each option does (desktop hover / long-press)
const OPT_TIPS = { volbtn: 'Overall volume: full, medium, low', cornerbtn: 'A soft tick and a warning before a sharp corner when you are fast', calmbtn: 'No zoom, swing, tilt or shake of the camera', unitbtn: 'Speed in km/h or mph', hudbtn: 'Hide the timing tower', steerbtn: 'How quickly the car turns: soft, normal, sharp', bigbtn: 'Bigger left panel, speedometer and map', resetbtn: 'Back to the default options (tap twice)', fpsbtn: 'Show the frame rate and frame times (desktop: F3)' };
for (const b of optBtns) if (OPT_TIPS[b.id]) { b.title = OPT_TIPS[b.id]; }   // title only: an aria-label would hide the live state text (e.g. "Volume: low") from screen readers
document.getElementById('tracks').append(moreBtn, ...optBtns);
// (preview 43, idea 26) HOW TO PLAY: the controls for phone and keyboard, any time from the ☰ panel (tap / any key closes it)
const $help = document.createElement('div'); $help.id = 'helpbox';
$help.style.cssText = 'position:fixed;inset:0;z-index:61;display:none;align-items:center;justify-content:center;background:rgba(8,14,28,.6);font-family:system-ui,sans-serif;color:#fff;padding:10px;box-sizing:border-box';
$help.innerHTML = '<div style="background:rgba(14,22,42,.95);border:1px solid rgba(255,255,255,.18);border-radius:16px;padding:14px 20px;max-width:560px;max-height:92vh;overflow:auto;font-size:14px;line-height:1.5"><div style="font-size:20px;font-weight:800;margin-bottom:6px">❓ How to play</div><b>Phone:</b> ◀ ▶ steer · ▲ gas · ■ brake · DRIFT slides · NOS double-tap · ↺ Reset if stuck<br><b>Keyboard:</b> ← → or A D steer · ↑ or W gas · ↓ or S brake · Space drift · Shift nitro · Q / E gears (manual gearbox)<br><b>Gamepad:</b> stick or d-pad steer · RT gas · LT brake · A drift · RB nitro · Start pause · C camera · T back on track · P pause · hold R restart · G garage · M mute<br><b>Tips:</b> brake before the corner, slipstream behind a car, hold DRIFT in bends, kerbs are fine, grass is slow.<div style="opacity:.65;font-size:12px;margin-top:8px">Tap anywhere or press a key to close</div></div>';
document.body.appendChild($help);
const closeHelp = () => { $help.style.display = 'none'; };
$help.addEventListener('pointerdown', e => { e.stopPropagation(); closeHelp(); });
addEventListener('keydown', e => { if ($help.style.display === 'flex') { closeHelp(); e.stopImmediatePropagation(); } }, true);
const helpBtn = document.createElement('button'); helpBtn.textContent = '❓ How to play'; helpBtn.id = 'helpbtn';
helpBtn.addEventListener('pointerdown', e => e.stopPropagation()); helpBtn.addEventListener('click', () => { startAudio(); helpBtn.blur(); $help.style.display = 'flex'; });
document.getElementById('tracks').appendChild(helpBtn);
const pauseBtn = document.createElement('button'); pauseBtn.textContent = '⏸ Pause'; pauseBtn.id = 'pausebtn';
pauseBtn.addEventListener('pointerdown', e => e.stopPropagation()); pauseBtn.addEventListener('click', () => { startAudio(); pauseBtn.blur(); togglePause(true); });
document.getElementById('tracks').appendChild(pauseBtn);
const onlineBtn = document.createElement('button'); onlineBtn.textContent = '🌐 Online'; onlineBtn.id = 'onlinebtn';
onlineBtn.addEventListener('pointerdown', e => e.stopPropagation()); onlineBtn.addEventListener('click', () => { if (staticHost) return goOfficial(); startAudio(); if (!(mp.on && mp.inRace)) showPanel(true); onlineBtn.blur(); });
document.getElementById('tracks').appendChild(onlineBtn);
const menuBtn = document.createElement('button'); menuBtn.textContent = '🏠 Main menu'; menuBtn.id = 'menubtn';
menuBtn.addEventListener('pointerdown', e => e.stopPropagation()); menuBtn.addEventListener('click', () => {
  menuBtn.blur();
  if (mp.inRace) {   // leaving a running online race: tap twice (a slip of the finger should not throw you out)
    if (performance.now() - leaveArmed > 3000) { leaveArmed = performance.now(); flashWarn('🚪 Tap "Leave race" again to leave', 3000, true); setTimeout(() => setHamb(true), 0); return; }
    leaveArmed = 0;
  }
  if (mp.on || mp.inRace) mpLeave(); else openMenu();
});
document.getElementById('tracks').appendChild(menuBtn);
// host only, during an online race: end it for everyone (someone is stuck or gone); tap twice
const endWrap = document.createElement('div'); endWrap.id = 'endrace';
const endBtn = document.createElement('button'); endBtn.type = 'button'; endBtn.textContent = '⏹ End race'; endWrap.appendChild(endBtn);
endBtn.addEventListener('pointerdown', e => e.stopPropagation());
endBtn.addEventListener('click', () => {
  endBtn.blur();
  if (performance.now() - endArmed > 3000) { endArmed = performance.now(); endBtn.textContent = '⏹ End race? Tap again'; return; }
  endArmed = 0; endBtn.textContent = '⏹ End race'; mpAbort();
});
document.body.appendChild(endWrap);

// ---------- start menu: Local / Online → Settings (tilt, auto accelerate) → Play ----------
const $menu = document.getElementById('menu'), $m = id => document.getElementById(id);
let menuNext = 'local';
function menuPage(p) {
  if (p === 'home') showProfile();
  { const ls = $m('mlocal').querySelector('small'); if (ls) ls.textContent = 'vs AI · ' + diffNow().name + ({ rain: ' · 🌧 Rain', sunset: ' · 🌇 Sunset' }[settings.weather] || ''); }   // (preview 106, idea 165) the home button names the difficulty
  $m('mhome').style.display = p === 'home' ? '' : 'none'; $m('msettings').style.display = p === 'settings' ? '' : 'none';
  $menu.querySelector('.gbox').classList.toggle('home', p === 'home'); $menu.querySelector('.gbox').classList.toggle('setpage', p === 'settings');   // home: a slim panel on the right, over the key art
  if (p === 'settings') {
    $m('mfor').textContent = menuNext === 'online' ? 'for your online race' : 'for your race vs the AI';
    $m('mplay').textContent = menuNext === 'online' ? '▶ Play online' : '▶ Play';
    const t = $m('mtilt'); t.disabled = !mobile; t.classList.toggle('on', mobile && !!settings.tilt); t.textContent = !mobile ? 'Phone only' : settings.tilt ? 'On' : 'Off';
    $m('mtiltnote').textContent = mobile ? 'Steer by tilting your phone' : 'Only on phones / tablets (off on desktop)';
    $m('mhapt').textContent = settings.haptics === false ? 'Off' : 'On'; $m('mhapt').classList.toggle('on', settings.haptics !== false);
    $m('mdiff').textContent = diffNow().name; $m('mdiff').classList.toggle('on', settings.diff !== 'easy'); $m('mdiff').disabled = menuNext === 'online'; $m('mdiffnote').textContent = menuNext === 'online' ? 'Only vs the AI' : 'How fast and brave the rivals are';
    const a = $m('mauto'); a.classList.toggle('on', !!settings.auto); a.textContent = settings.auto ? 'On' : 'Off';
    const mu = $m('mmusic'), on = settings.music !== false; mu.classList.toggle('on', on); mu.textContent = on ? 'On' : 'Off';
    const gf = $m('mgfx'); gf.textContent = 'Coming soon'; gf.classList.remove('on'); gf.disabled = true;
  }
}
function openMenu(page = 'home') {
  if (state.mode === 'loading') return;
  if (state.paused) { $garage.style.display = 'none'; state.paused = false; document.body.classList.remove('garage'); applyBuildVisuals(); }
  showPanel(false); setHamb(false); resetRace(track.idx); state.mode = 'menu'; msg('');
  document.body.classList.add('menu'); $menu.style.display = 'flex'; menuPage(page);
}
function closeMenu() { document.body.classList.remove('menu'); $menu.style.display = 'none'; }
async function applySettings() {
  setAuto(!!settings.auto);
  if (mobile && settings.tilt && !tilt.on) await setTilt(true); else if (!settings.tilt && tilt.on) await setTilt(false);
}
async function play() {
  startAudio(); closeMenu();
  await applySettings();
  if (menuNext === 'online') showPanel(true);   // stays in 'menu' mode (car parked) until a room is joined
  else resetRace(track.idx);
}
$menu.addEventListener('pointerdown', e => e.stopPropagation());
$m('mlocal').onclick = () => { menuNext = 'local'; menuPage('settings'); };
$m('monline').onclick = () => { if (staticHost) return goOfficial(); menuNext = 'online'; menuPage('settings'); };
$m('mback').onclick = () => menuPage('home');
$m('mplay').onclick = () => play();
$m('mhapt').onclick = () => { settings.haptics = settings.haptics === false; saveSettings(); if (settings.haptics) buzz(30); menuPage('settings'); };
$m('mdiff').onclick = () => { const o = Object.keys(DIFFS); settings.diff = o[(o.indexOf(settings.diff) + 1) % o.length]; saveSettings(); menuPage('settings'); };
$m('mauto').onclick = () => { settings.auto = !settings.auto; saveSettings(); menuPage('settings'); };
$m('mmusic').onclick = () => { settings.music = settings.music === false; saveSettings(); menuPage('settings'); };
// (the Graphics row is a disabled "Coming soon" button for now)
// install as an app (Chrome: "Add to Home screen"): it then opens full screen, without the browser's address bar
let installEvt = null;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; $m('minstall').style.display = ''; });
addEventListener('appinstalled', () => { installEvt = null; $m('minstall').style.display = 'none'; $m('mtip').textContent = ''; });
$m('minstall').onclick = async () => { if (!installEvt) return; installEvt.prompt(); try { await installEvt.userChoice; } catch { /* ignore */ } installEvt = null; $m('minstall').style.display = 'none'; };
const installed = matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches || navigator.standalone;
if (!storageOk()) { $m('mtip').textContent = '⚠ This browser blocks saving (private mode?): records and settings will not be kept'; $m('mtip').classList.add('warn'); }
else if (mobile && !installed) $m('mtip').textContent = 'Tip: browser menu ⋮ → "Add to Home screen" plays without the address bar';
else if (!mobile) $m('mtip').textContent = 'Keys: P pause · T back on track · M mute · hold R restart · F fullscreen';   // (preview 61, idea 56)
if (REDUCED_MOTION && storageOk() && store.get('settings', null) == null) $m('mtip').textContent += ($m('mtip').textContent ? ' · ' : '') + 'Calm camera is on (your device asks for less motion)';   // (preview 103, idea 159)
if (storageOk() && !store.get('seen', false)) $m('mtip').textContent += ($m('mtip').textContent ? ' · ' : '') + 'New here? In a race, ☰ then ❓ shows the controls';   // (preview 85, idea 84) first launch only
$m('mtilt').onclick = async () => {
  if (!mobile) return;
  if (!settings.tilt) { await setTilt(true); settings.tilt = tilt.on; } else { settings.tilt = false; await setTilt(false); }
  saveSettings(); menuPage('settings');
  if (!settings.tilt && tiltBtn.textContent !== '🎮 Tilt: off') $m('mtiltnote').textContent = 'Could not turn on: motion sensor permission was denied (or no gyro)';
};
document.getElementById('gdone').addEventListener('click', () => toggleGarage(false));
$garage.addEventListener('pointerdown', e => e.stopPropagation());
// look at your car: buttons for Front / 3/4 / Side / Rear (angle measured from the nose), and drag on the free area to turn it
document.querySelectorAll('#gview button').forEach(b => b.addEventListener('click', () => { garageAng = -player.h + parseFloat(b.dataset.a); garageHold = 8; }));
let gdrag = null;
$garage.addEventListener('pointerdown', e => { if (e.target.closest('.gbox, #gview')) return; gdrag = e.clientX; garageHold = 8; try { $garage.setPointerCapture(e.pointerId); } catch { /* ignore */ } });
$garage.addEventListener('pointermove', e => { if (gdrag == null) return; garageAng -= (e.clientX - gdrag) * 0.012; gdrag = e.clientX; garageHold = 8; });
for (const ev of ['pointerup', 'pointercancel']) $garage.addEventListener(ev, () => { gdrag = null; });
document.body.classList.toggle('manual', build.gearbox === 'manual');

// ---------- boot ----------
const loadCar = i => new Promise((ok, no) => new GLTFLoader().load(`./assets/${CARS[i].file}?v=206`, gltf => {
  const model = gltf.scene; model.userData.cal = CARS[i].cal; prepWheels(model); models[i] = model; ok();
  loadLodBody(i);   // (not awaited: until it arrives, every car keeps its full body)
}, undefined, no));
// (preview 15) LIGHT CAR BODY for rivals far from the camera. Made offline: the body mesh welded by position (ignoring its UV seams), simplified with
// meshoptimizer (~28k -> ~3k triangles, shape error under ~5 cm) and the texture's colour baked into every vertex (linear light). Its material runs
// the same paint / livery shader on those colours, with the car's own uniforms, so paint, stripes and scuffs match. File: header [magic 'CLD2', verts,
// indices], float32 positions, uint16 linear colours (4-wide), uint16 / uint32 indices.
const lodBodies = [];
async function loadLodBody(i) {
  try {
    const buf = await (await fetch(`./assets/${CARS[i].file.replace('.glb', '-lod.bin')}?v=206`)).arrayBuffer(), h = new Uint32Array(buf, 0, 3);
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
  if (far && !car.lodOn) { const lg = lodBodies[car.carIdx]; if (!lg) return; const lm = lodMaterial(car, b.material); lm.roughness = b.material.roughness;
    b.userData.hiGeo = b.geometry; b.userData.hiMat = b.material; b.geometry = lg; b.material = lm; car.lodOn = true; }
  else if (!far && car.lodOn) { b.geometry = b.userData.hiGeo; b.material = b.userData.hiMat; delete b.userData.hiGeo; delete b.userData.hiMat; car.lodOn = false; }
}
// the first car is needed to start; the others are loaded too, and a car that fails to load simply isn't offered
Promise.all(CARS.map((c, i) => loadCar(i).catch(err => { if (i === 0) throw err; }))).then(async () => {
  if (!models[build.car]) build.car = 0;
  player.mesh = makeCar(modelOf(build.car), null);
  const aiCar = [1, 0, 1];   // the AI drivers mix the cars
  for (let k = 0; k < AI_COUNT; k++) { const mesh = makeCar(modelOf(models.length > 1 ? aiCar[k] % CARS.length : 0), AI_COLORS[k]); setLook(mesh, AI_COLORS[k], [0, 2, 1][k], [0xff6d00, 0x111111, 0xffffff][k]); ais.push({ mesh, x: 0, z: 0, h: 0, prog: 0, speed: 0, side: 0, lat: 0, mistake: 0 }); }
  applyBuildVisuals();
  const q = parseInt(new URLSearchParams(location.search).get('track'), 10);
  const lastT = store.get('lastTrack', null);
  resetRace(trackOk(q - 1) ? q - 1 : trackOk(lastT) ? lastT : TRACKS_ON[0]);
  state.mode = 'loading';   // resetRace() above started a countdown; hold it until the scene has arrived
  $m('mloading').textContent = 'Loading the track…';
  await whenSceneLoaded(20000, n => { if (n > 0) $m('mloading').textContent = `Loading the track… (${n} left)`; });   // sky, hills, grass, trees: the game starts only once they are all here
  state.mode = 'menu'; msg('');
  $m('mlocal').disabled = $m('monline').disabled = false; $m('mloading').textContent = '';
  initMP(mpApi);
  if (staticHost) $m('monline').querySelector('small').textContent = 'opens the online server';
  if (mp.wantRoom) { menuNext = 'online'; closeMenu(); applySettings(); }   // an invite link skips the Settings page: apply the saved ones (auto-accelerate, tilt) anyway
  else if (QS.get('online') === '1' && !staticHost) { menuNext = 'online'; menuPage('settings'); }   // arrived from the GitHub Pages copy
  else menuPage('home');   // a ?room= invite link goes straight to the online panel
}).catch(err => { $m('mloading').textContent = 'Failed to load the car: ' + String(err && err.message || err); });
requestAnimationFrame(frame);
if (location.hash === '#debug') window.__sr = { doBlast, blastTick, blastReady, BLAST, doRush, rushReady, RUSH, rushTick, debris, skids, doShadow, shadowReady, SHADOW, shadowTick, doOil, oilReady, OIL, oilTick, oilLine, doSlow, slowReady, SLOW, slowK, slowTick, slowLine, doHop, hopReady, HOP, hopY, hopTick, hopLine, carContact, doFreeze, freezeReady, freezeTarget, FREEZE, freezeTick, freezeLine, doShield, shieldReady, SHIELD, shieldTick, shieldLine, carContact, DBOMB, dbombTick, dbombRelease, dbombRadius, dbombLine, doMagnet, magReady, magTarget, MAG, magTick, magLine, doDecoy, decoyReady, DECOY, decoyTick, decoyLine, PW, powerOn, powerTick, POWERS, lapList, restartTap, consistency, cursorHide, resultsWith: (h, o) => { player.hits = h; player.offT = o; if (player.finishT == null) player.finishT = 60; showLocalResults(); }, menuNudge, pauseNoteOf: () => pauseNote, nextGoal, fullscreenNote, targetLine, padResults, lapCoach, topToast, setTopRec: v => { topRec = v; topToasted = false; }, nitroPing, fsCalls: () => fsCalls, stingerCount: () => stingerCount, bestLapsLine, showProfile, gapToWinner, placeToast, slowHint, resetOptions, resultText, clickCount: () => clicks, syncWake, wakeInfo: () => ({ held: !!wakeLock, tries: wakeTries }), rumble, leaveGuard, storageOk, BASE_TITLE, menuIdle, idleSkipped: () => idleSkipped, pauseInfo, cornerAlert, VOLS, padState, optBtns, STEER_K, lapPace, recordProfile, showProfile, settings, setHudCache: v => { hudCache = v; miniCache = v; lastIkey = null; }, updateHud, drawMini, RESTART_HOLD_MS, togglePause, isPaused: () => pauseMenu, raceGaps, stBuilt: () => stBuilt, GRID_TIPS, lapList, backOnTrack, raceDelta, WIN, fwk, winStart, VTX, rubber, airDims, skids, lite, GPU, gov, fpsWin: () => fpsN, DIAG, diagToggle, cycleCam, updateCamera, showLocalResults, lodBodies, bodyLod, LOD_FAR, disposeCar, buzz, lapBanner, rank, renderStats, drawGauge, flameCore, spark, dust, updateDraft, getPost: () => post, emit, smoke, flame, CARS, models, camera, renderer, scene, setLook, LIVERIES, ACCENTS, sun, player, state, track, THEMES, ais, resetRace, buildWorld, store, N, build, toggleGarage, tryBurst, estimate, specOf, mp, remotes, settings, openMenu, tilt, PAINTS, engineOn, debris, partsOf, damageCar, HALF_W, BARRIER };
