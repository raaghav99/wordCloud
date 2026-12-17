// Bumper Rally (Depth Arcade): casual 3-lap kart race, 6-8 racers. Rendering + input + audio only; ALL rules live in sim.js (pure, deterministic,
// ready for mp.js lockstep). three.js, no build step. Test hooks: ?start=1 skips the menu, ?bots=1 lets a bot drive you, ?speed=N runs N sim steps per frame,
// ?seed=, ?track=0|1, ?n=6|8.
import * as THREE from 'three';
import { DT, CFG, createRace, step, botInputs, getTrack, TRACKS, BOT_NAMES, COLORS } from './sim.js';

const $ = id => document.getElementById(id);
const Q = new URLSearchParams(location.search);
const TOUCH = matchMedia('(pointer:coarse)').matches || 'ontouchstart' in window;
document.body.classList.toggle('touch', TOUCH);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ord = n => n + (['th', 'st', 'nd', 'rd'][(n % 100 > 10 && n % 100 < 14) ? 0 : n % 10] || 'th');
const fmtT = t => `${Math.floor(t / 60)}:${(t % 60).toFixed(2).padStart(5, '0')}`;
const PLAYER_ID = 0;
const cfg = { n: +Q.get('n') || 8, track: +Q.get('track') || 0, autoplay: Q.get('bots') === '1', speed: Math.max(1, +Q.get('speed') || 1), diff: 0, seed: +Q.get('seed') || (Date.now() & 0xffff) };

// ───────────────────────── renderer / scene
const canvas = $('gl'), renderer = new THREE.WebGLRenderer({ canvas, antialias: !TOUCH, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, TOUCH ? 1.5 : 1.75));
const scene = new THREE.Scene(); scene.background = new THREE.Color(0x8fd0ff); scene.fog = new THREE.Fog(0xaadcff, 90, 330);
const cam = new THREE.PerspectiveCamera(58, 1, 0.5, 600);
scene.add(new THREE.HemisphereLight(0xdff0ff, 0x6d9a45, 1.6));
const sun = new THREE.DirectionalLight(0xfff1d2, 2.2); sun.position.set(40, 80, 25); scene.add(sun);

function ctex(w, h, draw, rx = 1, ry = 1) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.anisotropy = 4; return t; }
const grassTex = ctex(256, 256, (g, w, h) => { g.fillStyle = '#5fb04a'; g.fillRect(0, 0, w, h); for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { g.fillStyle = (x + y) % 2 ? '#66b84f' : '#58a844'; g.fillRect(x * 64, y * 64, 64, 64); } }, 90, 90);
const asphaltTex = ctex(128, 64, (g, w, h) => {   // u across the track (0..1), v along it
  g.fillStyle = '#4a4f5c'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 700; i++) { g.fillStyle = `rgba(${150 + Math.random() * 60 | 0},${150 + Math.random() * 60 | 0},${160 + Math.random() * 60 | 0},.07)`; g.fillRect(Math.random() * w, Math.random() * h, 2, 2); }
  g.fillStyle = '#ffffffcc'; g.fillRect(w / 2 - 2, 0, 4, h * 0.5);   // dashed centre line
  g.fillStyle = '#ffffff99'; g.fillRect(2, 0, 3, h); g.fillRect(w - 5, 0, 3, h);   // edge lines
});
const padTex = ctex(128, 128, (g, w, h) => {
  g.fillStyle = '#1456d8'; g.fillRect(0, 0, w, h); g.strokeStyle = '#ffe14d'; g.lineWidth = 14; g.lineJoin = 'round';
  for (let i = 0; i < 3; i++) { g.beginPath(); g.moveTo(24, 98 - i * 34); g.lineTo(64, 58 - i * 34); g.lineTo(104, 98 - i * 34); g.stroke(); }
  g.strokeStyle = '#fff'; g.lineWidth = 6; g.strokeRect(3, 3, w - 6, h - 6);
});
const checkTex = ctex(64, 16, (g, w, h) => { for (let y = 0; y < 2; y++) for (let x = 0; x < 8; x++) { g.fillStyle = (x + y) % 2 ? '#fff' : '#111'; g.fillRect(x * 8, y * 8, 8, 8); } });
checkTex.magFilter = THREE.NearestFilter;

const world = new THREE.Group(); scene.add(world);
const ground = new THREE.Mesh(new THREE.PlaneGeometry(1600, 1600), new THREE.MeshLambertMaterial({ map: grassTex })); ground.rotation.x = -Math.PI / 2; ground.position.y = -0.05; scene.add(ground);

function ribbon(T, o0, o1, y, mat, opts = {}) {   // strip along the track between lateral offsets o0..o1
  const pos = [], uv = [], col = [], idx = [], N = T.N;
  for (let i = 0; i <= N; i++) {
    const p = T.pts[i % N], v = i * T.step / (opts.vs || 16);
    pos.push(p.x + p.nx * o0, y, p.z + p.nz * o0, p.x + p.nx * o1, y, p.z + p.nz * o1); uv.push(0, v, 1, v);
    if (opts.colors) { const c = opts.colors(i); col.push(...c, ...c); }
    if (i < N) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  if (opts.colors) g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
  const m = new THREE.Mesh(g, mat); return m;
}
function wallStrip(T, off, h, colors) {
  const pos = [], col = [], idx = [], N = T.N;
  for (let i = 0; i <= N; i++) { const p = T.pts[i % N], x = p.x + p.nx * off, z = p.z + p.nz * off, c = colors(i); pos.push(x, 0, z, x, h, z); col.push(...c, ...c); if (i < N) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
  return new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }));
}
const RGB = h => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; };
let orbMeshes = [], padMeshes = [];

function buildWorld(ti) {
  while (world.children.length) { const c = world.children.pop(); c.traverse(o => { o.geometry && o.geometry.dispose(); }); }
  orbMeshes = []; padMeshes = [];
  const T = getTrack(ti), hw = T.hw;
  world.add(ribbon(T, -hw, hw, 0.02, new THREE.MeshLambertMaterial({ map: asphaltTex })));
  const red = RGB('#e8352e'), wht = RGB('#f4f4f4'), curbM = new THREE.MeshLambertMaterial({ vertexColors: true });
  world.add(ribbon(T, hw, hw + 1.3, 0.04, curbM, { colors: i => (Math.floor(i / 2) % 2 ? red : wht) }), ribbon(T, -hw - 1.3, -hw, 0.04, curbM, { colors: i => (Math.floor(i / 2) % 2 ? red : wht) }));
  const sand = new THREE.MeshLambertMaterial({ color: 0xe6cd8c });   // slow zone, readable at a glance
  world.add(ribbon(T, hw + 1.3, hw + CFG.WALL_PAD + 1, 0.0, sand), ribbon(T, -hw - CFG.WALL_PAD - 1, -hw - 1.3, 0.0, sand));
  const b1 = RGB('#2e6bff'), b2 = RGB('#f4f4f4');
  world.add(wallStrip(T, hw + CFG.WALL_PAD + 1, 1.5, i => (Math.floor(i / 3) % 2 ? b1 : b2)), wallStrip(T, -hw - CFG.WALL_PAD - 1, 1.5, i => (Math.floor(i / 3) % 2 ? b1 : b2)));
  // start / finish line + gantry
  const p0 = T.pts[0], line = new THREE.Mesh(new THREE.PlaneGeometry(hw * 2, 2.4), new THREE.MeshBasicMaterial({ map: checkTex })); line.rotation.x = -Math.PI / 2; line.rotation.z = Math.atan2(p0.tx, p0.tz) + Math.PI / 2 * 0; line.position.set(p0.x, 0.06, p0.z);
  line.rotation.set(-Math.PI / 2, 0, 0); line.rotateZ(-Math.atan2(p0.tx, p0.tz)); line.material.map.repeat.set(1, 1);
  world.add(line);
  const gantry = new THREE.Group(), poleM = new THREE.MeshLambertMaterial({ color: 0xdddddd });
  for (const s of [-1, 1]) { const pole = new THREE.Mesh(new THREE.BoxGeometry(0.8, 7, 0.8), poleM); pole.position.set(s * (hw + 2.2), 3.5, 0); gantry.add(pole); }
  const banner = new THREE.Mesh(new THREE.BoxGeometry(hw * 2 + 5, 1.8, 0.6), new THREE.MeshLambertMaterial({ map: ctex(512, 64, (g, w, h) => { g.fillStyle = '#e8352e'; g.fillRect(0, 0, w, h); g.fillStyle = '#fff'; g.font = '900 44px system-ui'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('START  ·  FINISH', w / 2, h / 2 + 2); }) }));
  banner.position.y = 6.6; gantry.add(banner); gantry.position.set(p0.x, 0, p0.z); gantry.rotation.y = Math.atan2(p0.nx, p0.nz) + Math.PI / 2 * 0; gantry.rotation.y = Math.atan2(p0.tx, p0.tz); world.add(gantry);
  // boost pads
  for (const pd of T.pads) {
    const i = Math.round(pd.s / T.step) % T.N, p = T.pts[i], m = new THREE.Mesh(new THREE.PlaneGeometry(6.2, 6.6), new THREE.MeshBasicMaterial({ map: padTex }));
    m.rotation.x = -Math.PI / 2; m.rotateZ(-Math.atan2(p.tx, p.tz)); m.position.set(pd.x, 0.07, pd.z); world.add(m); padMeshes.push(m);
  }
  // oil slicks (Zig Zag): dark puddles, lose grip
  for (const oi of T.oils) { const m = new THREE.Mesh(new THREE.CircleGeometry(3.4, 20), new THREE.MeshBasicMaterial({ color: 0x120a1c, transparent: true, opacity: 0.85 })); m.rotation.x = -Math.PI / 2; m.position.set(oi.x, 0.08, oi.z); world.add(m); const r = new THREE.Mesh(new THREE.RingGeometry(2.3, 2.9, 20), new THREE.MeshBasicMaterial({ color: 0x7a4dff, transparent: true, opacity: 0.45, side: THREE.DoubleSide })); r.rotation.x = -Math.PI / 2; r.position.set(oi.x, 0.09, oi.z); world.add(r); }
  // orbs
  const orbG = new THREE.SphereGeometry(0.85, 16, 12);
  for (const o of T.orbDefs) {
    const g = new THREE.Group(), core = new THREE.Mesh(orbG, new THREE.MeshBasicMaterial({ color: 0x3df0ff })), halo = new THREE.Mesh(new THREE.RingGeometry(1.3, 1.7, 24), new THREE.MeshBasicMaterial({ color: 0x9ffaff, transparent: true, opacity: 0.7, side: THREE.DoubleSide }));
    halo.rotation.x = -Math.PI / 2; halo.position.y = -0.95; g.add(core, halo); g.position.set(o.x, 1.5, o.z); world.add(g); orbMeshes.push({ g, core });
  }
  // scenery: trees + rocks well outside the walls (seeded, so every client builds the same world)
  let r = 12345 + ti * 77; const rnd = () => (r = (r * 1664525 + 1013904223) >>> 0) / 4294967296;
  const trunk = new THREE.CylinderGeometry(0.35, 0.5, 2, 6), crown = new THREE.ConeGeometry(2.2, 5, 7), tm = new THREE.MeshLambertMaterial({ color: 0x7a4a24 }), cm = new THREE.MeshLambertMaterial({ color: 0x2f8f3a });
  const trees = new THREE.InstancedMesh(trunk, tm, 220), crowns = new THREE.InstancedMesh(crown, cm, 220), m4 = new THREE.Matrix4(), mc = new THREE.Matrix4(); let nt = 0;
  for (let tries = 0; tries < 2500 && nt < 220; tries++) {
    const x = (rnd() - 0.5) * 420, z = (rnd() - 0.5) * 380; let ok = true;
    for (let i = 0; i < T.N; i += 2) { const p = T.pts[i]; if ((p.x - x) ** 2 + (p.z - z) ** 2 < (hw + 15) ** 2) { ok = false; break; } }
    if (!ok) continue; const s = 0.8 + rnd() * 1.1;
    m4.compose(new THREE.Vector3(x, s, z), new THREE.Quaternion(), new THREE.Vector3(s, s, s)); trees.setMatrixAt(nt, m4);
    mc.compose(new THREE.Vector3(x, 2 * s + 2.2 * s, z), new THREE.Quaternion(), new THREE.Vector3(s, s, s)); crowns.setMatrixAt(nt, mc); nt++;
  }
  trees.count = crowns.count = nt; world.add(trees, crowns);
}

// ───────────────────────── karts (procedural, low poly)
const geo = { body: new THREE.BoxGeometry(1.5, 0.55, 2.3), nose: new THREE.BoxGeometry(1.2, 0.35, 0.8), seat: new THREE.BoxGeometry(1.0, 0.55, 0.5), wheel: new THREE.CylinderGeometry(0.42, 0.42, 0.4, 12),
  head: new THREE.SphereGeometry(0.34, 12, 10), bump: new THREE.TorusGeometry(1.12, 0.17, 8, 28), spoiler: new THREE.BoxGeometry(1.5, 0.12, 0.45), flame: new THREE.ConeGeometry(0.35, 1.8, 8), shadow: new THREE.CircleGeometry(1.5, 16), ring: new THREE.RingGeometry(1.7, 2.05, 28), arrow: new THREE.ConeGeometry(0.55, 1.1, 4) };
const darkM = new THREE.MeshLambertMaterial({ color: 0x1b1e26 }), whiteM = new THREE.MeshLambertMaterial({ color: 0xf2f2f2 });
function nameSprite(text, color, big) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 64; const g = c.getContext('2d'); g.font = '800 34px system-ui'; g.textAlign = 'center'; g.textBaseline = 'middle';
  const w = Math.min(244, g.measureText(text).width + 30); g.fillStyle = '#0b1a2ecc'; g.beginPath(); g.roundRect(128 - w / 2, 8, w, 48, 20); g.fill(); g.lineWidth = 4; g.strokeStyle = color; g.stroke();
  g.fillStyle = big ? '#ffd23f' : '#fff'; g.fillText(text, 128, 33);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true })); s.scale.set(big ? 6 : 4.8, big ? 1.5 : 1.2, 1); s.renderOrder = 10; return s;
}
function makeKart(k, isMe) {
  const root = new THREE.Group(), kart = new THREE.Group(), col = new THREE.Color(k.color), pm = new THREE.MeshLambertMaterial({ color: col });
  const body = new THREE.Mesh(geo.body, pm); body.position.y = 0.55; kart.add(body);
  const nose = new THREE.Mesh(geo.nose, pm); nose.position.set(0, 0.5, 1.45); kart.add(nose);
  const seat = new THREE.Mesh(geo.seat, darkM); seat.position.set(0, 1.0, -0.25); kart.add(seat);
  const head = new THREE.Mesh(geo.head, new THREE.MeshLambertMaterial({ color: col.clone().lerp(new THREE.Color(0xffffff), 0.35) })); head.position.set(0, 1.5, -0.2); kart.add(head);
  const sp = new THREE.Mesh(geo.spoiler, pm); sp.position.set(0, 1.15, -1.15); kart.add(sp);
  const bump = new THREE.Mesh(geo.bump, whiteM); bump.rotation.x = Math.PI / 2; bump.position.y = 0.45; bump.scale.set(1, 1, 1.4); kart.add(bump);
  const wheels = []; for (const [x, z] of [[-0.85, 0.95], [0.85, 0.95], [-0.85, -0.85], [0.85, -0.85]]) { const w = new THREE.Mesh(geo.wheel, darkM); w.rotation.z = Math.PI / 2; const pivot = new THREE.Group(); pivot.position.set(x, 0.42, z); pivot.add(w); kart.add(pivot); wheels.push({ pivot, w, front: z > 0 }); }
  const flame = new THREE.Mesh(geo.flame, new THREE.MeshBasicMaterial({ color: 0xffa21f, transparent: true, opacity: 0.9 })); flame.rotation.x = -Math.PI / 2; flame.position.set(0, 0.7, -2.5); flame.visible = false; kart.add(flame);
  const shadow = new THREE.Mesh(geo.shadow, new THREE.MeshBasicMaterial({ color: 0, transparent: true, opacity: 0.28 })); shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.09; root.add(shadow);
  root.add(kart);
  const label = nameSprite(isMe ? 'YOU' : k.name, k.color, isMe); label.position.y = isMe ? 4.6 : 3.4; root.add(label);
  let ring = null, arrow = null;
  if (isMe) { ring = new THREE.Mesh(geo.ring, new THREE.MeshBasicMaterial({ color: 0xffd23f, transparent: true, opacity: 0.85, side: THREE.DoubleSide })); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.1; root.add(ring); }
  scene.add(root); return { root, kart, wheels, flame, ring, label, lw: label.scale.x, lh: label.scale.y, k, px: k.x, pz: k.z, pa: k.a, x: k.x, z: k.z, a: k.a };
}

// ───────────────────────── sparks
const sparks = []; const sparkGeo = new THREE.BoxGeometry(0.25, 0.25, 0.25), sparkMats = [0xffe14d, 0xffffff, 0xff8a2b].map(c => new THREE.MeshBasicMaterial({ color: c }));
for (let i = 0; i < 40; i++) { const m = new THREE.Mesh(sparkGeo, sparkMats[i % 3]); m.visible = false; scene.add(m); sparks.push({ m, life: 0, vx: 0, vy: 0, vz: 0 }); }
function burst(x, z, n, up = 5, spd = 7) { let c = 0; for (const s of sparks) { if (s.life > 0) continue; s.life = 0.5 + Math.random() * 0.3; s.vx = (Math.random() - 0.5) * spd * 2; s.vz = (Math.random() - 0.5) * spd * 2; s.vy = 2 + Math.random() * up; s.m.position.set(x, 1, z); s.m.visible = true; if (++c >= n) break; } }

// ───────────────────────── audio (tiny synth, no files)
const snd = { ctx: null, muted: localStorage.getItem('br:mute') === '1', eng: null };
function audioInit() {
  if (snd.ctx || snd.muted && false) return;
  try {
    const A = window.AudioContext || window.webkitAudioContext; if (!A) return; const c = snd.ctx = new A(), g = c.createGain(); g.gain.value = snd.muted ? 0 : 0.5; g.connect(c.destination); snd.out = g;
    const o = c.createOscillator(), o2 = c.createOscillator(), f = c.createBiquadFilter(), eg = c.createGain(); o.type = 'sawtooth'; o2.type = 'square'; f.type = 'lowpass'; f.frequency.value = 500; eg.gain.value = 0.0;
    o.connect(f); o2.connect(f); f.connect(eg); eg.connect(g); o.start(); o2.start(); snd.eng = { o, o2, f, eg };
    const b = c.createBuffer(1, c.sampleRate * 0.5, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; snd.noise = b;
  } catch { snd.ctx = null; }
}
function tone(freq, dur, type = 'sine', vol = 0.25, slide = 0, delay = 0) {
  const c = snd.ctx; if (!c || snd.muted) return; const t = c.currentTime + delay, o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(freq, t); if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur); o.connect(g); g.connect(snd.out); o.start(t); o.stop(t + dur + 0.02);
}
function thud(vol = 0.5, f = 600) {
  const c = snd.ctx; if (!c || snd.muted) return; const s = c.createBufferSource(), fl = c.createBiquadFilter(), g = c.createGain(); s.buffer = snd.noise; fl.type = 'lowpass'; fl.frequency.value = f;
  g.gain.setValueAtTime(vol, c.currentTime); g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + 0.25); s.connect(fl); fl.connect(g); g.connect(snd.out); s.start(); tone(110, 0.16, 'sine', vol * 0.8, -60);
}
function setMuted(m) { snd.muted = m; localStorage.setItem('br:mute', m ? '1' : '0'); $('mute').textContent = m ? '🔇' : '🔊'; if (snd.out) snd.out.gain.value = m ? 0 : 0.5; }
$('mute').onclick = e => { e.stopPropagation(); audioInit(); setMuted(!snd.muted); };
setMuted(snd.muted);

// ───────────────────────── game state + input
let paused = false, bestT = 0, lastRank = 0, st = null, vis = [], state = 'menu', acc = 0, last = 0, steerSm = 0, prevSnap = null, camA = 0, shake = 0, resultsShown = false, wrongT = 0, toastT = 0, msgT = 0, myFinishShown = false;
const keys = {}, touch = { l: false, r: false, boost: false };
addEventListener('keydown', e => {
  if (e.repeat && ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', ' '].includes(e.key)) { e.preventDefault(); return; }
  keys[e.key.toLowerCase()] = true; if (e.key === ' ' || e.key.startsWith('Arrow')) e.preventDefault();
  if (e.key.toLowerCase() === 'p' && !e.repeat && state === 'race') { paused = !paused; if (paused) say('PAUSED · press P', 1e9); else $('toast').style.display = 'none'; }
  if (e.key.toLowerCase() === 'r' && !e.repeat && state === 'race') { const t = performance.now(); if (window.__rAt && t - window.__rAt < 2000) { window.__rAt = 0; startRace(); } else { window.__rAt = t; say('Press R again to restart', 1500); } }
  if (e.key.toLowerCase() === 'm') { audioInit(); setMuted(!snd.muted); }
  if ((e.key === 'Enter') && state === 'menu') startRace();
  if (e.key === 'Enter' && $('res').style.display === 'flex') $('again').click();
});
addEventListener('keyup', e => { keys[e.key.toLowerCase()] = false; });
addEventListener('blur', () => { for (const k in keys) keys[k] = false; touch.l = touch.r = touch.boost = false; });
const ptrs = new Map();
function ptrUpdate() { touch.l = touch.r = false; for (const [, x] of ptrs) { if (x < innerWidth / 2) touch.l = true; else touch.r = true; } }
canvas.addEventListener('pointerdown', e => { audioInit(); if (state !== 'race') return; ptrs.set(e.pointerId, e.clientX); canvas.setPointerCapture?.(e.pointerId); ptrUpdate(); });
canvas.addEventListener('pointermove', e => { if (ptrs.has(e.pointerId)) { ptrs.set(e.pointerId, e.clientX); ptrUpdate(); } });
for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) canvas.addEventListener(ev, e => { ptrs.delete(e.pointerId); ptrUpdate(); });
const chg = $('chg');
chg.addEventListener('pointerdown', e => { e.stopPropagation(); audioInit(); touch.boost = true; e.preventDefault(); });
for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) chg.addEventListener(ev, () => { touch.boost = false; });

function humanInput(dt) {
  const L = keys['arrowleft'] || keys['a'] || touch.l, R = keys['arrowright'] || keys['d'] || touch.r, target = (R ? 1 : 0) - (L ? 1 : 0);
  steerSm += clamp(target - steerSm, -dt * 7, dt * 7) * (target === 0 || Math.sign(target) !== Math.sign(steerSm) ? 1.6 : 1);   // quick ease: snappy but not twitchy
  return { steer: Math.abs(steerSm) < 0.02 ? 0 : steerSm, boost: !!(keys[' '] || keys['shift'] || keys['arrowup'] || keys['w'] || touch.boost), brake: !!(keys['arrowdown'] || keys['s']) };
}

function mkRacers() {
  const racers = [{ id: PLAYER_ID, name: 'You', color: COLORS[0], bot: cfg.autoplay, skill: 0.8 }];
  const skills = [0.55, 0.7, 0.85, 0.6, 0.75, 0.9, 0.65];
  for (let i = 1; i < cfg.n; i++) racers.push({ id: i, name: BOT_NAMES[i - 1], color: COLORS[i], bot: true, skill: clamp(skills[(i - 1) % skills.length] + cfg.diff, 0.2, 1) });
  return racers;
}
// ---- ghost: your best run on this track replays as a translucent kart (recorded every 0.1 s of race time)
let ghostRec = [], ghostData = null, ghostMesh = null, ghostNext = 0;
const GHOST_DT = 0.1;
function ghostLoad() {
  if (ghostMesh) { scene.remove(ghostMesh); ghostMesh = null; } ghostData = null; ghostRec = []; ghostNext = 0;
  try { const d = JSON.parse(localStorage.getItem('br:ghost:' + cfg.track) || 'null'); if (Array.isArray(d) && d.length > 5) ghostData = d; } catch (e) { }
  if (ghostData) { ghostMesh = new THREE.Group(); const m = new THREE.MeshBasicMaterial({ color: 0x66e0ff, transparent: true, opacity: 0.38, depthWrite: false }); const b = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.9, 3.0), m); b.position.y = 0.7; const n = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.6, 1.2), m); n.position.set(0, 0.6, 1.9); ghostMesh.add(b, n); ghostMesh.visible = false; scene.add(ghostMesh); }
}
function ghostRecord() {
  if (!st || st.phase !== 'race') return; const me = st.karts[0];
  while (st.t >= ghostNext) { ghostRec.push([Math.round(me.x * 10) / 10, Math.round(me.z * 10) / 10, Math.round(me.a * 100) / 100]); ghostNext += GHOST_DT; }
}
function ghostSave() { try { localStorage.setItem('br:ghost:' + cfg.track, JSON.stringify(ghostRec)); } catch (e) { } }
function ghostUpdate() {
  if (!ghostMesh || !st || st.phase !== 'race') { if (ghostMesh) ghostMesh.visible = false; return; }
  const f = st.t / GHOST_DT, i = Math.floor(f); if (i + 1 >= ghostData.length) { ghostMesh.visible = false; return; }
  const a = ghostData[i], b = ghostData[i + 1], u = f - i; let da = b[2] - a[2]; while (da > Math.PI) da -= 2 * Math.PI; while (da < -Math.PI) da += 2 * Math.PI;
  ghostMesh.position.set(a[0] + (b[0] - a[0]) * u, 0, a[1] + (b[1] - a[1]) * u); ghostMesh.rotation.y = a[2] + da * u; ghostMesh.visible = true;
}
function startRace() {
  audioInit(); $('menu').style.display = 'none'; $('res').style.display = 'none'; $('hud').style.display = 'block'; $('mute').style.display = 'block';
  for (const v of vis) scene.remove(v.root); vis = [];
  buildWorld(cfg.track);
  st = createRace({ seed: cfg.seed, track: cfg.track, racers: mkRacers() });
  vis = st.karts.map(k => makeKart(k, k.id === PLAYER_ID));
  ghostLoad(); bestT = 0; try { bestT = parseFloat(localStorage.getItem('br:best:' + cfg.track)) || 0; } catch (e) { } const me = st.karts[0]; camA = me.a; steerSm = 0; acc = 0; state = 'race'; resultsShown = false; myFinishShown = false; lastRank = 0; wrongT = 0; ptrs.clear(); ptrUpdate();
  $('posof').textContent = '/' + st.karts.length; $('lap').textContent = `LAP 1/${st.laps}`;
  const board = $('board'); board.innerHTML = ''; for (let i = 0; i < st.karts.length; i++) board.appendChild(document.createElement('div'));
  snapPrev(); placeCamera(1); window.__st = st; window.__game = { ghostInfo: () => ({ has: !!ghostData, rec: ghostRec.length, vis: !!(ghostMesh && ghostMesh.visible), x: ghostMesh ? ghostMesh.position.x : null }), ghostSave: r => { ghostRec = r; ghostSave(); }, recordText, get paused() { return paused; }, onEvents, get st() { return st; }, cfg, get state() { return state; } };
}
function snapPrev() { for (const v of vis) { v.px = v.k.x; v.pz = v.k.z; v.pa = v.k.a; } }

// ───────────────────────── events -> sound / effects
function say(txt, ms = 900) { const t = $('toast'); t.textContent = txt; t.style.display = 'block'; toastT = ms; }
const COARSE = matchMedia('(pointer:coarse)').matches;   // phones: buzz on a hard hit
function onEvents(evs) {
  for (const e of evs) {
    const me = e.id === PLAYER_ID, near = e.a === PLAYER_ID || e.b === PLAYER_ID;
    if (e.e === 'tick') { tone(440, 0.18, 'square', 0.18); const m = $('msg'); m.className = 'pill big'; m.textContent = e.n; m.style.display = 'block'; }
    else if (e.e === 'go') { tone(880, 0.5, 'square', 0.22); const m = $('msg'); m.textContent = 'GO!'; msgT = 800; }
    else if (e.e === 'bump') { burst(e.x, e.z, 5 + Math.min(10, e.s | 0)); if (near) { thud(clamp(e.s / 12, 0.2, 0.7)); shake = Math.min(1, e.s / 12); if (e.s > 4 && COARSE && navigator.vibrate) navigator.vibrate(Math.round(clamp(10 + e.s * 2, 12, 45))); } else if (e.s > 6) thud(0.12, 400); }
    else if (e.e === 'wall' && me) { thud(0.4, 350); shake = 0.6; }
    else if (e.e === 'orb' && me) { tone(660, 0.1, 'sine', 0.25); tone(990, 0.16, 'sine', 0.25, 0, 0.07); }
    else if (e.e === 'oil' && me) { tone(120, 0.3, 'sine', 0.12, 60); say('OIL!', 600); }
    else if ((e.e === 'boost' || e.e === 'pad') && me) { tone(200, 0.5, 'sawtooth', 0.15, 500); say('BOOST!', 700); }
    else if (e.e === 'finish') { if (me) { myFinishShown = true; const m = $('msg'); m.className = 'pill'; m.textContent = e.place === 1 ? 'YOU WIN!' : `${ord(e.place)} place`; m.style.display = 'block'; msgT = 5000; [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.25, 'triangle', 0.25, 0, i * 0.12)); } }
  }
}

// ───────────────────────── frame loop
function resize() { const w = innerWidth, h = innerHeight; renderer.setSize(w, h, false); cam.aspect = w / h; cam.fov = w / h < 0.8 ? 66 : 56; cam.updateProjectionMatrix(); }
addEventListener('resize', resize); resize();
function placeCamera(dt) {
  const v = vis[0], me = v.k, f = 1 - Math.pow(0.0008, dt), portrait = cam.aspect < 0.8;
  let da = me.a - camA; da = Math.atan2(Math.sin(da), Math.cos(da)); camA += da * (1 - Math.pow(0.02, dt));
  const sp = Math.hypot(me.vx, me.vz), dist = (portrait ? 17 : 13.5) + sp * 0.06, h = (portrait ? 14.5 : 10.5) + sp * 0.03;
  const tx = v.x - Math.sin(camA) * dist, tz = v.z - Math.cos(camA) * dist;
  cam.position.lerp(new THREE.Vector3(tx, h, tz), f);
  if (shake > 0) { cam.position.x += (Math.random() - 0.5) * shake * 0.6; cam.position.y += (Math.random() - 0.5) * shake * 0.4; }
  cam.lookAt(v.x + Math.sin(camA) * 8, 0.5, v.z + Math.cos(camA) * 8);
}
const miniCtx = $('mini').getContext('2d'); let miniBounds = null, miniFor = -1;
function drawMini() {
  const T = getTrack(st.track), c = miniCtx, W = 224;
  if (miniFor !== st.track) { miniFor = st.track; let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const p of T.pts) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); z0 = Math.min(z0, p.z); z1 = Math.max(z1, p.z); } const s = (W - 28) / Math.max(x1 - x0, z1 - z0); miniBounds = { x0, z0, s, ox: (W - (x1 - x0) * s) / 2, oz: (W - (z1 - z0) * s) / 2 }; }
  const B = miniBounds, X = x => B.ox + (x - B.x0) * B.s, Z = z => B.oz + (z - B.z0) * B.s;
  c.clearRect(0, 0, W, W); c.lineCap = c.lineJoin = 'round';
  c.beginPath(); T.pts.forEach((p, i) => (i ? c.lineTo(X(p.x), Z(p.z)) : c.moveTo(X(p.x), Z(p.z)))); c.closePath(); c.strokeStyle = '#fff3'; c.lineWidth = 15; c.stroke(); c.strokeStyle = '#aab4c8'; c.lineWidth = 9; c.stroke();
  const p0 = T.pts[0]; c.fillStyle = '#fff'; c.fillRect(X(p0.x) - 6, Z(p0.z) - 2, 12, 4);
  for (const k of st.karts.slice().reverse()) { if (k.id === PLAYER_ID) continue; c.beginPath(); c.arc(X(k.x), Z(k.z), 6, 0, 7); c.fillStyle = k.color; c.fill(); c.strokeStyle = '#000a'; c.lineWidth = 2; c.stroke(); }
  const m = st.karts[0]; c.beginPath(); c.arc(X(m.x), Z(m.z), 9, 0, 7); c.fillStyle = '#ffd23f'; c.fill(); c.strokeStyle = '#000'; c.lineWidth = 3; c.stroke();
}
let hudT = 0;
function updateHud(dt) {
  const me = st.karts[0], T = getTrack(st.track);
  if (lastRank && me.rank < lastRank && st.phase === 'race' && !me.finished) { const o = st.karts.find(k => k.rank === me.rank + 1); say(`Passed ${o ? o.name : ''}!`, 900); } lastRank = me.rank; $('posn').textContent = me.rank; $('lap').textContent = `LAP ${me.finished ? st.laps : me.lap}/${st.laps}` + (st.phase === 'race' && st.t > 0 ? ' · ' + fmtT(me.finished ? me.finishT : st.t) : '') + (bestT > 0 ? ' · best ' + fmtT(bestT) : '');
  const os = chg.querySelectorAll('.o'); os.forEach((o, i) => o.classList.toggle('on', i < me.charges)); chg.classList.toggle('ready', me.charges > 0 && me.boostT <= 0);
  chg.style.display = TOUCH ? 'flex' : 'none';
  if (!TOUCH) { $('chgt').textContent = ''; }
  hudT -= dt; if (hudT <= 0) {
    hudT = 0.12; drawMini();
    const rows = $('board').children, order = st.order;
    for (let i = 0; i < rows.length; i++) { const k = st.karts.find(o => o.id === order[i]); if (!k) { rows[i].style.display = 'none'; continue; } rows[i].style.display = ''; rows[i].className = (k.id === PLAYER_ID ? 'me ' : '') + (k.finished ? 'fin' : ''); rows[i].innerHTML = `${i + 1}<i style="background:${k.color}"></i>${k.id === PLAYER_ID ? 'You' : k.name}`; }
  }
  if (!TOUCH) { // keyboard players see boost pips on the left edge of the lap pill instead
    $('chg').style.display = me.charges > 0 || me.boostT > 0 ? 'flex' : 'none'; $('chgt').textContent = 'SPACE'; chg.style.pointerEvents = 'none';
  }
  // wrong way
  const p = T.pts[me.idx], dot = (Math.sin(me.a) * p.tx + Math.cos(me.a) * p.tz), spd = Math.hypot(me.vx, me.vz);
  wrongT = st.phase === 'race' && !me.finished && dot < -0.35 && spd > 3 ? wrongT + dt : 0; $('wrong').style.display = wrongT > 0.8 ? 'block' : 'none';
  if (toastT > 0) { toastT -= dt * 1000; if (toastT <= 0) $('toast').style.display = 'none'; }
  if (msgT > 0) { msgT -= dt * 1000; if (msgT <= 0) $('msg').style.display = 'none'; }
}
function showResults() {
  resultsShown = true; const me = st.karts[0], el = $('rlist'); el.innerHTML = '';
  const arr = st.karts.slice().sort((a, b) => a.place - b.place);
  for (const k of arr) { const d = document.createElement('div'); if (k.id === PLAYER_ID) d.className = 'me'; d.innerHTML = `<b>${k.place}</b><i style="background:${k.color}"></i>${k.id === PLAYER_ID ? 'You' : k.name}<em>${k.finished ? fmtT(k.finishT) : 'DNF'}</em>`; el.appendChild(d); }
  if (me.finished) { const bk = 'br:best:' + cfg.track; let prev = NaN; try { prev = parseFloat(localStorage.getItem(bk)); } catch (e) { } const nb = !(prev <= me.finishT); if (nb) try { localStorage.setItem(bk, String(me.finishT)); ghostSave(); } catch (e) { } const bb = document.createElement('span'); const dl = prev > 0 ? ` (${me.finishT >= prev ? '+' : '−'}${Math.abs(me.finishT - prev).toFixed(1)} s)` : ''; bb.textContent = nb ? `NEW BEST on ${TRACKS[cfg.track].name}: ${fmtT(me.finishT)}${dl}` : `Best on ${TRACKS[cfg.track].name}: ${fmtT(prev)}${dl}`; $('rbest').replaceChildren(bb); } else $('rbest').replaceChildren();
  { const rr = document.createElement('span'); rr.textContent = ' · ' + recordText(me.place === 1); $('rbest').append(rr); }
  $('rtitle').innerHTML = me.place === 1 ? '🏆 You <span>win!</span>' : `You finished <span>${ord(me.place)}</span>`; $('res').style.display = 'flex'; $('msg').style.display = 'none'; ptrs.clear(); ptrUpdate();
}
function recordText(won) {   // wins in games on this device
  try { const k = 'br:rec'; const r = JSON.parse(localStorage.getItem(k) || '{"w":0,"g":0}'); r.g++; if (won) r.w++; localStorage.setItem(k, JSON.stringify(r)); return `Races: ${r.w} win${r.w === 1 ? '' : 's'} in ${r.g}`; } catch (e) { return ''; }
}
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, (now - last) / 1000 || 0.016); last = now;
  ghostUpdate();
  if (st && state === 'race' && !paused) {
    acc += dt;
    const nSteps = cfg.speed;
    for (let guard = 0; acc >= DT && guard < 6 * nSteps; guard++) {
      acc -= DT;
      for (let r = 0; r < nSteps; r++) {
        snapPrev();
        const inp = botInputs(st); if (!st.karts[0].bot) inp[PLAYER_ID] = humanInput(DT);
        step(st, inp); onEvents(st.events); ghostRecord();
        if (st.over) break;
      }
    }
    if (acc > 0.25) acc = 0;
    const alpha = cfg.speed > 1 ? 1 : clamp(acc / DT, 0, 1);
    for (const v of vis) {
      const k = v.k; v.x = v.px + (k.x - v.px) * alpha; v.z = v.pz + (k.z - v.pz) * alpha; let da = k.a - v.pa; da = Math.atan2(Math.sin(da), Math.cos(da)); v.a = v.pa + da * alpha;
      v.root.position.set(v.x, 0, v.z); v.kart.rotation.y = v.a; v.kart.rotation.z = -k.steer * 0.08 * Math.min(1, Math.hypot(k.vx, k.vz) / 20);
      const sp = Math.hypot(k.vx, k.vz); for (const w of v.wheels) { w.w.rotation.x += sp * dt * 2.4; if (w.front) w.pivot.rotation.y = -k.steer * 0.45; }
      v.flame.visible = k.boostT > 0; if (k.boostT > 0) { v.flame.scale.set(1, 1 + Math.random() * 0.5, 1); v.kart.position.y = 0; }
      if (v.ring) { v.ring.rotation.z += dt * 1.5; }
    }
    const T = getTrack(st.track); const tt = now / 1000;
    orbMeshes.forEach((o, i) => { const on = st.orbs[i].t <= 0; o.g.visible = on; o.g.rotation.y = tt * 2; o.g.position.y = 1.5 + Math.sin(tt * 3 + i) * 0.25; });
    for (const s of sparks) if (s.life > 0) { s.life -= dt; s.vy -= 20 * dt; s.m.position.x += s.vx * dt; s.m.position.y = Math.max(0.1, s.m.position.y + s.vy * dt); s.m.position.z += s.vz * dt; if (s.life <= 0) s.m.visible = false; }
    shake = Math.max(0, shake - dt * 2.2);
    placeCamera(dt);
    const me = st.karts[0], sp = Math.hypot(me.vx, me.vz);
    cam.fov += ((cam.aspect < 0.8 ? 66 : 56) + (me.boostT > 0 ? 9 : 0) + sp * 0.12 - cam.fov) * Math.min(1, dt * 6); cam.updateProjectionMatrix();
    if (snd.eng && snd.ctx) { const e = snd.eng, c = snd.ctx.currentTime, f = 55 + sp * 3.6 + (me.boostT > 0 ? 40 : 0); e.o.frequency.setTargetAtTime(f, c, 0.05); e.o2.frequency.setTargetAtTime(f * 0.502, c, 0.05); e.f.frequency.setTargetAtTime(300 + sp * 30, c, 0.05); e.eg.gain.setTargetAtTime(snd.muted || st.phase === 'done' ? 0 : 0.06 + sp * 0.002, c, 0.08); }
    updateHud(dt);
    if (st.over && !resultsShown) { resultsShown = true; setTimeout(showResults, myFinishShown ? 600 : 100); }
    if (st.phase === 'race' && $('msg').className.includes('big')) { /* "GO!" keeps big style briefly */ }
  } else if (st && state === 'menu') placeCamera(dt);
  for (const v of vis) { if (!v.label) continue; const d = cam.position.distanceTo(v.root.position), f = Math.min(1.5, Math.max(0.5, d / 24)); v.label.scale.set(v.lw * f, v.lh * f, 1); }   // keep name tags readable but small when karts bunch up at the start grid
  renderer.render(scene, cam);
}

// ───────────────────────── menu wiring
function saveCfg() { try { localStorage.setItem('br:cfg', JSON.stringify({ t: cfg.track, d: cfg.diff, n: cfg.n })); } catch (e) { } }
try { const c = JSON.parse(localStorage.getItem('br:cfg') || 'null'); if (c && !/[?&](seed|start|track|n|bots)=/.test(location.search)) { if ([0, 1, 2].includes(c.t)) cfg.track = c.t; if ([-0.2, 0, 0.12].includes(c.d)) cfg.diff = c.d; if (Number.isInteger(c.n) && c.n >= 2 && c.n <= 8) cfg.n = c.n; document.querySelectorAll('.chip[data-d]').forEach(x => x.classList.toggle('on', +x.dataset.d === cfg.diff)); } } catch (e) { }   // remember the last track, bot level and field size
for (const b of document.querySelectorAll('.chip[data-d]')) b.onclick = () => { cfg.diff = +b.dataset.d; saveCfg(); document.querySelectorAll('.chip[data-d]').forEach(x => x.classList.toggle('on', x === b)); };
for (const b of document.querySelectorAll('.chip[data-n]')) b.onclick = () => { cfg.n = +b.dataset.n; saveCfg(); document.querySelectorAll('.chip[data-n]').forEach(x => x.classList.toggle('on', x === b)); };
for (const b of document.querySelectorAll('.chip[data-t]')) b.onclick = () => { cfg.track = +b.dataset.t; saveCfg(); document.querySelectorAll('.chip[data-t]').forEach(x => x.classList.toggle('on', x === b)); };
document.querySelectorAll('.chip[data-n]').forEach(x => x.classList.toggle('on', +x.dataset.n === cfg.n)); document.querySelectorAll('.chip[data-t]').forEach(x => x.classList.toggle('on', +x.dataset.t === cfg.track));
$('play').onclick = () => { cfg.seed = (Date.now() & 0xffff); startRace(); };
$('again').onclick = () => { cfg.seed = (cfg.seed * 7 + 3) & 0xffff; startRace(); };
$('next').onclick = () => { cfg.track = (cfg.track + 1) % TOUCH_TRACKS(); cfg.seed = (cfg.seed * 7 + 3) & 0xffff; startRace(); };
$('tomenu').onclick = () => { state = 'menu'; $('res').style.display = 'none'; $('hud').style.display = 'none'; $('menu').style.display = 'flex'; };
function TOUCH_TRACKS() { return TRACKS.length; }
// menu backdrop: a slow orbit over the first track
buildWorld(cfg.track); { const T = getTrack(cfg.track); cam.position.set(T.pts[0].x - 30, 25, T.pts[0].z - 30); cam.lookAt(T.pts[0].x, 0, T.pts[0].z); }
if (Q.get('start') === '1') startRace();
window.__labelScales = () => vis.filter(v => v.label && v.k.id !== PLAYER_ID).map(v => v.label.scale.x / v.lw);   // test hook
requestAnimationFrame(frame);
