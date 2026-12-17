// Brawl Arena (Depth Arcade): 3D top-down Showdown (last brawler standing). Bots, or online rooms with friends (server: ../room.js).
// three.js, no build step. Day only. Controls: WASD move, mouse aim + click fire, Space/E/right-click super, Esc pause;
// touch: fixed sticks (left = move; right = inner ring aims, push to the outer FIRE ring = shoots until the 6 shots are used) + SUPER button.
import * as THREE from 'three';

const $ = id => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rnd = (a, b) => a + Math.random() * (b - a);
const TOUCH = matchMedia('(pointer:coarse)').matches || 'ontouchstart' in window;
const T = {
  R: 34, ZONE0: 40, ZONE1: 6, ZONE_T0: 12, ZONE_T1: 130, ZONE_DPS: 9, UNIT_R: 0.62, SPEED: 7.4, HP: 100, AMMO: 6, RELOAD: 1.0, BULLET_V: 36, RANGE: 13.5, DMG: 26,
  SUPER_NEED: 100, CUBE_BOOST: 0.1, BUSH_SEE: 2.8, FIRE_CD: 0.3, FIRE_ZONE: 0.8, AUTO_CD: 0.3, TOUCH_ASSIST: 0.45, REGEN_DELAY: 3, REGEN: 0.13, REVEAL: 0.9, SIGHT: 17,
};

// ───────────────────────── renderer + scene
const canvas = $('gl'), renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
// graphics level: ?gfx=low|high; otherwise start at 1.5x and let the governor in frame() lower the resolution when frames get slow (laptop lag)
const GFX = new URLSearchParams(location.search).get('gfx') || 'auto', PR_MAX = Math.min(devicePixelRatio || 1, GFX === 'high' ? 2 : TOUCH ? 1 : 1.5);   // phones: a fixed 1x (changing the resolution mid-game re-allocates the GPU buffers = a long freeze on phones)
let pr = GFX === 'low' ? Math.min(1, PR_MAX) : PR_MAX; renderer.setPixelRatio(pr);
renderer.shadowMap.enabled = true; renderer.shadowMap.type = TOUCH || GFX === 'low' ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0;
const scene = new THREE.Scene(); scene.background = new THREE.Color(0x9fd4ff); scene.fog = new THREE.Fog(0xa9d8ff, 70, 190);
const cam = new THREE.PerspectiveCamera(38, 1, 1, 400); const camPos = new THREE.Vector3(0, 30, 20), camLook = new THREE.Vector3();
scene.add(new THREE.HemisphereLight(0xcfe8ff, 0x5a7a3a, 1.25));
const sun = new THREE.DirectionalLight(0xfff1d2, 2.8); sun.position.set(18, 40, 12); sun.castShadow = true; { const ms = GFX === 'low' || (TOUCH && GFX !== 'high') ? 1024 : 2048; sun.shadow.mapSize.set(ms, ms); }
Object.assign(sun.shadow.camera, { left: -26, right: 26, top: 26, bottom: -26, near: 1, far: 120 }); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.04; scene.add(sun); scene.add(sun.target);

function canvasTex(w, h, draw, rep) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; if (rep) t.repeat.set(rep, rep); t.anisotropy = 8; return t; }
const grassTex = canvasTex(512, 512, (g, w, h) => {
  g.fillStyle = '#6dbb3d'; g.fillRect(0, 0, w, h);
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { g.fillStyle = (x + y) % 2 ? '#74c242' : '#68b438'; g.fillRect(x * 64, y * 64, 64, 64); }
  for (let i = 0; i < 5200; i++) { g.fillStyle = `rgba(${40 + Math.random() * 40 | 0},${110 + Math.random() * 70 | 0},${20 + Math.random() * 30 | 0},.35)`; g.fillRect(Math.random() * w, Math.random() * h, 2, 5 + Math.random() * 4); }
}, 9);
const woodTex = canvasTex(256, 256, (g, w, h) => {
  g.fillStyle = '#b8793a'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 22; i++) { g.fillStyle = `rgba(${90 + Math.random() * 40 | 0},50,20,.25)`; g.fillRect(0, i * 12 + Math.random() * 4, w, 2 + Math.random() * 3); }
  g.strokeStyle = '#5b3410'; g.lineWidth = 12; g.strokeRect(6, 6, w - 12, h - 12); g.beginPath(); g.moveTo(0, 0); g.lineTo(w, h); g.moveTo(w, 0); g.lineTo(0, h); g.stroke();
});
const stoneTex = canvasTex(256, 256, (g, w, h) => {
  g.fillStyle = '#9aa0a8'; g.fillRect(0, 0, w, h);
  for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { g.fillStyle = `rgba(${200 + Math.random() * 30 | 0},${200 + Math.random() * 30 | 0},${205 + Math.random() * 30 | 0},.5)`; g.fillRect(x * 64 + 3, y * 64 + 3, 58, 58); }
  for (let i = 0; i < 700; i++) { g.fillStyle = 'rgba(40,40,50,.12)'; g.fillRect(Math.random() * w, Math.random() * h, 3, 3); }
}, 1);
// ground: arena lawn, wider darker meadow outside
const ground = new THREE.Mesh(new THREE.PlaneGeometry(400, 400).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x4d9a2e, roughness: 1 })); ground.position.y = -0.05; ground.receiveShadow = true; scene.add(ground);
const arena = new THREE.Mesh(new THREE.CircleGeometry(T.R + 2, 64).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: grassTex, roughness: 0.95 })); arena.receiveShadow = true; scene.add(arena);
{ // stone ring wall + pine forest outside
  const wall = new THREE.Mesh(new THREE.TorusGeometry(T.R + 2.4, 0.9, 12, 96).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ map: stoneTex, roughness: 0.9 })); wall.position.y = 0.6; wall.castShadow = wall.receiveShadow = true; scene.add(wall);
  const tg = new THREE.ConeGeometry(1, 3, 7).translate(0, 1.5, 0), tm = new THREE.MeshStandardMaterial({ color: 0x2f7d32, roughness: 1, flatShading: true }), N = 260, trees = new THREE.InstancedMesh(tg, tm, N), m = new THREE.Matrix4(), q = new THREE.Quaternion();
  for (let i = 0; i < N; i++) { const a = Math.random() * 6.283, r = T.R + 9 + Math.random() * 45, s = rnd(1.8, 3.6); m.compose(new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r), q, new THREE.Vector3(s * 0.6, s, s * 0.6)); trees.setMatrixAt(i, m); }
  trees.castShadow = true; trees.frustumCulled = false; scene.add(trees);
  // flowers on the lawn (visual only)
  const FN = 320, fl = new THREE.InstancedMesh(new THREE.SphereGeometry(0.22, 6, 5).translate(0, 0.22, 0), new THREE.MeshStandardMaterial({ roughness: 0.6 }), FN), fc = [0xffffff, 0xffd23f, 0xff6b9a, 0xb48cff, 0xff8a3d];
  for (let i = 0; i < FN; i++) { const a = Math.random() * 6.283, r = Math.sqrt(Math.random()) * (T.R - 2); m.makeTranslation(Math.cos(a) * r, 0, Math.sin(a) * r); fl.setMatrixAt(i, m); fl.setColorAt(i, new THREE.Color(fc[i % fc.length])); }
  scene.add(fl);
}
// storm: red ground outside the safe zone (inner edge follows G.zone every frame)
const stormTex = canvasTex(64, 64, (g, w, h) => { g.fillStyle = 'rgba(190,20,60,.22)'; g.fillRect(0, 0, w, h); g.strokeStyle = 'rgba(255,50,70,.5)'; g.lineWidth = 9; for (let i = -1; i <= 2; i++) { g.beginPath(); g.moveTo(i * w - w, h); g.lineTo(i * w + w, -h); g.stroke(); } }, 110);
const ZSEG = 96, stormGeo = new THREE.RingGeometry(T.ZONE0, T.R + 70, ZSEG, 1), storm = new THREE.Mesh(stormGeo, new THREE.MeshBasicMaterial({ map: stormTex, transparent: true, depthWrite: false }));
storm.rotation.x = -Math.PI / 2; storm.position.y = 0.04; storm.renderOrder = 2; storm.frustumCulled = false; scene.add(storm);
function setStorm(r) { const pa = stormGeo.attributes.position; for (let i = 0; i <= ZSEG; i++) { const a = i / ZSEG * Math.PI * 2; pa.setXY(i, Math.cos(a) * r, Math.sin(a) * r); } pa.needsUpdate = true; }

// ───────────────────────── obstacles
const obs = [];   // {k:'box'|'circ'|'bush', x, z, hx, hz, r, hp, mesh}
const crateGeo = new THREE.BoxGeometry(2, 2, 2).translate(0, 1, 0), crateMat = new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.8 });
const rockGeo = new THREE.DodecahedronGeometry(1.5, 1).translate(0, 1.1, 0), rockMat = new THREE.MeshStandardMaterial({ map: stoneTex, roughness: 0.9, flatShading: true });
const bushGeo = new THREE.IcosahedronGeometry(1, 2), bushMat = new THREE.MeshStandardMaterial({ color: 0x2f9e3a, roughness: 1 });
// map randomness: Math.random offline; online every client builds the SAME map from the room's seed
let rng = Math.random; const brnd = (a, b) => a + rng() * (b - a), crates = [];
const mulberry = a => () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
function build() {
  for (const o of obs) scene.remove(o.mesh); obs.length = 0; crates.length = 0;
  const free = (x, z, r) => Math.hypot(x, z) < T.R - 3 && Math.hypot(x, z) > 4 && obs.every(o => Math.hypot(o.x - x, o.z - z) > o.r + r + 0.5) && !spawns.some(s => Math.hypot(s.x - x, s.z - z) < 4);
  for (let tries = 0; tries < 400 && obs.filter(o => o.k === 'box').length < 26; tries++) {   // crate clusters
    const cx = brnd(-T.R, T.R), cz = brnd(-T.R, T.R), n = 2 + (rng() * 3 | 0);
    for (let i = 0; i < n; i++) { const x = cx + (i % 2) * 2.1, z = cz + (i >> 1) * 2.1; if (!free(x, z, 1.5)) continue; const m = new THREE.Mesh(crateGeo, crateMat); m.position.set(x, 0, z); m.castShadow = m.receiveShadow = true; scene.add(m); obs.push({ k: 'box', i: crates.length, x, z, hx: 1, hz: 1, r: 1.5, hp: 3, mesh: m }); crates.push(obs[obs.length - 1]); }
  }
  for (let tries = 0, n = 0; tries < 200 && n < 9; tries++) { const x = brnd(-T.R, T.R), z = brnd(-T.R, T.R), r = brnd(1.4, 2.2); if (!free(x, z, r)) continue; const m = new THREE.Mesh(rockGeo, rockMat); m.position.set(x, 0, z); m.scale.setScalar(r / 1.5); m.rotation.y = brnd(0, 6); m.castShadow = m.receiveShadow = true; scene.add(m); obs.push({ k: 'circ', x, z, r: r * 0.85, mesh: m }); n++; }
  for (let tries = 0, n = 0; tries < 300 && n < 11; tries++) { const x = brnd(-T.R, T.R), z = brnd(-T.R, T.R); if (!free(x, z, 3)) continue; const g = new THREE.Group(); for (let i = 0; i < 6; i++) { const b = new THREE.Mesh(bushGeo, bushMat); const a = i / 6 * 6.283; b.position.set(Math.cos(a) * 1.6, 0.9, Math.sin(a) * 1.6); b.scale.set(1.5, 1.2, 1.5); b.castShadow = true; g.add(b); } const c = new THREE.Mesh(bushGeo, bushMat); c.position.y = 1.2; c.scale.set(2, 1.5, 2); g.add(c); g.position.set(x, 0, z); scene.add(g); obs.push({ k: 'bush', x, z, r: 3, mesh: g }); n++; }
}

// ───────────────────────── brawlers
const COLORS = [0x3b82f6, 0xef4444, 0x22c55e, 0xf59e0b, 0xa855f7, 0xec4899, 0x14b8a6, 0xf97316, 0x84cc16, 0x6366f1];
const skinMat = new THREE.MeshStandardMaterial({ color: 0xf2c9a0, roughness: 0.6 }), darkMat = new THREE.MeshStandardMaterial({ color: 0x1a1a22, roughness: 0.5 }), gunMat = new THREE.MeshStandardMaterial({ color: 0x4a4f5c, metalness: 0.6, roughness: 0.35 });
// shared brawler geometry: made once (before, every match made ~50 new geometries that were never freed: GPU memory grew match after match)
const BG = { torso: new THREE.CapsuleGeometry(0.42, 0.55, 6, 14), head: new THREE.SphereGeometry(0.4, 20, 16), cap: new THREE.SphereGeometry(0.43, 20, 10, 0, 6.283, 0, 1.3), eye: new THREE.SphereGeometry(0.07, 8, 8),
  leg: new THREE.CapsuleGeometry(0.16, 0.4, 4, 8), arm: new THREE.CapsuleGeometry(0.12, 0.45, 4, 8), gun: new THREE.BoxGeometry(0.2, 0.22, 0.85), shadow: new THREE.CircleGeometry(0.7, 20).rotateX(-Math.PI / 2) };
const shadowMat = new THREE.MeshBasicMaterial({ color: 0, transparent: true, opacity: 0.25 }), outlineMat = new THREE.MeshBasicMaterial({ color: 0x0b1020, side: THREE.BackSide });
function disposeBrawler(g) { scene.remove(g); for (const m of g.userData.own || []) m.dispose(); }
function makeBrawler(color) {
  const g = new THREE.Group(), body = new THREE.MeshStandardMaterial({ color, roughness: 0.45, metalness: 0.05 }), pants = new THREE.MeshStandardMaterial({ color: new THREE.Color(color).multiplyScalar(0.45), roughness: 0.7 });
  const torso = new THREE.Mesh(BG.torso, body); torso.position.y = 1.05; torso.castShadow = true; g.add(torso);
  const head = new THREE.Mesh(BG.head, skinMat); head.position.y = 1.85; head.castShadow = true; g.add(head);
  const cap = new THREE.Mesh(BG.cap, body); cap.position.y = 1.9; g.add(cap);
  for (const sx of [-1, 1]) { const e = new THREE.Mesh(BG.eye, darkMat); e.position.set(sx * 0.15, 1.85, 0.36); g.add(e); }
  const legs = []; for (const sx of [-1, 1]) { const l = new THREE.Mesh(BG.leg, pants); l.position.set(sx * 0.22, 0.38, 0); l.castShadow = true; g.add(l); legs.push(l); }
  const arm = new THREE.Group(), a1 = new THREE.Mesh(BG.arm, skinMat); a1.rotation.x = Math.PI / 2; a1.position.z = 0.3; arm.add(a1);
  const gun = new THREE.Mesh(BG.gun, gunMat); gun.position.set(0, 0.02, 0.72); gun.castShadow = true; arm.add(gun); arm.position.set(0.5, 1.15, 0); g.add(arm);
  const sh = new THREE.Mesh(BG.shadow, shadowMat); sh.position.y = 0.02; g.add(sh);
  const ol = outlineMat, list = []; g.traverse(o => { if (o.isMesh && o !== sh && o.geometry) list.push(o); });
  for (const o of list) { const e = new THREE.Mesh(o.geometry, ol); e.scale.setScalar(1.08); e.renderOrder = -1; o.add(e); }   // toon outline (inverted hull)
  g.userData = { legs, torso, head, own: [body, pants] };
  return g;
}
// PREVIEW 2: three brawler kits (offline) + two rule sets. 'blaster' is exactly the old brawler. Online matches always use the blaster.
const KITS = {
  blaster: { id: 'blaster', ico: '🔫', ammo: 6, reload: 1.0, range: 13.5, dmg: 26, pellets: 1, cd: 0.3, spd: 1, hp: 1, sup: { name: 'FAN', n: 7, range: 15.5, dmgX: 1.1 } },
  sniper:  { id: 'sniper',  ico: '🎯', ammo: 3, reload: 1.5, range: 19,   dmg: 40, pellets: 1, cd: 0.5, spd: 0.9, hp: 0.85, sup: { name: 'RAIL', n: 1, range: 24, dmgX: 3.6 } },
  scatter: { id: 'scatter', ico: '💥', ammo: 4, reload: 1.2, range: 10.5,    dmg: 20, pellets: 3, cd: 0.4, spd: 1.1, hp: 1.25, sup: { name: 'NOVA', n: 12, ring: true, range: 7.5, dmgX: 1.1 } },
};
const KIT_IDS = Object.keys(KITS);
const RULES = { classic: { t0: T.ZONE_T0, t1: T.ZONE_T1, dps: T.ZONE_DPS }, blitz: { t0: 6, t1: 65, dps: 12 }, gems: { t0: 99999, t1: 100000, dps: 0 } };   // PREVIEW 3: gems = Gem Rush, no storm
const ZT = () => RULES[G.rules] || RULES.classic;
const units = [];
function newUnit(name, idx, bot, skill, kit) {
  const k = KITS[kit] || KITS.blaster;
  const u = { k, name, idx, bot, skill: skill || 0.75, x: 0, z: 0, vx: 0, vz: 0, wx: 0, wz: 0, face: 0, hp: T.HP * k.hp, alive: true, ammo: k.ammo, reload: 0, cd: 0, sup: 0, cubes: 0, gems: 0, gemsTot: 0, respawnT: 0, prot: 0, kills: 0, dmgDone: 0, lastHurt: -9, lastShot: -9, reveal: 0, rank: 0,
    mesh: makeBrawler(COLORS[idx % COLORS.length]), walk: 0, hidden: false, flash: 0, ai: { t: 0, tgt: null, strafe: 1, st: 0, aimErr: 0, goal: null } };
  scene.add(u.mesh); units.push(u); return u;
}
const dmgMul = u => 1 + Math.min(10, u.cubes) * T.CUBE_BOOST, maxHp = u => T.HP * u.k.hp * (1 + Math.min(10, u.cubes) * T.CUBE_BOOST);

// ───────────────────────── bullets, cubes, particles, audio
const bullets = [], cubes = [], puffs = [], pops = [];
const bulletGeo = new THREE.SphereGeometry(0.22, 10, 8), bulletMat = new THREE.MeshBasicMaterial({ color: 0xfff2a0 }), bulletMatMe = new THREE.MeshBasicMaterial({ color: 0x7dd3fc });
const cubeGeo = new THREE.BoxGeometry(0.7, 0.7, 0.7), cubeMat = new THREE.MeshStandardMaterial({ color: 0x35e06f, emissive: 0x16a34a, emissiveIntensity: 0.8, roughness: 0.3 });
const puffTex = canvasTex(64, 64, (g) => { const r = g.createRadialGradient(32, 32, 2, 32, 32, 30); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); });
// smoke puffs: a fixed pool of 140 sprites made once and reused (before, every puff made a new material and disposed it,
// so the shader was deleted and compiled again over and over: a stall each time, worst on phones)
const PUFF_MAX = 140, puffFree = [];
for (let i = 0; i < PUFF_MAX; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: puffTex, transparent: true, depthWrite: false })); s.visible = false; scene.add(s); puffFree.push(s); }
function puff(x, y, z, color, n = 6, speed = 4, size = 0.5) { n = Math.min(n, puffFree.length); for (let i = 0; i < n; i++) { const s = puffFree.pop(); s.material.color.set(color); s.material.opacity = 1; s.position.set(x, y, z); s.scale.setScalar(size); s.visible = true; puffs.push({ s, vx: rnd(-1, 1) * speed, vy: rnd(0.5, 1.6) * speed, vz: rnd(-1, 1) * speed, life: rnd(0.3, 0.6), max: 0.6 }); } }
const A = { ctx: null, noise: null, mute: localStorage.getItem('ba-mute') === '1', n: {} };   // PREVIEW 3 r4: A.n counts every named sound (also while muted: tests + debugging); the mute choice is remembered
function audioInit() { if (A.ctx) { A.ctx.resume(); return; } try { A.ctx = new (window.AudioContext || window.webkitAudioContext)(); const b = A.ctx.createBuffer(1, A.ctx.sampleRate, A.ctx.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; A.noise = b; } catch { /* */ } }
let blipN = 0, blipT = 0;
function blip(f, dur, vol, type = 'bp', sw = 0, at = null) { if (!A.ctx || A.mute) return; if (at && G.me && Math.hypot(at.x - G.me.x, at.z - G.me.z) > 20) return; const now = performance.now(); if (now - blipT > 1000) { blipT = now; blipN = 0; } if (++blipN > 30) return; const c = A.ctx, s = c.createBufferSource(), fl = c.createBiquadFilter(), g = c.createGain(); s.buffer = A.noise; fl.type = type === 'bp' ? 'bandpass' : 'lowpass'; fl.frequency.setValueAtTime(f, c.currentTime); if (sw) fl.frequency.exponentialRampToValueAtTime(Math.max(40, f * sw), c.currentTime + dur); g.gain.setValueAtTime(vol, c.currentTime); g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + dur); s.connect(fl); fl.connect(g); g.connect(c.destination); s.start(); s.stop(c.currentTime + dur); }

// PREVIEW 3 r4: short synthesised voices per kit (no files). tone = one oscillator with a pitch glide; sfx(name) = a named sound, counted in A.n.
function tone(f0, f1, dur, vol, type = 'sine', delay = 0) { if (!A.ctx || A.mute) return; const c = A.ctx, o = c.createOscillator(), g = c.createGain(), t = c.currentTime + delay; o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0008, t + dur); o.connect(g); g.connect(c.destination); o.start(t); o.stop(t + dur + 0.02); }
const SFX = {
  shot_blaster: () => { blip(1700, 0.07, 0.09, 'bp'); tone(900, 420, 0.07, 0.05, 'square'); },
  shot_sniper: () => { blip(2600, 0.16, 0.1, 'lp', 0.15); tone(260, 70, 0.2, 0.12, 'sawtooth'); },
  shot_scatter: () => { blip(1100, 0.15, 0.16, 'lp', 0.25); tone(150, 55, 0.14, 0.12, 'triangle'); },
  sup_blaster: () => { tone(300, 1100, 0.32, 0.07, 'sawtooth'); tone(450, 1500, 0.32, 0.05, 'square', 0.04); blip(1800, 0.25, 0.08); },
  sup_sniper: () => { tone(2800, 160, 0.45, 0.09, 'square'); tone(90, 40, 0.5, 0.14, 'sine'); blip(3000, 0.3, 0.08, 'bp', 0.1); },
  sup_scatter: () => { blip(350, 0.55, 0.22, 'lp', 0.15); tone(140, 35, 0.55, 0.2, 'sine'); tone(520, 180, 0.3, 0.06, 'triangle'); },
  gem: n => { tone(880 + (n || 0) * 70, 1320 + (n || 0) * 90, 0.12, 0.08, 'sine'); tone(1760 + (n || 0) * 90, 2000 + (n || 0) * 90, 0.1, 0.04, 'triangle', 0.07); },
  tick: n => tone(n ? 1250 : 820, n ? 1250 : 820, 0.06, n ? 0.1 : 0.06, 'square'),   // hold countdown; n = 1 for the last 3 s
  hold: () => { tone(500, 500, 0.12, 0.1, 'square'); tone(750, 750, 0.18, 0.1, 'square', 0.14); },   // someone reached 10 gems
};
function sfx(name, a) { A.n[name] = (A.n[name] || 0) + 1; if (!A.ctx || A.mute) return; try { if (++blipN > 40) return; SFX[name](a); } catch { /* */ } }
function setMute(m) { A.mute = m; localStorage.setItem('ba-mute', m ? '1' : '0'); const b = $('mbtn'); if (b) b.textContent = m ? '🔇' : '🔊'; }

// ───────────────────────── game state
const DEBUG = new URLSearchParams(location.search).has('debug');   // ?debug=1: FPS + GPU counters at the bottom
const G = { rules: 'classic', mode: 'menu', t: 0, me: null, zone: T.ZONE0, msg: '', msgT: 0, over: false, rank: 0, paused: false, match: 0, mouse: { down: false }, keys: new Set(), shake: 0, killFeed: [], input: TOUCH ? 'touch' : 'mouse', aimPreview: null };
const FEEL = { vib: localStorage.getItem('ba-vib') !== '0', shake: localStorage.getItem('ba-shake') !== '0' };   // PREVIEW 1: phone buzz + screen shake can be switched off in the menu
const buzz = ms => { if (FEEL.vib && G.input === 'touch' && navigator.vibrate) try { navigator.vibrate(ms); } catch (e) {} G.buzzN = (G.buzzN || 0) + 1; };
const hitDirs = [];   // PREVIEW 1: red marks at the edge of the screen pointing to whoever just hit you
const spawns = [];
function say(t, s = 2) { G.msg = t; G.msgT = s; }
function circleBox(u, o) { const dx = clamp(u.x, o.x - o.hx, o.x + o.hx), dz = clamp(u.z, o.z - o.hz, o.z + o.hz), d = Math.hypot(u.x - dx, u.z - dz); if (d < T.UNIT_R && d > 1e-6) { const p = (T.UNIT_R - d) / d; u.x += (u.x - dx) * p; u.z += (u.z - dz) * p; } else if (d <= 1e-6) u.x += 0.2; }
function moveUnit(u, dx, dz, dt) {
  u.x += dx * dt; u.z += dz * dt;
  for (const o of obs) { if (o.k === 'box') circleBox(u, o); else if (o.k === 'circ') { const d = Math.hypot(u.x - o.x, u.z - o.z), m = o.r + T.UNIT_R; if (d < m && d > 1e-6) { u.x = o.x + (u.x - o.x) / d * m; u.z = o.z + (u.z - o.z) / d * m; } } }
  const r = Math.hypot(u.x, u.z); if (r > T.R) { u.x *= T.R / r; u.z *= T.R / r; }
  for (const v of units) if (v !== u && v.alive) { const d = Math.hypot(u.x - v.x, u.z - v.z); if (d < T.UNIT_R * 2 && d > 1e-6) { const p = (T.UNIT_R * 2 - d) / 2 / d; u.x += (u.x - v.x) * p; u.z += (u.z - v.z) * p; } }
}
function fire(u, ang, spread = 0, n = 1, dmgMulX = 1, range = T.RANGE, mode = '') {
  const angs = []; for (let i = 0; i < n; i++) angs.push(mode === 'ring' ? ang + i / n * 6.2832 : ang + (n > 1 ? (i - (n - 1) / 2) * 0.16 : rnd(-spread, spread)));
  spawnBullets(u, u.x, u.z, angs, dmgMulX, range, mode === 'sup');
  if (G.mp) net({ t: 'f', id: u.uid, x: u.x, z: u.z, a: angs });   // online: the others see the same bullets
  u.face = ang; u.flash = Math.max(u.flash, 0); u.lastShot = G.t; u.fired = (u.fired || 0) + 1; u.reveal = T.REVEAL; if (u === G.me || !G.me || Math.hypot(u.x - G.me.x, u.z - G.me.z) < 20) { if (u === G.me) sfx('shot_' + u.k.id); else blip(1500, 0.07, 0.04, 'bp', 0, u); }
}
// one shot: needs ammo AND the short cooldown between shots (holding the button no longer empties all 3 at once)
// right stick pushed into its outer FIRE ring: keeps shooting while it stays there, but only the shots you have (6), then the normal reload
function spawnBullets(u, x0, z0, angs, dmgMulX = 1, range = T.RANGE, isSup = false) {
  for (const a of angs) { const b = { x: x0 + Math.sin(a) * 0.9, z: z0 + Math.cos(a) * 0.9, vx: Math.sin(a) * T.BULLET_V, vz: Math.cos(a) * T.BULLET_V, life: range / T.BULLET_V, owner: u, sup: angs.length > 1 || isSup, local: owned(u), dmg: T.DMG * dmgMul(u) * dmgMulX, mesh: new THREE.Mesh(bulletGeo, u === G.me ? bulletMatMe : bulletMat) }; b.mesh.position.set(b.x, 1.2, b.z); scene.add(b.mesh); bullets.push(b); }
}
function autoShoot(u, ang) { return shoot(u, ang); }
function shoot(u, ang) { if (u.ammo < 1 || u.cd > 0 || !u.alive) return false; const k = u.k; u.ammo -= 1; u.cd = k.cd; fire(u, ang, k.pellets > 1 ? 0 : 0.03, k.pellets, k.dmg / T.DMG, k.range); return true; }
function sup(u, ang) { if (u.sup < T.SUPER_NEED || !u.alive) return false; u.sup = 0; const S = u.k.sup; fire(u, ang, 0, S.n, S.dmgX, S.range, S.ring ? 'ring' : 'sup'); puff(u.x, 1.2, u.z, 0xffd23f, S.ring ? 20 : 8, S.ring ? 9 : 5, 0.5); if (u === G.me || !G.me || Math.hypot(u.x - G.me.x, u.z - G.me.z) < 20) sfx('sup_' + u.k.id); if (u === G.me) G.shake = 0.25; return true; }
function hurt(v, dmg, by) {
  if (!v.alive || G.over || v.prot > 0) return; v.hp -= dmg; v.lastHurt = G.t;
  if (!by) v.sAcc = (v.sAcc || 0) + dmg; const fx = by || G.t - (v.fxT || -9) > 0.4, shown = by ? dmg : v.sAcc || dmg; if (fx && !by) v.sAcc = 0;   // storm damage comes every frame: show its smoke / number / sound at most every 0.4 s
  if (fx) { v.fxT = G.t; v.flash = 0.18; puff(v.x, 1.3, v.z, 0xff4040, 4, 3, 0.35); if (v === G.me) { G.shake = 0.4; blip(300, 0.1, 0.12, 'lp'); buzz(by ? 35 : 15); if (by && by !== v) { const a = Math.atan2(by.x - v.x, by.z - v.z), o = hitDirs.find(h => Math.abs(Math.atan2(Math.sin(h.a - a), Math.cos(h.a - a))) < 0.35); if (o) { o.a = a; o.t = 1; } else { hitDirs.push({ a, t: 1 }); if (hitDirs.length > 4) hitDirs.shift(); } } } }
  if (by) { by.sup = Math.min(T.SUPER_NEED, by.sup + dmg * 0.9); by.dmgDone += dmg; }
  if (by && (by === G.me || v === G.me) || !by && v === G.me && fx) pops.push({ x: v.x + rnd(-0.3, 0.3), z: v.z, y: 2.9, t: 0.9, txt: String(Math.max(1, Math.round(shown))), c: v === G.me ? '#ff6b6b' : '#ffffff' });
  if (v.hp <= 0) { if (G.mp) { if (!v.dying) { v.dying = true; net({ t: 'dead', id: v.uid, by: by ? by.uid : null, x: v.x, z: v.z, n: 1 + Math.min(10, v.cubes) }); } } else die(v, by); }   // online the room confirms the knock-out to everyone (see onNet 'dead')
}
function die(v, by, net_) {
  if (G.rules === 'gems' && !G.mp && !G.tut) return gemDie(v, by);
  v.alive = false; v.mesh.visible = false; puff(v.x, 1.2, v.z, v.mesh.children[0].material.color, 26, 7, 0.9); blip(700, 0.7, 0.16, 'lp', 0.1, v);
  if (net_) { for (let k = 0; k < net_.n; k++) { const a = k / net_.n * 6.283 + net_.n; dropCube(net_.x + Math.sin(a) * 0.9, net_.z + Math.cos(a) * 0.9, 'd' + v.uid + '_' + k); } }   // same spots + ids on every client
  else for (let i = 0; i < 1 + v.cubes; i++) dropCube(v.x + rnd(-1, 1), v.z + rnd(-1, 1));
  if (by && by !== v) { by.kills++; if (by === G.me) { say(`You got ${v.name}!`, 1.6); buzz([40, 50, 70]); } } if (v === G.me) buzz(250);
  G.killFeed.unshift({ txt: `${by && by !== v ? by.name : '☠ Storm'} ▸ ${v.name}`, t: 6, me: by === G.me || v === G.me }); G.killFeed.length = Math.min(4, G.killFeed.length);
  const left = units.filter(u => u.alive);
  v.rank = net_ ? net_.rank : left.length + 1; v.deathT = G.t;
  const m = G.match;   // a timer from an old match must not end a new one
  if (G.tut) { if (v === G.me) { v.alive = true; v.mesh.visible = true; v.hp = maxHp(v); } return; }
  if (v === G.me) { if (!G.mp) G.over = true; G.rank = v.rank; setTimeout(() => { if (m === G.match) endGame(false); }, 1400); }
  else if (left.length === 1 && left[0] === G.me && G.me.alive) { G.over = true; G.rank = 1; setTimeout(() => { if (m === G.match) endGame(true); }, 900); }
}
// ───────────────────────── PREVIEW 3: GEM RUSH (offline, solo free-for-all with respawn)
// A gem appears every 5 s. Pick them up. A knock-out drops every gem you carry and you respawn after 3 s (2 s of protection).
// Hold 10 gems for 10 s to win; when 4:00 runs out the most gems win. No storm.
const GEM = { SPAWN: 5, CAP: 12, NEED: 10, HOLD: 10, TIME: 240, RESPAWN: 3, PROT: 2 };
const gems = [], gemGeo = new THREE.OctahedronGeometry(0.55), gemMat = new THREE.MeshStandardMaterial({ color: 0x38d9ff, emissive: 0x0ea5e9, emissiveIntensity: 0.9, roughness: 0.25 });
function addGem(x, z) { const m = new THREE.Mesh(gemGeo, gemMat); m.position.set(x, 0.9, z); scene.add(m); gems.push({ x, z, mesh: m, t: Math.random() * 6 }); }
function clearGems() { for (const g of gems) scene.remove(g.mesh); gems.length = 0; G.hold = null; G.gemSpawnT = GEM.SPAWN; }
function freeSpot() { for (let k = 0; k < 10; k++) { const a = Math.random() * 6.283, r = Math.sqrt(Math.random()) * (T.R - 8), x = Math.sin(a) * r, z = Math.cos(a) * r; if (!obs.some(o => o.k !== 'bush' && o.k !== 'gone' && Math.hypot(o.x - x, o.z - z) < (o.r || 1.6) + 1.3)) return { x, z }; } return { x: 0, z: 0 }; }
function gemDie(v, by) {
  v.alive = false; v.mesh.visible = false; puff(v.x, 1.2, v.z, v.mesh.children[0].material.color, 26, 7, 0.9); blip(700, 0.5, 0.14, 'lp', 0.1, v);
  for (let k = 0; k < v.gems; k++) { const a = k / Math.max(1, v.gems) * 6.283; addGem(clamp(v.x + Math.sin(a) * 1.1, -T.R + 3, T.R - 3), clamp(v.z + Math.cos(a) * 1.1, -T.R + 3, T.R - 3)); }
  if (v === G.me && v.gems > 0) say((by && by !== v ? 'Knocked out by ' + by.name + '. ' : '') + `Dropped ${v.gems} gems! Respawning…`, 1.6); else if (v === G.me) say('Respawning…', 1.2);
  v.gems = 0; v.cubes = 0; v.respawnT = GEM.RESPAWN; v.deathT = G.t;
  if (by && by !== v) { by.kills++; if (by === G.me) { say(`You got ${v.name}!`, 1.4); buzz([40, 50, 70]); } } if (v === G.me) buzz(250);
  G.killFeed.unshift({ txt: `${by && by !== v ? by.name : '☠'} ▸ ${v.name}`, t: 6, me: by === G.me || v === G.me }); G.killFeed.length = Math.min(4, G.killFeed.length);
}
function gemRespawn(u) { const sp = spawns[Math.random() * spawns.length | 0]; u.x = u.tx = sp.x; u.z = u.tz = sp.z; u.face = Math.atan2(-u.x, -u.z); u.alive = true; u.mesh.visible = true; u.hp = maxHp(u); u.ammo = u.k.ammo; u.sup = 0; u.prot = GEM.PROT; if (u === G.me) say('Back in the fight!', 1.2); }
function gemEnd(winner) {
  G.over = true; const order = units.slice().sort((a, b) => b.gemsTot - a.gemsTot || b.kills - a.kills); G.rank = order.indexOf(G.me) + 1; const m = G.match;
  setTimeout(() => { if (m === G.match) endGame(winner === G.me); }, 900);
}
function gemsTick(dt) {
  for (const g of gems) { g.t += dt; g.mesh.rotation.y += dt * 2; g.mesh.position.y = 0.9 + Math.sin(g.t * 3) * 0.12; }
  if (G.rules !== 'gems' || G.mp || G.tut || G.over || G.t < 2.2) return;
  if ((G.gemSpawnT -= dt) <= 0) { G.gemSpawnT = GEM.SPAWN; if (gems.length < GEM.CAP) { const p = freeSpot(); addGem(p.x, p.z); } }
  for (const u of units) {
    if (!u.alive) { if (u.respawnT > 0 && (u.respawnT -= dt) <= 0) gemRespawn(u); else if (u === G.me && u.respawnT > 0) say('Back in ' + Math.ceil(u.respawnT) + '…', 0.25); continue; }
    u.prot = Math.max(0, u.prot - dt);
    for (let i = gems.length - 1; i >= 0; i--) if (Math.hypot(gems[i].x - u.x, gems[i].z - u.z) < 1.3) { scene.remove(gems[i].mesh); gems.splice(i, 1); u.gems++; u.gemsTot++; if (u === G.me) { sfx('gem', u.gems); buzz(12); if (u.gems === GEM.NEED - 3 || u.gems === GEM.NEED - 1) say(u.gems === GEM.NEED - 1 ? 'One more gem! Hold ' + GEM.HOLD + ' s to win' : (GEM.NEED - u.gems) + ' gems to go', 1.6); } else { if (G.me && Math.hypot(u.x - G.me.x, u.z - G.me.z) < 14) sfx('gem', 0); if (u.gems === GEM.NEED - 3 && G.me && G.me.alive) say(u.name + ' has ' + u.gems + ' gems!', 1.6); } }
  }
  const lead = units.filter(u => u.gems >= GEM.NEED).sort((a, b) => b.gems - a.gems)[0] || null;
  if (lead && G.hold && G.hold.u === lead) { G.hold.t += dt; const left = Math.ceil(GEM.HOLD - G.hold.t - 1e-6), n = G.hold.t > GEM.HOLD - 3 ? 2 : 1, k = Math.floor(G.hold.t * n); if (k !== G.hold.k) { G.hold.k = k; sfx('tick', n === 2 ? 1 : 0); } G.hold.left = left; }   // r4: one tick a second, two a second in the last 3 s
  else { G.hold = lead ? { u: lead, t: 0, k: 0 } : null; if (lead) sfx('hold'); if (lead) say(lead === G.me ? `You have ${GEM.NEED} gems! Survive ${GEM.HOLD}s!` : `${lead.name} has ${GEM.NEED} gems: knock them out!`, 2.2); }
  if (G.hold && G.hold.t >= GEM.HOLD) return gemEnd(G.hold.u);
  if (G.t >= GEM.TIME) gemEnd(units.slice().sort((a, b) => b.gems - a.gems || b.kills - a.kills)[0]);
}
function hitCrate(o) { if (o.k !== 'box') return; o.hp--; o.mesh.scale.setScalar(0.92 + o.hp * 0.027); if (o.hp <= 0) { scene.remove(o.mesh); puff(o.x, 1, o.z, 0xd9a05b, 18, 6, 0.7); dropCube(o.x, o.z, 'k' + o.i); blip(500, 0.3, 0.1, 'lp', 0.3); o.k = 'gone'; } }
function dropCube(x, z, id) { const m = new THREE.Mesh(cubeGeo, cubeMat); m.castShadow = true; m.position.set(x, 0.6, z); scene.add(m); cubes.push({ x, z, id, mesh: m, t: Math.random() * 6 }); }
function takeCube(u, i) { const c = cubes[i]; u.cubes++; if (owned(u)) u.hp += T.HP * T.CUBE_BOOST; scene.remove(c.mesh); cubes.splice(i, 1); puff(u.x, 1.5, u.z, 0x35e06f, 10, 3, 0.4); if (u === G.me) { blip(1800, 0.2, 0.1); say(`Power cube! +${Math.round(T.CUBE_BOOST * 100)}% HP & damage`, 1.4); } }

// ───────────────────────── AI
const isHidden = u => u.hidden && u.reveal <= 0;
function visibleTo(a, b) { const d = Math.hypot(a.x - b.x, a.z - b.z); if (d > T.SIGHT) return false; if (isHidden(b) && d > T.BUSH_SEE) return false; return true; }
function aiThink(u, dt) {
  const A_ = u.ai, sk = u.skill; A_.t -= dt; A_.st -= dt;
  if (A_.t <= 0) { A_.t = rnd(0.25, 0.6); let best = null, bd = 1e9; for (const v of units) { if (v === u || !v.alive || !visibleTo(u, v)) continue; const d = Math.hypot(u.x - v.x, u.z - v.z); if (d < bd) { bd = d; best = v; } } A_.tgt = best; A_.aimErr = rnd(-1, 1) * (1 - sk) * 0.35;
    A_.goal = null; if (!best) { if (G.rules === 'gems') { let gd = 1e9; for (const g of gems) { const d = Math.hypot(g.x - u.x, g.z - u.z); if (d < gd) { gd = d; A_.goal = g; } } } let cd = 1e9; if (!A_.goal) for (const c of cubes) { const d = Math.hypot(c.x - u.x, c.z - u.z); if (d < cd && d < 28) { cd = d; A_.goal = c; } } if (!A_.goal) { let od = 1e9; for (const o of obs) if (o.k === 'box' && o.hp > 0) { const d = Math.hypot(o.x - u.x, o.z - u.z); if (d < od) { od = d; A_.goal = o; } } } } }
  if (A_.st <= 0) { A_.st = rnd(0.6, 1.6); A_.strafe = Math.random() < 0.5 ? 1 : -1; }
  let mx = 0, mz = 0, aim = null;
  const toC = Math.hypot(u.x, u.z), safe = G.zone - 3;
  if (toC > safe) { mx = -u.x / toC; mz = -u.z / toC; }
  else if (A_.tgt) {
    const v = A_.tgt, dx = v.x - u.x, dz = v.z - u.z, d = Math.hypot(dx, dz) || 1, low = u.hp < maxHp(u) * 0.3 && v.hp > u.hp, want = low ? u.k.range + 3 : u.k.id === 'sniper' ? 12 : u.k.id === 'scatter' ? 4.5 : 7 + (1 - sk) * 3;
    const lead = d / T.BULLET_V; aim = Math.atan2(v.x + v.vx * lead - u.x, v.z + v.vz * lead - u.z) + A_.aimErr;
    const f = d > want + 1.5 ? 1 : d < want - 2 ? -1 : 0; mx = dx / d * f + (-dz / d) * A_.strafe * 0.8; mz = dz / d * f + (dx / d) * A_.strafe * 0.8;
    if (d < u.k.range - 1 && u.ammo >= 1 && Math.random() < dt * (3 + 5 * sk)) shoot(u, aim);
    if (d < u.k.sup.range - (u.k.sup.ring ? 0.5 : 2) && u.sup >= T.SUPER_NEED && Math.random() < dt * 2 * sk) sup(u, aim);
  } else if (A_.goal) { const g = A_.goal, dx = g.x - u.x, dz = g.z - u.z, d = Math.hypot(dx, dz) || 1; if (g.k === 'box') { aim = Math.atan2(dx, dz); if (d < 9) { mx = dx / d * (d > 4 ? 1 : 0); mz = dz / d * (d > 4 ? 1 : 0); if (u.ammo >= 1 && Math.random() < dt * 4) shoot(u, aim); } else { mx = dx / d; mz = dz / d; } } else { mx = dx / d; mz = dz / d; } }
  else { const a = Math.atan2(-u.x, -u.z) + Math.sin(G.t * 0.3 + u.idx) * 1.2; mx = Math.sin(a) * 0.6; mz = Math.cos(a) * 0.6; }
  // steer around obstacles ahead
  const m = Math.hypot(mx, mz); if (m > 0.01) { mx /= m; mz /= m; for (const o of obs) { if (o.k === 'bush') continue; const px = u.x + mx * 2, pz = u.z + mz * 2, rr = (o.k === 'box' ? 1.5 : o.r) + 0.8; if (Math.hypot(o.x - px, o.z - pz) < rr) { const tx = -mz, tz = mx; mx += tx * 1.2 * A_.strafe; mz += tz * 1.2 * A_.strafe; } } const mm = Math.hypot(mx, mz) || 1; mx /= mm; mz /= mm; }
  u.wx = mx * (0.85 + 0.15 * sk); u.wz = mz * (0.85 + 0.15 * sk); if (aim !== null) u.face = aim;
}

// ───────────────────────── input
// auto-aim (touch tap / super tap): nearest enemy I can see in range, led a little; else the nearest crate; else straight ahead
function autoAim(u, range = u.k.range + 1) {
  let best = null, bd = 1e9; for (const v of units) { if (v === u || !v.alive || !visibleTo(u, v)) continue; const d = Math.hypot(v.x - u.x, v.z - u.z); if (d < bd && d < range) { bd = d; best = v; } }
  if (best) { const lead = bd / T.BULLET_V; return Math.atan2(best.x + best.vx * lead - u.x, best.z + best.vz * lead - u.z); }
  for (const o of obs) if (o.k === 'box') { const d = Math.hypot(o.x - u.x, o.z - u.z); if (d < bd && d < range) { bd = d; best = o; } }
  return best ? Math.atan2(best.x - u.x, best.z - u.z) : u.face;
}
// aim assist for the mouse: a shot that is close (< ~13°) to a visible enemy in range goes straight at it
function assist(u, ang, cone = 0.23) { let best = null, bd = cone; for (const v of units) { if (v === u || !v.alive || !visibleTo(u, v)) continue; const d = Math.hypot(v.x - u.x, v.z - u.z); if (d > u.k.range + 1) continue; const lead = d / T.BULLET_V, a = Math.atan2(v.x + v.vx * lead - u.x, v.z + v.vz * lead - u.z); let da = Math.abs(Math.atan2(Math.sin(a - ang), Math.cos(a - ang))); if (da < bd) { bd = da; best = a; } } return best ?? ang; }
const playing = () => G.mode === 'play' && !G.paused && G.me && G.me.alive && G.t >= 2.2;
function doSuper(ang) { if (playing()) sup(G.me, ang ?? autoAim(G.me, G.me.k.sup.range + 1)); }
function setInput(kind) { if (G.input === kind) return; G.input = kind; showTouchUi(); menuChips(); }
addEventListener('keydown', e => {
  if (e.target.tagName === 'INPUT') return;
  if ((e.key === 'Enter' || e.key === ' ') && !e.repeat && $('end').classList.contains('on')) { e.preventDefault(); $('again').click(); return; }   // Enter/Space on results = play again setInput('mouse'); G.keys.add(e.code);
  if ((e.code === 'Space' || e.code === 'KeyE') && G.mode === 'play') { if (G.me) doSuper(G.me.face); e.preventDefault(); }
  if (e.code === 'KeyM') setMute(!A.mute);
  if ((e.code === 'Escape' || e.code === 'KeyP') && G.mode === 'play') setPause(!$('pause').classList.contains('on'));
});
addEventListener('keyup', e => G.keys.delete(e.code));
addEventListener('blur', () => { G.keys.clear(); G.mouse.down = false; releaseSticks(); if (G.mode === 'play') setPause(true); });
document.addEventListener('visibilitychange', () => { G.keys.clear(); if (document.hidden && G.mode === 'play') setPause(true); });
canvas.addEventListener('contextmenu', e => e.preventDefault());
// floating twin sticks: a touch on the left half becomes the MOVE stick where the finger lands, on the right half the AIM stick
const stick = { l: { el: $('sl'), id: null, ox: 0, oy: 0, x: 0, y: 0 }, r: { el: $('sr'), id: null, ox: 0, oy: 0, x: 0, y: 0, aiming: false } };
const SR = () => innerHeight < 520 ? 67 : 78;   // stick radius (bigger, owner)
function stickHome() { const pad = innerHeight < 520 ? 92 : 112; stick.l.hx = pad + 10; stick.l.hy = innerHeight - pad; stick.r.hx = innerWidth - pad - 10; stick.r.hy = innerHeight - pad; for (const s of [stick.l, stick.r]) if (s.id === null) placeStick(s, s.hx, s.hy, 0, 0, true); }
function placeStick(s, x, y, kx, ky, idle) { s.el.style.left = x + 'px'; s.el.style.top = y + 'px'; s.el.firstChild.style.transform = `translate(${kx}px,${ky}px)`; s.el.classList.toggle('idle', !!idle); }
function showTouchUi() { const on = G.input === 'touch' && G.mode === 'play'; for (const s of [stick.l, stick.r]) s.el.style.display = on ? 'block' : 'none'; $('tsup').style.display = on ? 'block' : 'none'; $('dsk').style.display = !on && G.mode === 'play' ? 'flex' : 'none'; $('pbtn').style.display = G.mode === 'play' ? 'block' : 'none'; $('mbtn').style.display = G.mode === 'play' ? 'block' : 'none'; if (on) stickHome(); }
function stickMove(s, e) { const R = SR(), dx = e.clientX - s.ox, dy = e.clientY - s.oy, d = Math.hypot(dx, dy), m = Math.min(1, d / R); s.x = d ? dx / d * m : 0; s.y = d ? dy / d * m : 0; placeStick(s, s.ox, s.oy, s.x * R * 0.64, s.y * R * 0.64); /* at full push the knob edge reaches the outer red FIRE circle */ }
function releaseSticks() { for (const s of [stick.l, stick.r]) { s.id = null; s.x = s.y = 0; s.aiming = false; } G.aimPreview = null; if (G.input === 'touch') stickHome(); }
canvas.addEventListener('pointerdown', e => {
  audioInit();
  if (e.pointerType === 'mouse') { setInput('mouse'); if (e.button === 2) { if (G.me) doSuper(G.me.face); return; } G.mouse.down = true; G.mouse.px = e.clientX; G.mouse.py = e.clientY; return; }
  setInput('touch'); if (G.mode !== 'play' || G.paused) return;
  const near = k => Math.hypot(e.clientX - k.hx, e.clientY - k.hy) < SR() * 1.9, s = near(stick.l) ? stick.l : near(stick.r) ? stick.r : null; if (!s) return;   // a new finger always takes the stick over (a lost 'finger up' used to leave it dead)
  s.id = e.pointerId; s.ox = s.hx; s.oy = s.hy; s.x = s.y = 0; s.aiming = false; s.t0 = performance.now(); canvas.setPointerCapture(e.pointerId); placeStick(s, s.ox, s.oy, 0, 0, false);
});
canvas.addEventListener('pointermove', e => {
  if (e.pointerType === 'mouse') { G.mouse.px = e.clientX; G.mouse.py = e.clientY; return; }
  for (const s of [stick.l, stick.r]) if (e.pointerId === s.id) { stickMove(s, e); if (s === stick.r) s.aiming = Math.hypot(s.x, s.y) > 0.15; }
});
function touchUp(e) {
  if (e.pointerType === 'mouse') { G.mouse.down = false; return; }
  for (const s of [stick.l, stick.r]) if (e.pointerId === s.id) {
    if (s === stick.r) s.el.classList.remove('fire');   // lifting the thumb just stops: no tap / release shot
    s.id = null; s.x = s.y = 0; s.aiming = false; placeStick(s, s.hx, s.hy, 0, 0, true);
  }
}
addEventListener('pointerup', touchUp); addEventListener('pointercancel', touchUp); canvas.addEventListener('lostpointercapture', touchUp);
{ // SUPER button: tap = auto-aim at the nearest enemy, drag = aim it yourself, release = fire
  const b = $('tsup'), st = { id: null, x: 0, y: 0 };
  b.addEventListener('pointerdown', e => { e.preventDefault(); audioInit(); st.id = e.pointerId; st.x = st.y = 0; b.setPointerCapture(e.pointerId); });
  b.addEventListener('pointermove', e => { if (e.pointerId !== st.id) return; const r = b.getBoundingClientRect(); st.x = e.clientX - (r.left + r.width / 2); st.y = e.clientY - (r.top + r.height / 2); G.aimPreview = Math.hypot(st.x, st.y) > 24 && G.me ? { a: screenDir(G.me, st.x, st.y), sup: true } : null; });
  const up = e => { if (e.pointerId !== st.id) return; st.id = null; G.aimPreview = null; doSuper(Math.hypot(st.x, st.y) > 24 && G.me ? screenDir(G.me, st.x, st.y) : undefined); };
  b.addEventListener('pointerup', up); b.addEventListener('pointercancel', e => { st.id = null; G.aimPreview = null; });
}
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hit = new THREE.Vector3(), aimPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -1.2), _sp = new THREE.Vector3();
function screenDir(u, dx, dy) { // the world angle whose on-screen direction from the player is (dx, dy)
  const d = Math.hypot(dx, dy) || 1; _sp.set(u.x, 1.2, u.z).project(cam); const sx = (_sp.x * 0.5 + 0.5) * innerWidth + dx / d * 120, sy = (-_sp.y * 0.5 + 0.5) * innerHeight + dy / d * 120;
  ndc.set(sx / innerWidth * 2 - 1, -(sy / innerHeight) * 2 + 1); ray.setFromCamera(ndc, cam); return ray.ray.intersectPlane(aimPlane, hit) ? Math.atan2(hit.x - u.x, hit.z - u.z) : Math.atan2(dx, dy); }
function playerInput(u) {
  let mx = (G.keys.has('KeyD') || G.keys.has('ArrowRight') ? 1 : 0) - (G.keys.has('KeyA') || G.keys.has('ArrowLeft') ? 1 : 0), mz = (G.keys.has('KeyS') || G.keys.has('ArrowDown') ? 1 : 0) - (G.keys.has('KeyW') || G.keys.has('ArrowUp') ? 1 : 0);
  if (stick.l.id !== null) { const m0 = Math.hypot(stick.l.x, stick.l.y); if (m0 > 0.05) { const a = screenDir(u, stick.l.x, stick.l.y); mx = Math.sin(a) * m0; mz = Math.cos(a) * m0; } else mx = mz = 0; }
  // camera looks toward -z, so screen-up = -z: matches W
  const m = Math.hypot(mx, mz); if (m > 1) { mx /= m; mz /= m; } u.wx = mx; u.wz = mz;
  let aim = null;
  if (G.input === 'touch') { const firing = stick.r.id !== null && Math.hypot(stick.r.x, stick.r.y) >= T.FIRE_ZONE; stick.r.el.classList.toggle('fire', firing);
    if (stick.r.id !== null && stick.r.aiming) { aim = assist(u, screenDir(u, stick.r.x, stick.r.y), T.TOUCH_ASSIST); G.aimPreview = { a: aim, fire: firing }; if (firing) autoShoot(u, aim); } /* touch auto-aim: an enemy within ~26° of the stick gets the aim (the line snaps to it) */ else if (!G.aimPreview || !G.aimPreview.sup) G.aimPreview = null; }
  else if (G.mouse.px !== undefined) { ndc.set(G.mouse.px / innerWidth * 2 - 1, -(G.mouse.py / innerHeight) * 2 + 1); ray.setFromCamera(ndc, cam); if (ray.ray.intersectPlane(plane, hit)) aim = Math.atan2(hit.x - u.x, hit.z - u.z); if (aim !== null && (G.mouse.down || G.keys.has('KeyF'))) shoot(u, assist(u, aim)); }
  if (aim !== null) u.face = aim;
  else if (m > 0.2) u.face = Math.atan2(mx, mz);
}

// ───────────────────────── screens: menu, how to play, pause, end
const HOW = {
  en: { mouse: [['🏃', '<b>Move</b>: W A S D or the arrow keys.'], ['🎯', '<b>Aim</b> with the mouse, <b>click</b> (or hold) to shoot. You have <b>6 shots</b> (yellow bars under you); they reload by themselves. A shot that <b>misses</b> comes back to you.'], ['⭐', '<b>SUPER</b>: hitting enemies charges it (purple bar). When it glows press <b>Space</b>, <b>E</b> or <b>right-click</b>: 7 bullets at once!'], ['📦', 'Break <b>crates</b> for green <b>power cubes</b>: each one = +10% HP and damage. Knocked-out brawlers drop theirs too.'], ['🌿', 'Stand in a <b>bush</b> to hide: enemies only see you up close. Shooting shows you for a moment.'], ['☠️', 'The red <b>storm</b> closes in after 12 s. Stay inside the circle or you lose HP fast.'], ['❤️', 'Don\'t shoot and don\'t get hit for 3 s and your <b>HP heals</b>.'], ['🏆', '<b>Last brawler standing wins.</b> Esc = pause, M = mute.']],
    touch: [['👈', '<b>Left joystick</b> (bottom left): drag = <b>move</b>.'], ['👉', '<b>Right joystick</b> (bottom right) has 2 rings. <b>Inner ring</b> = only <b>aim</b> (you see a line). Push to the <b>outer red ring</b> = it <b>keeps shooting</b> that way. Pull back in a little = stop (move and aim without wasting shots).'], ['🔫', 'You have <b>6 shots</b> (yellow bars under you); they reload by themselves. A shot that <b>misses</b> comes back to you.'], ['⭐', '<b>SUPER</b> button fills when you hit enemies. Tap = auto-aim, or drag from it to aim. 7 bullets at once!'], ['📦', 'Break <b>crates</b> for green <b>power cubes</b>: +10% HP and damage each.'], ['🌿', 'Hide in <b>bushes</b>. Stay inside the circle: the red <b>storm</b> hurts. Not shooting for 3 s heals you.'], ['🏆', '<b>Last brawler standing wins.</b> ⏸ top right = pause.']] },
  hi: { mouse: [['🏃', '<b>चलना</b>: W A S D या ऐरो की।'], ['🎯', '<b>माउस</b> से निशाना, <b>क्लिक</b> (या दबाकर रखो) = गोली। <b>6 गोलियाँ</b> हैं (नीचे पीली पट्टियाँ), अपने आप भर जाती हैं। जो गोली <b>किसी को नहीं लगी</b>, वो वापस मिल जाती है।'], ['⭐', '<b>SUPER</b>: दुश्मन को मारने से भरता है (बैंगनी पट्टी)। चमके तो <b>Space</b>, <b>E</b> या <b>राइट-क्लिक</b>: एक साथ 7 गोलियाँ!'], ['📦', '<b>लकड़ी के बक्से</b> तोड़ो, हरा <b>पावर क्यूब</b> मिलेगा: हर एक = +10% HP और डैमेज।'], ['🌿', '<b>झाड़ी</b> में छिपो: दुश्मन पास आकर ही देख पाएगा। गोली चलाओगे तो थोड़ी देर दिख जाओगे।'], ['☠️', '12 सेकंड बाद लाल <b>तूफ़ान</b> अंदर आता है। गोले के अंदर रहो, वरना HP तेज़ी से घटेगा।'], ['❤️', '3 सेकंड तक न गोली चलाओ न चोट खाओ तो <b>HP वापस भरता</b> है।'], ['🏆', '<b>जो आख़िर तक बचे वही जीते।</b> Esc = रोकें, M = आवाज़ बंद।']],
    touch: [['👈', '<b>बायाँ जॉयस्टिक</b> (नीचे बाएँ): खींचो = <b>चलना</b>।'], ['👉', '<b>दायाँ जॉयस्टिक</b> (नीचे दाएँ) में 2 घेरे हैं। <b>अंदर वाला घेरा</b> = सिर्फ़ <b>निशाना</b> (लाइन दिखेगी)। <b>बाहर लाल घेरे</b> तक खींचो = उस तरफ़ <b>लगातार गोलियाँ</b>। थोड़ा अंदर लाओ = गोली बंद (गोलियाँ बर्बाद नहीं होंगी)।'], ['🔫', '<b>6 गोलियाँ</b> हैं (नीचे पीली पट्टियाँ), अपने आप भर जाती हैं। जो गोली <b>किसी को नहीं लगी</b>, वो वापस मिल जाती है।'], ['⭐', '<b>SUPER</b> बटन दुश्मन को मारने से भरता है। टैप = अपने आप निशाना, या बटन से खींचकर निशाना। एक साथ 7 गोलियाँ!'], ['📦', '<b>बक्से</b> तोड़ो, हरा <b>पावर क्यूब</b> लो: हर एक = +10% HP और डैमेज।'], ['🌿', '<b>झाड़ी</b> में छिपो। गोले के अंदर रहो: लाल <b>तूफ़ान</b> चोट देता है। 3 सेकंड गोली न चलाओ तो HP भरता है।'], ['🏆', '<b>जो आख़िर तक बचे वही जीते।</b> ऊपर दाएँ ⏸ = रोकें।']] },
};
let lang = localStorage.getItem('ba-lang') || ((navigator.language || '').startsWith('hi') ? 'hi' : 'en'), afterHow = null;
function renderHow() { const k = G.input === 'touch' ? 'touch' : 'mouse'; $('steps').innerHTML = HOW[lang][k].map(([i, t]) => `<div class="step"><span class="ic">${i}</span>${t}</div>`).join(''); for (const b of document.querySelectorAll('.lang button')) b.classList.toggle('on', b.dataset.l === lang); }
function showHow(then) { afterHow = then || null; renderHow(); $('how').classList.add('on'); }
for (const b of document.querySelectorAll('.lang button')) b.onclick = () => { lang = b.dataset.l; localStorage.setItem('ba-lang', lang); renderHow(); };
$('howok').onclick = () => { $('how').classList.remove('on'); localStorage.setItem('ba-how', '1'); const f = afterHow; afterHow = null; if (f) f(); };
$('howbtn').onclick = () => showHow();
function setPause(p) { if (G.mode !== 'play') p = false; G.paused = p && !G.mp;   /* online the match cannot stop: the menu just opens over it */ $('pause').classList.toggle('on', p); if (p) { G.keys.clear(); G.mouse.down = false; releaseSticks(); } }
$('mbtn').onclick = () => { audioInit(); setMute(!A.mute); }; setMute(A.mute); $('pbtn').onclick = () => setPause(true); $('resume').onclick = () => setPause(false);
$('phow').onclick = () => { $('pause').classList.remove('on'); showHow(() => $('pause').classList.add('on')); };
$('quit').onclick = () => { setPause(false); if (G.mp) { leaveRoom(); lobbyUi(); } toMenu(); };
function toMenu() { G.tut = null; tutMark.visible = false; $('tut').style.display = 'none'; G.match++; G.mode = 'menu'; for (const id of ['end', 'pause']) $(id).classList.remove('on'); $('menu').style.display = 'flex'; $('top').style.display = 'none'; $('msg').style.display = 'none'; $('warn').style.display = 'none'; $('back').style.display = ''; showTouchUi(); menuChips(); }
$('again').onclick = () => { $('end').classList.remove('on'); $('again').textContent = '↻ PLAY AGAIN'; if (G.mp) { $('online').classList.add('on'); lobbyUi(); return; } startGame(); };   // online: back to the room's lobby (the match goes on underneath)
$('tomenu').onclick = () => { if (G.mp) { leaveRoom(); lobbyUi(); } toMenu(); };

// ───────────────────────── flow
function startGame(on) {   // on = an online match from the room ({ roster, seed, in }), or nothing for a match against bots
  G.tut = null; tutMark.visible = false; $('tut').style.display = 'none'; if (!on && G.mp) leaveRoom();
  for (const u of units) disposeBrawler(u.mesh); units.length = 0; for (const b of bullets) scene.remove(b.mesh); bullets.length = 0; for (const c of cubes) scene.remove(c.mesh); cubes.length = 0; pops.length = 0; clearGems();
  const n = on ? on.roster.length : clamp(+$('nbots').value || 7, 3, 9) + 1, sk = +$('skill').value; spawns.length = 0;
  for (let i = 0; i < n; i++) { const a = i / n * 6.283 + 0.3; spawns.push({ x: Math.sin(a) * (T.R - 5), z: Math.cos(a) * (T.R - 5) }); }
  rng = on ? mulberry(on.seed) : Math.random; build(); rng = Math.random;
  const name = ($('name').value || 'You').slice(0, 12); localStorage.setItem('ba-name', name);
  G.rules = on ? 'classic' : $('rules').value; const myKit = on ? 'blaster' : $('kit').value; localStorage.setItem('ba-kit', myKit); localStorage.setItem('ba-rules', G.rules);
  const names = ['Rico', 'Shelly', 'Colt', 'Poco', 'Bull', 'Nita', 'Jessie', 'Brock', 'Dyna'];
  G.byId = new Map();
  if (on) { for (const r of on.roster) { const u = newUnit(r.name, r.color, !!r.bot, r.skill); u.uid = r.id; G.byId.set(r.id, u); if (r.id === G.mp.id) G.me = u; } setOwners(); }
  else { G.me = newUnit(name, 0, false, 0.75, myKit); for (let i = 1; i < n; i++) newUnit(names[(i - 1) % names.length], i, true, sk * rnd(0.85, 1.05), KIT_IDS[Math.random() * 3 | 0]); }
  units.forEach((u, i) => { u.x = u.tx = spawns[i].x; u.z = u.tz = spawns[i].z; u.face = Math.atan2(-u.x, -u.z); });
  if (G.rules === 'gems') for (let i = 0; i < 4; i++) { const a = i / 4 * 6.283 + 0.8; addGem(Math.sin(a) * 6, Math.cos(a) * 6); }
  G.match++; G.t = on ? 2.2 - on.in / 1000 : 0; G.zone = T.ZONE0; G.over = false; G.paused = false; G.killFeed = []; hitDirs.length = 0; G.mode = 'play'; G.aimPreview = null; camLook.set(G.me.x, 0, G.me.z);
  $('menu').style.display = 'none'; $('top').style.display = 'block'; $('back').style.display = 'none'; audioInit(); showTouchUi();
  if (G.rules === 'gems' && !on) { const n = +localStorage.getItem('ba-gemcoach') || 0; if (n < 3) { localStorage.setItem('ba-gemcoach', n + 1); say('Grab gems · hold 10 to win · knock out the holder to take theirs', 4); } }   // coach line for the first 3 Gem Rush matches
}
function endGame(win) {
  if (G.mode !== 'play') return;
  G.mode = 'end'; showTouchUi(); $('msg').style.display = 'none'; $('warn').style.display = 'none';
  const me = G.me, n = units.length, surv = Math.round(me.alive ? G.t : me.deathT || G.t);
  $('endt').innerHTML = win ? '🏆 <span>VICTORY!</span>' : `You placed <span>#${G.rank}</span>`;
  $('ends').textContent = win ? 'Last brawler standing!' : G.rank <= 3 ? 'So close! Top 3.' : 'Tip: hide in bushes, break crates early, stay inside the zone.';
  $('endst').innerHTML = [['#' + G.rank + '/' + n, 'rank'], [me.kills, 'knock-outs'], [me.cubes, 'power cubes'], [Math.round(me.dmgDone), 'damage'], [surv + 's', 'survived']].map(([v, l]) => `<div><b>${v}</b><small>${l}</small></div>`).join('');
  if (G.rules === 'gems') { $('ends').textContent = win ? 'Most gems when it counted!' : 'Knock out the gem holder and grab their gems.'; $('endst').innerHTML = [['#' + G.rank + '/' + n, 'rank'], [me.gemsTot, 'gems'], [me.kills, 'knock-outs'], [Math.round(me.dmgDone), 'damage']].map(([v, l]) => `<div><b>${v}</b><small>${l}</small></div>`).join(''); }
  const best = +(localStorage.getItem('ba-best') || 99); if (G.rank < best) localStorage.setItem('ba-best', G.rank);
  if (G.rules === 'gems' && !G.mp) { try { const k = 'ba-gemrec', r = JSON.parse(localStorage.getItem(k) || '{"w":0,"g":0}'); r.g++; if (win) r.w++; localStorage.setItem(k, JSON.stringify(r)); G.gemRec = `Gem Rush: ${r.w} win${r.w === 1 ? '' : 's'} in ${r.g}`; } catch (e) { G.gemRec = ''; } }
  if (G.rules === 'gems' && !G.mp) { const gb = +(localStorage.getItem('ba-gembest') || 0); if (me.gemsTot > gb) { localStorage.setItem('ba-gembest', me.gemsTot); if (gb > 0) $('ends').textContent = '⭐ New best: ' + me.gemsTot + ' gems (was ' + gb + ')'; else $('ends').textContent += ' First record: ' + me.gemsTot + ' gems.'; } else $('ends').textContent += ' Your best: ' + gb + ' gems.'; }
  if (G.rules === 'gems' && !G.mp && G.gemRec) $('ends').textContent += ' · ' + G.gemRec;
  if (G.mp) $('again').textContent = '🌐 BACK TO ROOM';
  $('end').classList.add('on'); G.msgT = 0;
}

// ───────────────────────── ONLINE ROOMS (server: brawl/room.js on the depth-brawl Worker; the same design as Sculta Racer's rooms)
// Every brawler has one owner client: you own yours, the host also owns the bots. The owner moves it, takes the hits on it
// and reports its knock-out; everybody else just shows it. Shots are sent as (origin, angles) so all clients fly the same bullets.
const owned = u => !G.mp || !!u.own;
const SERVER = new URLSearchParams(location.search).get('server') || (location.hostname.endsWith('github.io') ? 'depth-brawl.temp66081.workers.dev' : location.host);
function net(m) { const mp = G.mp; if (mp && mp.ws.readyState === 1) mp.ws.send(JSON.stringify(m)); }
function setOwners() { if (!G.mp) return; for (const u of units) u.own = u.bot ? G.mp.host === G.mp.id : u.uid === G.mp.id; }
function remoteTick(u, dt) {   // smooth a remote brawler toward its last reported spot (plus a little of its speed)
  const k = 1 - Math.exp(-14 * dt), ex = Math.min(0.12, (performance.now() - (u.rt || 0)) / 1000);
  u.x += (u.tx + u.vx * ex - u.x) * k; u.z += (u.tz + u.vz * ex - u.z) * k;
  u.hidden = obs.some(o => o.k === 'bush' && Math.hypot(u.x - o.x, u.z - o.z) < o.r); u.reveal = Math.max(0, u.reveal - dt); u.flash = Math.max(0, u.flash - dt);
}
function remoteHit(v, b) {   // my bullet hit someone whose HP lives on another client: effects + my super charge, no HP change here
  v.flash = 0.18; puff(v.x, 1.3, v.z, 0xff4040, 4, 3, 0.35);
  if (b.owner === G.me) { G.me.sup = Math.min(T.SUPER_NEED, G.me.sup + b.dmg * 0.9); G.me.dmgDone += b.dmg; pops.push({ x: v.x + rnd(-0.3, 0.3), z: v.z, y: 2.9, t: 0.9, txt: String(Math.round(b.dmg)), c: '#ffffff' }); }
  else if (owned(b.owner)) b.owner.sup = Math.min(T.SUPER_NEED, b.owner.sup + b.dmg * 0.9);
}
let netT = 0;
function netTick() {   // ~15 reports a second about the brawlers this client owns
  const mp = G.mp; if (!mp || !mp.live || G.t < 1.5) return; const now = performance.now(); if (now - netT < 66) return; netT = now;
  const u = units.filter(x => x.own && x.alive && !x.dying).map(x => [x.uid, +x.x.toFixed(2), +x.z.toFixed(2), +x.face.toFixed(2), Math.max(0, Math.round(x.hp)), x.cubes]);
  if (u.length) net({ t: 's', u });
}
function onNet(m) {
  const mp = G.mp; if (!mp) return;
  if (m.t === 'welcome') { mp.id = m.id; mp.host = m.host; mp.tries = 0; localStorage.setItem('ba-seat', JSON.stringify({ code: mp.code, id: m.id, key: m.key }));
    const M = m.match;
    if (M && M.inMatch) { if (G.byId && mp.matchId === M.matchId && (G.mode === 'play' || G.mode === 'end')) { mp.live = true; setOwners(); say('Reconnected ✔', 1.2); } else rejoinMatch(M); }   // a short drop: the match never stopped here, just carry on
    else { if (mp.live) { mp.live = false; if (G.mode === 'play') toMenu(); } if (M) mp.note = 'A match is running: you join the next one.'; } }
  else if (m.t === 'lobby') { mp.lobby = m; mp.host = m.host; if (m.phase === 'lobby') mp.note = ''; setOwners(); }
  else if (m.t === 'error') mp.note = m.msg;
  else if (m.t === 'start') { if (!m.roster.some(r => r.id === mp.id)) return; mp.live = true; mp.host = m.host; mp.matchId = m.matchId; mp.t0 = performance.now() + m.in; mp.note = ''; $('online').classList.remove('on'); $('end').classList.remove('on'); $('menu').style.display = 'none'; startGame(m); }
  else if (m.t === 'host') { mp.host = m.host; setOwners(); if (mp.host === mp.id && mp.live) say('You run the bots now', 1.5); }
  else if (!mp.live || !G.byId) { /* not in this match */ }
  else if (m.t === 's') { for (const r of m.u) { const u = G.byId.get(r[0]); if (!u || u.own || !u.alive) continue; const now = performance.now(), dt = Math.max(0.03, (now - (u.rt || now - 66)) / 1000); u.vx = (r[1] - u.tx) / dt; u.vz = (r[2] - u.tz) / dt; if (Math.hypot(u.vx, u.vz) > 15) u.vx = u.vz = 0; u.tx = r[1]; u.tz = r[2]; u.face = r[3]; u.hp = r[4]; u.cubes = r[5]; u.rt = now; } }
  else if (m.t === 'f') { const u = G.byId.get(m.id); if (!u || u.own) return; spawnBullets(u, m.x, m.z, m.a, m.a.length > 1 ? 1.1 : 1, m.a.length > 1 ? T.RANGE + 2 : T.RANGE); u.face = m.a[m.a.length >> 1]; u.lastShot = G.t; u.reveal = T.REVEAL; blip(1500, 0.07, 0.04, 'bp', 0, u); }
  else if (m.t === 'hit') { const v = G.byId.get(m.v); if (v && v.own && v.alive) hurt(v, m.d, G.byId.get(m.by) || null); }
  else if (m.t === 'box') { const o = crates[m.i]; if (o) hitCrate(o); }
  else if (m.t === 'cube') { const u = G.byId.get(m.id), i = cubes.findIndex(c => c.id === m.c); if (i >= 0 && u) takeCube(u, i); else if (i >= 0) { scene.remove(cubes[i].mesh); cubes.splice(i, 1); } }
  else if (m.t === 'dead') { const v = G.byId.get(m.id); if (v && v.alive) { if (!v.own) { v.x = v.tx; v.z = v.tz; } die(v, m.by ? G.byId.get(m.by) : null, { x: m.x, z: m.z, n: m.n, rank: m.rank }); } }
  else if (m.t === 'over') { mp.live = false; if (G.mode === 'play' && G.me && G.me.alive) { G.rank = 1; G.over = true; endGame(true); } }
  lobbyUi();
}
function connect(code) {
  if (G.mp) leaveRoom();
  G.mp = { ws: null, code, id: null, host: null, lobby: null, live: false, note: 'Connecting…', tries: 0, rtt: 0 }; openWs(G.mp);
  history.replaceState(null, '', '?room=' + code); lobbyUi();
}
function openWs(mp) {   // also used to come back after a dropped connection (phone slept, network blip): the room keeps your brawler 25 s
  const name = ($('name').value || 'Brawler').slice(0, 12); localStorage.setItem('ba-name', name);
  const ws = mp.ws = new WebSocket((/^(localhost|127\.)/.test(SERVER) ? 'ws://' : 'wss://') + SERVER + '/room/' + mp.code);
  let seat = null; try { seat = JSON.parse(localStorage.getItem('ba-seat') || 'null'); } catch { /* */ }
  ws.onopen = () => { if (mp.ws !== ws) return; mp.note = ''; ws.send(JSON.stringify({ t: 'join', name, resume: seat && seat.code === mp.code ? { id: seat.id, key: seat.key } : null }));
    clearInterval(mp.ping); mp.lastPong = performance.now();
    mp.ping = setInterval(() => {   // heartbeat: no answer for 7 s (or stuck 'closing') = the connection is dead even if the browser has not noticed yet
      if (mp.ws !== ws) return clearInterval(mp.ping);
      if (ws.readyState > 1 || performance.now() - mp.lastPong > 7000) { ws.onclose = null; ws.onmessage = null; try { ws.close(); } catch { /* */ } lost(mp, ws); return; }
      mp.pingAt = performance.now(); ws.send('ping'); }, 2500); lobbyUi(); };
  ws.onmessage = e => { if (mp.ws !== ws) return; mp.lastPong = performance.now(); if (e.data === 'pong') { mp.rtt = Math.round(performance.now() - mp.pingAt); return; } let m; try { m = JSON.parse(e.data); } catch { return; } try { onNet(m); } catch (er) { report(er); } };
  ws.onclose = () => lost(mp, ws);
}
function lost(mp, ws) {
    if (mp.ws !== ws || G.mp !== mp) return; clearInterval(mp.ping);
    if (mp.id && mp.tries < 10) { mp.tries++; if (mp.live) say('Connection lost: reconnecting…', 2.5); mp.note = 'Reconnecting…'; lobbyUi(); setTimeout(() => { if (G.mp === mp && mp.ws === ws) openWs(mp); }, Math.min(4000, 600 * mp.tries)); return; }
    G.mp = null; if (mp.live && G.mode === 'play') toMenu(); $('online').classList.add('on'); lobbyUi(); $('onote').textContent = mp.id ? 'Disconnected from the room.' : 'Could not connect to the room.';
}
function rejoinMatch(M) {   // the page was reloaded / opened again during our match: rebuild it from what the room remembers
  const mp = G.mp; mp.live = true; mp.host = M.host; mp.matchId = M.matchId; mp.t0 = performance.now() - M.since; mp.note = '';
  $('online').classList.remove('on'); $('end').classList.remove('on'); $('menu').style.display = 'none';
  startGame({ roster: M.roster, seed: M.seed, in: -M.since });
  for (const [i, n] of Object.entries(M.boxes || {})) for (let k = 0; k < n; k++) if (crates[i]) hitCrate(crates[i]);
  for (const d of M.deaths || []) { const v = G.byId.get(d.id); if (v && v.alive) die(v, d.by ? G.byId.get(d.by) : null, d); }
  for (const c of M.taken || []) { const i = cubes.findIndex(q => q.id === c); if (i >= 0) { scene.remove(cubes[i].mesh); cubes.splice(i, 1); } }
  for (const [id, p] of Object.entries(M.pos || {})) { const u = G.byId.get(id); if (u && u.alive) { u.x = u.tx = p.x; u.z = u.tz = p.z; u.hp = p.hp; u.cubes = p.cubes; } }
  if (G.me) camLook.set(G.me.x, 0, G.me.z); say('Back in the match!', 1.6);
}
function leaveRoom() { const mp = G.mp; if (!mp) return; G.mp = null; mp.ws.onclose = null; try { mp.ws.send(JSON.stringify({ t: 'bye' })); mp.ws.close(1000); } catch { /* */ } clearInterval(mp.ping); history.replaceState(null, '', location.pathname); for (const u of units) u.own = false; }
function lobbyUi() {
  const mp = G.mp, L = mp && mp.lobby, inRoom = !!(mp && mp.id);
  $('ojoin').style.display = inRoom ? 'none' : 'flex'; $('oroom').style.display = inRoom ? 'flex' : 'none';
  if (!inRoom) { if (mp) $('onote').textContent = mp.note; return; }
  const host = mp.host === mp.id, playing = L && L.phase === 'playing';
  $('ocode').textContent = mp.code;
  $('oplayers').innerHTML = (L ? L.players : []).map(p => `<span style="border-color:#${COLORS[p.color % COLORS.length].toString(16).padStart(6, '0')}">${p.id === L.host ? '👑 ' : ''}${p.name.replace(/[<>&]/g, '')}${p.id === mp.id ? ' (you)' : ''}</span>`).join('');
  $('ostart').style.display = host && !playing ? '' : 'none'; $('obots').parentElement.style.display = host && !playing ? '' : 'none';
  $('onote').textContent = mp.note || (playing ? (mp.live ? 'Match running…' : 'A match is running: you join the next one.') : host ? 'You are the host: press START when everyone is in.' : 'Waiting for the host to start…') + (L && L.last ? `  ·  Last winner: ${L.last.name.replace(/[<>&]/g, '')} 🏆` : '');
}
$('onl').onclick = () => { audioInit(); $('online').classList.add('on'); lobbyUi(); };
$('ocreate').onclick = () => { const a = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; let c = ''; for (let i = 0; i < 5; i++) c += a[Math.random() * a.length | 0]; connect(c); };
$('ojoinb').onclick = () => { const c = $('ocodein').value.trim().toUpperCase(); if (/^[A-Z0-9]{3,12}$/.test(c)) connect(c); else $('onote').textContent = 'Enter a room code (3–12 letters / numbers).'; };
$('ostart').onclick = () => net({ t: 'start', bots: +$('obots').value, skill: +$('skill').value });
$('oleave').onclick = () => { leaveRoom(); lobbyUi(); $('onote').textContent = ''; };
$('oclose').onclick = () => $('online').classList.remove('on');
$('ocopy').onclick = () => { const url = location.origin + location.pathname + '?room=' + (G.mp ? G.mp.code : ''); (navigator.clipboard ? navigator.clipboard.writeText(url) : Promise.reject()).then(() => { $('ocopy').textContent = '✔ Copied'; }, () => { $('ocopy').textContent = url; }); setTimeout(() => { $('ocopy').textContent = '🔗 Copy invite link'; }, 2500); };
{ const q = new URLSearchParams(location.search).get('room'); if (q && /^[A-Za-z0-9]{3,12}$/.test(q)) { $('ocodein').value = q.toUpperCase(); $('online').classList.add('on'); $('onote').textContent = 'Room code filled in: type your name on the menu if you like, then JOIN.'; } }

for (const [id, k] of [['fvib', 'vib'], ['fshake', 'shake']]) { const b = $(id); if (!b) continue; const show = () => { b.classList.toggle('off', !FEEL[k]); b.textContent = (k === 'vib' ? '📳 Vibrate: ' : '💥 Shake: ') + (FEEL[k] ? 'ON' : 'OFF'); }; show(); b.onclick = () => { FEEL[k] = !FEEL[k]; localStorage.setItem('ba-' + k, FEEL[k] ? '1' : '0'); show(); if (k === 'vib' && FEEL.vib) buzz(40); }; }
$('play').onclick = () => { audioInit(); if (!localStorage.getItem('ba-how')) showHow(startGame); else startGame(); };
$('name').value = localStorage.getItem('ba-name') || ''; $('kit').value = KITS[localStorage.getItem('ba-kit')] ? localStorage.getItem('ba-kit') : 'blaster'; $('rules').value = RULES[localStorage.getItem('ba-rules')] ? localStorage.getItem('ba-rules') : 'classic';
function menuChips() { const best = localStorage.getItem('ba-best'); $('ctl').innerHTML = (G.input === 'touch' ? '<span><b>Left</b> joystick: move</span><span><b>Right</b> joystick: drag aim · lift = shoot</span><span><b>Tap</b> it = auto-aim</span>' : '<span><b>WASD</b> move</span><span><b>Mouse</b> aim · <b>click</b> shoot</span><span><b>Space</b> super</span><span><b>Esc</b> pause</span>') + (best ? `<span>🏆 best: <b>#${best}</b></span>` : ''); }
menuChips();

// ───────────────────────── PRACTICE: a guided tutorial, phone or mouse wording, one task at a time
const tutMark = new THREE.Mesh(new THREE.RingGeometry(1.1, 1.6, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffd23f, transparent: true, opacity: 0.9, depthWrite: false })); tutMark.position.y = 0.06; tutMark.visible = false; scene.add(tutMark);
const TUT = [
  { mouse: 'Walk to the <b>yellow circle</b>: keys <b>W A S D</b> (or arrows).', touch: 'Walk to the <b>yellow circle</b>: drag the <b>LEFT joystick</b> (bottom left).',
    hi_m: '<b>पीले गोले</b> तक चलो: <b>W A S D</b> (या ऐरो) दबाओ।', hi_t: '<b>पीले गोले</b> तक चलो: <b>बायाँ जॉयस्टिक</b> (नीचे बाएँ) खींचो।',
    setup: () => { G.tut.goal = { x: 0, z: -9 }; }, done: me => Math.hypot(me.x - G.tut.goal.x, me.z - G.tut.goal.z) < 1.6 },
  { mouse: 'Break the <b>crate</b>: point the <b>mouse</b> at it and <b>click</b> (3 hits).', touch: 'Break the <b>crate</b>: push the <b>RIGHT joystick</b> towards it all the way to the <b>red outer ring</b> = it keeps shooting.',
    hi_m: '<b>बक्सा</b> तोड़ो: <b>माउस</b> उस पर रखो और <b>क्लिक</b> करो (3 बार)।', hi_t: '<b>बक्सा</b> तोड़ो: <b>दाएँ जॉयस्टिक</b> को उसकी तरफ़ पूरा <b>बाहर लाल घेरे</b> तक खींचो = लगातार गोलियाँ।',
    setup: () => { const me = G.me; G.tut.crate = tutCrate(me.x + 5, me.z - 4); G.tut.goal = G.tut.crate; }, done: () => G.tut.crate.k === 'gone' },
  { mouse: 'Grab the green <b>power cube</b>: walk over it. (+10% HP and damage)', touch: 'Grab the green <b>power cube</b>: walk over it. (+10% HP and damage)',
    hi_m: 'हरा <b>पावर क्यूब</b> उठाओ: उसके ऊपर से चलो। (+10% HP और डैमेज)', hi_t: 'हरा <b>पावर क्यूब</b> उठाओ: उसके ऊपर से चलो। (+10% HP और डैमेज)',
    setup: () => { G.tut.goal = cubes[0] || null; }, done: me => me.cubes > 0 },
  { mouse: 'Knock out the <b>dummy</b>: aim and click. Shots refill by themselves (yellow bars).', touch: 'Knock out the <b>dummy</b>: right joystick to the <b>red outer ring</b> towards it. Inner ring = aim only.',
    hi_m: '<b>डमी</b> को गिराओ: निशाना लगाकर क्लिक करो। गोलियाँ अपने आप भरती हैं (पीली पट्टियाँ)।', hi_t: '<b>डमी</b> को गिराओ: दायाँ जॉयस्टिक उसकी तरफ़ <b>बाहर लाल घेरे</b> तक। अंदर वाला घेरा = सिर्फ़ निशाना।',
    setup: () => { const me = G.me; G.tut.dummy = tutDummy(me.x - 6, me.z - 5); G.tut.goal = G.tut.dummy; }, done: () => !G.tut.dummy.alive },
  { mouse: 'Your <b>SUPER</b> is charged: press <b>Space</b> (or right-click) at the dummies: 7 bullets!', touch: 'Your <b>SUPER</b> is charged: <b>tap the SUPER button</b> (bottom right) near the dummies: 7 bullets!',
    hi_m: '<b>SUPER</b> भर गया: डमी की तरफ़ <b>Space</b> (या राइट-क्लिक) दबाओ: 7 गोलियाँ!', hi_t: '<b>SUPER</b> भर गया: डमी के पास <b>SUPER बटन</b> (नीचे दाएँ) दबाओ: 7 गोलियाँ!',
    setup: () => { const me = G.me; me.sup = T.SUPER_NEED; G.tut.d2 = [tutDummy(me.x + 2, me.z - 6), tutDummy(me.x + 4, me.z - 5.5)]; G.tut.goal = G.tut.d2[0]; }, done: me => me.sup < T.SUPER_NEED },
  { mouse: 'Hide in the <b>bush</b>: walk into it. Enemies only see you up close (🌿 over your name).', touch: 'Hide in the <b>bush</b>: walk into it. Enemies only see you up close (🌿 over your name).',
    hi_m: '<b>झाड़ी</b> में छिपो: अंदर चले जाओ। दुश्मन पास आकर ही देख पाएगा (नाम पर 🌿)।', hi_t: '<b>झाड़ी</b> में छिपो: अंदर चले जाओ। दुश्मन पास आकर ही देख पाएगा (नाम पर 🌿)।',
    setup: () => { const me = G.me; G.tut.bush = tutBush(me.x - 7, me.z + 4); G.tut.goal = G.tut.bush; }, done: me => me.hidden },
];
function tutCrate(x, z) { x = clamp(x, -25, 25); z = clamp(z, -25, 25); const m = new THREE.Mesh(crateGeo, crateMat); m.position.set(x, 0, z); m.castShadow = m.receiveShadow = true; scene.add(m); const o = { k: 'box', x, z, hx: 1, hz: 1, r: 1.5, hp: 3, mesh: m }; obs.push(o); return o; }
function tutBush(x, z) { x = clamp(x, -25, 25); z = clamp(z, -25, 25); const g = new THREE.Group(); for (let i = 0; i < 6; i++) { const b = new THREE.Mesh(bushGeo, bushMat); const a = i / 6 * 6.283; b.position.set(Math.cos(a) * 1.6, 0.9, Math.sin(a) * 1.6); b.scale.set(1.5, 1.2, 1.5); g.add(b); } const c = new THREE.Mesh(bushGeo, bushMat); c.position.y = 1.2; c.scale.set(2, 1.5, 2); g.add(c); g.position.set(x, 0, z); scene.add(g); const o = { k: 'bush', x, z, r: 3, mesh: g }; obs.push(o); return o; }
function tutDummy(x, z) { const u = newUnit('Dummy', units.length, true, 0.5); u.dummy = true; u.x = clamp(x, -25, 25); u.z = clamp(z, -25, 25); u.face = Math.atan2(G.me.x - u.x, G.me.z - u.z); return u; }
function startTutorial() {
  startGame(); for (const u of units.slice(1)) disposeBrawler(u.mesh); units.length = 1; for (const o of obs) scene.remove(o.mesh); obs.length = 0;
  const me = G.me; me.x = 0; me.z = 4; camLook.set(0, 0, 4); G.t = 2.3; G.tut = { step: -1, t: 0 }; $('tut').style.display = 'block'; tutNext();
}
function tutNext() {
  const tu = G.tut; tu.step++; tu.t = 0; blip(1800, 0.25, 0.1);
  if (tu.step >= TUT.length) { G.tut = null; tutMark.visible = false; $('tut').style.display = 'none'; G.mode = 'end'; showTouchUi();
    $('endt').innerHTML = '🎓 <span>You are ready!</span>'; $('ends').innerHTML = lang === 'hi' ? 'असली मैच में 12 सेकंड बाद लाल तूफ़ान अंदर आता है: गोले के अंदर रहो। जो आख़िर तक बचे वो जीते!' : 'In a real match the red storm closes in after 12 s: stay inside the circle. Last brawler standing wins!';
    $('endst').innerHTML = ''; $('again').textContent = '▶ PLAY SHOWDOWN'; $('end').classList.add('on'); localStorage.setItem('ba-tut', '1'); return; }
  TUT[tu.step].setup();
}
function tutTick() { const tu = G.tut; tu.t += 1 / 60; const st = TUT[tu.step]; if (st && G.me && st.done(G.me) && !tu.wait) { tu.wait = true; say('✔ Done!', 0.9); setTimeout(() => { if (G.tut === tu) { tu.wait = false; tutNext(); } }, 900); } }
function tutHud() {
  const tu = G.tut, st = TUT[tu.step]; if (!st) return; const touch = G.input === 'touch', hi = lang === 'hi';
  $('tut').innerHTML = `<small>${hi ? 'अभ्यास' : 'PRACTICE'} ${tu.step + 1}/${TUT.length}</small> ${hi ? (touch ? st.hi_t : st.hi_m) : (touch ? st.touch : st.mouse)}`;
  const g = tu.goal && (tu.goal.alive !== false) && tu.goal.k !== 'gone' ? tu.goal : null; tutMark.visible = !!g; if (!g) return;
  tutMark.position.set(g.x, 0.06, g.z); tutMark.scale.setScalar(1 + Math.sin(G.t * 6) * 0.12 + (g.k === 'bush' ? 1.2 : 0));
  // arrow over the player pointing to the goal + finger hints for touch
  const me = G.me, a = Math.atan2(g.x - me.x, g.z - me.z), [x0, y0] = proj(me.x + Math.sin(a) * 2.2, 0.3, me.z + Math.cos(a) * 2.2), [x1, y1] = proj(me.x + Math.sin(a) * 3.6, 0.3, me.z + Math.cos(a) * 3.6);
  if (Math.hypot(g.x - me.x, g.z - me.z) > 4) { hx.strokeStyle = '#ffd23f'; hx.fillStyle = '#ffd23f'; hx.lineWidth = 6; hx.lineCap = 'round'; hx.beginPath(); hx.moveTo(x0, y0); hx.lineTo(x1, y1); hx.stroke(); const ang = Math.atan2(y1 - y0, x1 - x0); hx.beginPath(); hx.moveTo(x1 + Math.cos(ang) * 10, y1 + Math.sin(ang) * 10); hx.lineTo(x1 + Math.cos(ang + 2.4) * 12, y1 + Math.sin(ang + 2.4) * 12); hx.lineTo(x1 + Math.cos(ang - 2.4) * 12, y1 + Math.sin(ang - 2.4) * 12); hx.fill(); }
  if (touch) { const side = tu.step === 0 || tu.step === 2 || tu.step === 5 ? 'l' : tu.step === 4 ? null : 'r'; if (side) { const W = innerWidth, H = innerHeight, cx = side === 'l' ? stick.l.hx : stick.r.hx, cy = side === 'l' ? stick.l.hy : stick.r.hy, p = (G.t * 1.2) % 1; hx.globalAlpha = 0.85 - p * 0.6; hx.strokeStyle = '#fff'; hx.lineWidth = 3; hx.beginPath(); hx.arc(cx, cy, 26 + p * 40, 0, 7); hx.stroke(); hx.globalAlpha = 1; hx.font = '40px system-ui'; hx.textAlign = 'center'; hx.fillText('👆', cx + Math.sin(G.t * 3) * 18, cy + 14); } }
}
$('practice').onclick = () => { audioInit(); startTutorial(); };

function update(dt) {
  const mp = G.mp; G.t = mp && mp.live && mp.t0 != null ? 2.2 + (performance.now() - mp.t0) / 1000 : G.t + dt;   // online: the match clock is real time from the room's start, the same on a slow phone (the storm must close in at the same moment for everybody)
  if (G.mode === 'menu') { const a = G.t * 0.15; camPos.set(Math.cos(a) * 34, 24, Math.sin(a) * 34); camLook.set(0, 0, 0); return; }
  if (G.mode === 'play' || G.mode === 'end') {
    const tZ = G.tut ? 0 : clamp((G.t - ZT().t0) / (ZT().t1 - ZT().t0), 0, 1); G.zone = T.ZONE0 + (T.ZONE1 - T.ZONE0) * tZ; if (G.tut) tutTick();
    gemsTick(dt);
    for (const u of units) {
      if (!u.alive) continue;
      if (!owned(u)) { remoteTick(u, dt); continue; }   // online: someone else moves this brawler
      const wait = G.t < 2.2;   // short freeze at the start
      u.hidden = obs.some(o => o.k === 'bush' && Math.hypot(u.x - o.x, u.z - o.z) < o.r); u.reveal = Math.max(0, u.reveal - dt); u.cd = Math.max(0, u.cd - dt);
      if (wait) { u.wx = u.wz = 0; } else if (u === G.me && G.mode === 'play') playerInput(u); else if (u.dummy) { u.wx = u.wz = 0; } else if (u.bot) aiThink(u, dt); else { u.wx = u.wz = 0; }
      const sp = T.SPEED * u.k.spd * (1 + u.cubes * 0.02); u.vx = (u.wx || 0) * sp; u.vz = (u.wz || 0) * sp; moveUnit(u, u.vx, u.vz, dt);
      u.reload += dt; if (u.ammo < u.k.ammo && u.reload >= u.k.reload) { u.ammo++; u.reload = 0; } if (u.ammo >= u.k.ammo) u.reload = 0;
      const out = Math.hypot(u.x, u.z) - G.zone; if (out > 0) hurt(u, ZT().dps * dt * (1 + out * 0.05), null);
      // heal when you have neither been hit nor fired for a while
      if (G.t - u.lastHurt > T.REGEN_DELAY && G.t - u.lastShot > T.REGEN_DELAY && out <= 0) u.hp = Math.min(maxHp(u), u.hp + maxHp(u) * T.REGEN * dt);
      for (let i = cubes.length - 1; i >= 0; i--) { const c = cubes[i]; if (u.cubes < 10 && !c.claimed && Math.hypot(c.x - u.x, c.z - u.z) < 1.1) { if (G.mp) { c.claimed = true; net({ t: 'cube', c: c.id, id: u.uid }); } else takeCube(u, i); } }   // online: the room says who was first
      u.flash = Math.max(0, u.flash - dt);
    }
    // bullets
    for (let i = bullets.length - 1; i >= 0; i--) {
      const b = bullets[i]; b.x += b.vx * dt; b.z += b.vz * dt; b.life -= dt; let dead = b.life <= 0 || Math.hypot(b.x, b.z) > T.R + 1.5;
      if (!dead) for (const o of obs) { if (o.k === 'bush' || o.k === 'gone') continue; const hitO = o.k === 'box' ? Math.abs(b.x - o.x) < o.hx + 0.2 && Math.abs(b.z - o.z) < o.hz + 0.2 : Math.hypot(b.x - o.x, b.z - o.z) < o.r + 0.2; if (hitO) { dead = true; if (o.k === 'box') b.hit = true; puff(b.x, 1.2, b.z, o.k === 'box' ? 0xd9a05b : 0xbbbbbb, 4, 3, 0.3); if (o.k === 'box' && b.local) { hitCrate(o); if (G.mp) net({ t: 'box', i: o.i }); } break; } }   // only the shooter's client counts a crate hit (and tells the others)
      if (!dead) for (const u of units) { if (!u.alive || u === b.owner) continue; if (Math.hypot(b.x - u.x, b.z - u.z) < T.UNIT_R + 0.25) { if (b.local) { if (owned(u)) hurt(u, b.dmg, b.owner); else { remoteHit(u, b); net({ t: 'hit', v: u.uid, by: b.owner.uid, d: Math.round(b.dmg * 10) / 10 }); } } dead = true; b.hit = true; if (b.owner === G.me) blip(2400, 0.05, 0.1); break; } }   // online the SHOOTER's screen decides a hit (others see you ~0.1 s late) and the victim's client takes the HP
      if (dead) { if (b.owner === G.me && !b.hit && !b.sup && G.me.alive && G.me.ammo < G.me.k.ammo) G.me.ammo++;   /* your shot missed everyone (no brawler, no crate): you get it back */ scene.remove(b.mesh); bullets.splice(i, 1); } else b.mesh.position.set(b.x, 1.2, b.z);
    }
    for (let i = obs.length - 1; i >= 0; i--) if (obs[i].k === 'gone') obs.splice(i, 1);
    for (const c of cubes) { c.t += dt; c.mesh.position.y = 0.7 + Math.sin(c.t * 3) * 0.15; c.mesh.rotation.y = c.t * 2; }
    for (let i = pops.length - 1; i >= 0; i--) { pops[i].t -= dt; pops[i].y += dt * 1.6; if (pops[i].t <= 0) pops.splice(i, 1); }
    for (const k of G.killFeed) k.t -= dt;
  }
  for (let i = puffs.length - 1; i >= 0; i--) { const p = puffs[i]; p.life -= dt; p.s.position.x += p.vx * dt; p.s.position.y += p.vy * dt; p.s.position.z += p.vz * dt; p.s.material.opacity = Math.max(0, p.life / p.max); if (p.life <= 0) { p.s.visible = false; puffFree.push(p.s); puffs.splice(i, 1); } }
  G.msgT -= dt; G.shake = Math.max(0, G.shake - dt * 2);
}
function visuals(dt) {
  setStorm(G.mode === 'menu' ? T.ZONE0 : G.zone); storm.visible = G.mode !== 'menu'; stormTex.offset.x = (G.t * 0.25) % 1;
  for (const u of units) {
    if (!u.alive) continue;
    u.mesh.position.set(u.x, 0, u.z); let d = u.face - u.mesh.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d)); u.mesh.rotation.y += d * (1 - Math.exp(-18 * dt));
    const sp = Math.hypot(u.vx, u.vz); u.walk += sp * dt * 2.2; const [l1, l2] = u.mesh.userData.legs; l1.rotation.x = Math.sin(u.walk) * 0.7 * Math.min(1, sp / 3); l2.rotation.x = -l1.rotation.x;
    u.mesh.userData.torso.position.y = 1.05 + Math.abs(Math.sin(u.walk)) * 0.06 * Math.min(1, sp / 3);
    u.mesh.visible = u === G.me || !isHidden(u) || (G.me && Math.hypot(G.me.x - u.x, G.me.z - u.z) < T.BUSH_SEE);
    const fl = u.flash > 0; u.mesh.userData.torso.material.emissive.setHex(fl ? 0xff2222 : 0x000000);
  }
  if (G.mode !== 'menu' && G.me) { const m = G.me; const t = new THREE.Vector3(m.x, 0, m.z); camLook.lerp(t, 1 - Math.exp(-11 * dt)); camPos.set(camLook.x, 22, camLook.z + 14); if (G.shake > 0 && FEEL.shake) camPos.add(new THREE.Vector3(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).multiplyScalar(G.shake * 0.5)); sun.position.set(camLook.x + 18, 40, camLook.z + 12); sun.target.position.set(camLook.x, 0, camLook.z); }
  cam.position.copy(camPos); cam.lookAt(camLook);
}

// ───────────────────────── HUD
const hc = $('hc'), hx = hc.getContext('2d'), _p = new THREE.Vector3(), _v = new THREE.Vector3();
const proj = (x, y, z) => { _p.set(x, y, z).project(cam); return [(_p.x * 0.5 + 0.5) * innerWidth, (-_p.y * 0.5 + 0.5) * innerHeight]; };
function outlined(t, x, y, fill = '#fff') { hx.strokeStyle = '#000b'; hx.lineWidth = 3; hx.strokeText(t, x, y); hx.fillStyle = fill; hx.fillText(t, x, y); }
function aimLine(u, a, superShot, firing) {
  const S = u.k.sup, rays = superShot ? (S.ring ? [] : S.n === 1 ? [a] : [-3, -2, -1, 0, 1, 2, 3].map(i => a + i * 0.16)) : [a], L = superShot ? S.range : u.k.range;
  if (superShot && S.ring) { const [cx, cy] = proj(u.x, 0.1, u.z), [ex, ey] = proj(u.x + S.range, 0.1, u.z); hx.strokeStyle = 'rgba(255,214,64,.8)'; hx.lineWidth = 4; hx.beginPath(); hx.ellipse(cx, cy, Math.abs(ex - cx), Math.abs(ex - cx) * 0.8, 0, 0, 7); hx.stroke(); }
  hx.lineCap = 'round';
  for (const r of rays) { const [x0, y0] = proj(u.x + Math.sin(r) * 0.9, 1.2, u.z + Math.cos(r) * 0.9), [x1, y1] = proj(u.x + Math.sin(r) * L, 1.2, u.z + Math.cos(r) * L); hx.strokeStyle = superShot ? 'rgba(255,214,64,.75)' : firing ? 'rgba(255,70,50,.85)' : 'rgba(255,255,255,.6)'; hx.lineWidth = superShot ? (S.n === 1 ? 7 : 4) : 7; hx.setLineDash(superShot ? [] : [2, 12]); hx.beginPath(); hx.moveTo(x0, y0); hx.lineTo(x1, y1); hx.stroke(); }
  hx.setLineDash([]);
}
function minimap(W) {
  const S = Math.min(130, Math.max(92, W * 0.11)), x0 = W - S - 12, y0 = 64, k = S / 2 / (T.R + 2), c = [x0 + S / 2, y0 + S / 2];
  hx.save(); hx.fillStyle = '#0b1a2ecc'; hx.strokeStyle = '#ffffff55'; hx.lineWidth = 2; hx.beginPath(); hx.arc(c[0], c[1], S / 2 + 4, 0, 7); hx.fill(); hx.stroke();
  hx.fillStyle = '#ff2a2a55'; hx.beginPath(); hx.arc(c[0], c[1], (T.R + 2) * k, 0, 7); hx.fill(); hx.fillStyle = '#4caf50'; hx.beginPath(); hx.arc(c[0], c[1], Math.min(G.zone, T.R + 2) * k, 0, 7); hx.fill();
  for (const o of obs) if (o.k === 'bush') { hx.fillStyle = '#1f6f2a'; hx.beginPath(); hx.arc(c[0] + o.x * k, c[1] + o.z * k, o.r * k, 0, 7); hx.fill(); }
  for (const cb of cubes) { hx.fillStyle = '#7dffa8'; hx.fillRect(c[0] + cb.x * k - 1.5, c[1] + cb.z * k - 1.5, 3, 3); }
  for (const g of gems) { hx.fillStyle = '#38d9ff'; hx.save(); hx.translate(c[0] + g.x * k, c[1] + g.z * k); hx.rotate(0.785); hx.fillRect(-2.5, -2.5, 5, 5); hx.restore(); }   // PREVIEW 3: gems on the minimap
  if (G.hold && G.hold.u.alive) { const last = G.hold.t > GEM.HOLD - 3, ph = performance.now() / (last ? 70 : 160), pulse = 0.5 + 0.5 * Math.sin(ph); hx.strokeStyle = pulse > 0.5 ? '#ff3b3b' : '#ffd23f'; hx.lineWidth = 2 + pulse * 1.5; hx.beginPath(); hx.arc(c[0] + G.hold.u.x * k, c[1] + G.hold.u.z * k, 6 + pulse * (last ? 5 : 3), 0, 7); hx.stroke(); }   // the gem holder is always marked
  for (const u of units) if (u.alive && (u === G.me || (G.me && visibleTo(G.me, u)))) { hx.fillStyle = u === G.me ? '#fff' : '#ef4444'; hx.beginPath(); hx.arc(c[0] + u.x * k, c[1] + u.z * k, u === G.me ? 4 : 3, 0, 7); hx.fill(); }
  hx.restore();
}
// DOM writes only when the value changes (before: innerHTML/textContent/styles were rewritten every frame = thousands of new DOM nodes + style recalcs per second)
const domC = new Map(), elC = new Map(), el = id => { let e = elC.get(id); if (!e) { e = $(id); elC.set(id, e); } return e; };
function upd(key, v, fn) { if (domC.get(key) !== v) { domC.set(key, v); fn(); } }
const setHtml = (id, v) => upd(id + '#h', v, () => { el(id).innerHTML = v; }), setText = (id, v) => upd(id + '#t', v, () => { el(id).textContent = v; });
const setStyle = (id, k, v) => upd(id + '#s' + k, v, () => { k.startsWith('--') ? el(id).style.setProperty(k, v) : (el(id).style[k] = v); }), setCls = (id, c, on) => upd(id + '#c' + c, on, () => el(id).classList.toggle(c, on));
function hudEdges(W, H) {   // PREVIEW 1: (a) red arc toward whoever hit you, (b) arrows at the screen edge for rivals just off screen (phones see less of the arena)
  const m = G.me, [cx, cy] = proj(m.x, 1, m.z), now = performance.now(), dt = Math.min(0.1, (now - (hudEdges.t || now)) / 1000); hudEdges.t = now;
  for (let i = hitDirs.length - 1; i >= 0; i--) { const h = hitDirs[i]; h.t -= dt; if (h.t <= 0) { hitDirs.splice(i, 1); continue; }
    const [tx, ty] = proj(m.x + Math.sin(h.a) * 5, 1, m.z + Math.cos(h.a) * 5), sa = Math.atan2(ty - cy, tx - cx), R = Math.min(W, H) * 0.2;
    hx.strokeStyle = `rgba(255,40,40,${Math.min(1, h.t * 1.4) * 0.9})`; hx.lineWidth = 7; hx.beginPath(); hx.arc(cx, cy, R, sa - 0.38, sa + 0.38); hx.stroke(); }
  const pad = 26; G.arrowsN = 0;
  for (const u of units) { if (!u.alive || u === m) continue; const d = Math.hypot(u.x - m.x, u.z - m.z); if (d > 16) continue;
    const [x, y] = proj(u.x, 1, u.z); if (x > pad && x < W - pad && y > pad && y < H - pad) continue;
    const a = Math.atan2(y - cy, x - cx), ca = Math.cos(a), sa = Math.sin(a), k = Math.min(Math.abs((ca > 0 ? W - pad - cx : pad - cx) / (ca || 1e-6)), Math.abs((sa > 0 ? H - pad - cy : pad - cy) / (sa || 1e-6)));
    const ex = cx + ca * k, ey = cy + sa * k; G.arrowsN++;
    hx.save(); hx.translate(ex, ey); hx.rotate(a); hx.globalAlpha = 0.5 + 0.5 * (1 - d / 16); hx.fillStyle = '#ff4d4d'; hx.strokeStyle = '#000a'; hx.lineWidth = 2;
    hx.beginPath(); hx.moveTo(12, 0); hx.lineTo(-8, -9); hx.lineTo(-4, 0); hx.lineTo(-8, 9); hx.closePath(); hx.fill(); hx.stroke(); hx.restore(); }
  hx.globalAlpha = 1;
}

// PREVIEW 3 r4: Gem Rush edge arrows. Cyan arrow = nearest gem, gold arrow = the gem holder (or the biggest carrier). Only when that target is off screen.
// The arrow slides along the screen edge away from anything already on the HUD (top bar, minimap, pause/sound buttons, kill feed, joysticks, super button, bottom bar).
function hudBlocked(W, H) {
  const nar = W < 560, R = [nar ? [8, 0, W - 120, 50] : [W / 2 - 220, 0, 440, 50], [W - 140, 0, 140, 60], ...(G.hwOn ? [nar ? [8, 50, 250, 36] : [W / 2 - 200, 50, 400, 36]] : []), [W - Math.min(130, Math.max(92, W * 0.11)) - 28, 56, 200, Math.min(130, Math.max(92, W * 0.11)) + 20], [0, 56 + (G.hwOn ? 34 : 0), 150, 22 + 19 * 4]];
  if (G.input === 'touch') { const pad = H < 520 ? 92 : 112, r = 100; R.push([pad + 10 - r, H - pad - r, r * 2, r * 2], [W - pad - 10 - r, H - pad - r, r * 2, r * 2], [W - pad - 10 - r - 190, H - 140, 120, 130]); }
  else R.push([W / 2 - 230, H - 56, 460, 56]);
  return R;
}
function edgePoint(cx, cy, a, W, H, pad, top) { const ca = Math.cos(a), sa = Math.sin(a); const k = Math.min(Math.abs((ca > 0 ? W - pad - cx : pad - cx) / (ca || 1e-6)), Math.abs((sa > 0 ? H - pad - cy : top - cy) / (sa || 1e-6))); return [Math.min(W - pad, Math.max(pad, cx + ca * k)), Math.min(H - pad, Math.max(top, cy + sa * k))]; }   // clamp: if the player itself is near/over the screen edge the ray maths can leave the canvas
function gemArrows(W, H) {
  const m = G.me; G.gemArrows = []; if (G.rules !== 'gems' || G.mp || G.tut || !m || !m.alive || G.over) return;
  let near = null, nd = 1e9; for (const g of gems) { const d = Math.hypot(g.x - m.x, g.z - m.z); if (d < nd) { nd = d; near = g; } }
  let hold = G.hold ? G.hold.u : null; if (!hold) { for (const u of units) if (u !== m && u.alive && u.gems >= 4 && (!hold || u.gems > hold.gems)) hold = u; }
  const T2 = [];
  if (near) T2.push({ k: 'gem', x: near.x, z: near.z, d: nd, c: '#38d9ff', txt: '' });
  if (hold && hold !== m && hold.alive) T2.push({ k: 'holder', x: hold.x, z: hold.z, d: Math.hypot(hold.x - m.x, hold.z - m.z), c: '#ffd23f', txt: '👑' + hold.gems });
  const [cx, cy] = proj(m.x, 1, m.z), blocked = hudBlocked(W, H), pad = 24, top = 58;
  for (const t of T2) {
    const [x, y] = proj(t.x, 1, t.z); if (x > pad && x < W - pad && y > top && y < H - pad) continue;   // on screen: no arrow
    const a0 = Math.atan2(y - cy, x - cx); let best = null;
    for (const off of [0, 0.12, -0.12, 0.25, -0.25, 0.4, -0.4, 0.6, -0.6, 0.85, -0.85, 1.1, -1.1, 1.4, -1.4]) { const [ex, ey] = edgePoint(cx, cy, a0 + off, W, H, pad, top); if (!blocked.some(r => ex > r[0] - 12 && ex < r[0] + r[2] + 12 && ey > r[1] - 12 && ey < r[1] + r[3] + 12) && !G.gemArrows.some(q => Math.hypot(q.x - ex, q.y - ey) < 72)) { best = [ex, ey, a0 + off]; break; } }
    if (!best) { const [ex, ey] = edgePoint(cx, cy, a0, W, H, pad, top); best = [ex, ey, a0]; }
    const pulse = t.k === 'holder' && G.hold ? 1 + 0.18 * Math.sin(performance.now() / (G.hold.t > GEM.HOLD - 3 ? 60 : 130)) : 1;
    hx.save(); hx.translate(best[0], best[1]); hx.rotate(a0); hx.scale(pulse, pulse); hx.fillStyle = t.c; hx.strokeStyle = '#000c'; hx.lineWidth = 3;
    hx.beginPath(); hx.moveTo(15, 0); hx.lineTo(-9, -11); hx.lineTo(-4, 0); hx.lineTo(-9, 11); hx.closePath(); hx.stroke(); hx.fill(); hx.restore();
    hx.textAlign = 'center'; hx.font = '800 12px system-ui'; const lx = clamp(best[0] - Math.cos(a0) * 26, 30, W - 30), ly = clamp(best[1] - Math.sin(a0) * 22 + 4, top + 8, H - 8);
    outlined((t.txt ? t.txt + ' ' : '') + Math.round(t.d) + 'm', lx, ly, t.c);
    G.gemArrows.push({ k: t.k, x: best[0], y: best[1], d: t.d });
  }
}
function drawHud() {
  const dpr = Math.min(devicePixelRatio || 1, 2), W = innerWidth, H = innerHeight; if (hc.width !== Math.round(W * dpr) || hc.height !== Math.round(H * dpr)) { hc.width = Math.round(W * dpr); hc.height = Math.round(H * dpr); }
  hx.setTransform(dpr, 0, 0, dpr, 0, 0); hx.clearRect(0, 0, W, H); if (G.mode === 'menu') return;
  hx.textAlign = 'center'; hx.font = '800 13px system-ui';
  // safe zone edge
  hx.strokeStyle = 'rgba(255,60,60,.95)'; hx.lineWidth = 3; hx.setLineDash([14, 8]); hx.beginPath(); { let pen = false; for (let i = 0; i <= 96; i++) { const a = i / 96 * 6.283; _v.set(Math.sin(a) * G.zone, 0.05, Math.cos(a) * G.zone).applyMatrix4(cam.matrixWorldInverse); const [x, y] = proj(Math.sin(a) * G.zone, 0.05, Math.cos(a) * G.zone), ok = -_v.z > 2 && Math.abs(x) < W * 3 && Math.abs(y) < H * 3; if (ok) { pen ? hx.lineTo(x, y) : hx.moveTo(x, y); } pen = ok; } } hx.stroke();   // THE HANG: a point of the storm circle right at the camera's plane projected millions of px away (player near z -8.6 = Shelly's spawn), and the dashed line then drew ~10^5-10^9 dashes a frame. Points behind / too close to the camera or far off screen are skipped now. hx.setLineDash([]);
  if (G.me && G.me.alive && G.mode === 'play') { hudEdges(W, H); gemArrows(W, H); }
  if (G.me && G.me.alive && G.mode === 'play') { // aim line: always for the mouse, while dragging on touch
    const m = G.me; if (G.aimPreview) aimLine(m, G.aimPreview.a, G.aimPreview.sup, G.aimPreview.fire); else if (G.input === 'mouse') aimLine(m, m.face, false);
  }
  for (const u of units) {
    if (!u.alive || !u.mesh.visible) continue; const me = u === G.me, [x, y] = proj(u.x, 2.7, u.z), w = me ? 70 : 60, ratio = clamp(u.hp / maxHp(u), 0, 1);
    hx.fillStyle = '#000a'; hx.fillRect(x - w / 2 - 2, y - 2, w + 4, 12); hx.fillStyle = me ? (ratio < 0.3 ? '#facc15' : '#35e06f') : '#ef4444'; hx.fillRect(x - w / 2, y, w * ratio, 8);
    hx.font = '800 13px system-ui'; outlined(`${G.mp ? '' : u.k.ico + ' '}${me && isHidden(u) ? '🌿 ' : ''}${u.name}${u.cubes ? '  ⬢' + u.cubes : ''}`, x, y - 6, me ? '#9fe8ff' : '#fff');
    if (me) { for (let i = 0; i < u.k.ammo; i++) { const part = i < u.ammo ? 1 : i === u.ammo ? u.reload / u.k.reload : 0; hx.fillStyle = '#0009'; hx.fillRect(x - w / 2 + i * (w / u.k.ammo) + 1, y + 13, w / u.k.ammo - 3, 6); hx.fillStyle = part >= 1 ? '#ffd23f' : '#ffd23f77'; hx.fillRect(x - w / 2 + i * (w / u.k.ammo) + 1, y + 13, (w / u.k.ammo - 3) * part, 6); } hx.fillStyle = '#0009'; hx.fillRect(x - w / 2, y + 22, w, 5); hx.fillStyle = u.sup >= T.SUPER_NEED ? '#ffe45c' : '#c084fc'; hx.fillRect(x - w / 2, y + 22, w * u.sup / T.SUPER_NEED, 5); }
  }
  hx.font = '900 18px system-ui'; for (const p of pops) { const [x, y] = proj(p.x, p.y, p.z); hx.globalAlpha = clamp(p.t / 0.4, 0, 1); outlined(p.txt, x, y, p.c); } hx.globalAlpha = 1;
  minimap(W); if (G.tut) tutHud();
  if (DEBUG) { const i = renderer.info; hx.textAlign = 'left'; hx.font = '700 12px monospace'; outlined(`${Math.round(1 / perf.ema)} fps  ${(perf.ema * 1000).toFixed(0)}ms  pr ${pr}  calls ${i.render.calls}  geo ${i.memory.geometries}  prog ${i.programs.length}  bullets ${bullets.length}  puffs ${puffs.length}`, 10, H - 10, '#7CFC00'); }
  hx.textAlign = 'left'; hx.font = '700 13px system-ui'; G.killFeed.forEach((k, i) => { if (k.t <= 0) return; hx.globalAlpha = clamp(k.t, 0, 1); outlined(k.txt, 14, 66 + (G.hwOn ? 34 : 0) + i * 19, k.me ? '#ffd23f' : '#fff'); }); hx.globalAlpha = 1;
  const alive = units.filter(u => u.alive).length, left = Math.max(0, ZT().t1 - G.t), me = G.me;
  setHtml('top', `🧍 <b>${alive}</b> left &nbsp; ⬢ <b>${me ? me.cubes : 0}</b> &nbsp; ☠ <b>${me ? me.kills : 0}</b> &nbsp; ${G.t < ZT().t0 ? '🌀 storm in <b>' + Math.ceil(ZT().t0 - G.t) + 's</b>' : left > 0 ? '🌀 storm closing' : '🌀 final circle'}${G.mp && G.mp.rtt ? ` &nbsp; 📶 <b style="color:${G.mp.rtt > 250 ? '#ff6b6b' : G.mp.rtt > 120 ? '#ffd23f' : '#5df58e'}">${G.mp.rtt}</b>ms` : ''}`);
  if (G.rules === 'gems' && me && !G.mp && !G.tut) { const lead = units.slice().sort((a, b) => b.gems - a.gems)[0], tl = Math.max(0, Math.ceil(GEM.TIME - G.t)); setHtml('top', `💎 <b>${me.gems}</b>/${GEM.NEED} &nbsp; ☠ <b>${me.kills}</b> &nbsp; 👑 ${lead.name} <b>${lead.gems}</b> &nbsp; ⏱ <b>${Math.floor(tl / 60)}:${String(tl % 60).padStart(2, '0')}</b>${G.hold ? ` &nbsp; <b style="color:#ff6b6b"><span class="hh">HOLD ${G.hold.u === me ? 'IT' : G.hold.u.name} ${Math.ceil(GEM.HOLD - G.hold.t)}s</span></b>` : ''}`); }
  if (G.rules === 'gems' && me && !G.mp && !G.tut) { const H_ = G.hold, tl = GEM.TIME - G.t, hot = H_ ? H_.t > GEM.HOLD - 3 : tl <= 3, on = !!H_ || (tl <= 10 && tl > 0 && !G.over);   // r4: top bar flashes while someone is holding, or in the last 10 s of the match
    setCls('top', 'flash', on && G.mode === 'play'); setCls('top', 'hot', hot);
    const w = H_ ? (H_.u === me ? `⚠ HOLD ON · ${Math.max(1, Math.ceil(GEM.HOLD - H_.t))}s<span class="lg"> TO WIN</span>` : `⚠ ${H_.u.name} WINS IN ${Math.max(1, Math.ceil(GEM.HOLD - H_.t))}s<span class="lg"> · KNOCK THEM OUT</span>`) : (tl <= 10 && tl > 0 ? `⏱ ${Math.ceil(tl)}s LEFT<span class="lg"> · MOST GEMS WINS</span>` : '');
    G.hwOn = !!w && G.mode === 'play'; setStyle('hwarn', 'display', G.hwOn ? 'block' : 'none'); setHtml('hwarn', w); setCls('hwarn', 'hot', hot);
    if (!H_ && tl <= 10 && tl > 0 && G.mode === 'play') { const k = Math.ceil(tl); if (G.lastTk !== k) { G.lastTk = k; sfx('tick', tl <= 3 ? 1 : 0); } } }
  else { setCls('top', 'flash', false); setStyle('hwarn', 'display', 'none'); }
  if (me) { const r = clamp(me.hp / maxHp(me), 0, 1); setStyle('hpb', 'width', (r * 100).toFixed(1) + '%'); const sp = Math.round(me.sup / T.SUPER_NEED * 100); const sn = me.k.sup.name; setText('supd', sp >= 100 ? `⭐ ${sn} READY · Space` : `${sn} ${sp}%`); setText('tsupl', sp >= 100 ? sn : 'SUPER'); setCls('supd', 'ready', sp >= 100); setStyle('tsup', '--p', sp + '%'); setCls('tsup', 'ready', sp >= 100);
    const outside = me.alive && G.mode === 'play' && Math.hypot(me.x, me.z) > G.zone; setStyle('warn', 'display', outside ? 'block' : 'none'); setStyle('vig', 'opacity', String(me.alive && G.mode === 'play' ? Math.max(outside ? 0.9 : 0, r < 0.3 ? 0.7 : 0, G.shake > 0.2 ? 0.5 : 0) : 0)); }
  if (G.tut) $('top').style.display = 'none';
  if (G.mode === 'play') { const cd = G.t < 2.2; setStyle('msg', 'display', G.msgT > 0 || cd ? 'block' : 'none'); setCls('msg', 'big', cd); if (cd) setText('msg', G.t < 0.8 ? '3' : G.t < 1.5 ? '2' : G.t < 2.1 ? '1' : 'GO!'); else if (G.msgT > 0) setText('msg', G.msg); }
}

// ───────────────────────── loop
function resize() { renderer.setSize(innerWidth, innerHeight, false); cam.aspect = innerWidth / innerHeight; cam.fov = innerWidth / innerHeight < 1.2 ? 50 : 38; cam.updateProjectionMatrix(); if (G.input === 'touch') stickHome(); }
addEventListener('resize', resize); resize();
build(); showTouchUi();
let last = performance.now();
const perf = { ema: 1 / 60, slow: 0, fast: 0, drops: 0, seg: [0, 0, 0, 0], prev: [0, 0, 0, 0], prT: -1 };   // drops: after the quality was lowered, wait longer before raising it again (no up-down see-saw)
function governor(raw) {   // lower the render resolution when the frame rate drops, raise it again when there is headroom
  if (GFX !== 'auto' || TOUCH || document.hidden) return; raw = Math.min(raw, 0.2); perf.ema += (raw - perf.ema) * 0.05;
  if (perf.ema > 1 / 42) { perf.fast = 0; if ((perf.slow += raw) > 1.5 && pr > 0.75) { perf.drops++; pr = Math.max(0.75, pr - 0.25); renderer.setPixelRatio(pr); resize(); perf.prT = G.t; perf.slow = 0; if (pr <= 1 && sun.shadow.mapSize.x > 1024) { sun.shadow.mapSize.set(1024, 1024); sun.shadow.map?.dispose(); sun.shadow.map = null; } } }
  else if (perf.ema < 1 / 57) { perf.slow = 0; if ((perf.fast += raw) > 8 + 12 * perf.drops && pr < PR_MAX && perf.drops < 3) { pr = Math.min(PR_MAX, pr + 0.25); renderer.setPixelRatio(pr); resize(); perf.prT = G.t; perf.fast = 0; } } else perf.slow = perf.fast = 0;
}
// the next frame is booked FIRST and the frame body is guarded: before, any error thrown in one frame stopped the loop for good (= the game froze)
function frame(now) {
  requestAnimationFrame(frame);
  const raw = (now - last) / 1000, dt = Math.min(0.05, raw); last = now;
  const sg = perf.seg; perf.prev = sg.slice(); let t0 = performance.now(), t1;   // time per part: logic / 3D / HUD / rest, to tell where a stall comes from
  try { governor(raw); if (!G.paused) update(dt); visuals(dt); t1 = performance.now(); sg[0] = t1 - t0; t0 = t1; if (!glLost) renderer.render(scene, cam); t1 = performance.now(); sg[1] = t1 - t0; t0 = t1; drawHud(); sg[2] = performance.now() - t0; netTick(); } catch (e) { report(e); }
  // a frame that came > 0.7 s late while playing = a stall: note what was going on, so a 'hang' can be traced (shown in the red strip + ba-errlog)
  if (raw > 0.7 && G.mode === 'play' && !G.paused && !document.hidden && G.t > 3) { const i = renderer.info, me = G.me, near = me && units.filter(u => u !== me && u.alive && Math.hypot(u.x - me.x, u.z - me.z) < 8).map(u => u.name).join('+'); report(`Stall ${Math.round(raw * 1000)}ms @${G.t.toFixed(0)}s near:${near || '-'} bullets ${bullets.length} puffs ${puffs.length} calls ${i.render.calls} prog ${i.programs.length} pr ${pr} | before: logic ${perf.prev[0] | 0} 3D ${perf.prev[1] | 0} hud ${perf.prev[2] | 0} | now: logic ${perf.seg[0] | 0} 3D ${perf.seg[1] | 0} hud ${perf.seg[2] | 0} ms${perf.prT >= 0 ? ' | res changed @' + perf.prT.toFixed(0) + 's' : ''} | ${navigator.userAgent.match(/Chrome\/\d+|Firefox\/\d+|Version\/[\d.]+ Safari/)?.[0] || ''}`, true); }
}
// error report: kept in localStorage (ba-errlog) and shown as a small strip, so a freeze can be traced
const errSeen = new Set();
function report(e, stall) {
  const msg = String(e && (e.stack || e.message) || e).split('\n').slice(0, 3).join(' | ').slice(0, 300); if (!stall && errSeen.has(msg)) return; errSeen.add(msg);
  try { const log = JSON.parse(localStorage.getItem('ba-errlog') || '[]'); log.unshift({ t: new Date().toISOString(), msg, mode: G.mode, gt: +G.t.toFixed(1) }); localStorage.setItem('ba-errlog', JSON.stringify(log.slice(0, 8))); } catch { /* */ }
  let b = $('errbar'); if (!b) { b = document.createElement('div'); b.id = 'errbar'; b.style.cssText = 'position:fixed;left:8px;right:8px;bottom:6px;z-index:50;font:600 11px system-ui;color:#fff;background:#b91c1ccc;border-radius:8px;padding:5px 9px;pointer-events:none;white-space:normal;line-height:1.35'; document.body.appendChild(b); }
  b.textContent = '⚠ ' + msg; clearTimeout(report.t); report.t = setTimeout(() => b.remove(), 20000);
}
addEventListener('error', e => report(e.error || e.message)); addEventListener('unhandledrejection', e => report(e.reason));
// the phone / browser can take the GPU back ("context lost"): ask for it back instead of staying frozen
let glLost = false;
canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); glLost = true; say('Graphics restarting…', 3); report('WebGL context lost'); });
canvas.addEventListener('webglcontextrestored', () => { glLost = false; say('Graphics back', 1.5); });
requestAnimationFrame(frame);
window.__ba = { A, sfx, gemArrows, hudBlocked, setMute, toMenu, gems, GEM, addGem, gemDie, gemsTick, doSuper, sup, KITS, RULES, FEEL, hitDirs, hudEdges, report, hurt, connect, leaveRoom, net, crates, get mp() { return G.mp; }, G, T, cam, renderer, puffs, pops, scene, screenDir, startTutorial, tutNext, perf, getPr: () => pr, units, obs, bullets, cubes, startGame, endGame, setPause, autoAim, shoot, THREE, sim: (n, dt = 0.033) => { for (let i = 0; i < n; i++) update(dt); } };
