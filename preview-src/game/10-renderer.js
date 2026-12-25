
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
