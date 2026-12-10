import * as THREE from 'three';
import { GLTFLoader } from './vendor/loaders/GLTFLoader.js';
import { track, THEMES, N, HALF_W, BARRIER, initWorld, build as buildWorld, update as updateWorld } from './world.js?v=6';
import { startAudio, toggleMute, beep, crash, updateAudio } from './audio.js?v=6';

// ---------- constants ----------
const LAPS = 3;
const MAX_SPEED = 56;        // units / s (x3.6 = km/h shown)
const OFFROAD_MAX = 26;
const NITRO_MAX = 82;
const AI_COUNT = 3;
const AI_COLORS = [0x2979ff, 0xffc107, 0x43a047];
const AI_PACE = [0.94, 0.9, 0.86];
const mobile = matchMedia('(pointer: coarse)').matches;

// ---------- tiny persistence (best times + ghost, stored in the browser) ----------
const store = {
  get(k, d) { try { const v = localStorage.getItem('sr:' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem('sr:' + k, JSON.stringify(v)); } catch { /* ignore */ } },
};

// ---------- renderer / scene ----------
const canvas = document.getElementById('game');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
const basePR = Math.min(devicePixelRatio, mobile ? 1.5 : 2);
let pr = basePR;
renderer.setPixelRatio(pr);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(65, 1, 0.5, 2000);
const hemi = new THREE.HemisphereLight(0xffffff, 0x4a6b3a, 1.1);
const sun = new THREE.DirectionalLight(0xffffff, 2.2);
sun.castShadow = true;
sun.shadow.mapSize.set(mobile ? 1024 : 2048, mobile ? 1024 : 2048);
Object.assign(sun.shadow.camera, { left: -70, right: 70, top: 70, bottom: -70, near: 1, far: 400 });
scene.add(hemi, sun, sun.target);
const headSpot = new THREE.SpotLight(0xfff0d0, 0, 90, 0.5, 0.6, 1.1);
scene.add(headSpot, headSpot.target);
initWorld({ scene, sun, hemi, mobile });

function resize() {
  renderer.setPixelRatio(pr);
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
addEventListener('orientationchange', () => setTimeout(resize, 200));
addEventListener('contextmenu', e => e.preventDefault());
document.addEventListener('touchmove', e => e.preventDefault(), { passive: false });
resize();

// ---------- effects: particles + skid marks ----------
function makePool(n, color, additive) {
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(n * 3).fill(-999), size = new Float32Array(n), alpha = new Float32Array(n);
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
  geo.setAttribute('aAlpha', new THREE.BufferAttribute(alpha, 1));
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    uniforms: { uColor: { value: new THREE.Color(color) }, uScale: { value: 400 } },
    vertexShader: 'attribute float aSize; attribute float aAlpha; varying float vA; uniform float uScale; void main(){ vA=aAlpha; vec4 mv=modelViewMatrix*vec4(position,1.0); gl_PointSize=aSize*uScale/-mv.z; gl_Position=projectionMatrix*mv; }',
    fragmentShader: 'uniform vec3 uColor; varying float vA; void main(){ float d=length(gl_PointCoord-0.5)*2.0; float a=smoothstep(1.0,0.0,d)*vA; if(a<0.01) discard; gl_FragColor=vec4(uColor,a); }'
  });
  const obj = new THREE.Points(geo, mat); obj.frustumCulled = false; scene.add(obj);
  return { n, pos, size, alpha, geo, mat, vel: new Float32Array(n * 3), life: new Float32Array(n), max: new Float32Array(n), grow: new Float32Array(n), base: new Float32Array(n), head: 0 };
}
const smoke = makePool(160, 0xe8e8e8, false), flame = makePool(160, 0xffa030, true);
function emit(P, x, y, z, vx, vy, vz, life, size, grow) {
  const i = P.head; P.head = (P.head + 1) % P.n;
  P.pos[i*3] = x; P.pos[i*3+1] = y; P.pos[i*3+2] = z; P.vel[i*3] = vx; P.vel[i*3+1] = vy; P.vel[i*3+2] = vz;
  P.life[i] = P.max[i] = life; P.base[i] = size; P.grow[i] = grow;
}
function updPool(P, dt) {
  for (let i = 0; i < P.n; i++) {
    if (P.life[i] <= 0) { P.alpha[i] = 0; continue; }
    P.life[i] -= dt; const t = Math.max(0, P.life[i] / P.max[i]);
    P.pos[i*3] += P.vel[i*3] * dt; P.pos[i*3+1] += P.vel[i*3+1] * dt; P.pos[i*3+2] += P.vel[i*3+2] * dt;
    P.size[i] = P.base[i] + P.grow[i] * (1 - t); P.alpha[i] = t * 0.7;
    if (P.life[i] <= 0) { P.alpha[i] = 0; P.pos[i*3+1] = -999; }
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
  _q.setFromAxisAngle(_up, h); _m.compose(new THREE.Vector3(x, 0.075, z), _q, _s);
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

function makeCar(model, color) {
  const g = model.clone(true);
  const tails = [], heads = [];
  g.traverse(o => {
    if (!o.isMesh) return;
    o.castShadow = true;
    o.material = o.material.clone();
    if (o.name === 'tl') tails.push(o.material);
    else if (o.name === 'hl1' || o.name === 'hl2') heads.push(o.material);
    else { const c = o.material.color; if (color != null && c.r > 0.5 && c.g < 0.3 && c.b < 0.3) c.set(color); }
  });
  const root = new THREE.Group(); root.add(g); scene.add(root);
  root.inner = g; root.wheels = []; root.tails = tails; root.heads = heads;
  g.traverse(o => { if (o.userData.wheel) root.wheels.push({ piv: o, mesh: o.children[0], front: o.userData.front }); });
  root.roll = 0; root.pitch = 0; root.spin = 0;
  return root;
}

const player = { x: 0, z: 0, h: 0, vx: 0, vz: 0, steer: 0, idx: 0, prog: 0, lap: 0, lapStart: 0, started: false, best: null, off: false, mesh: null, finished: false, lat: 0, braking: false,
  nitro: 0.6, nitroOn: false, drifting: false, driftScore: 0, driftTotal: 0, driftCombo: 1, driftIdle: 0, vf: 0, slip: 0, accel: 0, throttle: 0, rec: [], recT: 0, newRecord: false, hitT: 0 };
const ais = [];
const ghost = { mesh: null, data: null };
const state = { mode: 'loading', countdown: 0, raceTime: 0, finishAt: 0 };
let bounds = { a: 0, b: 1, c: 0, d: 1 };

function gridSlot(k) { // k = 0 pole .. AI_COUNT
  const { pts, tans, nors } = track;
  const i = (N - 8 - k * 9 + N) % N, side = (k % 2 ? -1 : 1) * 4;
  return { i, x: pts[i].x + nors[i].x * side, z: pts[i].z + nors[i].z * side, h: Math.atan2(-tans[i].z, tans[i].x), prog: i - N, side };
}

function loadTrack(idx) {
  buildWorld(idx);
  const { pts } = track;
  let a = 1e9, b = -1e9, c = 1e9, d = -1e9;
  for (const p of pts) { a = Math.min(a, p.x); b = Math.max(b, p.x); c = Math.min(c, p.z); d = Math.max(d, p.z); }
  bounds = { a, b, c, d };
  skids.count = 0; skidHead = 0;
  ghost.data = store.get('ghost:' + idx, null);
  if (ghost.mesh) ghost.mesh.visible = false;
}

function resetRace(idx = track.idx) {
  if (idx !== track.idx || !track.pts.length) loadTrack(idx);
  const s = gridSlot(AI_COUNT);
  Object.assign(player, { x: s.x, z: s.z, h: s.h, vx: 0, vz: 0, steer: 0, idx: s.i, prog: s.prog, lap: 0, lapStart: 0, started: false, best: null, finished: false, off: false,
    nitro: 0.6, nitroOn: false, drifting: false, driftScore: 0, driftTotal: 0, driftCombo: 1, driftIdle: 0, vf: 0, slip: 0, accel: 0, rec: [], recT: 0, newRecord: false, braking: false, throttle: 0 });
  ais.forEach((a, k) => { const g = gridSlot(k); Object.assign(a, { prog: g.prog, side: g.side, lat: g.side * 0.9, speed: 0, mistake: 0 }); });
  state.mode = 'countdown'; state.countdown = 3; state.raceTime = 0;
  msg('');
}
const $tracks = document.getElementById('tracks');
['☀️ Valley', '🌅 Desert', '🌃 Night'].forEach((label, i) => {
  const b = document.createElement('button'); b.textContent = label; b.dataset.i = i;
  b.addEventListener('pointerdown', e => e.stopPropagation());
  b.addEventListener('click', () => { startAudio(); resetRace(i); b.blur(); });
  $tracks.appendChild(b);
});
const nextTrack = () => (track.idx + 1) % THEMES.length;

// ---------- input ----------
const keys = {};
addEventListener('keydown', e => {
  keys[e.code] = true; startAudio();
  if (e.code === 'KeyM') toggleMute();
  if (e.code === 'Digit1' || e.code === 'Digit2' || e.code === 'Digit3') resetRace(+e.code.slice(-1) - 1);
  if (state.mode === 'finished') { if (e.code === 'Enter') resetRace(nextTrack()); if (e.code === 'KeyR') resetRace(track.idx); }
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
let auto = false;
const autoBtn = document.getElementById('autobtn');
autoBtn.addEventListener('click', () => { auto = !auto; autoBtn.textContent = auto ? '⚡ Auto: on' : '⚡ Auto: off'; startAudio(); });
autoBtn.addEventListener('pointerdown', e => e.stopPropagation());
const inp = () => ({
  gas: keys.ArrowUp || keys.KeyW || touch.gas || auto,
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
tiltBtn.addEventListener('click', () => { startAudio(); setTilt(!tilt.on); });
tiltBtn.addEventListener('pointerdown', e => e.stopPropagation());

addEventListener('pointerdown', () => { if (state.mode === 'finished' && performance.now() - state.finishAt > 1500) resetRace(nextTrack()); });

// ---------- HUD ----------
const $info = document.getElementById('info'), $speed = document.getElementById('speed'), $msg = document.getElementById('msg');
const $fx = document.getElementById('fx'), $nitro = document.getElementById('nitro'), $drift = document.getElementById('drift');
const mini = document.getElementById('mini'), mctx = mini.getContext('2d');
function msg(big, small = '', button = '') {
  $msg.innerHTML = big || small ? `<div class="big">${big}</div><div class="small">${small}</div>${button ? `<button id="again">${button}</button>` : ''}` : '';
  if (button) document.getElementById('again').onclick = () => resetRace(nextTrack());
}
const fmt = t => { if (t == null) return '--:--.---'; const m = Math.floor(t / 60); return `${m}:${(t - m * 60).toFixed(3).padStart(6, '0')}`; };
const ord = n => n + (['th', 'st', 'nd', 'rd'][(n % 100 > 10 && n % 100 < 14) ? 0 : Math.min(n % 10, 4) % 4] || 'th');
function drawMini() {
  const { pts } = track, W = mini.width, pad = 24, sc = Math.min((W - pad * 2) / (bounds.b - bounds.a), (W - pad * 2) / (bounds.d - bounds.c));
  const X = x => pad + (x - bounds.a) * sc, Y = z => pad + (z - bounds.c) * sc;
  mctx.clearRect(0, 0, W, W);
  mctx.lineWidth = 8; mctx.strokeStyle = '#ddd'; mctx.lineJoin = 'round'; mctx.beginPath();
  pts.forEach((p, i) => i ? mctx.lineTo(X(p.x), Y(p.z)) : mctx.moveTo(X(p.x), Y(p.z))); mctx.closePath(); mctx.stroke();
  const dot = (x, z, c, r) => { mctx.fillStyle = c; mctx.beginPath(); mctx.arc(X(x), Y(z), r, 0, 7); mctx.fill(); };
  ais.forEach((a, k) => dot(a.x, a.z, '#' + AI_COLORS[k].toString(16).padStart(6, '0'), 7));
  if (ghost.mesh && ghost.mesh.visible) dot(ghost.mesh.position.x, ghost.mesh.position.z, '#7fdcff', 6);
  dot(player.x, player.z, '#ff3030', 9);
}

// ---------- gameplay ----------
function rank() {
  const all = [{ p: player.prog, me: true }, ...ais.map(a => ({ p: a.prog }))];
  all.sort((a, b) => b.p - a.p);
  return all.findIndex(a => a.me) + 1;
}
const angDiff = (a, b) => { let d = a - b; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; };

function stepPlayer(dt) {
  const c = state.mode === 'racing' || state.mode === 'finished' ? inp() : {};
  const fx = Math.cos(player.h), fz = -Math.sin(player.h), sx = Math.sin(player.h), sz = Math.cos(player.h);
  let vf = player.vx * fx + player.vz * fz, vl = player.vx * sx + player.vz * sz;
  const prevVf = vf;
  if (state.mode === 'finished') { c.gas = false; c.brake = true; c.nitro = false; c.hand = false; }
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
  if (player.off) vf -= vf * 0.8 * dt;
  player.braking = !!c.brake && vf > 1; player.throttle = (c.gas || wantNos) ? 1 : 0;
  const target = tilt.on ? tilt.val : (c.left ? 1 : 0) - (c.right ? 1 : 0);
  player.steer += (target - player.steer) * Math.min(1, (tilt.on ? 12 : 8) * dt);
  const sp = Math.abs(vf);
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
      if (!player.off) { player.driftTotal += Math.round(player.driftScore); if (player.driftScore > 60) beep(990, 0.12); }
      player.driftScore = 0; player.driftCombo = 1; player.drifting = false;
    }
  }

  // track position
  const { pts, tans, nors } = track;
  const [i, d] = nearestIdx(player.x, player.z, player.idx);
  let di = i - player.idx; if (di < -N / 2) di += N; if (di > N / 2) di -= N;
  player.idx = i; player.prog += di;
  player.off = d > HALF_W + 1.4;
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
      if (vn > 3 && player.hitT <= 0) {
        player.hitT = 0.3; crash(Math.min(1, vn / 22)); if (navigator.vibrate) navigator.vibrate(60);
        camera.userData.hit = Math.min(1, vn / 20);
        for (let k = 0; k < 12; k++) emit(flame, player.x + dx * 1.2, 0.6, player.z + dz * 1.2, (Math.random() - 0.5) * 14 - dx * 6, Math.random() * 6, (Math.random() - 0.5) * 14 - dz * 6, 0.35, 0.5, 0.2);
      }
    } else { player.vx *= 1 - 0.5 * dt; player.vz *= 1 - 0.5 * dt; }
  }

  // recording for the ghost + lap logic
  if (state.mode === 'racing') {
    if (!player.started && player.prog >= 0) { player.started = true; player.lapStart = state.raceTime; player.rec = []; player.recT = 0; }
    if (player.started) {
      player.recT += dt;
      if (player.recT >= 0.05) { player.recT -= 0.05; player.rec.push(+player.x.toFixed(2), +player.z.toFixed(2), +player.h.toFixed(3)); }
    }
    if (player.prog >= (player.lap + 1) * N) {
      const lt = state.raceTime - player.lapStart; player.lapStart = state.raceTime;
      if (player.best == null || lt < player.best) player.best = lt;
      const saved = store.get('best:' + track.idx, null);
      if (saved == null || lt < saved) { store.set('best:' + track.idx, lt); store.set('ghost:' + track.idx, { t: lt, f: player.rec }); player.newRecord = true; }
      player.rec = []; player.recT = 0;
      player.lap++; beep(880);
      if (player.lap >= LAPS) finish();
    }
  }
}

function finish() {
  state.mode = 'finished'; player.finished = true; state.finishAt = performance.now();
  const pos = rank(), prev = store.get('race:' + track.idx, null);
  let rec = player.newRecord;
  if (prev == null || state.raceTime < prev) { store.set('race:' + track.idx, state.raceTime); rec = true; }
  msg(`${ord(pos)} place`, `Total ${fmt(state.raceTime)} · Best lap ${fmt(player.best)} · Drift ${player.driftTotal}${rec ? '<br>🏆 New personal record!' : ''}<br>Enter / tap: race on ${THEMES[nextTrack()].name} · R: retry`, `Next: ${THEMES[nextTrack()].name}`);
  beep(1200, 0.4);
}

function stepAI(dt) {
  const { pts, tans, nors, spacing } = track;
  const racing = state.mode === 'racing' || state.mode === 'finished';
  ais.forEach((a, k) => {
    const i = ((Math.floor(a.prog) % N) + N) % N, j = (i + 1) % N, i2 = (i + 12) % N;
    const cur = Math.abs(Math.atan2(tans[i].x * tans[i2].z - tans[i].z * tans[i2].x, tans[i].x * tans[i2].x + tans[i].z * tans[i2].z));
    // rubber-banding keeps the race close, plus the odd mistake
    const gap = (a.prog - player.prog) * spacing;
    let f = 1 - Math.max(-0.07, Math.min(0.08, gap / 500));
    a.mistake -= dt; if (a.mistake <= -3 && Math.random() < dt * 0.04) a.mistake = 1.1;
    if (a.mistake > 0) f *= 0.72;
    // overtake / avoid other cars: pick a clear side
    let targetLat = a.side * 0.9;
    const others = [{ prog: player.prog, lat: player.lat }, ...ais.filter(o => o !== a)];
    for (const o of others) {
      const lon = (o.prog - a.prog) * spacing;
      if (lon > -2 && lon < 11 && Math.abs(o.lat - a.lat) < 3.6) {
        const dir = a.lat >= o.lat ? 1 : -1;
        targetLat = Math.max(-(HALF_W - 3), Math.min(HALF_W - 3, o.lat + dir * 4.6));
        if (lon < 6) f *= 0.96;
      }
    }
    const prevLat = a.lat;
    a.lat += (targetLat - a.lat) * Math.min(1, 1.8 * dt);
    const want = racing ? AI_PACE[k] * 49 * f * (1 - Math.min(0.35, cur * 0.5)) : 0;
    a.speed += (want - a.speed) * Math.min(1, 1.5 * dt);
    a.prog += a.speed * dt / spacing;
    const fr = a.prog - Math.floor(a.prog);
    const px = pts[i].x * (1 - fr) + pts[j].x * fr, pz = pts[i].z * (1 - fr) + pts[j].z * fr;
    const nx = nors[i].x * (1 - fr) + nors[j].x * fr, nz = nors[i].z * (1 - fr) + nors[j].z * fr;
    const tx = tans[i].x * (1 - fr) + tans[j].x * fr, tz = tans[i].z * (1 - fr) + tans[j].z * fr;
    a.x = px + nx * a.lat; a.z = pz + nz * a.lat;
    // nose points slightly into the lane change
    a.h = Math.atan2(-tz, tx) - Math.atan2((a.lat - prevLat) / Math.max(dt, 1e-3), Math.max(8, a.speed)) * 0.5;
    a.mesh.position.set(a.x, 0, a.z); a.mesh.rotation.y = a.h;
    spinCar(a.mesh, a.speed, 0, dt);
    const braking = a.speed > want + 2;
    for (const m of a.mesh.tails) m.emissiveIntensity = 1 + (braking ? 3 : 0);
    for (const m of a.mesh.heads) m.emissiveIntensity = track.theme.night ? 4 : 1.2;
    // bump the player
    const dx = player.x - a.x, dz = player.z - a.z, dist = Math.hypot(dx, dz);
    if (dist < 3.6 && dist > 0.01) {
      const push = (3.6 - dist) / dist;
      player.x += dx * push * 0.6; player.z += dz * push * 0.6; player.vx *= 0.97; player.vz *= 0.97;
      if (player.hitT <= 0) { player.hitT = 0.3; crash(0.4); camera.userData.hit = 0.35; }
    }
  });
}

function updateGhost() {
  if (!ghost.mesh) return;
  const d = ghost.data;
  const show = !!d && player.started && (state.mode === 'racing' || state.mode === 'finished');
  ghost.mesh.visible = show;
  if (!show) return;
  const f = d.f, k = Math.max(0, Math.min(f.length / 3 - 1, Math.floor((state.raceTime - player.lapStart) / 0.05))) * 3;
  ghost.mesh.position.set(f[k], 0, f[k + 1]); ghost.mesh.rotation.y = f[k + 2];
}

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
  // lights: brake lights glow when braking, headlights stronger at night
  const night = track.theme.night;
  for (const m of car.tails) m.emissiveIntensity = 1 + (player.braking ? 3 : 0);
  for (const m of car.heads) m.emissiveIntensity = night ? 4 : 1.2;
  const fx = Math.cos(player.h), fz = -Math.sin(player.h), sx = Math.sin(player.h), sz = Math.cos(player.h);
  headSpot.intensity = night ? 140 : 0;
  headSpot.position.set(player.x + fx * 2.2, 0.8, player.z + fz * 2.2);
  headSpot.target.position.set(player.x + fx * 30, 0, player.z + fz * 30);
  // nitro flames
  if (player.nitroOn) for (let k = 0; k < 2; k++) {
    const side = (Math.random() < 0.5 ? -0.45 : 0.45);
    emit(flame, player.x - fx * 2.35 + sx * side, 0.32, player.z - fz * 2.35 + sz * side, -fx * (10 + Math.random() * 8) + (Math.random() - 0.5) * 2, Math.random() * 1.2, -fz * (10 + Math.random() * 8) + (Math.random() - 0.5) * 2, 0.28, 1.5, 1.4);
  }
  // tyre smoke + skid marks when sliding, dust when on the grass
  const sliding = player.drifting || (player.slip > 4.5 && sp > 14);
  if ((sliding || (player.off && sp > 8)) && state.mode !== 'countdown') {
    for (const wx of [-1, 1]) {
      const px = player.x - fx * 1.3 + sx * wx * 0.95, pz = player.z - fz * 1.3 + sz * wx * 0.95;
      emit(smoke, px, 0.25, pz, (Math.random() - 0.5) * 2 - fx * 2, 0.8 + Math.random(), (Math.random() - 0.5) * 2 - fz * 2, player.off ? 0.7 : 0.9, 1.4, player.off ? 2.5 : 3.6);
      if (sliding && !player.off) addSkid(px, pz, player.h);
    }
  }
  $fx.style.opacity = player.nitroOn ? '0.9' : '0';
  camera.userData.shake = player.nitroOn ? 0.09 : (player.off ? 0.04 * Math.min(1, sp / 20) : 0);
}

const cam = new THREE.Vector3(), look = new THREE.Vector3();
let camInit = false;
function updateCamera(dt) {
  const fx = Math.cos(player.h), fz = -Math.sin(player.h), sp = Math.hypot(player.vx, player.vz);
  const nos = player.nitroOn ? 2.2 : 0;
  const want = new THREE.Vector3(player.x - fx * (9 + sp * 0.04 + nos), 4 + sp * 0.02, player.z - fz * (9 + sp * 0.04 + nos));
  if (!camInit) { cam.copy(want); camInit = true; }
  cam.lerp(want, Math.min(1, 6 * dt));
  camera.position.copy(cam);
  look.set(player.x + fx * 8, 1.2, player.z + fz * 8);
  const hit = camera.userData.hit || 0; camera.userData.hit = Math.max(0, hit - dt * 2.5);
  const sh = (camera.userData.shake || 0) + hit * 0.5;
  if (sh) { camera.position.x += (Math.random() - 0.5) * sh * 2; camera.position.y += (Math.random() - 0.5) * sh * 2; }
  camera.lookAt(look);
  camera.rotateZ(-(player.steer * 0.035 + (player.drifting ? Math.sign(player.steer) * 0.03 : 0)) * Math.min(1, sp / 30));
  camera.fov += ((62 + sp * 0.35 + (player.nitroOn ? 14 : 0)) - camera.fov) * Math.min(1, 4 * dt);
  camera.updateProjectionMatrix();
  sun.position.set(player.x + track.sunOffset.x, track.sunOffset.y, player.z + track.sunOffset.z); sun.target.position.set(player.x, 0, player.z);
}

function updateHud(dt) {
  for (const b of $tracks.children) b.classList.toggle('on', +b.dataset.i === track.idx);
  const kmh = Math.round(Math.abs(player.vf || 0) * 3.6);
  $speed.innerHTML = `${kmh} <small>km/h</small>`;
  $nitro.firstElementChild.style.width = (player.nitro * 100).toFixed(0) + '%';
  $nitro.classList.toggle('low', player.nitro < 0.15);
  if (player.drifting && player.driftScore > 20) { $drift.style.opacity = 1; $drift.innerHTML = `DRIFT ${Math.round(player.driftScore)}<small>x${player.driftCombo.toFixed(1)} combo</small>`; }
  else $drift.style.opacity = 0;
  $wheel.style.transform = `rotate(${(-player.steer * 95).toFixed(0)}deg)`;
  const lap = Math.min(player.lap + 1, LAPS), cur = state.mode === 'racing' && player.started ? state.raceTime - player.lapStart : 0;
  const saved = store.get('best:' + track.idx, null), best = player.best != null && (saved == null || player.best < saved) ? player.best : saved;
  $info.innerHTML = `Lap ${lap}/${LAPS}<br>${ord(rank())} of ${AI_COUNT + 1}<br><span>${track.theme.name}<br>Drift ${player.driftTotal}<br>Time ${fmt(state.raceTime)}<br>Lap ${fmt(cur)}<br>Best ${fmt(best)}</span>`;
  updateAudio(Math.abs(player.vf || 0), player.throttle, player.slip, player.nitroOn, state.mode !== 'loading', dt);
}

// ---------- main loop (with adaptive resolution for slow phones) ----------
let last = performance.now(), fpsAcc = 0, fpsN = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const raw = (now - last) / 1000, dt = Math.min(0.05, raw); last = now;
  if (state.mode === 'loading') { renderer.render(scene, camera); return; }
  fpsAcc += raw; if (++fpsN >= 90) {
    const avg = fpsAcc / fpsN; fpsAcc = 0; fpsN = 0;
    if (avg > 0.026 && pr > 0.6) { pr = Math.max(0.6, pr - 0.2); resize(); }
    else if (avg < 0.0185 && pr < basePR) { pr = Math.min(basePR, pr + 0.1); resize(); }
  }
  if (state.mode === 'countdown') {
    const prev = Math.ceil(state.countdown);
    state.countdown -= dt;
    const c = Math.ceil(state.countdown);
    if (c !== prev) beep(c > 0 ? 440 : 880);
    if (state.countdown <= 0) { state.mode = 'racing'; msg('GO!'); setTimeout(() => state.mode === 'racing' && msg(''), 900); }
    else msg(String(c), (mobile ? 'Hold ▲ to go · DRIFT to slide · NOS = nitro · tap 🎮 Tilt to steer with your phone' : 'Arrows / WASD drive · Space = drift · Shift = nitro · M = mute') + `<br>${track.theme.name}`);
  } else if (state.mode === 'racing') state.raceTime += dt;
  stepPlayer(dt);
  stepAI(dt);
  player.mesh.position.set(player.x, 0, player.z);
  player.mesh.rotation.y = player.h;
  animatePlayer(dt);
  updateGhost();
  updPool(smoke, dt); updPool(flame, dt);
  updateCamera(dt); updateWorld(dt, camera, simT); updateHud(dt); drawMini();
  renderer.render(scene, camera);
}

// ---------- boot ----------
new GLTFLoader().load('./assets/car.glb', gltf => {
  const model = gltf.scene;
  prepWheels(model);
  player.mesh = makeCar(model, null);
  for (let k = 0; k < AI_COUNT; k++) ais.push({ mesh: makeCar(model, AI_COLORS[k]), x: 0, z: 0, h: 0, prog: 0, speed: 0, side: 0, lat: 0, mistake: 0 });
  ghost.mesh = makeCar(model, 0x7fdcff);
  ghost.mesh.traverse(o => { if (o.isMesh) { o.castShadow = false; o.material.transparent = true; o.material.opacity = 0.32; o.material.depthWrite = false; } });
  ghost.mesh.visible = false;
  const q = parseInt(new URLSearchParams(location.search).get('track'), 10);
  resetRace(q >= 1 && q <= THEMES.length ? q - 1 : 0);
  requestAnimationFrame(frame);
}, undefined, err => { msg('Failed to load car model', String(err && err.message || err)); });
requestAnimationFrame(frame);
if (location.hash === '#debug') window.__sr = { player, state, track, THEMES, ais, resetRace, buildWorld, store, N };
