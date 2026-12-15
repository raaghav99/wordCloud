// Brawl Arena (Depth Arcade): 3D top-down Showdown (last brawler standing). Bots now; online rooms later.
// three.js, no build step. Day only. Controls: WASD move, mouse aim + click fire, Space/E super; touch: two sticks + SUPER.
import * as THREE from 'three';

const $ = id => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rnd = (a, b) => a + Math.random() * (b - a);
const TOUCH = matchMedia('(pointer:coarse)').matches || 'ontouchstart' in window;
const T = {
  R: 34, ZONE0: 40, ZONE1: 6, ZONE_T0: 12, ZONE_T1: 130, ZONE_DPS: 9, UNIT_R: 0.62, SPEED: 6.2, HP: 100, AMMO: 3, RELOAD: 1.15, BULLET_V: 30, RANGE: 13.5, DMG: 26,
  SUPER_NEED: 100, CUBE_BOOST: 0.1, BUSH_SEE: 2.8,
};

// ───────────────────────── renderer + scene
const canvas = $('gl'), renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0;
const scene = new THREE.Scene(); scene.background = new THREE.Color(0x9fd4ff); scene.fog = new THREE.Fog(0xa9d8ff, 70, 190);
const cam = new THREE.PerspectiveCamera(38, 1, 1, 400); const camPos = new THREE.Vector3(0, 30, 20), camLook = new THREE.Vector3();
scene.add(new THREE.HemisphereLight(0xcfe8ff, 0x5a7a3a, 1.25));
const sun = new THREE.DirectionalLight(0xfff1d2, 2.8); sun.position.set(18, 40, 12); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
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

// ───────────────────────── obstacles
const obs = [];   // {k:'box'|'circ'|'bush', x, z, hx, hz, r, hp, mesh}
const crateGeo = new THREE.BoxGeometry(2, 2, 2).translate(0, 1, 0), crateMat = new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.8 });
const rockGeo = new THREE.DodecahedronGeometry(1.5, 1).translate(0, 1.1, 0), rockMat = new THREE.MeshStandardMaterial({ map: stoneTex, roughness: 0.9, flatShading: true });
const bushGeo = new THREE.IcosahedronGeometry(1, 2), bushMat = new THREE.MeshStandardMaterial({ color: 0x2f9e3a, roughness: 1 });
function build() {
  for (const o of obs) scene.remove(o.mesh); obs.length = 0;
  const free = (x, z, r) => Math.hypot(x, z) < T.R - 3 && Math.hypot(x, z) > 4 && obs.every(o => Math.hypot(o.x - x, o.z - z) > o.r + r + 0.5) && !spawns.some(s => Math.hypot(s.x - x, s.z - z) < 4);
  for (let tries = 0; tries < 400 && obs.filter(o => o.k === 'box').length < 26; tries++) {   // crate clusters
    const cx = rnd(-T.R, T.R), cz = rnd(-T.R, T.R), n = 2 + (Math.random() * 3 | 0);
    for (let i = 0; i < n; i++) { const x = cx + (i % 2) * 2.1, z = cz + (i >> 1) * 2.1; if (!free(x, z, 1.5)) continue; const m = new THREE.Mesh(crateGeo, crateMat); m.position.set(x, 0, z); m.castShadow = m.receiveShadow = true; scene.add(m); obs.push({ k: 'box', x, z, hx: 1, hz: 1, r: 1.5, hp: 3, mesh: m }); }
  }
  for (let tries = 0, n = 0; tries < 200 && n < 9; tries++) { const x = rnd(-T.R, T.R), z = rnd(-T.R, T.R), r = rnd(1.4, 2.2); if (!free(x, z, r)) continue; const m = new THREE.Mesh(rockGeo, rockMat); m.position.set(x, 0, z); m.scale.setScalar(r / 1.5); m.rotation.y = rnd(0, 6); m.castShadow = m.receiveShadow = true; scene.add(m); obs.push({ k: 'circ', x, z, r: r * 0.85, mesh: m }); n++; }
  for (let tries = 0, n = 0; tries < 300 && n < 11; tries++) { const x = rnd(-T.R, T.R), z = rnd(-T.R, T.R); if (!free(x, z, 3)) continue; const g = new THREE.Group(); for (let i = 0; i < 6; i++) { const b = new THREE.Mesh(bushGeo, bushMat); const a = i / 6 * 6.283; b.position.set(Math.cos(a) * 1.6, 0.9, Math.sin(a) * 1.6); b.scale.set(1.5, 1.2, 1.5); b.castShadow = true; g.add(b); } const c = new THREE.Mesh(bushGeo, bushMat); c.position.y = 1.2; c.scale.set(2, 1.5, 2); g.add(c); g.position.set(x, 0, z); scene.add(g); obs.push({ k: 'bush', x, z, r: 3, mesh: g }); n++; }
}

// ───────────────────────── brawlers
const COLORS = [0x3b82f6, 0xef4444, 0x22c55e, 0xf59e0b, 0xa855f7, 0xec4899, 0x14b8a6, 0xf97316, 0x84cc16, 0x6366f1];
const skinMat = new THREE.MeshStandardMaterial({ color: 0xf2c9a0, roughness: 0.6 }), darkMat = new THREE.MeshStandardMaterial({ color: 0x1a1a22, roughness: 0.5 }), gunMat = new THREE.MeshStandardMaterial({ color: 0x4a4f5c, metalness: 0.6, roughness: 0.35 });
function makeBrawler(color) {
  const g = new THREE.Group(), body = new THREE.MeshStandardMaterial({ color, roughness: 0.45, metalness: 0.05 }), pants = new THREE.MeshStandardMaterial({ color: new THREE.Color(color).multiplyScalar(0.45), roughness: 0.7 });
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.42, 0.55, 6, 14), body); torso.position.y = 1.05; torso.castShadow = true; g.add(torso);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.4, 20, 16), skinMat); head.position.y = 1.85; head.castShadow = true; g.add(head);
  const cap = new THREE.Mesh(new THREE.SphereGeometry(0.43, 20, 10, 0, 6.283, 0, 1.3), body); cap.position.y = 1.9; g.add(cap);
  for (const sx of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 8), darkMat); e.position.set(sx * 0.15, 1.85, 0.36); g.add(e); }
  const legs = []; for (const sx of [-1, 1]) { const l = new THREE.Mesh(new THREE.CapsuleGeometry(0.16, 0.4, 4, 8), pants); l.position.set(sx * 0.22, 0.38, 0); l.castShadow = true; g.add(l); legs.push(l); }
  const arm = new THREE.Group(), a1 = new THREE.Mesh(new THREE.CapsuleGeometry(0.12, 0.45, 4, 8), skinMat); a1.rotation.x = Math.PI / 2; a1.position.z = 0.3; arm.add(a1);
  const gun = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.22, 0.85), gunMat); gun.position.set(0, 0.02, 0.72); gun.castShadow = true; arm.add(gun); arm.position.set(0.5, 1.15, 0); g.add(arm);
  const sh = new THREE.Mesh(new THREE.CircleGeometry(0.7, 20).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0, transparent: true, opacity: 0.25 })); sh.position.y = 0.02; g.add(sh);
  g.userData = { legs, torso, head };
  return g;
}
const units = [];
function newUnit(name, idx, bot, skill) {
  const u = { name, idx, bot, skill: skill || 0.75, x: 0, z: 0, vx: 0, vz: 0, face: 0, hp: T.HP, alive: true, ammo: T.AMMO, reload: 0, sup: 0, cubes: 0, kills: 0, mesh: makeBrawler(COLORS[idx % COLORS.length]), walk: 0, hidden: false, flash: 0, ai: { t: 0, tgt: null, strafe: 1, st: 0, aimErr: 0, goal: null } };
  scene.add(u.mesh); units.push(u); return u;
}
const dmgMul = u => 1 + Math.min(10, u.cubes) * T.CUBE_BOOST, maxHp = u => T.HP * (1 + Math.min(10, u.cubes) * T.CUBE_BOOST);

// ───────────────────────── bullets, cubes, particles, audio
const bullets = [], cubes = [], puffs = [];
const bulletGeo = new THREE.SphereGeometry(0.22, 10, 8), bulletMat = new THREE.MeshBasicMaterial({ color: 0xfff2a0 });
const cubeGeo = new THREE.BoxGeometry(0.7, 0.7, 0.7), cubeMat = new THREE.MeshStandardMaterial({ color: 0x35e06f, emissive: 0x16a34a, emissiveIntensity: 0.8, roughness: 0.3 });
const puffTex = canvasTex(64, 64, (g) => { const r = g.createRadialGradient(32, 32, 2, 32, 32, 30); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); });
function puff(x, y, z, color, n = 6, speed = 4, size = 0.5) { for (let i = 0; i < n; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: puffTex, color, transparent: true, depthWrite: false })); s.position.set(x, y, z); s.scale.setScalar(size); scene.add(s); puffs.push({ s, vx: rnd(-1, 1) * speed, vy: rnd(0.5, 1.6) * speed, vz: rnd(-1, 1) * speed, life: rnd(0.3, 0.6), max: 0.6 }); } }
const A = { ctx: null, noise: null, mute: false };
function audioInit() { if (A.ctx) { A.ctx.resume(); return; } try { A.ctx = new (window.AudioContext || window.webkitAudioContext)(); const b = A.ctx.createBuffer(1, A.ctx.sampleRate, A.ctx.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; A.noise = b; } catch { /* */ } }
function blip(f, dur, vol, type = 'bp', sw = 0) { if (!A.ctx || A.mute) return; const c = A.ctx, s = c.createBufferSource(), fl = c.createBiquadFilter(), g = c.createGain(); s.buffer = A.noise; fl.type = type === 'bp' ? 'bandpass' : 'lowpass'; fl.frequency.setValueAtTime(f, c.currentTime); if (sw) fl.frequency.exponentialRampToValueAtTime(Math.max(40, f * sw), c.currentTime + dur); g.gain.setValueAtTime(vol, c.currentTime); g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + dur); s.connect(fl); fl.connect(g); g.connect(c.destination); s.start(); s.stop(c.currentTime + dur); }

// ───────────────────────── game state
const G = { mode: 'menu', t: 0, me: null, zone: T.ZONE0, msg: '', msgT: 0, over: false, rank: 0, aim: new THREE.Vector3(), mouse: { x: 0, z: 0, down: false }, keys: new Set(), shake: 0, killFeed: [] };
const spawns = [];
function say(t, s = 2) { G.msg = t; G.msgT = s; }
function circleBox(u, o) { const dx = clamp(u.x, o.x - o.hx, o.x + o.hx), dz = clamp(u.z, o.z - o.hz, o.z + o.hz), d = Math.hypot(u.x - dx, u.z - dz); if (d < T.UNIT_R && d > 1e-6) { const p = (T.UNIT_R - d) / d; u.x += (u.x - dx) * p; u.z += (u.z - dz) * p; } else if (d <= 1e-6) u.x += 0.2; }
function moveUnit(u, dx, dz, dt) {
  u.x += dx * dt; u.z += dz * dt;
  for (const o of obs) { if (o.k === 'box') circleBox(u, o); else if (o.k === 'circ') { const d = Math.hypot(u.x - o.x, u.z - o.z), m = o.r + T.UNIT_R; if (d < m && d > 1e-6) { u.x = o.x + (u.x - o.x) / d * m; u.z = o.z + (u.z - o.z) / d * m; } } }
  const r = Math.hypot(u.x, u.z); if (r > T.R) { u.x *= T.R / r; u.z *= T.R / r; }
  for (const v of units) if (v !== u && v.alive) { const d = Math.hypot(u.x - v.x, u.z - v.z); if (d < T.UNIT_R * 2 && d > 1e-6) { const p = (T.UNIT_R * 2 - d) / 2 / d; u.x += (u.x - v.x) * p; u.z += (u.z - v.z) * p; } }
}
function fire(u, ang, spread = 0, n = 1, dmgMulX = 1, range = T.RANGE) {
  for (let i = 0; i < n; i++) { const a = ang + (n > 1 ? (i - (n - 1) / 2) * 0.16 : rnd(-spread, spread)); bullets.push({ x: u.x + Math.sin(a) * 0.9, z: u.z + Math.cos(a) * 0.9, vx: Math.sin(a) * T.BULLET_V, vz: Math.cos(a) * T.BULLET_V, life: range / T.BULLET_V, owner: u, dmg: T.DMG * dmgMul(u) * dmgMulX, mesh: new THREE.Mesh(bulletGeo, bulletMat) }); const b = bullets[bullets.length - 1]; b.mesh.position.set(b.x, 1.2, b.z); scene.add(b.mesh); }
  u.face = ang; u.flash = 0.12; blip(1500, 0.07, u === G.me ? 0.09 : 0.04);
}
function shoot(u, ang) { if (u.ammo < 1 || !u.alive) return false; u.ammo -= 1; fire(u, ang, 0.03); return true; }
function sup(u, ang) { if (u.sup < T.SUPER_NEED || !u.alive) return false; u.sup = 0; fire(u, ang, 0, 7, 1.1, T.RANGE + 2); blip(500, 0.3, 0.12, 'lp', 0.3); return true; }
function hurt(v, dmg, by) {
  if (!v.alive || G.over) return; v.hp -= dmg; v.flash = 0.18; puff(v.x, 1.3, v.z, 0xff4040, 4, 3, 0.35); if (v === G.me) { G.shake = 0.4; blip(300, 0.1, 0.12, 'lp'); }
  if (by) by.sup = Math.min(T.SUPER_NEED, by.sup + dmg * 0.9);
  if (v.hp <= 0) die(v, by);
}
function die(v, by) {
  v.alive = false; v.mesh.visible = false; puff(v.x, 1.2, v.z, v.mesh.children[0].material.color, 26, 7, 0.9); blip(700, 0.7, 0.16, 'lp', 0.1);
  for (let i = 0; i < 1 + v.cubes; i++) dropCube(v.x + rnd(-1, 1), v.z + rnd(-1, 1));
  if (by && by !== v) { by.kills++; if (by === G.me) say(`You got ${v.name}!`, 1.6); }
  G.killFeed.unshift(`${by && by !== v ? by.name : 'Zone'} ▸ ${v.name}`); G.killFeed.length = Math.min(4, G.killFeed.length);
  const left = units.filter(u => u.alive);
  v.rank = left.length + 1;
  if (v === G.me) { G.over = true; G.rank = v.rank; setTimeout(() => endGame(false), 1400); }
  else if (left.length === 1 && left[0] === G.me) { G.over = true; G.rank = 1; setTimeout(() => endGame(true), 900); }
}
function dropCube(x, z) { const m = new THREE.Mesh(cubeGeo, cubeMat); m.castShadow = true; m.position.set(x, 0.6, z); scene.add(m); cubes.push({ x, z, mesh: m, t: Math.random() * 6 }); }

// ───────────────────────── AI
function visibleTo(a, b) { const d = Math.hypot(a.x - b.x, a.z - b.z); if (d > 17) return false; if (b.hidden && d > T.BUSH_SEE) return false; return true; }
function aiThink(u, dt) {
  const A_ = u.ai, sk = u.skill; A_.t -= dt; A_.st -= dt;
  if (A_.t <= 0) { A_.t = rnd(0.25, 0.6); let best = null, bd = 1e9; for (const v of units) { if (v === u || !v.alive || !visibleTo(u, v)) continue; const d = Math.hypot(u.x - v.x, u.z - v.z); if (d < bd) { bd = d; best = v; } } A_.tgt = best; A_.aimErr = rnd(-1, 1) * (1 - sk) * 0.35;
    A_.goal = null; if (!best) { let cd = 1e9; for (const c of cubes) { const d = Math.hypot(c.x - u.x, c.z - u.z); if (d < cd && d < 28) { cd = d; A_.goal = c; } } if (!A_.goal) { let od = 1e9; for (const o of obs) if (o.k === 'box' && o.hp > 0) { const d = Math.hypot(o.x - u.x, o.z - u.z); if (d < od) { od = d; A_.goal = o; } } } } }
  if (A_.st <= 0) { A_.st = rnd(0.6, 1.6); A_.strafe = Math.random() < 0.5 ? 1 : -1; }
  let mx = 0, mz = 0, aim = null;
  const toC = Math.hypot(u.x, u.z), safe = G.zone - 3;
  if (toC > safe) { mx = -u.x / toC; mz = -u.z / toC; }
  else if (A_.tgt) {
    const v = A_.tgt, dx = v.x - u.x, dz = v.z - u.z, d = Math.hypot(dx, dz) || 1, want = 7 + (1 - sk) * 3;
    const lead = d / T.BULLET_V; aim = Math.atan2(v.x + v.vx * lead - u.x, v.z + v.vz * lead - u.z) + A_.aimErr;
    const f = d > want + 1.5 ? 1 : d < want - 2 ? -1 : 0; mx = dx / d * f + (-dz / d) * A_.strafe * 0.8; mz = dz / d * f + (dx / d) * A_.strafe * 0.8;
    if (d < T.RANGE - 1 && u.ammo >= 1 && Math.random() < dt * (3 + 5 * sk)) shoot(u, aim);
    if (d < T.RANGE - 2 && u.sup >= T.SUPER_NEED && Math.random() < dt * 2 * sk) sup(u, aim);
  } else if (A_.goal) { const g = A_.goal, dx = g.x - u.x, dz = g.z - u.z, d = Math.hypot(dx, dz) || 1; if (g.k === 'box') { aim = Math.atan2(dx, dz); if (d < 9) { mx = dx / d * (d > 4 ? 1 : 0); mz = dz / d * (d > 4 ? 1 : 0); if (u.ammo >= 1 && Math.random() < dt * 4) shoot(u, aim); } else { mx = dx / d; mz = dz / d; } } else { mx = dx / d; mz = dz / d; } }
  else { const a = Math.atan2(-u.x, -u.z) + Math.sin(G.t * 0.3 + u.idx) * 1.2; mx = Math.sin(a) * 0.6; mz = Math.cos(a) * 0.6; }
  // steer around obstacles ahead
  const m = Math.hypot(mx, mz); if (m > 0.01) { mx /= m; mz /= m; for (const o of obs) { if (o.k === 'bush') continue; const px = u.x + mx * 2, pz = u.z + mz * 2, rr = (o.k === 'box' ? 1.5 : o.r) + 0.8; if (Math.hypot(o.x - px, o.z - pz) < rr) { const tx = -mz, tz = mx; mx += tx * 1.2 * A_.strafe; mz += tz * 1.2 * A_.strafe; } } const mm = Math.hypot(mx, mz); mx /= mm; mz /= mm; }
  u.wx = mx * (0.85 + 0.15 * sk); u.wz = mz * (0.85 + 0.15 * sk); if (aim !== null) u.face = aim;
}

// ───────────────────────── input
addEventListener('keydown', e => { if (e.target.tagName === 'INPUT') return; G.keys.add(e.code); if (e.code === 'Space' || e.code === 'KeyE') { if (G.me && G.mode === 'play') sup(G.me, G.me.face); e.preventDefault(); } if (e.code === 'KeyM') A.mute = !A.mute; });
addEventListener('keyup', e => G.keys.delete(e.code));
canvas.addEventListener('pointermove', e => { G.mouse.px = e.clientX; G.mouse.py = e.clientY; });
canvas.addEventListener('pointerdown', e => { audioInit(); if (!TOUCH) { G.mouse.down = true; G.mouse.px = e.clientX; G.mouse.py = e.clientY; } });
addEventListener('pointerup', () => { G.mouse.down = false; });
const stick = { l: { x: 0, y: 0, id: null }, r: { x: 0, y: 0, id: null, on: false } };
if (TOUCH) {
  for (const k of ['tl', 'tr']) $(k).style.display = 'block'; $('tsup').style.display = 'block';
  const bind = (el, kn, s, rightSide) => { const mv = e => { const r = el.getBoundingClientRect(), dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2), m = Math.min(1, Math.hypot(dx, dy) / (r.width / 2)), a = Math.atan2(dy, dx); s.x = Math.cos(a) * m; s.y = Math.sin(a) * m; kn.style.transform = `translate(${s.x * 40}px,${s.y * 40}px)`; if (rightSide) s.on = m > 0.15; };
    el.addEventListener('pointerdown', e => { s.id = e.pointerId; el.setPointerCapture(e.pointerId); mv(e); audioInit(); }); el.addEventListener('pointermove', e => { if (e.pointerId === s.id) mv(e); });
    const up = e => { if (e.pointerId === s.id) { s.id = null; s.x = s.y = 0; s.on = false; kn.style.transform = ''; } }; el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); };
  bind($('tl'), $('kl'), stick.l, false); bind($('tr'), $('kr'), stick.r, true);
  $('tsup').addEventListener('pointerdown', () => { if (G.me && G.mode === 'play') sup(G.me, G.me.face); });
}
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hit = new THREE.Vector3();
function playerInput(u, dt) {
  let mx = (G.keys.has('KeyD') || G.keys.has('ArrowRight') ? 1 : 0) - (G.keys.has('KeyA') || G.keys.has('ArrowLeft') ? 1 : 0), mz = (G.keys.has('KeyS') || G.keys.has('ArrowDown') ? 1 : 0) - (G.keys.has('KeyW') || G.keys.has('ArrowUp') ? 1 : 0);
  if (stick.l.x || stick.l.y) { mx = stick.l.x; mz = stick.l.y; }
  // camera looks toward -z, so screen-up = -z: matches W
  const m = Math.hypot(mx, mz); if (m > 1) { mx /= m; mz /= m; } u.wx = mx; u.wz = mz;
  let aim = null, wantFire = false;
  if (TOUCH) { if (stick.r.on) { aim = Math.atan2(stick.r.x, stick.r.y); wantFire = true; } }
  else if (G.mouse.px !== undefined) { ndc.set(G.mouse.px / innerWidth * 2 - 1, -(G.mouse.py / innerHeight) * 2 + 1); ray.setFromCamera(ndc, cam); if (ray.ray.intersectPlane(plane, hit)) aim = Math.atan2(hit.x - u.x, hit.z - u.z); wantFire = G.mouse.down || G.keys.has('KeyF'); }
  if (aim !== null) u.face = aim;
  else if (m > 0.2) u.face = Math.atan2(mx, mz);
  if (wantFire && aim !== null) shoot(u, aim);
  else if (!TOUCH && G.mouse.down === false) { /* nothing */ }
}

// ───────────────────────── flow
function startGame() {
  for (const u of units) scene.remove(u.mesh); units.length = 0; for (const b of bullets) scene.remove(b.mesh); bullets.length = 0; for (const c of cubes) scene.remove(c.mesh); cubes.length = 0;
  const n = clamp(+$('nbots').value || 7, 3, 9) + 1, sk = +$('skill').value; spawns.length = 0;
  for (let i = 0; i < n; i++) { const a = i / n * 6.283 + 0.3; spawns.push({ x: Math.sin(a) * (T.R - 5), z: Math.cos(a) * (T.R - 5) }); }
  build();
  const name = ($('name').value || 'You').slice(0, 12); localStorage.setItem('ba-name', name);
  const names = ['Rico', 'Shelly', 'Colt', 'Poco', 'Bull', 'Nita', 'Jessie', 'Brock', 'Dyna'];
  G.me = newUnit(name, 0, false);
  for (let i = 1; i < n; i++) newUnit(names[(i - 1) % names.length], i, true, sk * rnd(0.85, 1.05));
  units.forEach((u, i) => { u.x = spawns[i].x; u.z = spawns[i].z; u.face = Math.atan2(-u.x, -u.z); });
  G.t = 0; G.zone = T.ZONE0; G.over = false; G.killFeed = []; G.mode = 'play'; $('menu').style.display = 'none'; $('top').style.display = 'block'; audioInit();
  say(TOUCH ? 'Left stick: move · Right stick: aim & shoot' : 'WASD move · mouse aim · click shoot · Space super', 3.5);
}
function endGame(win) { G.mode = 'end'; const m = $('msg'); m.style.display = 'block'; m.innerHTML = win ? 'VICTORY!<br><small>#1 — last brawler standing</small>' : `You placed #${G.rank}<br><small>${G.me.kills} brawler${G.me.kills === 1 ? '' : 's'} knocked out</small>`; m.insertAdjacentHTML('beforeend', '<br><button id="again" style="pointer-events:auto;margin-top:12px">PLAY AGAIN</button>'); $('again').onclick = () => { m.style.display = 'none'; $('menu').style.display = 'flex'; $('top').style.display = 'none'; G.mode = 'menu'; }; G.msgT = 0; }
$('play').onclick = startGame;
$('name').value = localStorage.getItem('ba-name') || '';
$('ctl').innerHTML = TOUCH ? '<b>Left stick</b> move · <b>right stick</b> aim and shoot · <b>SUPER</b> when charged (hits charge it).' : '<b>WASD</b> / arrows move · <b>mouse</b> aim · <b>click</b> shoot (3 shots, they recharge) · <b>Space / E</b> super · <b>M</b> mute';

function update(dt) {
  G.t += dt;
  if (G.mode === 'menu') { const a = G.t * 0.15; camPos.set(Math.cos(a) * 34, 24, Math.sin(a) * 34); camLook.set(0, 0, 0); return; }
  if (G.mode === 'play' || G.mode === 'end') {
    const tZ = clamp((G.t - T.ZONE_T0) / (T.ZONE_T1 - T.ZONE_T0), 0, 1); G.zone = T.ZONE0 + (T.ZONE1 - T.ZONE0) * tZ;
    for (const u of units) {
      if (!u.alive) continue;
      const wait = G.t < 2.2;   // short freeze at the start
      u.hidden = obs.some(o => o.k === 'bush' && Math.hypot(u.x - o.x, u.z - o.z) < o.r);
      if (wait) { u.wx = u.wz = 0; } else if (u === G.me && G.mode === 'play') playerInput(u, dt); else if (u.bot) aiThink(u, dt); else { u.wx = u.wz = 0; }
      const sp = T.SPEED * (1 + u.cubes * 0.02); u.vx = (u.wx || 0) * sp; u.vz = (u.wz || 0) * sp; moveUnit(u, u.vx, u.vz, dt);
      u.reload += dt; if (u.ammo < T.AMMO && u.reload >= T.RELOAD) { u.ammo++; u.reload = 0; } if (u.ammo >= T.AMMO) u.reload = 0;
      if (Math.hypot(u.x, u.z) > G.zone) hurt(u, T.ZONE_DPS * dt * (1 + (Math.hypot(u.x, u.z) - G.zone) * 0.05), null);
      u.hp = Math.min(maxHp(u), u.hp + (G.t - (u.lastHit || -9) > 4 ? 0 : 0));
      for (let i = cubes.length - 1; i >= 0; i--) { const c = cubes[i]; if (u.cubes < 10 && Math.hypot(c.x - u.x, c.z - u.z) < 1.1) { u.cubes++; u.hp += T.HP * T.CUBE_BOOST; scene.remove(c.mesh); cubes.splice(i, 1); puff(u.x, 1.5, u.z, 0x35e06f, 10, 3, 0.4); if (u === G.me) { blip(1800, 0.2, 0.1); say(`Power cube! +${Math.round(T.CUBE_BOOST * 100)}% HP & damage`, 1.4); } } }
      u.flash = Math.max(0, u.flash - dt);
    }
    // bullets
    for (let i = bullets.length - 1; i >= 0; i--) {
      const b = bullets[i]; b.x += b.vx * dt; b.z += b.vz * dt; b.life -= dt; let dead = b.life <= 0 || Math.hypot(b.x, b.z) > T.R + 1.5;
      if (!dead) for (const o of obs) { if (o.k === 'bush') continue; const hitO = o.k === 'box' ? Math.abs(b.x - o.x) < o.hx + 0.2 && Math.abs(b.z - o.z) < o.hz + 0.2 : Math.hypot(b.x - o.x, b.z - o.z) < o.r + 0.2; if (hitO) { dead = true; puff(b.x, 1.2, b.z, o.k === 'box' ? 0xd9a05b : 0xbbbbbb, 4, 3, 0.3); if (o.k === 'box') { o.hp--; o.mesh.scale.setScalar(0.92 + o.hp * 0.027); if (o.hp <= 0) { scene.remove(o.mesh); puff(o.x, 1, o.z, 0xd9a05b, 18, 6, 0.7); dropCube(o.x, o.z); blip(500, 0.3, 0.1, 'lp', 0.3); o.k = 'gone'; } } break; } }
      if (!dead) for (const u of units) { if (!u.alive || u === b.owner) continue; if (Math.hypot(b.x - u.x, b.z - u.z) < T.UNIT_R + 0.25) { hurt(u, b.dmg, b.owner); dead = true; if (b.owner === G.me) blip(2400, 0.05, 0.1); break; } }
      if (dead) { scene.remove(b.mesh); bullets.splice(i, 1); } else b.mesh.position.set(b.x, 1.2, b.z);
    }
    for (let i = obs.length - 1; i >= 0; i--) if (obs[i].k === 'gone') obs.splice(i, 1);
    for (const c of cubes) { c.t += dt; c.mesh.position.y = 0.7 + Math.sin(c.t * 3) * 0.15; c.mesh.rotation.y = c.t * 2; }
  }
  for (let i = puffs.length - 1; i >= 0; i--) { const p = puffs[i]; p.life -= dt; p.s.position.x += p.vx * dt; p.s.position.y += p.vy * dt; p.s.position.z += p.vz * dt; p.s.material.opacity = Math.max(0, p.life / p.max); if (p.life <= 0) { scene.remove(p.s); p.s.material.dispose(); puffs.splice(i, 1); } }
  G.msgT -= dt; G.shake = Math.max(0, G.shake - dt * 2);
}
function visuals(dt) {
  for (const u of units) {
    if (!u.alive) continue;
    u.mesh.position.set(u.x, 0, u.z); let d = u.face - u.mesh.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d)); u.mesh.rotation.y += d * (1 - Math.exp(-18 * dt));
    const sp = Math.hypot(u.vx, u.vz); u.walk += sp * dt * 2.2; const [l1, l2] = u.mesh.userData.legs; l1.rotation.x = Math.sin(u.walk) * 0.7 * Math.min(1, sp / 3); l2.rotation.x = -l1.rotation.x;
    u.mesh.userData.torso.position.y = 1.05 + Math.abs(Math.sin(u.walk)) * 0.06 * Math.min(1, sp / 3);
    const hideMe = u.hidden && u !== G.me; u.mesh.traverse(o => { if (o.material && o.material.transparent === false || o.isMesh) { /* keep */ } });
    u.mesh.visible = !(hideMe && !(G.me && Math.hypot(G.me.x - u.x, G.me.z - u.z) < T.BUSH_SEE));
    const fl = u.flash > 0; u.mesh.userData.torso.material.emissive.setHex(fl ? 0xff2222 : 0x000000);
  }
  if (G.mode !== 'menu' && G.me) { const m = G.me; const t = new THREE.Vector3(m.x, 0, m.z); camLook.lerp(t, 1 - Math.exp(-8 * dt)); camPos.set(camLook.x, 19, camLook.z + 12); if (G.shake > 0) camPos.add(new THREE.Vector3(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).multiplyScalar(G.shake * 0.5)); sun.position.set(camLook.x + 18, 40, camLook.z + 12); sun.target.position.set(camLook.x, 0, camLook.z); }
  cam.position.copy(camPos); cam.lookAt(camLook);
}

// ───────────────────────── HUD
const hc = $('hc'), hx = hc.getContext('2d'), _p = new THREE.Vector3();
const proj = (x, y, z) => { _p.set(x, y, z).project(cam); return [(_p.x * 0.5 + 0.5) * hc.width, (-_p.y * 0.5 + 0.5) * hc.height]; };
function drawHud() {
  const W = hc.width = innerWidth, H = hc.height = innerHeight; hx.clearRect(0, 0, W, H); if (G.mode === 'menu') return;
  hx.textAlign = 'center'; hx.font = '700 13px system-ui';
  // safe zone ring on the ground (screen-projected polyline)
  hx.strokeStyle = 'rgba(255,60,60,.9)'; hx.lineWidth = 4; hx.setLineDash([14, 8]); hx.beginPath(); for (let i = 0; i <= 72; i++) { const a = i / 72 * 6.283, [x, y] = proj(Math.sin(a) * G.zone, 0.05, Math.cos(a) * G.zone); i ? hx.lineTo(x, y) : hx.moveTo(x, y); } hx.stroke(); hx.setLineDash([]);
  for (const u of units) {
    if (!u.alive || !u.mesh.visible) continue; const [x, y] = proj(u.x, 2.7, u.z), w = 64, ratio = clamp(u.hp / maxHp(u), 0, 1), me = u === G.me;
    hx.fillStyle = '#0009'; hx.fillRect(x - w / 2 - 2, y - 2, w + 4, 11); hx.fillStyle = me ? '#35e06f' : '#ef4444'; hx.fillRect(x - w / 2, y, w * ratio, 7);
    hx.fillStyle = '#fff'; hx.strokeStyle = '#000a'; hx.lineWidth = 3; hx.strokeText(`${u.name}${u.cubes ? ' ⬢' + u.cubes : ''}`, x, y - 6); hx.fillText(`${u.name}${u.cubes ? ' ⬢' + u.cubes : ''}`, x, y - 6);
    if (me) { for (let i = 0; i < T.AMMO; i++) { hx.fillStyle = i < u.ammo ? '#ffd23f' : '#ffffff44'; hx.fillRect(x - w / 2 + i * (w / T.AMMO) + 1, y + 12, w / T.AMMO - 3, 6); } hx.fillStyle = '#0009'; hx.fillRect(x - w / 2, y + 21, w, 5); hx.fillStyle = u.sup >= T.SUPER_NEED ? '#ffe45c' : '#c084fc'; hx.fillRect(x - w / 2, y + 21, w * u.sup / T.SUPER_NEED, 5); }
  }
  if (G.me && G.me.alive && !TOUCH && G.mode === 'play') { // aim line
    const m = G.me, [x0, y0] = proj(m.x, 1.2, m.z), [x1, y1] = proj(m.x + Math.sin(m.face) * T.RANGE, 1.2, m.z + Math.cos(m.face) * T.RANGE); hx.strokeStyle = 'rgba(255,255,255,.35)'; hx.lineWidth = 3; hx.setLineDash([6, 8]); hx.beginPath(); hx.moveTo(x0, y0); hx.lineTo(x1, y1); hx.stroke(); hx.setLineDash([]);
  }
  hx.textAlign = 'right'; hx.font = '700 14px system-ui'; G.killFeed.forEach((k, i) => { hx.fillStyle = '#fff'; hx.strokeStyle = '#000b'; hx.lineWidth = 3; hx.strokeText(k, W - 14, 30 + i * 20); hx.fillText(k, W - 14, 30 + i * 20); });
  const alive = units.filter(u => u.alive).length, left = Math.max(0, T.ZONE_T1 - G.t);
  $('top').innerHTML = `🧍 ${alive} alive &nbsp; ⬢ ${G.me ? G.me.cubes : 0} &nbsp; ☠ ${G.me ? G.me.kills : 0} &nbsp; ${G.t < T.ZONE_T0 ? 'zone in ' + Math.ceil(T.ZONE_T0 - G.t) + 's' : left > 0 ? 'zone shrinking' : 'final zone'}`;
  if (G.mode === 'play') { const m = $('msg'); m.style.display = G.msgT > 0 || G.t < 2.2 ? 'block' : 'none'; if (G.t < 2.2) m.textContent = G.t < 0.8 ? '3' : G.t < 1.5 ? '2' : G.t < 2.1 ? '1' : 'GO!'; else if (G.msgT > 0) m.textContent = G.msg; }
}

// ───────────────────────── loop
function resize() { renderer.setSize(innerWidth, innerHeight, false); cam.aspect = innerWidth / innerHeight; cam.fov = innerWidth / innerHeight < 1.2 ? 50 : 38; cam.updateProjectionMatrix(); }
addEventListener('resize', resize); resize();
build();
let last = performance.now();
function frame(now) { const dt = Math.min(0.05, (now - last) / 1000); last = now; update(dt); visuals(dt); renderer.render(scene, cam); drawHud(); requestAnimationFrame(frame); }
requestAnimationFrame(frame);
window.__ba = { G, T, units, obs, bullets, cubes, startGame, THREE, sim: (n, dt = 0.033) => { for (let i = 0; i < n; i++) update(dt); } };
