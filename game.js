import * as THREE from 'three';
import { GLTFLoader } from './vendor/loaders/GLTFLoader.js';

// ---------- constants ----------
const LAPS = 3;
const N = 700;               // track samples
const HALF_W = 10;           // half road width
const MAX_SPEED = 56;        // units / s (x3.6 = km/h shown)
const OFFROAD_MAX = 20;
const NITRO_MAX = 82;
const AI_COUNT = 3;
const AI_COLORS = [0x2979ff, 0xffc107, 0x43a047];

// ---------- renderer / scene ----------
const canvas = document.getElementById('game');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
const mobile = matchMedia('(pointer: coarse)').matches;
renderer.setPixelRatio(Math.min(devicePixelRatio, mobile ? 1.5 : 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x87b9e8);
scene.fog = new THREE.Fog(0x87b9e8, 150, 600);
const camera = new THREE.PerspectiveCamera(65, 1, 0.5, 1500);
scene.add(new THREE.HemisphereLight(0xffffff, 0x4a6b3a, 1.1));
const sun = new THREE.DirectionalLight(0xffffff, 2.2);
sun.position.set(80, 140, 60);
sun.castShadow = true;
sun.shadow.mapSize.set(mobile ? 1024 : 2048, mobile ? 1024 : 2048);
Object.assign(sun.shadow.camera, { left: -70, right: 70, top: 70, bottom: -70, near: 1, far: 400 });
scene.add(sun, sun.target);

function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
addEventListener('orientationchange', () => setTimeout(resize, 200));
addEventListener('contextmenu', e => e.preventDefault());
document.addEventListener('touchmove', e => e.preventDefault(), { passive: false });
resize();

// ---------- track ----------
const ctrl = [[0,-120],[90,-110],[160,-40],[140,50],[70,90],[20,40],[-40,20],[-90,70],[-170,40],[-170,-50],[-100,-100]]
  .map(([x, z]) => new THREE.Vector3(x * 1.6, 0, z * 1.6));
const curve = new THREE.CatmullRomCurve3(ctrl, true, 'centripetal');
const pts = [], tans = [], nors = [];
for (let i = 0; i < N; i++) {
  const t = i / N;
  const p = curve.getPointAt(t);
  const tg = curve.getTangentAt(t); tg.y = 0; tg.normalize();
  pts.push(p); tans.push(tg);
  nors.push(new THREE.Vector3(-tg.z, 0, tg.x)); // left-hand side normal
}
const spacing = curve.getLength() / N;

function buildTrack() {
  // road
  const pos = [], idx = [];
  for (let i = 0; i < N; i++) {
    const p = pts[i], n = nors[i];
    pos.push(p.x + n.x * HALF_W, 0.03, p.z + n.z * HALF_W, p.x - n.x * HALF_W, 0.03, p.z - n.z * HALF_W);
    const a = i * 2, b = ((i + 1) % N) * 2;
    idx.push(a, a + 1, b, b, a + 1, b + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx); g.computeVertexNormals();
  const road = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0x3a3d42, roughness: 0.95, side: THREE.DoubleSide }));
  road.receiveShadow = true;
  scene.add(road);

  // kerbs (alternating red / white quads, both sides)
  const kp = [], kc = [], ki = [];
  const red = new THREE.Color(0xd32f2f), white = new THREE.Color(0xf5f5f5);
  let v = 0;
  for (let i = 0; i < N; i++) {
    const j = (i + 1) % N, col = (Math.floor(i / 4) % 2) ? red : white;
    for (const s of [1, -1]) {
      const a = pts[i], b = pts[j], na = nors[i], nb = nors[j];
      const in0 = HALF_W, out0 = HALF_W + 1.4;
      const q = [
        [a.x + na.x * s * in0, a.z + na.z * s * in0], [a.x + na.x * s * out0, a.z + na.z * s * out0],
        [b.x + nb.x * s * in0, b.z + nb.z * s * in0], [b.x + nb.x * s * out0, b.z + nb.z * s * out0]];
      for (const [x, z] of q) { kp.push(x, 0.05, z); kc.push(col.r, col.g, col.b); }
      ki.push(v, v + 1, v + 2, v + 2, v + 1, v + 3); v += 4;
    }
  }
  const kg = new THREE.BufferGeometry();
  kg.setAttribute('position', new THREE.Float32BufferAttribute(kp, 3));
  kg.setAttribute('color', new THREE.Float32BufferAttribute(kc, 3));
  kg.setIndex(ki); kg.computeVertexNormals();
  const kerb = new THREE.Mesh(kg, new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide }));
  kerb.receiveShadow = true;
  scene.add(kerb);

  // centre dashes
  const dash = new THREE.InstancedMesh(new THREE.BoxGeometry(4, 0.02, 0.5), new THREE.MeshBasicMaterial({ color: 0xdddddd }), N / 10);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s1 = new THREE.Vector3(1, 1, 1);
  for (let k = 0; k < N / 10; k++) {
    const i = k * 10 % N;
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.atan2(-tans[i].z, tans[i].x));
    m.compose(new THREE.Vector3(pts[i].x, 0.06, pts[i].z), q, s1);
    dash.setMatrixAt(k, m);
  }
  scene.add(dash);

  // start / finish line (checkered)
  const cv = document.createElement('canvas'); cv.width = 128; cv.height = 32;
  const cx = cv.getContext('2d');
  for (let y = 0; y < 4; y++) for (let x = 0; x < 16; x++) { cx.fillStyle = (x + y) % 2 ? '#111' : '#fff'; cx.fillRect(x * 8, y * 8, 8, 8); }
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  const line = new THREE.Mesh(new THREE.PlaneGeometry(3, HALF_W * 2), new THREE.MeshBasicMaterial({ map: tex }));
  line.rotation.set(-Math.PI / 2, 0, 0);
  const lg = new THREE.Group(); lg.add(line);
  lg.position.set(pts[0].x, 0.07, pts[0].z);
  lg.rotation.y = Math.atan2(-tans[0].z, tans[0].x);
  scene.add(lg);

  // ground
  const gc = document.createElement('canvas'); gc.width = gc.height = 64;
  const gx = gc.getContext('2d'); gx.fillStyle = '#4c8f3a'; gx.fillRect(0, 0, 64, 64);
  for (let i = 0; i < 300; i++) { gx.fillStyle = `rgba(${40 + Math.random() * 30},${110 + Math.random() * 50},50,.5)`; gx.fillRect(Math.random() * 64, Math.random() * 64, 2, 2); }
  const gt = new THREE.CanvasTexture(gc); gt.wrapS = gt.wrapT = THREE.RepeatWrapping; gt.repeat.set(200, 200); gt.colorSpace = THREE.SRGBColorSpace;
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(3000, 3000), new THREE.MeshStandardMaterial({ map: gt, roughness: 1 }));
  ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true;
  scene.add(ground);

  // trees
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const trunkG = new THREE.CylinderGeometry(0.5, 0.7, 3, 6), leafG = new THREE.ConeGeometry(3.2, 8, 7);
  const trunks = new THREE.InstancedMesh(trunkG, new THREE.MeshStandardMaterial({ color: 0x6d4c2f }), 260);
  const leaves = new THREE.InstancedMesh(leafG, new THREE.MeshStandardMaterial({ color: 0x2e6b34 }), 260);
  let count = 0;
  for (let tries = 0; tries < 4000 && count < (mobile ? 120 : 260); tries++) {
    const x = (rnd() - 0.5) * 900, z = (rnd() - 0.5) * 700;
    let min = 1e9;
    for (let i = 0; i < N; i += 3) { const dx = pts[i].x - x, dz = pts[i].z - z; min = Math.min(min, dx * dx + dz * dz); }
    if (min < (HALF_W + 9) ** 2) continue;
    const s = 0.8 + rnd() * 0.9;
    m.compose(new THREE.Vector3(x, 1.5 * s, z), q.identity(), new THREE.Vector3(s, s, s)); trunks.setMatrixAt(count, m);
    m.compose(new THREE.Vector3(x, 6.5 * s, z), q.identity(), new THREE.Vector3(s, s, s)); leaves.setMatrixAt(count, m);
    count++;
  }
  trunks.count = leaves.count = count;
  trunks.castShadow = leaves.castShadow = true;
  scene.add(trunks, leaves);
}
buildTrack();

// ---------- effects: particles + skid marks ----------
function makePool(n, color, additive, baseSize) {
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(n * 3).fill(-999), size = new Float32Array(n), alpha = new Float32Array(n);
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
  geo.setAttribute('aAlpha', new THREE.BufferAttribute(alpha, 1));
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    uniforms: { uColor: { value: new THREE.Color(color) }, uScale: { value: 600 } },
    vertexShader: 'attribute float aSize; attribute float aAlpha; varying float vA; uniform float uScale; void main(){ vA=aAlpha; vec4 mv=modelViewMatrix*vec4(position,1.0); gl_PointSize=aSize*uScale/-mv.z; gl_Position=projectionMatrix*mv; }',
    fragmentShader: 'uniform vec3 uColor; varying float vA; void main(){ float d=length(gl_PointCoord-0.5)*2.0; float a=smoothstep(1.0,0.0,d)*vA; if(a<0.01) discard; gl_FragColor=vec4(uColor,a); }'
  });
  const pts = new THREE.Points(geo, mat); pts.frustumCulled = false; scene.add(pts);
  const p = { n, pos, size, alpha, geo, mat, vel: new Float32Array(n * 3), life: new Float32Array(n), max: new Float32Array(n), grow: new Float32Array(n), base: new Float32Array(n), head: 0, baseSize };
  return p;
}
const smoke = makePool(160, 0xe8e8e8, false, 1.6), flame = makePool(120, 0xffa030, true, 0.9);
function emit(P, x, y, z, vx, vy, vz, life, size, grow) {
  const i = P.head; P.head = (P.head + 1) % P.n;
  P.pos[i * 3] = x; P.pos[i * 3 + 1] = y; P.pos[i * 3 + 2] = z;
  P.vel[i * 3] = vx; P.vel[i * 3 + 1] = vy; P.vel[i * 3 + 2] = vz;
  P.life[i] = P.max[i] = life; P.base[i] = size; P.grow[i] = grow;
}
function updPool(P, dt) {
  for (let i = 0; i < P.n; i++) {
    if (P.life[i] <= 0) { P.alpha[i] = 0; continue; }
    P.life[i] -= dt; const t = Math.max(0, P.life[i] / P.max[i]);
    P.pos[i * 3] += P.vel[i * 3] * dt; P.pos[i * 3 + 1] += P.vel[i * 3 + 1] * dt; P.pos[i * 3 + 2] += P.vel[i * 3 + 2] * dt;
    P.size[i] = P.base[i] + P.grow[i] * (1 - t); P.alpha[i] = t * 0.7;
    if (P.life[i] <= 0) { P.alpha[i] = 0; P.pos[i * 3 + 1] = -999; }
  }
  P.geo.attributes.position.needsUpdate = P.geo.attributes.aSize.needsUpdate = P.geo.attributes.aAlpha.needsUpdate = true;
  P.mat.uniforms.uScale.value = renderer.domElement.height * 0.4;
}
const SKID_N = 360;
const skids = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.55, 1.3).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x0b0b0b, transparent: true, opacity: 0.55, depthWrite: false }), SKID_N);
skids.frustumCulled = false; skids.count = 0; scene.add(skids);
let skidHead = 0;
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _up = new THREE.Vector3(0, 1, 0), _s = new THREE.Vector3(1, 1, 1);
function addSkid(x, z, h) {
  _q.setFromAxisAngle(_up, h);
  _m.compose(new THREE.Vector3(x, 0.075, z), _q, _s);
  skids.setMatrixAt(skidHead, _m); skidHead = (skidHead + 1) % SKID_N;
  skids.count = Math.min(SKID_N, skids.count + 1); skids.instanceMatrix.needsUpdate = true;
}

// ---------- cars ----------
function nearestIdx(x, z, from, win = 20) {
  let best = from, bd = 1e12;
  for (let k = -win; k <= win; k++) {
    const i = (from + k + N) % N, dx = pts[i].x - x, dz = pts[i].z - z, d = dx * dx + dz * dz;
    if (d < bd) { bd = d; best = i; }
  }
  return [best, Math.sqrt(bd)];
}

function prepWheels(model) {
  // split each wheel out into pivot -> mesh so it can spin and steer around its own centre
  const found = [];
  model.traverse(o => {
    if (!o.isMesh) return;
    o.geometry.computeBoundingBox();
    const sz = new THREE.Vector3(); o.geometry.boundingBox.getSize(sz);
    if (sz.x > 0.5 && Math.abs(sz.x - sz.y) < 0.05 && sz.z < 0.4) found.push(o);
  });
  for (const m of found) {
    const c = new THREE.Vector3(); m.geometry.boundingBox.getCenter(c);
    m.updateMatrix();
    m.geometry = m.geometry.clone().translate(-c.x, -c.y, -c.z);
    const parent = m.parent, piv = new THREE.Group();
    c.applyMatrix4(m.matrix);                       // wheels are instanced nodes: world centre = node transform * local centre
    m.position.set(0, 0, 0); m.quaternion.identity(); m.scale.set(1, 1, 1);
    piv.position.copy(c); piv.userData.wheel = true; piv.userData.front = c.x > 0;
    parent.add(piv); piv.add(m);
  }
}

function makeCar(model, color) {
  const g = model.clone(true);
  g.traverse(o => {
    if (o.isMesh) {
      o.castShadow = true;
      o.material = o.material.clone();
      const c = o.material.color;
      if (color != null && c.r > 0.5 && c.g < 0.3 && c.b < 0.3) o.material.color.set(color);
    }
  });
  const root = new THREE.Group(); root.add(g); scene.add(root);
  root.inner = g; root.wheels = [];
  g.traverse(o => { if (o.userData.wheel) root.wheels.push({ piv: o, mesh: o.children[0], front: o.userData.front }); });
  root.roll = 0; root.pitch = 0; root.spin = 0;
  return root;
}

const player = { x: 0, z: 0, h: 0, vx: 0, vz: 0, steer: 0, idx: 0, prog: 0, lap: 0, lapStart: 0, best: null, off: false, mesh: null, finished: false,
  nitro: 0.6, nitroOn: false, drifting: false, driftScore: 0, driftTotal: 0, driftCombo: 1, driftIdle: 0, vf: 0, slip: 0, accel: 0 };
const ais = [];
const state = { mode: 'loading', t: 0, countdown: 0, raceTime: 0, result: null };

function gridSlot(k) { // k = 0..AI_COUNT ; 0 = pole
  const i = (N - 8 - k * 9 + N) % N;
  const side = (k % 2 ? -1 : 1) * 4;
  return { i, x: pts[i].x + nors[i].x * side, z: pts[i].z + nors[i].z * side, h: Math.atan2(-tans[i].z, tans[i].x), prog: i - N, side };
}

function resetRace() {
  const slots = [...Array(AI_COUNT + 1).keys()];
  const pSlot = slots[slots.length - 1];
  const s = gridSlot(pSlot);
  Object.assign(player, { x: s.x, z: s.z, h: s.h, vx: 0, vz: 0, steer: 0, idx: s.i, prog: s.prog, lap: 0, best: null, finished: false, off: false, nitro: 0.6, nitroOn: false, drifting: false, driftScore: 0, driftTotal: 0, driftCombo: 1, driftIdle: 0, vf: 0, slip: 0, accel: 0 });
  ais.forEach((a, k) => {
    const g = gridSlot(k);
    Object.assign(a, { prog: g.prog, side: g.side, speed: 0, finished: false, lap: 0 });
  });
  state.mode = 'countdown'; state.countdown = 3; state.raceTime = 0; state.result = null;
  player.lapStart = 0;
  msg('');
}

// ---------- input ----------
const keys = {};
addEventListener('keydown', e => {
  keys[e.code] = true; startAudio();
  if (e.code === 'KeyM') toggleMute();
  if ((e.code === 'Enter' || e.code === 'KeyR') && state.mode === 'finished') resetRace();
  if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault();
});
addEventListener('keyup', e => { keys[e.code] = false; });
const touch = {};
document.querySelectorAll('#touch button[data-k]').forEach(b => {
  const k = b.dataset.k;
  b.addEventListener('pointerdown', e => { touch[k] = true; b.classList.add('on'); startAudio(); b.setPointerCapture(e.pointerId); });
  const up = () => { touch[k] = false; b.classList.remove('on'); };
  b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up);
});
const inp = () => ({
  gas: keys.ArrowUp || keys.KeyW || touch.gas,
  brake: keys.ArrowDown || keys.KeyS || touch.brake,
  left: keys.ArrowLeft || keys.KeyA || touch.left,
  right: keys.ArrowRight || keys.KeyD || touch.right,
  hand: keys.Space || touch.drift,
  nitro: keys.ShiftLeft || keys.ShiftRight || keys.KeyN || touch.nitro,
});

// ---------- tilt (gyroscope) steering ----------
const tilt = { on: false, val: 0 };
const tiltBtn = document.getElementById('tiltbtn'), $wheel = document.getElementById('wheel');
function onOrient(e) {
  if (e.beta == null || e.gamma == null) return;
  const b = e.beta * Math.PI / 180, g = e.gamma * Math.PI / 180;
  // gravity-up vector in device coordinates (x right, y top of phone)
  const ux = -Math.cos(b) * Math.sin(g), uy = Math.sin(b);
  const ang = ((screen.orientation && screen.orientation.angle != null) ? screen.orientation.angle : (window.orientation || 0)) * Math.PI / 180;
  const rightComp = ux * Math.cos(ang) - uy * Math.sin(ang); // component of "up" along the screen's right edge
  let v = rightComp / 0.42;                                   // game steer: +1 = left, -1 = right; ~25 deg tilt = full lock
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
tiltBtn.addEventListener('click', () => { startAudio(); setTilt(!tilt.on); });
tiltBtn.addEventListener('pointerdown', e => e.stopPropagation());

addEventListener('pointerdown', () => { if (state.mode === 'finished' && state.raceTime > 0 && performance.now() - (state.finishAt || 0) > 1500) resetRace(); });
// ---------- audio ----------
let actx, osc, gain, muted = false;
function startAudio() {
  if (actx) { if (actx.state === 'suspended') actx.resume(); return; }
  try {
    actx = new (window.AudioContext || window.webkitAudioContext)();
    osc = actx.createOscillator(); osc.type = 'sawtooth';
    const lp = actx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 600;
    gain = actx.createGain(); gain.gain.value = 0;
    osc.connect(lp).connect(gain).connect(actx.destination); osc.start();
  } catch { actx = null; }
}
function toggleMute() { muted = !muted; }
function beep(f, d = 0.15) {
  if (!actx || muted) return;
  const o = actx.createOscillator(), g = actx.createGain();
  o.frequency.value = f; g.gain.value = 0.08;
  o.connect(g).connect(actx.destination); o.start(); o.stop(actx.currentTime + d);
}

// ---------- HUD ----------
const $info = document.getElementById('info'), $speed = document.getElementById('speed'), $msg = document.getElementById('msg');
const mini = document.getElementById('mini'), mctx = mini.getContext('2d');
function msg(big, small = '', button = false) {
  $msg.innerHTML = big || small ? `<div class="big">${big}</div><div class="small">${small}</div>${button ? '<button id="again">Race again</button>' : ''}` : '';
  if (button) document.getElementById('again').onclick = resetRace;
}
const fmt = t => { if (t == null) return '--:--.---'; const m = Math.floor(t / 60); return `${m}:${(t - m * 60).toFixed(3).padStart(6, '0')}`; };
const ord = n => n + (['th', 'st', 'nd', 'rd'][(n % 100 > 10 && n % 100 < 14) ? 0 : Math.min(n % 10, 4) % 4] || 'th');

let bounds;
{ let a = 1e9, b = -1e9, c = 1e9, d = -1e9; for (const p of pts) { a = Math.min(a, p.x); b = Math.max(b, p.x); c = Math.min(c, p.z); d = Math.max(d, p.z); } bounds = { a, b, c, d }; }
function drawMini() {
  const W = mini.width, pad = 24, sc = Math.min((W - pad * 2) / (bounds.b - bounds.a), (W - pad * 2) / (bounds.d - bounds.c));
  const X = x => pad + (x - bounds.a) * sc, Y = z => pad + (z - bounds.c) * sc;
  mctx.clearRect(0, 0, W, W);
  mctx.lineWidth = 8; mctx.strokeStyle = '#ddd'; mctx.lineJoin = 'round'; mctx.beginPath();
  pts.forEach((p, i) => i ? mctx.lineTo(X(p.x), Y(p.z)) : mctx.moveTo(X(p.x), Y(p.z))); mctx.closePath(); mctx.stroke();
  const dot = (x, z, c, r) => { mctx.fillStyle = c; mctx.beginPath(); mctx.arc(X(x), Y(z), r, 0, 7); mctx.fill(); };
  ais.forEach((a, k) => dot(a.x, a.z, '#' + AI_COLORS[k].toString(16).padStart(6, '0'), 7));
  dot(player.x, player.z, '#ff3030', 9);
}

// ---------- update ----------
function rank() {
  const all = [{ p: player.prog, me: true }, ...ais.map(a => ({ p: a.prog }))];
  all.sort((a, b) => b.p - a.p);
  return all.findIndex(a => a.me) + 1;
}

function stepPlayer(dt) {
  const c = state.mode === 'racing' || state.mode === 'finished' ? inp() : {};
  const fx = Math.cos(player.h), fz = -Math.sin(player.h), sx = Math.sin(player.h), sz = Math.cos(player.h);
  let vf = player.vx * fx + player.vz * fz, vl = player.vx * sx + player.vz * sz;
  const prevVf = vf;
  if (state.mode === 'finished') { c.gas = false; c.brake = true; c.nitro = false; c.hand = false; }
  // nitro
  const wantNos = !!c.nitro && player.nitro > 0.01 && vf > -1;
  if (wantNos && !player.nitroOn) { beep(660, 0.25); if (navigator.vibrate) navigator.vibrate(40); }
  player.nitroOn = wantNos;
  if (wantNos) player.nitro = Math.max(0, player.nitro - 0.28 * dt);
  const maxV = player.off ? OFFROAD_MAX : (wantNos ? NITRO_MAX : MAX_SPEED);
  const accel = wantNos ? 62 : 30;
  if (c.gas || wantNos) vf += accel * Math.max(0, 1 - vf / maxV) * dt * (vf < maxV ? 1 : 0);
  if (c.brake) vf += (vf > 0 ? -55 : -14) * dt;
  vf -= vf * 0.12 * dt;
  if (!c.gas && !c.brake && !wantNos) vf -= Math.sign(vf) * Math.min(Math.abs(vf), 6 * dt);
  if (vf > maxV) vf -= (vf - maxV) * Math.min(1, (wantNos ? 1 : 2.5) * dt);
  if (player.off) vf -= vf * 1.2 * dt;
  const target = tilt.on ? tilt.val : (c.left ? 1 : 0) - (c.right ? 1 : 0);
  player.steer += (target - player.steer) * Math.min(1, (tilt.on ? 12 : 8) * dt);
  const sp = Math.abs(vf);
  // drift: hold the drift button (Space) to break traction; the car keeps its speed and slides
  const drift = !!c.hand && sp > 14 && !player.off;
  const yaw = player.steer * 1.9 * Math.min(1, sp / 9) / (1 + sp / 70) * (vf >= 0 ? 1 : -1) * (drift ? 1.55 : 1);
  player.h += yaw * dt;
  vl *= Math.exp(-(drift ? 1.6 : (c.hand ? 3 : 7)) * dt);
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
      if (player.off) { player.driftScore = 0; } else { player.driftTotal += Math.round(player.driftScore); if (player.driftScore > 60) beep(990, 0.12); }
      player.driftScore = 0; player.driftCombo = 1; player.drifting = false;
    }
  }

  const [i, d] = nearestIdx(player.x, player.z, player.idx);
  let di = i - player.idx; if (di < -N / 2) di += N; if (di > N / 2) di -= N;
  player.idx = i; player.prog += di;
  player.off = d > HALF_W + 1.4;
  // soft wall far from road
  if (d > HALF_W + 30) {
    const k = (HALF_W + 30) / d; const px = pts[i].x, pz = pts[i].z;
    player.x = px + (player.x - px) * k; player.z = pz + (player.z - pz) * k; player.vx *= 0.9; player.vz *= 0.9;
  }

  // lap logic
  if (player.prog >= (player.lap + 1) * N && state.mode === 'racing') {
    const lt = state.raceTime - player.lapStart; player.lapStart = state.raceTime;
    if (player.best == null || lt < player.best) player.best = lt;
    player.lap++; beep(880);
    if (player.lap >= LAPS) finish();
  }
}

function finish() {
  state.mode = 'finished'; player.finished = true; state.finishAt = performance.now();
  const pos = rank();
  msg(`${ord(pos)} place`, `Total ${fmt(state.raceTime)} · Best lap ${fmt(player.best)}<br>Press Enter / R or tap to race again`, true);
  beep(1200, 0.4);
}

function stepAI(dt) {
  ais.forEach((a, k) => {
    const base = [0.93, 0.89, 0.85][k] * 49;
    const i = ((Math.floor(a.prog) % N) + N) % N, j = (i + 1) % N;
    const cur = Math.abs(Math.atan2(tans[i].x * tans[(i + 12) % N].z - tans[i].z * tans[(i + 12) % N].x, tans[i].x * tans[(i + 12) % N].x + tans[i].z * tans[(i + 12) % N].z));
    const want = state.mode === 'racing' || state.mode === 'finished' ? base * (1 - Math.min(0.35, cur * 0.5)) : 0;
    a.speed += (want - a.speed) * Math.min(1, 1.5 * dt);
    a.prog += a.speed * dt / spacing;
    const f = a.prog - Math.floor(a.prog), side = a.side * 0.9;
    const px = pts[i].x * (1 - f) + pts[j].x * f, pz = pts[i].z * (1 - f) + pts[j].z * f;
    const nx = nors[i].x * (1 - f) + nors[j].x * f, nz = nors[i].z * (1 - f) + nors[j].z * f;
    const tx = tans[i].x * (1 - f) + tans[j].x * f, tz = tans[i].z * (1 - f) + tans[j].z * f;
    a.x = px + nx * side; a.z = pz + nz * side; a.h = Math.atan2(-tz, tx);
    a.mesh.position.set(a.x, 0, a.z); a.mesh.rotation.y = a.h;
    spinCar(a.mesh, a.speed, 0, dt);
    // bump the player
    const dx = player.x - a.x, dz = player.z - a.z, dist = Math.hypot(dx, dz);
    if (dist < 3.6 && dist > 0.01) {
      const push = (3.6 - dist) / dist;
      player.x += dx * push * 0.6; player.z += dz * push * 0.6;
      player.vx *= 0.97; player.vz *= 0.97;
    }
  });
}

const cam = new THREE.Vector3(), look = new THREE.Vector3();
let camInit = false;
function updateCamera(dt) {
  const fx = Math.cos(player.h), fz = -Math.sin(player.h);
  const sp = Math.hypot(player.vx, player.vz);
  const nos = player.nitroOn ? 2.2 : 0;
  const want = new THREE.Vector3(player.x - fx * (9 + sp * 0.04 + nos), 4 + sp * 0.02, player.z - fz * (9 + sp * 0.04 + nos));
  if (!camInit) { cam.copy(want); camInit = true; }
  cam.lerp(want, Math.min(1, 6 * dt));
  camera.position.copy(cam);
  look.set(player.x + fx * 8, 1.2, player.z + fz * 8);
  const sh = camera.userData.shake || 0;
  if (sh) { camera.position.x += (Math.random() - 0.5) * sh * 2; camera.position.y += (Math.random() - 0.5) * sh * 2; }
  camera.lookAt(look);
  camera.rotateZ(-(player.steer * 0.035 + (player.drifting ? Math.sign(player.steer) * 0.03 : 0)) * Math.min(1, sp / 30));
  camera.fov += ((62 + sp * 0.35 + (player.nitroOn ? 14 : 0)) - camera.fov) * Math.min(1, 4 * dt);
  camera.updateProjectionMatrix();
  sun.position.set(player.x + 80, 140, player.z + 60); sun.target.position.set(player.x, 0, player.z);
}

const $fx = document.getElementById('fx'), $nitro = document.getElementById('nitro'), $drift = document.getElementById('drift');
function spinCar(car, vf, steer, dt) {
  car.spin += vf / 0.36 * dt;
  for (const w of car.wheels) { w.mesh.rotation.z = -car.spin; if (w.front) w.piv.rotation.y = steer * 0.5; }
}
let simT = 0;
function animatePlayer(dt) {
  simT += dt;
  const car = player.mesh, sp = Math.abs(player.vf), vf = player.vf;
  spinCar(car, vf, player.steer, dt);
  const lat = Math.max(-1, Math.min(1, player.steer * Math.min(1, sp / 30)));
  const roll = lat * 0.07 + (player.drifting ? Math.sign(player.steer) * 0.05 : 0);
  const pitch = Math.max(-0.05, Math.min(0.05, player.accel * 0.0016)) + (player.nitroOn ? 0.03 : 0);
  car.roll += (roll - car.roll) * Math.min(1, 7 * dt); car.pitch += (pitch - car.pitch) * Math.min(1, 7 * dt);
  car.inner.rotation.x = car.roll; car.inner.rotation.z = car.pitch;
  const rumble = (player.off ? 0.07 : 0.012) * Math.min(1, sp / 25);
  car.inner.position.y = Math.sin(simT * 38) * rumble + Math.sin(simT * 11) * rumble * 0.6;
  const fx = Math.cos(player.h), fz = -Math.sin(player.h), sx = Math.sin(player.h), sz = Math.cos(player.h);
  // exhaust flames on nitro
  if (player.nitroOn) for (let k = 0; k < 2; k++) {
    const side = (Math.random() < 0.5 ? -0.55 : 0.55);
    emit(flame, player.x - fx * 2.25 + sx * side, 0.55, player.z - fz * 2.25 + sz * side, -fx * (10 + Math.random() * 8) + (Math.random() - 0.5) * 2, Math.random() * 1.2, -fz * (10 + Math.random() * 8) + (Math.random() - 0.5) * 2, 0.28, 1.5, 1.4);
  }
  // tyre smoke + skid marks when sliding, dust when off-road
  const sliding = player.drifting || (player.slip > 4.5 && sp > 14);
  if ((sliding || (player.off && sp > 8)) && state.mode !== 'countdown') {
    for (const wx of [-1, 1]) {
      const px = player.x - fx * 1.3 + sx * wx * 0.95, pz = player.z - fz * 1.3 + sz * wx * 0.95;
      emit(smoke, px, 0.25, pz, (Math.random() - 0.5) * 2 - fx * 2, 0.8 + Math.random(), (Math.random() - 0.5) * 2 - fz * 2, player.off ? 0.7 : 0.9, 1.4, player.off ? 2.5 : 3.6);
      if (sliding && !player.off) addSkid(px, pz, player.h);
    }
  }
  // screen effects
  $fx.style.opacity = player.nitroOn ? '0.9' : '0';
  camera.userData.shake = player.nitroOn ? 0.09 : (player.off ? 0.04 * Math.min(1, sp / 20) : 0);
}

function updateHud() {
  $nitro.firstElementChild.style.width = (player.nitro * 100).toFixed(0) + '%';
  $nitro.classList.toggle('low', player.nitro < 0.15);
  if (player.drifting && player.driftScore > 20) {
    $drift.style.opacity = 1;
    $drift.innerHTML = `DRIFT ${Math.round(player.driftScore)}<small>x${player.driftCombo.toFixed(1)} combo</small>`;
  } else $drift.style.opacity = 0;
  $wheel.style.transform = `rotate(${(-player.steer * 95).toFixed(0)}deg)`;
  const kmh = Math.round(Math.abs(player.vf || 0) * 3.6);
  $speed.innerHTML = `${kmh} <small>km/h</small>`;
  const lap = Math.min(player.lap + 1, LAPS), cur = state.mode === 'racing' ? state.raceTime - player.lapStart : 0;
  $info.innerHTML = `Lap ${lap}/${LAPS}<br>${ord(rank())} of ${AI_COUNT + 1}<br><span>Drift ${player.driftTotal}<br>Time ${fmt(state.raceTime)}<br>Lap ${fmt(cur)}<br>Best ${fmt(player.best)}</span>`;
  if (actx) {
    const sp = Math.abs(player.vf || 0);
    osc.frequency.setTargetAtTime(55 + sp * 3.2, actx.currentTime, 0.05);
    gain.gain.setTargetAtTime(muted || state.mode === 'loading' ? 0 : 0.05 + Math.min(0.05, sp / 1000), actx.currentTime, 0.1);
  }
}

function updatePool2(dt) { updPool(smoke, dt); updPool(flame, dt); }
let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (state.mode === 'loading') { renderer.render(scene, camera); return; }
  if (state.mode === 'countdown') {
    const prev = Math.ceil(state.countdown);
    state.countdown -= dt;
    const c = Math.ceil(state.countdown);
    if (c !== prev) beep(c > 0 ? 440 : 880);
    if (state.countdown <= 0) { state.mode = 'racing'; msg('GO!'); setTimeout(() => state.mode === 'racing' && msg(''), 900); }
    else msg(String(c), mobile ? 'Hold ▲ to go · DRIFT to slide · NOS = nitro · tap 🎮 Tilt to steer with your phone' : 'Arrows / WASD drive · Space = drift · Shift = nitro · M = mute');
  } else if (state.mode === 'racing') state.raceTime += dt;
  stepPlayer(dt);
  stepAI(dt);
  player.mesh.position.set(player.x, 0, player.z);
  player.mesh.rotation.y = player.h;
  animatePlayer(dt);
  updatePool2(dt);
  updateCamera(dt); updateHud(); drawMini();
  renderer.render(scene, camera);
}

// ---------- boot ----------
new GLTFLoader().load('./assets/car.glb', gltf => {
  const model = gltf.scene;
  prepWheels(model);
  player.mesh = makeCar(model, null);
  for (let k = 0; k < AI_COUNT; k++) ais.push({ mesh: makeCar(model, AI_COLORS[k]), x: 0, z: 0, h: 0, prog: 0, speed: 0, side: 0 });
  resetRace();
  requestAnimationFrame(frame);
}, undefined, err => { msg('Failed to load car model', String(err && err.message || err)); });
requestAnimationFrame(frame);
