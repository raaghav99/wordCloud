// Dogfight (Depth Arcade). Arcade 3D dogfight over the sea (owner's jet models + HUD modelled on reference/target-ui.png): practice vs AI pilots, or online rooms (up to 8, relay server in room.js).
// Everything is simulated on the client; the room only relays state. Plain ES modules, no build step for the browser.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const $ = id => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rnd = (a, b) => a + Math.random() * (b - a);
const CLEAN = !/[?&]clean=0/.test(location.search);   // PREVIEW 1: Brawl-style flat, simple look (owner: too much graphics = confusing). ?clean=0 shows the old look
const TOUCH = matchMedia('(pointer:coarse)').matches || 'ontouchstart' in window;

// ───────────────────────── tuning
const T = {
  WORLD: 16000, BOUND: 6400, CRUISE: 95, BOOST: 155, MIN_V: 55, MAX_V: 190,
  PITCH: 1.5, ROLL: 3.2, YAW: 0.5, BANK_TURN: 0.7,
  BULLET: 480, BULLET_LIFE: 1.7, FIRE_CD: 0.07, DMG: 7, HIT_R: 9, HP: 100, RESPAWN: 3, INVULN: 3,
  RADAR: 3200, BRAKE_V: 62, FLARES: 5, FL_RELOAD: 14,
  MISSILES: 4, M_RELOAD: 7, M_SPEED: 250, M_TURBO: 430, M_TURN: 2.4, M_LIFE: 6.5, M_DMG: 60, M_RADIUS: 32, LOCK_COS: 0.93, LOCK_RANGE: 2800, LOCK_TIME: 0.7,
};

// ───────────────────────── renderer, scene
const canvas = $('gl');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.95;
const scene = new THREE.Scene();
const FOG = 0xbcd3ec;
scene.fog = new THREE.Fog(FOG, 2200, 15000);
const camera = new THREE.PerspectiveCamera(70, 1, 1, 40000);
scene.add(camera);
const SUN = new THREE.Vector3(0.55, 0.5, 0.35).normalize();

// sky dome
const skyMat = new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, fog: false,
  uniforms: { hor: { value: new THREE.Color(FOG) }, top: { value: new THREE.Color(0x2a5fb0) }, sun: { value: SUN }, sunOn: { value: 1 } },
  vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
  fragmentShader: `varying vec3 vD; uniform vec3 hor, top, sun; uniform float sunOn;
    void main(){ float h = clamp(vD.y,0.0,1.0); vec3 c = mix(hor, top, pow(h,0.55));
      float s = max(dot(normalize(vD),sun),0.0);
      c += vec3(1.0,0.82,0.55)*(pow(s,900.0)*6.0 + pow(s,12.0)*0.22)*sunOn;
      if(vD.y<0.0) c = mix(hor, hor*0.85, clamp(-vD.y*4.0,0.0,1.0));
      gl_FragColor = vec4(c,1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
});
const sky = new THREE.Mesh(new THREE.SphereGeometry(20000, 32, 16), skyMat);
sky.frustumCulled = false; sky.renderOrder = -10;
scene.add(sky);
const hemi = new THREE.HemisphereLight(0xcfe3ff, 0x4a5a38, 0.9); scene.add(hemi);
const sunLight = new THREE.DirectionalLight(0xfff0d8, 2.4); sunLight.position.copy(SUN).multiplyScalar(1000); scene.add(sunLight);
const pmrem = new THREE.PMREMGenerator(renderer); let envRT = null;
// stars + moon (the moon is visible faintly by day too)
const MOON = new THREE.Vector3(-0.5, 0.42, -0.62).normalize();
const starGeo = new THREE.BufferGeometry(); { const a = new Float32Array(1800 * 3); for (let i = 0; i < 1800; i++) { const v = new THREE.Vector3(rnd(-1, 1), rnd(-0.05, 1), rnd(-1, 1)).normalize().multiplyScalar(19000); a.set([v.x, v.y, v.z], i * 3); } starGeo.setAttribute('position', new THREE.BufferAttribute(a, 3)); }
const stars = new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xffffff, size: 2.2, sizeAttenuation: false, fog: false, transparent: true, opacity: 0, depthWrite: false })); stars.frustumCulled = false; scene.add(stars);
const moonTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
  const h = g.createRadialGradient(128, 128, 40, 128, 128, 128); h.addColorStop(0, 'rgba(200,220,255,.55)'); h.addColorStop(1, 'rgba(200,220,255,0)'); g.fillStyle = h; g.fillRect(0, 0, 256, 256);
  g.fillStyle = '#eef1f6'; g.beginPath(); g.arc(128, 128, 50, 0, 7); g.fill();
  g.fillStyle = 'rgba(150,160,180,.35)'; for (const [x, y, r] of [[112, 112, 13], [142, 128, 9], [120, 148, 11], [146, 104, 6], [104, 134, 6]]) { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
const moon = new THREE.Sprite(new THREE.SpriteMaterial({ map: moonTex, fog: false, transparent: true, depthWrite: false, toneMapped: false }));
moon.position.copy(MOON).multiplyScalar(18500); moon.scale.set(4200, 4200, 1); moon.renderOrder = -5; scene.add(moon);
const cloudMats = [];
const SKIES = {
  day:    { name: 'Day',    hor: 0xbcd3ec, top: 0x2a5fb0, sun: [0.55, 0.5, 0.35], sunOn: 1, light: 0xfff0d8, li: 2.4, hemiSky: 0xcfe3ff, hemiGnd: 0x4a5a38, hi: 0.9, stars: 0, moon: 0.45, exp: 0.95, cloud: 0xffffff },
  sunset: { name: 'Sunset', hor: 0xeea27a, top: 0x2b3c78, sun: [0.8, 0.1, 0.3], sunOn: 1, light: 0xff9a55, li: 2.2, hemiSky: 0xffb890, hemiGnd: 0x4a3a30, hi: 0.6, stars: 0.25, moon: 0.75, exp: 0.95, cloud: 0xffb48c },
  night:  { name: 'Night',  hor: 0x1a2646, top: 0x040918, sun: [-0.5, 0.42, -0.62], sunOn: 0, light: 0x9db8ff, li: 1.1, hemiSky: 0x3a4f86, hemiGnd: 0x10141f, hi: 0.5, stars: 1, moon: 1, exp: 1.15, cloud: 0x6a7aa8 },
};
const SKIES_ON = ['day'];   // owner: day only for now (night was too dark); add 'sunset' / 'night' to switch them back on
function applySky(key) {
  if (!SKIES_ON.includes(key)) key = 'day';
  if (key === 'random') key = ['day', 'sunset', 'night'][Math.random() * 3 | 0];
  const k = { ...SKIES[key] }; G.sky = key; if (CLEAN && key === 'day') { k.hor = 0xd6ebff; k.top = 0x5aa0e6; k.sunOn = 0; k.moon = 0; k.stars = 0; k.exp = 1.0; k.hi = 1.15; k.li = 1.6; }
  skyMat.uniforms.hor.value.set(k.hor); skyMat.uniforms.top.value.set(k.top); SUN.set(...k.sun).normalize(); skyMat.uniforms.sunOn.value = k.sunOn;
  scene.fog.color.set(k.hor); sunLight.color.set(k.light); sunLight.intensity = k.li; sunLight.position.copy(SUN).multiplyScalar(1000);
  hemi.color.set(k.hemiSky); hemi.groundColor.set(k.hemiGnd); hemi.intensity = k.hi; stars.material.opacity = k.stars; moon.material.opacity = k.moon; renderer.toneMappingExposure = k.exp;
  for (const m of cloudMats) m.color.set(k.cloud);
  if (envRT) envRT.dispose(); const es = new THREE.Scene(); es.add(new THREE.Mesh(sky.geometry, skyMat)); envRT = pmrem.fromScene(es, 0, 1, 30000); scene.environment = envRT.texture; scene.environmentIntensity = key === 'night' ? 0.35 : 0.75;
}


// ───────────────────────── world: open sky over the sea (owner: no mountains for now — sky + clouds only)
function heightAt() { return 0; }
function gridTex() {   // flat sea with a soft square grid: the only thing the eye needs to feel speed, height and tilt
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 128, 128); g.strokeStyle = 'rgba(70,130,190,.55)'; g.lineWidth = 4; g.strokeRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(160, 160); t.anisotropy = 8; return t; }   // the sea is flat at 0 (also the crash height)
{
  // gentle wave normal map (procedural)
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'), id = g.createImageData(256, 256);
  for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) { const a = x / 256 * Math.PI * 2, b = y / 256 * Math.PI * 2; const dx = Math.cos(a * 3 + Math.sin(b * 2)) * 0.5 + Math.cos(a * 7 + b * 5) * 0.25, dy = Math.cos(b * 4 + Math.sin(a * 3)) * 0.5 + Math.sin(b * 9 - a * 2) * 0.25; const i = (y * 256 + x) * 4; id.data[i] = 128 + dx * 60; id.data[i + 1] = 128 + dy * 60; id.data[i + 2] = 255; id.data[i + 3] = 255; }
  g.putImageData(id, 0, 0); const nt = new THREE.CanvasTexture(c); nt.wrapS = nt.wrapT = THREE.RepeatWrapping; nt.repeat.set(400, 400); nt.anisotropy = 4;
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(80000, 80000).rotateX(-Math.PI / 2),
    CLEAN ? new THREE.MeshLambertMaterial({ color: 0x3d8fd0, map: gridTex() }) : new THREE.MeshStandardMaterial({ color: 0x1a5a86, roughness: 0.18, metalness: 0.35, normalMap: nt, normalScale: new THREE.Vector2(0.35, 0.35), envMapIntensity: 1.2 }));
  sea.position.y = 0; scene.add(sea);
}
// clouds: big soft billboards at many heights, so you fly past and through them
{
  const mk = (seed) => { const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
    for (let i = 0; i < 14; i++) { const x = 128 + Math.cos(seed + i * 2.4) * rnd(10, 70), y = 140 + Math.sin(seed * 3 + i) * rnd(5, 30), r = rnd(38, 80); const gr = g.createRadialGradient(x, y - r * 0.25, 2, x, y, r);
      gr.addColorStop(0, 'rgba(255,255,255,.9)'); gr.addColorStop(0.55, 'rgba(240,245,252,.5)'); gr.addColorStop(1, 'rgba(210,222,238,0)'); g.fillStyle = gr; g.fillRect(0, 0, 256, 256); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };
  const texs = [mk(1), mk(2.7), mk(4.1)];
  if (CLEAN) {
    const pm = new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true }), pg = new THREE.IcosahedronGeometry(1, 0);
    for (let i = 0; i < 45; i++) { const g = new THREE.Group(), n = 3 + (Math.random() * 3 | 0); for (let j = 0; j < n; j++) { const m = new THREE.Mesh(pg, pm), r = rnd(30, 70); m.scale.set(r * 1.5, r * 0.7, r); m.position.set((j - n / 2) * r * 1.2, rnd(-10, 20), rnd(-40, 40)); g.add(m); }
      g.position.set(rnd(-7000, 7000), rnd(200, 600) + (Math.random() < 0.5 ? 0 : rnd(1400, 2600)), rnd(-7000, 7000)); scene.add(g); }
  } else for (let i = 0; i < 120; i++) {
    const cx = rnd(-7500, 7500), cz = rnd(-7500, 7500), cy = i < 40 ? rnd(200, 520) : rnd(1650, 2900), n = 3 + (Math.random() * 4 | 0);
    for (let j = 0; j < n; j++) {
      const cm = new THREE.SpriteMaterial({ map: texs[(i + j) % 3], transparent: true, opacity: rnd(0.6, 0.95), depthWrite: false, color: 0xffffff }); cloudMats.push(cm); const sp = new THREE.Sprite(cm);
      const sz = rnd(450, 1300); sp.scale.set(sz, sz * 0.6, 1); sp.position.set(cx + rnd(-600, 600), cy + rnd(-60, 90), cz + rnd(-600, 600)); scene.add(sp);
    }
  }
}
// ───────────────────────── particles (one draw call each)
class Particles {
  constructor(cap, additive) {
    this.cap = cap; this.n = 0; this.i = 0;
    this.pos = new Float32Array(cap * 3); this.col = new Float32Array(cap * 4); this.size = new Float32Array(cap);
    this.vel = new Float32Array(cap * 3); this.life = new Float32Array(cap); this.max = new Float32Array(cap); this.grow = new Float32Array(cap); this.base = new Float32Array(cap); this.a0 = new Float32Array(cap); this.rgb = new Float32Array(cap * 3);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aCol', new THREE.BufferAttribute(this.col, 4).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('aSize', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    this.mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending, uniforms: { uScale: { value: 800 } },
      vertexShader: 'attribute vec4 aCol; attribute float aSize; uniform float uScale; varying vec4 vC; void main(){ vC=aCol; vec4 mv=modelViewMatrix*vec4(position,1.0); gl_PointSize=clamp(aSize*uScale/max(-mv.z,1.0),0.0,256.0); gl_Position=projectionMatrix*mv; }',
      fragmentShader: 'varying vec4 vC; void main(){ float d=length(gl_PointCoord-0.5)*2.0; float a=smoothstep(1.0,0.0,d); gl_FragColor=vec4(vC.rgb, vC.a*a*a); }',
    });
    this.obj = new THREE.Points(g, this.mat); this.obj.frustumCulled = false; scene.add(this.obj);
    this.life.fill(0);
  }
  emit(x, y, z, vx, vy, vz, size, grow, life, r, g, b, a) {
    const i = this.i; this.i = (this.i + 1) % this.cap;
    this.pos[i * 3] = x; this.pos[i * 3 + 1] = y; this.pos[i * 3 + 2] = z; this.vel[i * 3] = vx; this.vel[i * 3 + 1] = vy; this.vel[i * 3 + 2] = vz;
    this.base[i] = size; this.grow[i] = grow; this.life[i] = this.max[i] = life; this.rgb[i * 3] = r; this.rgb[i * 3 + 1] = g; this.rgb[i * 3 + 2] = b; this.a0[i] = a;
  }
  update(dt) {
    for (let i = 0; i < this.cap; i++) {
      if (this.life[i] <= 0) { this.col[i * 4 + 3] = 0; this.size[i] = 0; continue; }
      this.life[i] -= dt; const k = 1 - this.life[i] / this.max[i];
      this.pos[i * 3] += this.vel[i * 3] * dt; this.pos[i * 3 + 1] += this.vel[i * 3 + 1] * dt; this.pos[i * 3 + 2] += this.vel[i * 3 + 2] * dt;
      this.size[i] = this.base[i] + this.grow[i] * k;
      this.col[i * 4] = this.rgb[i * 3]; this.col[i * 4 + 1] = this.rgb[i * 3 + 1]; this.col[i * 4 + 2] = this.rgb[i * 3 + 2]; this.col[i * 4 + 3] = this.a0[i] * (1 - k) * Math.min(1, k * 12 + 0.2);
    }
    const g = this.obj.geometry; g.attributes.position.needsUpdate = g.attributes.aCol.needsUpdate = g.attributes.aSize.needsUpdate = true;
  }
}
const smoke = new Particles(900, false), fire = new Particles(700, true);
function explosion(p, big = 1) {
  for (let i = 0; i < 70 * big; i++) { const d = new THREE.Vector3(rnd(-1, 1), rnd(-0.6, 1), rnd(-1, 1)).normalize().multiplyScalar(rnd(10, 90) * big); fire.emit(p.x, p.y, p.z, d.x, d.y, d.z, rnd(14, 34) * big, -8, rnd(0.5, 1.3), 1, rnd(0.45, 0.8), 0.15, 1); }
  for (let i = 0; i < 50 * big; i++) { const d = new THREE.Vector3(rnd(-1, 1), rnd(-0.3, 1), rnd(-1, 1)).normalize().multiplyScalar(rnd(5, 40) * big); smoke.emit(p.x, p.y, p.z, d.x, d.y, d.z, rnd(20, 40) * big, 60, rnd(2.5, 5), 0.18, 0.17, 0.17, 0.8); }
}
function spark(p) { for (let i = 0; i < 6; i++) fire.emit(p.x, p.y, p.z, rnd(-30, 30), rnd(-10, 40), rnd(-30, 30), rnd(3, 6), -2, rnd(0.15, 0.35), 1, 0.8, 0.4, 1); }

// ───────────────────────── jets (owner's GLB models: Hornet = twin-tail fighter, Spectre = stealth jet)
const glowTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 1, 32, 32, 31); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.3, 'rgba(255,190,120,.7)'); gr.addColorStop(1, 'rgba(255,120,40,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
const JET_DEFS = [
  { file: 'jet-hornet.glb', name: 'HORNET', type: 'F/A-18', len: 18, nx: 0.75, ny: 0.15, fix: m => { m.metalness = 0.35; m.roughness = 0.5; } },
  { file: 'jet-stealth.glb', name: 'SPECTRE', type: 'SPECTRE', len: 18, nx: 1.3, ny: 0.5, fix: m => { m.map = m.emissiveMap; m.emissiveMap = null; m.emissive.set(0); m.color.set(0xffffff); m.metalness = 0.4; m.roughness = 0.45; } },
];
const JETS = [];
const jetsReady = (async () => {
  const L = new GLTFLoader();
  for (const d of JET_DEFS) {
    try {
      const g = await L.loadAsync('../models/' + d.file), root = g.scene;
      root.traverse(o => { if (o.isMesh) { if (CLEAN) { const m = o.material; o.material = new THREE.MeshLambertMaterial({ map: m.map || m.emissiveMap || null, color: m.map || m.emissiveMap ? 0xffffff : m.color, vertexColors: false }); } else d.fix(o.material); o.material.needsUpdate = true; } });
      const wrap = new THREE.Group(); wrap.add(root); root.rotation.y = Math.PI;   // the models face +z; the game flies toward -z
      wrap.updateMatrixWorld(true); let b = new THREE.Box3().setFromObject(wrap); const c = b.getCenter(new THREE.Vector3());
      root.position.sub(c); wrap.updateMatrixWorld(true); b = new THREE.Box3().setFromObject(wrap);
      const s = d.len / (b.max.z - b.min.z); wrap.scale.setScalar(s); wrap.updateMatrixWorld(true); b = new THREE.Box3().setFromObject(wrap);
      JETS.push({ ...d, wrap, tail: b.max.z, span: b.max.x - b.min.x });
    } catch (e) { console.warn('jet model failed', d.file, e); }
  }
})();
function makePlane(jetIdx = 0) {
  const g = new THREE.Group(); g.userData.flames = []; g.userData.glows = []; g.userData.nav = [];
  const J = JETS[jetIdx % Math.max(1, JETS.length)];
  if (J) g.add(J.wrap.clone(true));
  else { const m = new THREE.Mesh(new THREE.ConeGeometry(1.4, 16, 8).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x8a9096 })); g.add(m); }
  const tail = J ? J.tail : 8, nx = J ? J.nx : 0.8, ny = J ? J.ny : 0, span = J ? J.span : 12;
  const fm = new THREE.MeshBasicMaterial({ color: 0xffa040, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
  const fm2 = new THREE.MeshBasicMaterial({ color: 0xffd9a0, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
  const fg = new THREE.ConeGeometry(0.62, 1, 14, 1, true).rotateX(-Math.PI / 2).translate(0, 0, 0.5);   // apex points back (+z)
  for (const x of [-nx, nx]) {
    const f = new THREE.Mesh(fg, fm); f.position.set(x, ny, tail - 0.6); g.add(f); g.userData.flames.push(f);
    const core = new THREE.Mesh(fg, fm2); core.scale.set(0.45, 0.45, 0.6); f.add(core);
    const gl = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false })); gl.position.set(x, ny, tail - 0.2); gl.scale.set(4, 4, 1); g.add(gl); g.userData.glows.push(gl);
  }
  for (const [sx, c] of [[-1, 0xff2020], [1, 0x20ff50]]) { const l = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: c, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })); l.position.set(sx * span * 0.48, 0.1, tail * 0.25); l.scale.set(1.4, 1.4, 1); g.add(l); g.userData.nav.push(l); }
  return g;
}
function animJet(mesh, boost, speed, brake, t, id) {
  const gs = boost ? 1 : brake ? 0.25 : 0.45 + clamp((speed - 55) / 100, 0, 0.3);
  for (const f of mesh.userData.flames) { const fl = 0.9 + Math.random() * 0.2; f.scale.set(0.7 + gs * 0.3, 0.7 + gs * 0.3, (1 + gs * 6) * fl); f.material.opacity = 0.35 + gs * 0.4; }
  for (const g of mesh.userData.glows) { g.scale.setScalar(1.6 + gs * 2.4); g.material.opacity = 0.5 + gs * 0.4; }
  for (const n of mesh.userData.nav) n.material.opacity = Math.sin(t * 6 + id) > 0.3 ? 1 : 0.25;
}

// ───────────────────────── bullets
const BMAX = 400, bullets = [];
const bMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.7, 0.7, 30), new THREE.MeshBasicMaterial({ color: 0xffd070, fog: false, blending: THREE.AdditiveBlending, transparent: true }), BMAX);
bMesh.frustumCulled = false; bMesh.count = 0; scene.add(bMesh);
const _o = new THREE.Object3D(), _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion();
const AX = new THREE.Vector3(1, 0, 0), AY = new THREE.Vector3(0, 1, 0), AZ = new THREE.Vector3(0, 0, 1), FWD = new THREE.Vector3(0, 0, -1);
function addBullet(owner, p, v) { if (bullets.length >= BMAX) bullets.shift(); bullets.push({ owner, p: new THREE.Vector3(...p), v: new THREE.Vector3(...v), life: T.BULLET_LIFE }); }
// ───────────────────────── audio (tiny WebAudio synth)
const A = { ctx: null, eng: null, g: null, noise: null, muted: false };
function audioInit() {
  if (A.ctx) { A.ctx.resume(); return; }
  try {
    const ctx = A.ctx = new (window.AudioContext || window.webkitAudioContext)();
    A.g = ctx.createGain(); A.g.gain.value = 0.7; A.g.connect(ctx.destination);
    const o = ctx.createOscillator(), f = ctx.createBiquadFilter(), gg = ctx.createGain(); o.type = 'sawtooth'; f.type = 'lowpass'; f.frequency.value = 380; gg.gain.value = 0.05; o.connect(f); f.connect(gg); gg.connect(A.g); o.start(); A.eng = { o, f, gg };
    const b = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; A.noise = b;
  } catch { /* no audio */ }
}
function blip(freq, dur, vol, type = 'bp', sweep = 0, pan = 0) {
  if (!A.ctx || A.muted) return;
  const ctx = A.ctx, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = A.noise; f.type = type === 'bp' ? 'bandpass' : 'lowpass'; f.frequency.setValueAtTime(freq, ctx.currentTime);
  if (sweep) f.frequency.exponentialRampToValueAtTime(Math.max(40, freq * sweep), ctx.currentTime + dur);
  g.gain.setValueAtTime(vol, ctx.currentTime); g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur); s.connect(f); f.connect(g); g.connect(A.g); s.start(); s.stop(ctx.currentTime + dur);
}
const sndShot = () => blip(1400, 0.06, 0.07), sndHit = () => blip(2400, 0.05, 0.1), sndBoom = (v = 0.5) => blip(900, 1.1, v, 'lp', 0.08);

// ───────────────────────── game state
const G = {
  sky: 'day', mode: 'menu', planes: [], me: null, mp: null, nextBot: 101, time: 0, skill: 0.7, invert: false, assist: true, msg: '', msgT: 0, shake: 0, hitFlash: 0, score: new Map(), camDead: new THREE.Vector3(), hitMark: 0,
  jet: +(localStorage.getItem('df-jet') || 0) % 2, cam: 0, paused: false, pick: null, pts: 0, combo: 1, comboT: 0, matchT: 0, shots: 0, hits: 0, over: false, gF: 1, lastFwd: new THREE.Vector3(0, 0, -1), hitAcc: 0, hitAccT: 0, wasLocked: false,
};
const KILL_GOAL = 12, MATCH_TIME = 300;
function say(t, secs = 2.5) { G.msg = t; G.msgT = secs; }
function scoreOf(id) { let s = G.score.get(id); if (!s) { s = { name: '?', kills: 0, deaths: 0 }; G.score.set(id, s); } return s; }
const logEl = () => $('log');
function log(t, cls = '') { const el = logEl(); if (!el) return; const d = document.createElement('div'); d.textContent = t; if (cls) d.className = cls; el.prepend(d); while (el.children.length > 3) el.lastChild.remove(); setTimeout(() => { d.style.opacity = 0; setTimeout(() => d.remove(), 650); }, 3200); return d; }
function addPts(n, why) { G.pts += n; if (why) log(`+${n} ${why}`, 'y'); }

function newPlane(id, name, colorIdx, opts = {}) {
  const jet = opts.jet ?? 0;
  const p = {
    id, name, color: colorIdx, isBot: !!opts.bot, isRemote: !!opts.remote, skill: opts.skill || 0.7, jet,
    pos: new THREE.Vector3(), q: new THREE.Quaternion(), speed: T.CRUISE, hp: T.HP, boost: 100, alive: false, respawnAt: 0, invuln: 0, fireCd: 0, lastHit: 0,
    inp: { pitch: 0, roll: 0, yaw: 0, fire: false, boost: false, brake: false, missile: false, flare: false, evade: false }, missiles: T.MISSILES, mReload: 0, mCd: 0, mv: null, mvCd: 0, lock: null, lockT: 0,
    flares: T.FLARES, flReload: 0, flCd: 0, mesh: makePlane(jet), tgt: { pos: new THREE.Vector3(), q: new THREE.Quaternion() }, tTrail: 0, burst: 0, rest: 0, aiT: 0,
  };
  if (CLEAN && (opts.bot || opts.remote)) p.mesh.traverse(o => { if (o.isMesh && o.material && o.material.color && !o.material.transparent) { o.material = o.material.clone(); o.material.color.lerp(new THREE.Color(0xff5040), 0.45); } });   // rivals read red at a glance
  p.mesh.visible = false; scene.add(p.mesh); G.planes.push(p); scoreOf(id).name = name; return p;
}
function removePlane(p) { scene.remove(p.mesh); G.planes.splice(G.planes.indexOf(p), 1); }
function spawn(p, near) {
  const a = Math.random() * Math.PI * 2, r = near ? rnd(1300, 2200) : rnd(1200, 3000);
  const c = near ? near : new THREE.Vector3(); p.pos.set(c.x + Math.cos(a) * r, rnd(800, 1300), c.z + Math.sin(a) * r);
  const to = near ? _v.set(near.x - p.pos.x, 0, near.z - p.pos.z) : _v.set(-p.pos.x, 0, -p.pos.z);
  p.q.setFromUnitVectors(FWD, to.normalize()); p.q.premultiply(_q.setFromAxisAngle(AY, rnd(-0.4, 0.4)));
  p.speed = T.CRUISE; p.hp = T.HP; p.boost = 100; p.alive = true; p.invuln = T.INVULN; p.mesh.visible = true; p.inp = { pitch: 0, roll: 0, yaw: 0, fire: false, boost: false, brake: false, missile: false, flare: false, evade: false };
  p.missiles = T.MISSILES; p.mReload = 0; p.lock = null; p.lockT = 0; p.mv = null; p.mvCd = 0; p.flares = T.FLARES; p.flReload = 0; p.flCd = 0;
  p.tgt.pos.copy(p.pos); p.tgt.q.copy(p.q); p.mesh.position.copy(p.pos); p.mesh.quaternion.copy(p.q);
}
function kill(p, by, crash) {
  if (!p.alive) return;
  p.alive = false; p.mesh.visible = false; p.hp = 0; p.respawnAt = G.time + (p === G.me ? T.RESPAWN : 4);
  explosion(p.pos, crash ? 1.2 : 1); sndBoom(p === G.me ? 0.6 : clamp(1 - p.pos.distanceTo(G.me ? G.me.pos : p.pos) / 2500, 0.1, 0.6));
  if (p === G.me) { G.shake = 1; G.camDead.copy(p.pos); G.combo = 1; }
  if (!p.isRemote) {
    scoreOf(p.id).deaths++; if (by != null && by !== p.id) scoreOf(by).kills++;
    if (G.mp && p === G.me) G.mp.send({ t: 'dead', by: by ?? 0 });
    const bn = by != null && by !== p.id ? scoreOf(by).name : null;
    if (p === G.me) { say(bn ? `SHOT DOWN BY ${bn.toUpperCase()}` : 'YOU CRASHED', T.RESPAWN); log(bn ? 'HULL DESTROYED' : 'CRASHED INTO THE SEA', 'r'); }
    else if (by === (G.me && G.me.id)) myKill(p);
  }
  if (G.pick === p) G.pick = null;
}
function myKill(p) {
  G.combo = G.time - G.comboT < 12 ? Math.min(G.combo + 1, 9) : 1; G.comboT = G.time;
  addPts(500 * G.combo, 'SPLASH ONE: ' + p.name.toUpperCase()); say('TARGET DESTROYED', 1.6);
  const c = $('combo'); c.classList.remove('pop'); void c.offsetWidth; c.classList.add('pop');
}

// ───────────────────────── barrel roll (EVADE): 360° snap roll with a sideways dash
function startRoll(p, dir) {
  if (p.mv || p.mvCd > 0 || !p.alive) return false;
  p.mv = { ax: AZ, ang: -dir * Math.PI * 2, dur: 0.75, dash: dir * 70, t: 0 }; p.mvCd = 2.2;
  for (const m of missiles) if (m.tid === p.id && m.p.distanceToSquared(p.pos) < 500 * 500 && Math.random() < 0.45) { m.tid = -1; if (p === G.me) log('MISSILE EVADED', 'y'); }
  return true;
}
function stepMove(p, dt) {
  const m = p.mv; if (!m) return false;
  const step = Math.min(dt, m.dur - m.t);
  p.q.multiply(_q2.setFromAxisAngle(m.ax, m.ang / m.dur * step));
  _v3.copy(AX).applyQuaternion(p.q); p.pos.addScaledVector(_v3, m.dash * step * 0.5);
  m.t += step; if (m.t >= m.dur - 1e-6) p.mv = null;
  return true;
}

// ───────────────────────── flight model (same for player and AI)
function stepFlight(p, dt) {
  const i = p.inp, q = p.q;
  const fwd = _v.copy(FWD).applyQuaternion(q), right = _v2.copy(AX).applyQuaternion(q);
  const wantBoost = i.boost && p.boost > 3 && !i.brake;
  p.boost = clamp(p.boost + (wantBoost ? -30 : 12) * dt, 0, 100);
  const target = wantBoost ? T.BOOST : i.brake ? T.BRAKE_V : T.CRUISE;
  p.speed += ((target - p.speed) * (i.brake ? 1.6 : 0.9) - fwd.y * 55) * dt; p.speed = clamp(p.speed, T.MIN_V, T.MAX_V);
  p.mvCd = Math.max(0, p.mvCd - dt); const busy = stepMove(p, dt);
  const slow = p.speed < 66 ? clamp((p.speed - 48) / 18, 0.3, 1) : 1;
  const k = 1 - 0.3 * clamp((p.speed - T.CRUISE) / 60, 0, 1);
  const agile = 1 + 0.55 * clamp((110 - p.speed) / 45, 0, 1);   // slower (BRAKE) = tighter turns
  if (!busy) p.speed -= Math.abs(i.pitch) * 12 * dt;
  _q.identity();
  if (!busy) { _q.multiply(_q2.setFromAxisAngle(AX, i.pitch * T.PITCH * k * slow * agile * dt)); _q.multiply(_q2.setFromAxisAngle(AZ, -i.roll * T.ROLL * k * dt)); _q.multiply(_q2.setFromAxisAngle(AY, i.yaw * T.YAW * dt)); }
  q.multiply(_q);
  const bank = right.y;
  if (!busy) q.premultiply(_q2.setFromAxisAngle(AY, bank * T.BANK_TURN * dt * (Math.abs(i.pitch) < 0.2 ? 0.6 : 1)));
  if (!busy && G.assist && Math.abs(i.roll) < 0.05) q.multiply(_q2.setFromAxisAngle(AZ, -bank * 1.1 * dt));
  if (p.speed < 60) q.premultiply(_q2.setFromAxisAngle(_v3.copy(right).setY(0).normalize(), -0.45 * dt));
  q.normalize();
  fwd.copy(FWD).applyQuaternion(q);
  p.pos.addScaledVector(fwd, p.speed * dt);
  const r = Math.hypot(p.pos.x, p.pos.z);
  if (r > T.BOUND) { const out = clamp((r - T.BOUND) / 800, 0, 1); _v3.set(-p.pos.x, 0, -p.pos.z).normalize(); const yawErr = Math.atan2(fwd.x * _v3.z - fwd.z * _v3.x, fwd.x * _v3.x + fwd.z * _v3.z); q.premultiply(_q2.setFromAxisAngle(AY, -yawErr * 0.9 * out * dt * 3)); }
  if (p.pos.y > 3800) p.pos.y = 3800;
}
function shoot(p, dt) {
  p.fireCd -= dt;
  if (!p.inp.fire || p.fireCd > 0 || !p.alive) return;
  p.fireCd = T.FIRE_CD;
  _v.copy(FWD).applyQuaternion(p.q); const side = (p.shotSide = -(p.shotSide || 1));
  _v2.copy(AX).applyQuaternion(p.q).multiplyScalar(side * 1.6).add(p.pos).addScaledVector(_v, -6);
  const vel = _v3.copy(_v).multiplyScalar(p.speed + T.BULLET);
  addBullet(p.id, _v2.toArray(), vel.toArray());
  if (p === G.me) G.shots++;
  if (G.mp && p === G.me) G.mp.send({ t: 'f', p: _v2.toArray().map(r2), d: vel.toArray().map(r2) });
  if (p === G.me || p.pos.distanceToSquared(G.me.pos) < 1.2e6) sndShot();
}
const r2 = v => Math.round(v * 10) / 10;

// ───────────────────────── flares: decoy missiles that are chasing you
const flaresFx = [];
function dropFlares(p) {
  if (p.flares <= 0 || p.flCd > 0 || !p.alive) return false;
  p.flares--; p.flCd = 1.2;
  _v.copy(FWD).applyQuaternion(p.q); _v2.copy(AX).applyQuaternion(p.q); _v3.copy(AY).applyQuaternion(p.q);
  for (let k = 0; k < 8; k++) { const s = k % 2 ? 1 : -1; flaresFx.push({ p: p.pos.clone().addScaledVector(_v, -8), v: _v.clone().multiplyScalar(p.speed * 0.55).addScaledVector(_v2, s * rnd(20, 45)).addScaledVector(_v3, rnd(-35, -5)), life: rnd(1.6, 2.4) }); }
  let n = 0; for (const m of missiles) if (m.tid === p.id && (m.p.distanceToSquared(p.pos) < 1200 * 1200 || m.p.distanceToSquared(p.pos) < 1900 * 1900 && Math.random() < 0.6)) { m.tid = -1; m.decoy = p.pos.clone().addScaledVector(_v, -40).addScaledVector(_v3, -30); n++; }
  if (p === G.me) { log(n ? 'FLARES: MISSILE DECOYED' : 'FLARES DEPLOYED', n ? 'y' : ''); blip(3000, 0.25, 0.08, 'bp', 0.4); }
  return true;
}
function stepFlares(dt) {
  for (let i = flaresFx.length - 1; i >= 0; i--) { const f = flaresFx[i]; f.life -= dt; f.v.y -= 25 * dt; f.v.multiplyScalar(1 - 0.6 * dt); f.p.addScaledVector(f.v, dt);
    fire.emit(f.p.x, f.p.y, f.p.z, 0, 0, 0, 5, -3, 0.18, 1, 0.9, 0.6, 1); smoke.emit(f.p.x, f.p.y, f.p.z, 0, 2, 0, 2.5, 9, 1.2, 0.95, 0.95, 0.95, 0.35);
    if (f.life <= 0) flaresFx.splice(i, 1); }
}

// ───────────────────────── homing missiles
const missiles = [];
const mGeo = (() => { const g = new THREE.CylinderGeometry(0.3, 0.3, 4.4, 8).rotateX(Math.PI / 2); const n = new THREE.ConeGeometry(0.3, 1.2, 8).rotateX(-Math.PI / 2).translate(0, 0, -2.8); const f = new THREE.BoxGeometry(1.8, 0.07, 0.8).translate(0, 0, 1.6); const f2 = new THREE.BoxGeometry(0.07, 1.8, 0.8).translate(0, 0, 1.6); return [g, n, f, f2]; })();
const mMat = new THREE.MeshStandardMaterial({ color: 0xe8ecf4, metalness: 0.4, roughness: 0.4 }), mNose = new THREE.MeshStandardMaterial({ color: 0x505860, metalness: 0.3, roughness: 0.5 });
function addMissile(owner, p, dir, speed, tid) {
  const m = { owner, p: new THREE.Vector3(...p), d: new THREE.Vector3(...dir).normalize(), speed, tid, life: T.M_LIFE, age: 0, mesh: new THREE.Group() };
  m.mesh.add(new THREE.Mesh(mGeo[0], mMat), new THREE.Mesh(mGeo[1], mNose), new THREE.Mesh(mGeo[2], mMat), new THREE.Mesh(mGeo[3], mMat));
  const fl = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, color: 0xffaa55 })); fl.position.z = 2.8; fl.scale.set(5, 5, 1); m.mesh.add(fl);
  m.mesh.position.copy(m.p); scene.add(m.mesh); if (missiles.length > 24) removeMissile(missiles[0]); missiles.push(m); return m;
}
function removeMissile(m) { scene.remove(m.mesh); const i = missiles.indexOf(m); if (i >= 0) missiles.splice(i, 1); }
function lockTime(t) { return T.LOCK_TIME * (t && t.jet === 1 ? 1.4 : 1); }   // the stealth jet takes longer to lock
function fireMissile(p) {
  if (p.missiles <= 0 || p.mCd > 0 || !p.alive) return false;
  p.missiles--; p.mCd = 0.6; const tid = p.lock && p.lock.alive && p.lockT >= lockTime(p.lock) ? p.lock.id : -1;
  _v.copy(FWD).applyQuaternion(p.q); _v2.copy(AY).applyQuaternion(p.q).multiplyScalar(-1.5).addScaledVector(_v, 2).add(p.pos);
  addMissile(p.id, _v2.toArray(), _v.toArray(), p.speed + 60, tid);
  if (G.mp && p === G.me) G.mp.send({ t: 'm', p: _v2.toArray().map(r2), d: _v.toArray().map(r2), v: r2(p.speed + 60), tid });
  blip(500, 0.5, 0.12, 'lp', 0.15);
  if (p === G.me) log(tid >= 0 ? 'FOX TWO — MISSILE AWAY' : 'MISSILE AWAY (NO LOCK)', tid >= 0 ? '' : 'r');
  return true;
}
function stepMissiles(dt) {
  for (let i = missiles.length - 1; i >= 0; i--) {
    const m = missiles[i]; m.age += dt; m.life -= dt; let boom = m.life <= 0;
    const tg = m.tid >= 0 ? G.planes.find(p => p.id === m.tid && p.alive) : null, aim = tg ? tg.pos : m.decoy;
    if (aim && m.age > 0.35) {
      _v.copy(aim).sub(m.p).normalize(); const ang = Math.acos(clamp(m.d.dot(_v), -1, 1)), step = Math.min(ang, T.M_TURN * dt);
      if (ang > 1e-4) { _v2.crossVectors(m.d, _v).normalize(); if (_v2.lengthSq() > 0.5) m.d.applyAxisAngle(_v2, step); }
    }
    m.speed = Math.min(T.M_TURBO, m.speed + (m.age > 0.3 ? 260 : 60) * dt);
    m.p.addScaledVector(m.d, m.speed * dt);
    m.mesh.position.copy(m.p); m.mesh.quaternion.setFromUnitVectors(FWD, m.d);
    _v.copy(m.d).multiplyScalar(-m.speed * 0.15);
    smoke.emit(m.p.x, m.p.y, m.p.z, _v.x * 0.2, _v.y * 0.2, _v.z * 0.2, 4, 14, 1.4, 0.92, 0.92, 0.95, 0.5);
    fire.emit(m.p.x - m.d.x * 3, m.p.y - m.d.y * 3, m.p.z - m.d.z * 3, _v.x * 0.3, _v.y * 0.3, _v.z * 0.3, 6, -5, 0.22, 1, 0.65, 0.25, 0.9);
    if (m.p.y < 2) boom = true;
    if (m.decoy && m.p.distanceToSquared(m.decoy) < 30 * 30) boom = true;
    if (!boom) for (const p of G.planes) { if (!p.alive || p.id === m.owner || p.invuln > 0 && !p.isRemote) continue; if (m.p.distanceToSquared(p.pos) < 20 * 20) { boom = true; break; } }
    if (boom) {
      explosion(m.p, 0.6); const near = G.me ? m.p.distanceTo(G.me.pos) : 1e9; sndBoom(clamp(1 - near / 2500, 0.05, 0.5));
      let hitSomeone = false;
      for (const p of G.planes) {
        if (!p.alive || p.id === m.owner || p.invuln > 0) continue;
        const d = p.pos.distanceTo(m.p); if (d > T.M_RADIUS) continue; hitSomeone = true;
        if (p.isRemote) continue;   // damage is decided by the victim's own client
        p.hp -= T.M_DMG * (1 - d / (T.M_RADIUS * 1.4)); p.lastHit = m.owner;
        if (p === G.me) { G.hitFlash = 0.4; G.shake = 1; log('MISSILE HIT — HULL DAMAGE', 'r'); } if (p.hp <= 0) kill(p, m.owner, false);
      }
      if (G.me && m.owner === G.me.id && hitSomeone) { G.hitMark = 0.25; addPts(100, 'MISSILE HIT'); }
      removeMissile(m);
    }
  }
}
function updateLock(p, dt) {   // the picked target (TGT SWITCH) or the best enemy in the cone in front of the nose
  let best = null, bs = 0; _v.copy(FWD).applyQuaternion(p.q);
  const pick = p === G.me && G.pick && G.pick.alive ? G.pick : null;
  for (const o of G.planes) {
    if (o === p || !o.alive) continue; _v2.copy(o.pos).sub(p.pos); const d = _v2.length(); if (d > T.LOCK_RANGE || d < 80) continue;
    const c = _v2.divideScalar(d).dot(_v); if (o === pick && c > T.LOCK_COS - 0.07) { best = o; break; } if (c > T.LOCK_COS && c > bs) { bs = c; best = o; }
  }
  if (best && best === p.lock) p.lockT += dt; else { p.lock = best; p.lockT = 0; }
  p.mReload += dt; if (p.missiles < T.MISSILES && p.mReload >= T.M_RELOAD) { p.missiles++; p.mReload = 0; }
  p.flReload += dt; if (p.flares < T.FLARES && p.flReload >= T.FL_RELOAD) { p.flares++; p.flReload = 0; }
  p.mCd -= dt; p.flCd -= dt;
}

// ───────────────────────── AI
function leadPoint(from, fromSpeed, tp, out) {
  const tv = _v3.copy(FWD).applyQuaternion(tp.q).multiplyScalar(tp.speed), bs = fromSpeed + T.BULLET;
  let t = from.distanceTo(tp.pos) / bs; for (let k = 0; k < 2; k++) { out.copy(tp.pos).addScaledVector(tv, t); t = from.distanceTo(out) / bs; }
  return out;
}
const _aim = new THREE.Vector3(), _iq = new THREE.Quaternion();
function aiThink(p, dt) {
  const i = p.inp, sk = p.skill; p.aiT -= dt;
  if (p.aiT <= 0) {
    p.aiT = rnd(0.6, 1.4); let best = null, bd = 1e12;
    for (const o of G.planes) { if (o === p || !o.alive) continue; let d = o.pos.distanceToSquared(p.pos); if (o === G.me) d *= 0.45; if (d < bd) { bd = d; best = o; } }
    p.target = best;
  }
  i.flare = false; i.evade = false;
  for (const m of missiles) if (m.tid === p.id && m.p.distanceToSquared(p.pos) < 900 * 900) { if (Math.random() < 0.04 * sk) { if (p.flares > 0 && Math.random() < 0.7) i.flare = true; else if (!p.mv && p.mvCd <= 0) startRoll(p, Math.random() < 0.5 ? 1 : -1); } break; }
  const tg = p.target && p.target.alive ? p.target : null;
  const fwd = _v.copy(FWD).applyQuaternion(p.q), ahead = 2.4 * p.speed;
  const bank = _v2.copy(AX).applyQuaternion(p.q).y;
  if (p.pos.y + fwd.y * ahead < 200 || p.pos.y < 180) { i.pitch = 1; i.roll = clamp(-bank * 3, -1, 1); i.yaw = 0; i.fire = false; i.boost = false; i.brake = false; return; }
  if (!tg) { i.pitch = 0; i.roll = clamp(-bank * 2, -1, 1); i.fire = false; return; }
  leadPoint(p.pos, p.speed, tg, _aim);
  _iq.copy(p.q).invert(); const d = _v3.copy(_aim).sub(p.pos); const dist = d.length(); d.divideScalar(dist).applyQuaternion(_iq);
  const behind = d.z > 0, ang = Math.acos(clamp(-d.z, -1, 1));
  let pitch = clamp(d.y * 4, -1, 1), roll = clamp(d.x * 4, -1, 1), yaw = clamp(-d.x * 1.2, -1, 1);
  if (behind) { pitch = 1; roll = d.x >= 0 ? 1 : -1; }
  else if (ang > 0.5) { pitch = clamp(pitch + 0.6 * Math.sign(d.y || 1), -1, 1); }
  const resp = 0.5 + 0.5 * sk; i.pitch = pitch * resp; i.roll = roll * resp; i.yaw = yaw * resp * 0.5;
  i.boost = dist > 900 && p.boost > 40 || (behind && dist < 500 && p.boost > 30); i.brake = !behind && dist < 260 && ang < 0.5;
  i.missile = !behind && dist > 500 && dist < 2200 && ang < 0.3 && p.lock === tg && p.lockT > lockTime(tg) + 0.3 && p.missiles > 0 && p.mCd <= 0 && Math.random() < 0.02 * sk;
  p.rest -= dt;
  const cone = (0.045 + 0.03 * (1 - sk)) * (1 + 300 / Math.max(dist, 150));
  if (p.burst > 0) { p.burst -= dt; i.fire = ang < cone * 2.2 && dist < 750; if (p.burst <= 0) p.rest = rnd(0.5, 1.6) / sk; }
  else { i.fire = false; if (!behind && ang < cone && dist < 700 && p.rest <= 0) p.burst = rnd(0.5, 1.1); }
}

// ───────────────────────── input: on-screen controls (touch AND mouse), keyboard animates the same buttons
const keys = new Set(); let mouseFire = false;
const hold = { fire: false, boost: false, brake: false };
const stick = { x: 0, y: 0, id: null };
const KEYBTN = { Space: 'bfire', ShiftLeft: 'bboost', ShiftRight: 'bboost', KeyB: 'bbrake', ControlLeft: 'bbrake', KeyF: 'bmiss', KeyR: 'bflare', KeyV: 'bevade', KeyC: 'bcam', KeyT: 'btgt', KeyP: 'bpause' };
function ripple(el) { const r = document.createElement('div'); r.className = 'rip'; el.appendChild(r); setTimeout(() => r.remove(), 460); }
function press(id, on) { const el = $(id); if (!el) return; el.classList.toggle('on', on); if (on) ripple(el); }
function action(id) {
  const me = G.me; if (G.mode !== 'play') return;
  if (id === 'bpause') { setPause(!G.paused); return; }
  if (G.paused || !me) return;
  if (id === 'bmiss') { if (me.inp) me.inp.missile = true; }
  else if (id === 'bflare') { if (!dropFlares(me) && me.flares <= 0) log('NO FLARES — WAIT', 'r'); }
  else if (id === 'bevade') { const dir = Math.abs(me.inp.roll) > 0.2 ? Math.sign(me.inp.roll) : (G.rollDir = -(G.rollDir || -1)); if (startRoll(me, dir)) { say('BARREL ROLL', 0.9); blip(700, 0.5, 0.06, 'bp', 2.5); } }
  else if (id === 'bcam') { G.cam = (G.cam + 1) % 3; log('CAMERA: ' + ['CHASE', 'WIDE', 'COCKPIT'][G.cam]); }
  else if (id === 'btgt') {
    _v.copy(FWD).applyQuaternion(me.q);
    const list = G.planes.filter(o => o !== me && o.alive).map(o => ({ o, a: _v2.copy(o.pos).sub(me.pos).normalize().dot(_v) })).sort((a, b) => b.a - a.a).map(e => e.o);
    if (!list.length) return; const i = list.indexOf(G.pick); G.pick = list[(i + 1) % list.length]; me.lock = null; me.lockT = 0; log('TARGET: ' + G.pick.name.toUpperCase());
  }
}
const HOLD = { bfire: 'fire', bboost: 'boost', bbrake: 'brake' };
for (const id of ['bfire', 'bboost', 'bbrake', 'bmiss', 'bflare', 'bevade', 'bcam', 'btgt', 'bpause']) {
  const el = $(id);
  el.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); audioInit(); try { el.setPointerCapture(e.pointerId); } catch { /* */ } press(id, true); if (HOLD[id]) hold[HOLD[id]] = true; else action(id); });
  const up = () => { el.classList.remove('on'); if (HOLD[id]) hold[HOLD[id]] = false; };
  el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); el.addEventListener('lostpointercapture', up);
}
{ // fixed joystick: it never moves; drag the knob inside it
  const st = $('stick'), kn = $('knob');
  const move = e => { const r = st.getBoundingClientRect(), R = r.width / 2, dx = e.clientX - (r.left + R), dy = e.clientY - (r.top + R), m = Math.min(1, Math.hypot(dx, dy) / (R * 0.8)), a = Math.atan2(dy, dx); stick.x = Math.cos(a) * m; stick.y = Math.sin(a) * m; };
  st.addEventListener('pointerdown', e => { e.preventDefault(); stick.id = e.pointerId; st.setPointerCapture(e.pointerId); st.classList.add('on'); move(e); audioInit(); });
  st.addEventListener('pointermove', e => { if (e.pointerId === stick.id) move(e); });
  const end = e => { if (e.pointerId === stick.id) { stick.id = null; stick.x = stick.y = 0; st.classList.remove('on'); } };
  st.addEventListener('pointerup', end); st.addEventListener('pointercancel', end);
  G.knob = kn;
}
addEventListener('keydown', e => {
  if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') return;
  if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
  if (e.repeat) return; keys.add(e.code); audioInit();
  const b = KEYBTN[e.code]; if (b) { press(b, true); if (!HOLD[b]) action(b); }
  if (e.code === 'Escape' && G.mode === 'play') setPause(!G.paused);
  if (e.code === 'KeyI') { G.invert = !G.invert; log(G.invert ? 'PITCH: INVERTED' : 'PITCH: NORMAL'); }
  if (e.code === 'KeyM') { A.muted = !A.muted; if (A.g) A.g.gain.value = A.muted ? 0 : 0.7; }
});
addEventListener('keyup', e => { keys.delete(e.code); const b = KEYBTN[e.code]; if (b && !Object.entries(KEYBTN).some(([k, v]) => v === b && keys.has(k))) $(b).classList.remove('on'); });
addEventListener('blur', () => { keys.clear(); mouseFire = false; hold.fire = hold.boost = hold.brake = false; document.querySelectorAll('.bt.on').forEach(b => b.classList.remove('on')); });
canvas.addEventListener('mousedown', e => { if (G.mode !== 'play') return; audioInit(); if (e.button === 2) action('bmiss'); else mouseFire = true; });
canvas.addEventListener('contextmenu', e => e.preventDefault()); addEventListener('mouseup', () => { mouseFire = false; });
function readPad() {
  const gp = (navigator.getGamepads && [...navigator.getGamepads()].find(g => g && g.connected)); if (!gp) return null;
  const dz = v => Math.abs(v) < 0.12 ? 0 : v, b = i => !!(gp.buttons[i] && gp.buttons[i].pressed);
  return { roll: dz(gp.axes[0] || 0), pitch: -dz(gp.axes[1] || 0), yaw: dz(gp.axes[2] || 0), fire: b(7) || b(5), boost: b(6), brake: b(4), missile: b(2), flare: b(1), evade: b(0) };
}
const padPrev = {};
function readInput(p) {
  const k = c => keys.has(c) ? 1 : 0;
  let pitch = (k('KeyW') || k('ArrowUp')) - (k('KeyS') || k('ArrowDown')), roll = (k('KeyD') || k('ArrowRight')) - (k('KeyA') || k('ArrowLeft')), yaw = k('KeyQ') - k('KeyE');
  let kx = roll, ky = -pitch;   // the knob follows the keys too
  if (stick.id !== null) { const c = v => Math.sign(v) * Math.pow(Math.abs(v), 1.35); pitch = -c(stick.y); roll = c(stick.x); kx = stick.x; ky = stick.y; }
  const pad = readPad(); let padFire = false, padBoost = false, padBrake = false;
  if (pad) { if (pad.roll) roll = pad.roll; if (pad.pitch) pitch = pad.pitch; if (pad.yaw) yaw = pad.yaw; padFire = pad.fire; padBoost = pad.boost; padBrake = pad.brake;
    for (const [n, id] of [['missile', 'bmiss'], ['flare', 'bflare'], ['evade', 'bevade']]) { if (pad[n] && !padPrev[n]) { press(id, true); action(id); setTimeout(() => $(id).classList.remove('on'), 150); } padPrev[n] = pad[n]; } }
  if (stick.id === null) { const m = Math.hypot(kx, ky); if (m > 1) { kx /= m; ky /= m; } }
  if (G.knob) G.knob.style.transform = `translate(calc(-50% + ${kx * 62}%), calc(-50% + ${ky * 62}%))`;
  $('stick').classList.toggle('on', stick.id !== null || !!(kx || ky));
  if (G.invert) pitch = -pitch;
  p.inp.pitch = clamp(pitch, -1, 1); p.inp.roll = clamp(roll, -1, 1); p.inp.yaw = yaw;
  p.inp.fire = !!(hold.fire || k('Space') || mouseFire || padFire); p.inp.boost = !!(hold.boost || k('ShiftLeft') || k('ShiftRight') || padBoost); p.inp.brake = !!(hold.brake || k('KeyB') || k('ControlLeft') || padBrake);
  $('bfire').classList.toggle('on', p.inp.fire); $('bboost').classList.toggle('on', p.inp.boost); $('bbrake').classList.toggle('on', p.inp.brake);
}
// ───────────────────────── online
function connect(code) {
  const host = location.hostname.endsWith('github.io') ? 'depth-dogfight.temp66081.workers.dev' : location.host;   // GitHub Pages has no WebSocket server: online rooms live on the Cloudflare Worker
  const url = (location.protocol === 'https:' || host !== location.host ? 'wss://' : 'ws://') + host + '/room/' + code;
  const ws = new WebSocket(url), mp = { ws, code, id: 0, ready: false, last: 0, send: m => { if (ws.readyState === 1) ws.send(JSON.stringify(m)); } };
  $('err').textContent = 'Connecting…';
  ws.onopen = () => mp.send({ t: 'join', name: $('name').value || 'Pilot' });
  ws.onmessage = ev => {
    let m; try { m = JSON.parse(ev.data); } catch { return; }
    if (m.t === 'welcome') { mp.id = m.id; mp.ready = true; startGame('online', { mp, players: m.players }); mp.ping = setInterval(() => ws.readyState === 1 && ws.send('ping'), 20000); }
    else if (m.t === 'full') $('err').textContent = 'Room is full (8 pilots).';
    else if (m.t === 'joined') { addRemote(m.id, m.name); say(m.name + ' joined', 2); }
    else if (m.t === 'left') { const p = G.planes.find(x => x.id === m.id && x.isRemote); if (p) { say(p.name + ' left', 2); removePlane(p); } }
    else if (m.t === 's') { const p = G.planes.find(x => x.id === m.id && x.isRemote); if (p) { p.tgt.pos.fromArray(m.p); p.tgt.q.set(...m.q); p.speed = m.v; p.hp = m.hp; if (!p.alive) { spawn(p); p.pos.copy(p.tgt.pos); p.q.copy(p.tgt.q); } } }
    else if (m.t === 'f') addBullet(m.id, m.p, m.d);
    else if (m.t === 'm') addMissile(m.id, m.p, m.d, m.v || 200, m.tid);
    else if (m.t === 'dead') { const p = G.planes.find(x => x.id === m.id && x.isRemote); if (p) { if (p.alive) { p.alive = false; p.mesh.visible = false; explosion(p.pos); sndBoom(0.3); } scoreOf(p.id).deaths++; scoreOf(m.by).kills++; if (m.by === mp.id) say('You shot down ' + p.name, 2.5); } }
  };
  ws.onclose = () => { clearInterval(mp.ping); if (G.mp === mp) { toMenu(); $('err').textContent = 'Disconnected from the room.'; } else if (!mp.ready) $('err').textContent = 'Could not connect to the room.'; };
  ws.onerror = () => { $('err').textContent = 'Could not connect to the room.'; };
  return mp;
}
function addRemote(id, name) { if (G.planes.some(p => p.id === id)) return; const p = newPlane(id, name, id, { remote: true }); p.alive = false; return p; }

// ───────────────────────── game flow
const BOTN = ['Viper', 'Falcon', 'Maverick', 'Ghost', 'Raptor', 'Nomad', 'Havoc'];
function clearPlanes() { for (const p of [...G.planes]) removePlane(p); G.me = null; bullets.length = 0; for (const m of [...missiles]) removeMissile(m); flaresFx.length = 0; G.score.clear(); }
function startGame(kind, o = {}) {
  clearPlanes(); G.mp = null;
  const name = ($('name').value || 'Pilot').slice(0, 14); localStorage.setItem('df-name', name);
  if (kind === 'online') { G.mp = o.mp; G.me = newPlane(o.mp.id, name, o.mp.id, { jet: G.jet }); for (const pl of o.players) addRemote(pl.id, pl.name); }
  else {
    G.me = newPlane(0, name, 0, { jet: G.jet }); const n = clamp(+$('nbots').value || 3, 1, 7); G.skill = +$('skill').value;
    for (let k = 0; k < n; k++) newPlane(G.nextBot++, BOTN[k], k + 1, { bot: true, skill: G.skill * rnd(0.85, 1.1), jet: 1 - G.jet });
  }
  applySky('day'); spawn(G.me); for (const p of G.planes) if (p.isBot) spawn(p, G.me.pos);
  Object.assign(G, { pts: 0, combo: 1, comboT: -99, matchT: MATCH_TIME, shots: 0, hits: 0, over: false, pick: null, paused: false, cam: 0 });
  $('log').innerHTML = '';
  G.mode = 'play'; $('menu').style.display = 'none'; $('hud').style.display = 'block'; $('back').style.display = 'none'; $('end').style.display = 'none'; if (G.show) G.show.visible = false; audioInit();
  $('room').textContent = G.mp ? `ROOM ${G.mp.code} — share the code` : '';
  if (kind === 'online') history.replaceState(null, '', '?room=' + G.mp.code);
  if (!localStorage.getItem('df-how')) showHow(); else say('ENGAGE!', 1.6);
}
function endGame() {
  if (G.over) return; G.over = true; G.paused = true;
  const me = G.me, s = scoreOf(me.id), best = Math.max(+(localStorage.getItem('df-best') || 0), G.pts); localStorage.setItem('df-best', best);
  const won = s.kills >= KILL_GOAL;
  $('endt').textContent = won ? 'MISSION COMPLETE' : 'TIME UP';
  $('endst').innerHTML = `<span>Score</span><b>${G.pts.toLocaleString('en')}</b><span>Kills</span><b>${s.kills} / ${KILL_GOAL}</b><span>Shot down</span><b>${s.deaths}</b><span>Accuracy</span><b>${G.shots ? Math.round(G.hits / G.shots * 100) : 0}%</b><span>Best score</span><b>${best.toLocaleString('en')}</b>`;
  $('end').style.display = 'flex';
}
function setPause(on) {
  if (G.over) return;
  G.paused = !!on && !G.mp; $('pause').style.display = on ? 'flex' : 'none';
  hold.fire = hold.boost = hold.brake = false; mouseFire = false; stick.id = null; stick.x = stick.y = 0;
}
function toMenu() {
  if (G.mp) { const m = G.mp; G.mp = null; try { m.ws.close(); } catch { /* */ } }
  clearPlanes(); G.mode = 'menu'; G.paused = false; G.over = false;
  for (const id of ['hud', 'pause', 'end', 'how']) $(id).style.display = 'none';
  $('menu').style.display = 'flex'; $('back').style.display = 'block'; if (G.show) G.show.visible = true; history.replaceState(null, '', location.pathname);
}
function showHow() {
  const t = TOUCH;
  const rows = [
    ['STEER stick', t ? 'Drag up = climb, down = dive, left / right = roll and turn. Let go and the jet levels itself.' : '<b>W / S</b> climb / dive · <b>A / D</b> roll and turn · <b>Q / E</b> rudder (or drag the stick with the mouse)'],
    ['FIRE · 20MM', (t ? 'Hold FIRE.' : 'Hold <b>Space</b> or left-click.') + ' Put the small <b>yellow circle</b> (lead) on the enemy — bullets need to lead a moving jet.'],
    ['MISSILE', (t ? '' : '<b>F</b> / right-click. ') + 'Keep an enemy near the centre until the red <b>LOCK-ON</b> box appears, then fire. It homes in.'],
    ['BOOST · BRAKE', (t ? '' : '<b>Shift</b> / <b>B</b>. ') + 'Boost to chase (ring = fuel). Brake to slow down and turn tighter behind an enemy.'],
    ['FLARES · EVADE', (t ? '' : '<b>R</b> / <b>V</b>. ') + 'When <b style="color:#ff5040">MISSILE LOCK</b> flashes: drop FLARES, or EVADE = barrel roll dodge.'],
    ['TGT · CAM', (t ? '' : '<b>T</b> / <b>C</b>. ') + 'TGT SWITCH picks which enemy to lock. CAM: chase / wide / cockpit.'],
    ['GOAL', `Shoot down <b>${KILL_GOAL}</b> jets before the 5:00 timer ends. Red boxes = enemies; red arrows at the edge point to enemies off screen; the radar (top-left) shows all of them.`],
  ];
  $('hsteps').innerHTML = rows.map(([a, b]) => `<i>${a}</i><span>${b}</span>`).join('');
  $('how').style.display = 'flex'; if (G.mode === 'play') G.paused = !G.mp;
}
$('howok').onclick = () => { localStorage.setItem('df-how', 1); $('how').style.display = 'none'; if (G.mode === 'play' && $('pause').style.display !== 'flex') { G.paused = false; say('ENGAGE!', 1.6); } };
$('bHow').onclick = showHow; $('phow').onclick = showHow;
$('resume').onclick = () => setPause(false);
$('quit').onclick = () => toMenu(); $('tomenu').onclick = () => toMenu();
$('again').onclick = () => startGame('practice');
$('bPractice').onclick = () => jetsReady.then(() => startGame('practice'));
$('bCreate').onclick = () => { const c = Array.from({ length: 4 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ'[Math.random() * 24 | 0]).join(''); G.mp = null; connect(c); };
$('bJoin').onclick = () => { const c = $('code').value.trim().toUpperCase(); if (/^[A-Z0-9]{3,12}$/.test(c)) connect(c); else $('err').textContent = 'Enter a room code (3–12 letters/numbers).'; };
$('name').value = localStorage.getItem('df-name') || '';
$('ctl').innerHTML = TOUCH ? 'Phone: left stick steers, buttons on the right fight. Turn the phone sideways.' : 'Keys: W/S/A/D steer · Space fire · F missile · Shift boost · B brake · R flares · V evade · T target · C camera · P pause';
if (!TOUCH) document.body.classList.add('kb');
{ const b = $('back'); b.href = location.hostname.endsWith('github.io') ? '../' : 'https://depth-arcade.temp66081.workers.dev/'; const q = new URLSearchParams(location.search).get('room'); if (q && /^[A-Za-z0-9]{3,12}$/.test(q)) { $('code').value = q.toUpperCase(); $('err').textContent = 'Room code filled in — press Join.'; } }
function buildShow() { if (G.show) scene.remove(G.show); G.show = makePlane(G.jet); G.show.position.set(0, 1000, 0); G.show.visible = G.mode === 'menu'; scene.add(G.show); }
document.querySelectorAll('.jc').forEach(c => { c.classList.toggle('sel', +c.dataset.j === G.jet); c.onclick = () => { G.jet = +c.dataset.j; localStorage.setItem('df-jet', G.jet); document.querySelectorAll('.jc').forEach(x => x.classList.toggle('sel', x === c)); jetsReady.then(buildShow); }; });
jetsReady.then(buildShow);

// ───────────────────────── update
function update(dt) {
  G.time += dt;
  if (G.mode !== 'play' || G.paused) return;
  const me = G.me;
  if (!G.mp) { G.matchT -= dt; if (G.matchT <= 0 || scoreOf(me.id).kills >= KILL_GOAL) { G.matchT = Math.max(0, G.matchT); endGame(); return; } }
  for (const p of G.planes) {
    if (p.isRemote) {
      if (p.alive) { _v.copy(FWD).applyQuaternion(p.q); p.pos.addScaledVector(_v, p.speed * dt); const a = 1 - Math.exp(-9 * dt); p.pos.lerp(p.tgt.pos, a); p.q.slerp(p.tgt.q, a); }
      continue;
    }
    if (!p.alive) { if (G.time >= p.respawnAt) { if (p === me) { spawn(p); if (G.mp) G.mp.send({ t: 'spawn' }); say('BACK IN THE FIGHT', 1.2); } else spawn(p, me.pos); } continue; }
    p.invuln = Math.max(0, p.invuln - dt);
    if (p === me) readInput(p); else aiThink(p, dt);
    stepFlight(p, dt); shoot(p, dt); updateLock(p, dt);
    if (p.inp.missile) { fireMissile(p); p.inp.missile = false; }
    if (p.inp.flare) { dropFlares(p); p.inp.flare = false; }
    if (p.pos.y < 3) kill(p, null, true);
    p.tTrail -= dt;
    if (p.tTrail <= 0) { p.tTrail = 0.035; _v.copy(AZ).applyQuaternion(p.q).multiplyScalar(9).add(p.pos); const dmg = p.hp < 45; smoke.emit(_v.x, _v.y, _v.z, 0, dmg ? 6 : 0, 0, dmg ? 7 : 3, dmg ? 26 : 10, dmg ? 2.2 : 1.2, dmg ? 0.12 : 0.95, dmg ? 0.12 : 0.97, dmg ? 0.12 : 1, dmg ? 0.7 : 0.3); }
  }
  if (me.alive) {   // g-load from how fast the nose swings
    _v.copy(FWD).applyQuaternion(me.q); const ang = Math.acos(clamp(_v.dot(G.lastFwd), -1, 1)); G.lastFwd.copy(_v);
    const g = 1 + me.speed * (ang / Math.max(dt, 1e-3)) / 9.81 * 0.5; G.gF += (clamp(g, 0.5, 9.5) - G.gF) * (1 - Math.exp(-6 * dt));
    const locked = me.lock && me.lockT >= lockTime(me.lock); if (locked && !G.wasLocked) { log('TARGET LOCKED'); blip(1800, 0.12, 0.06); } G.wasLocked = locked;
  }
  stepMissiles(dt); stepFlares(dt);
  for (let b = bullets.length - 1; b >= 0; b--) {
    const bl = bullets[b]; _v.copy(bl.p); bl.p.addScaledVector(bl.v, dt); bl.life -= dt; let dead = bl.life <= 0;
    if (!dead && bl.p.y < 1) { spark(bl.p); dead = true; }
    if (!dead) for (const p of G.planes) {
      if (!p.alive || p.id === bl.owner || p.invuln > 0) continue;
      const mine = bl.owner === me.id;
      if (p.isRemote && !mine) continue;
      _v2.copy(bl.p).sub(_v); const L = _v2.lengthSq(); let t = L > 0 ? clamp(_v3.copy(p.pos).sub(_v).dot(_v2) / L, 0, 1) : 0;
      if (_v3.copy(_v).addScaledVector(_v2, t).distanceToSquared(p.pos) > T.HIT_R * T.HIT_R) continue;
      dead = true; spark(bl.p);
      if (!p.isRemote) { p.hp -= T.DMG; p.lastHit = bl.owner; if (p === me) { G.hitFlash = 0.25; G.shake = Math.max(G.shake, 0.35); sndHit(); G.hitFrom = { id: bl.owner, t: G.time }; if (G.time - (G.dmgLogT || -9) > 1.6) { G.dmgLogT = G.time; const sh = G.planes.find(q => q.id === bl.owner); log('HIT BY ' + (sh ? sh.name.toUpperCase() : 'ENEMY') + ' (GUN)', 'r'); } } }
      if (mine) { G.hitMark = 0.15; sndHit(); G.hits++; G.pts += 10; if (G.hitEl && G.time - G.hitAccT < 1.5 && G.hitEl.isConnected) G.hitAcc += 10; else { G.hitAcc = 10; G.hitEl = log('', 'y'); } G.hitAccT = G.time; G.hitEl.textContent = `+${G.hitAcc} HIT`; }
      if (!p.isRemote && p.hp <= 0) kill(p, bl.owner, false);
      break;
    }
    if (dead) bullets.splice(b, 1);
  }
  if (G.mp && me.alive && G.time - G.mp.last > 0.066) { G.mp.last = G.time; G.mp.send({ t: 's', p: me.pos.toArray().map(r2), q: me.q.toArray().map(v => Math.round(v * 1e4) / 1e4), v: r2(me.speed), hp: me.hp }); }
  G.msgT -= dt; G.hitFlash = Math.max(0, G.hitFlash - dt); G.hitMark = Math.max(0, G.hitMark - dt); G.shake = Math.max(0, G.shake - dt * 1.5);
  if (me.alive && Math.hypot(me.pos.x, me.pos.z) > T.BOUND && G.msgT <= 0) say('RETURN TO THE BATTLE AREA', 1);
}

function updateVisuals(dt) {
  for (const p of G.planes) {
    if (!p.alive) continue;
    p.mesh.position.copy(p.pos); p.mesh.quaternion.copy(p.q);
    if (p.isRemote) p.inp.boost = p.speed > 120;
    animJet(p.mesh, p.inp.boost && p.boost > 3, p.speed, p.inp.brake, G.time, p.id);
    p.mesh.visible = !(p === G.me && (G.cam === 2 || p.invuln > 0 && Math.sin(G.time * 30) > 0.75));
  }
  const me = G.me;
  if (G.mode === 'play' && me) {
    if (me.alive) {
      if (G.cam === 2) { camera.quaternion.copy(me.q); camera.position.copy(_v.set(0, 1.3, -3.5).applyQuaternion(me.q).add(me.pos)); }
      else {
        const off = G.cam === 0 ? _v3.set(0, 4.4, 18) : _v3.set(0, 8, 36);
        _v.copy(off).applyQuaternion(camera.quaternion).add(me.pos);
        camera.position.lerp(_v, 1 - Math.exp(-14 * dt));
        camera.quaternion.slerp(me.q, 1 - Math.exp(-5.5 * dt));
        const d = _v2.copy(me.pos).sub(camera.position), mx = off.length() * 2.2; if (d.length() > mx) camera.position.copy(me.pos).addScaledVector(d.normalize(), -mx);
      }
    } else { _v.copy(G.camDead).add(_v2.set(Math.sin(G.time * 0.5) * 120, 50, Math.cos(G.time * 0.5) * 120)); camera.position.lerp(_v, 1 - Math.exp(-2 * dt)); camera.lookAt(G.camDead); }
    const fovT = (G.cam === 2 ? 75 : 68) + (me.alive ? clamp((me.speed - T.CRUISE) / 60, 0, 1) * 12 : 0); camera.fov += (fovT - camera.fov) * (1 - Math.exp(-4 * dt)); camera.updateProjectionMatrix();
    if (G.shake > 0) camera.position.add(_v.set(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).multiplyScalar(G.shake * 1.6));
    if (A.eng) { A.eng.o.frequency.value = 55 + me.speed * 0.9 + (me.inp.boost ? 25 : 0); A.eng.f.frequency.value = 300 + me.speed * 2; A.eng.gg.gain.value = A.muted || G.paused ? 0 : 0.045; }
  } else if (G.show) {   // menu: the jet in the sky, camera slowly circling it (jet sits right of the menu)
    const s = G.show, a = G.time * 0.18 + 2.2; s.position.set(0, 1000 + Math.sin(G.time * 0.7) * 1.2, 0); s.rotation.set(Math.sin(G.time * 0.5) * 0.04, 0, Math.sin(G.time * 0.4) * 0.12);
    animJet(s, Math.sin(G.time * 0.6) > 0.55, 100, false, G.time, 1);
    camera.position.set(Math.sin(a) * 27, 1004 + Math.sin(G.time * 0.3) * 2, Math.cos(a) * 27); camera.lookAt(s.position); camera.fov = 50; camera.updateProjectionMatrix();
    const narrow = innerWidth < innerHeight; _v.set(narrow ? 0 : -0.27, narrow ? 0.12 : 0, 0);   // shift the view so the jet sits to the right
    camera.setViewOffset(innerWidth, innerHeight, _v.x * innerWidth, -_v.y * innerHeight, innerWidth, innerHeight);
    if (A.eng) A.eng.gg.gain.value = 0;
  }
  if (G.mode === 'play' && camera.view) camera.clearViewOffset();
  bMesh.count = bullets.length;
  for (let i = 0; i < bullets.length; i++) { const b = bullets[i]; _o.position.copy(b.p); _o.quaternion.setFromUnitVectors(AZ, _v.copy(b.v).normalize()); _o.updateMatrix(); bMesh.setMatrixAt(i, _o.matrix); }
  bMesh.instanceMatrix.needsUpdate = true;
  const sc = renderer.domElement.height * 0.5 / Math.tan(camera.fov * Math.PI / 360);
  smoke.mat.uniforms.uScale.value = fire.mat.uniforms.uScale.value = sc;
  if (!G.paused) { smoke.update(dt); fire.update(dt); }
}

// ───────────────────────── HUD (canvas: flight symbols + targets; DOM: panels and buttons)
const hc = $('hc'), hx = hc.getContext('2d'), rc = $('radc'), rx = rc.getContext('2d');
let HW = 0, HH = 0, HD = 1;
function sizeHud() { HD = Math.min(devicePixelRatio || 1, 2); HW = innerWidth; HH = innerHeight; hc.width = HW * HD; hc.height = HH * HD; }
const _p = new THREE.Vector3();
function scr(v) { _p.copy(v).project(camera); return { x: (_p.x * 0.5 + 0.5) * HW, y: (-_p.y * 0.5 + 0.5) * HH, ok: _p.z < 1 && _p.z > -1 }; }
const txtCache = new Map();
function setT(id, s) { if (txtCache.get(id) !== s) { txtCache.set(id, s); $(id).textContent = s; } }
const HUDC = '#e4f7ff', RED = '#ff4a3d';
function line(x1, y1, x2, y2) { hx.beginPath(); hx.moveTo(x1, y1); hx.lineTo(x2, y2); hx.stroke(); }
function corners(x, y, s, l) { hx.beginPath(); for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { hx.moveTo(x + sx * s, y + sy * (s - l)); hx.lineTo(x + sx * s, y + sy * s); hx.lineTo(x + sx * (s - l), y + sy * s); } hx.stroke(); }
const fmt = n => Math.round(n).toLocaleString('en');
function drawHud() {
  const me = G.me; if (!me) return;
  const W = HW, H = HH, S = Math.min(1, Math.max(0.62, Math.min(W, H) / 620));
  hx.setTransform(HD, 0, 0, HD, 0, 0); hx.clearRect(0, 0, W, H);
  hx.lineCap = 'round'; hx.lineJoin = 'round'; hx.shadowColor = '#0008'; hx.shadowBlur = 3;
  $('vig').style.opacity = Math.min(1, G.hitFlash * 2.4);
  const fwd = _v.copy(FWD).applyQuaternion(me.q).clone();
  if (me.alive) {
    // boresight / crosshair: 600 m ahead of the nose
    const bs = scr(_v2.copy(fwd).multiplyScalar(600).add(me.pos)), cx = bs.ok ? bs.x : W / 2, cy = bs.ok ? bs.y : H / 2;
    hx.strokeStyle = G.hitMark > 0 ? RED : HUDC; hx.lineWidth = 1.6;
    hx.beginPath(); hx.arc(cx, cy, 10 * S, 0, 7); hx.stroke(); line(cx - 22 * S, cy, cx - 13 * S, cy); line(cx + 13 * S, cy, cx + 22 * S, cy); line(cx, cy - 22 * S, cx, cy - 13 * S); line(cx, cy + 13 * S, cx, cy + 22 * S);
    hx.beginPath(); hx.arc(cx, cy, 1.6, 0, 7); hx.fillStyle = hx.strokeStyle; hx.fill();
    if (G.cam !== 2 && !CLEAN) {
      // pitch ladder (true to the world: built from the real horizon)
      const hdgV = _v3.set(fwd.x, 0, fwd.z); if (hdgV.lengthSq() < 1e-6) hdgV.set(0, 0, -1); hdgV.normalize(); const side = new THREE.Vector3().crossVectors(hdgV, AY).normalize();
      const camP = camera.position, curP = Math.asin(clamp(fwd.y, -1, 1)) * 180 / Math.PI;
      hx.save(); hx.beginPath(); hx.arc(W / 2, H / 2, Math.min(W, H) * 0.36, 0, 7); hx.clip();
      hx.font = `700 ${Math.round(12 * S)}px Rajdhani,Arial Narrow,system-ui`; hx.fillStyle = HUDC; hx.strokeStyle = '#e4f7ffcc'; hx.lineWidth = 1.4;
      for (let pd = Math.ceil((curP - 30) / 10) * 10; pd <= curP + 30; pd += 10) {
        if (pd < -80 || pd > 80) continue; const r = pd * Math.PI / 180, dir = _v2.copy(hdgV).multiplyScalar(Math.cos(r)).addScaledVector(AY, Math.sin(r));
        const a = scr(dir.clone().multiplyScalar(2000).add(camP)), b = scr(dir.clone().multiplyScalar(2000).addScaledVector(side, 200).add(camP)); if (!a.ok || !b.ok) continue;
        const ang = Math.atan2(b.y - a.y, b.x - a.x), L = (pd === 0 ? 150 : 62) * S, gap = 34 * S;
        hx.save(); hx.translate(a.x, a.y); hx.rotate(ang); if (pd < 0) hx.setLineDash([6, 5]);
        line(-gap - L, 0, -gap, 0); line(gap, 0, gap + L, 0);
        if (pd !== 0) { const t = pd > 0 ? 7 : -7; line(-gap - L, 0, -gap - L, t * S); line(gap + L, 0, gap + L, t * S); hx.setLineDash([]); hx.textAlign = 'right'; hx.fillText(Math.abs(pd), -gap - L - 6, 4); hx.textAlign = 'left'; hx.fillText(Math.abs(pd), gap + L + 6, 4); }
        hx.restore();
      }
      hx.restore();
    }
    if (!CLEAN) {   // heading arc, speed / altitude tapes, G: hidden in the clean look
    // heading arc (top)
    const hdg = (Math.atan2(fwd.x, -fwd.z) * 180 / Math.PI + 360) % 360, ay = (G.mp ? 74 : 64) * S + 34, aw = Math.min(W * 0.2, 230);
    hx.strokeStyle = HUDC; hx.fillStyle = HUDC; hx.lineWidth = 1.5; hx.textAlign = 'center'; hx.font = `700 ${Math.round(11 * S)}px Rajdhani,Arial Narrow,system-ui`;
    for (let h = Math.ceil((hdg - 40) / 5) * 5; h <= hdg + 40; h += 5) { const t = (h - hdg) / 40, x = W / 2 + t * aw, y = ay + t * t * 16 * S, big = h % 15 === 0; line(x, y, x, y + (big ? 9 : 5) * S);
      if (h % 30 === 0) { const hh = (h + 360) % 360; hx.fillText({ 0: 'N', 90: 'E', 180: 'S', 270: 'W' }[hh] ?? String(hh / 10).padStart(2, '0'), x, y - 4); } }
    hx.beginPath(); hx.moveTo(W / 2, ay + 13 * S); hx.lineTo(W / 2 - 6 * S, ay + 23 * S); hx.lineTo(W / 2 + 6 * S, ay + 23 * S); hx.closePath(); hx.stroke();
    // speed tape (left) and altitude tape (right)
    const tx = Math.min(W * 0.21, 270 * S), th = Math.min(H * 0.2, 130), kts = me.speed * 1.944 * 2.6, ft = me.pos.y * 3.281;
    tape(cx - tx, cy, th, kts, 20, 'KTS', -1, S, me.speed / T.MAX_V);
    tape(cx + tx, cy, th, ft, 200, 'FT', 1, S, null);
    hx.textAlign = 'right'; hx.font = `700 ${Math.round(14 * S)}px Rajdhani,Arial Narrow,system-ui`; box(cx - tx - 18 * S, cy + th + 18 * S, `${G.gF.toFixed(1)} G`, -1, S);
    }
  }
  // enemies: brackets, lock-on box, off-screen arrows
  const R = Math.min(W, H) * 0.42; let lead = null;
  for (const p of G.planes) {
    if (p === me || !p.alive) continue; const d = p.pos.distanceTo(me.pos), s = scr(p.pos), on = s.ok && s.x > 20 && s.x < W - 20 && s.y > 20 && s.y < H - 20;
    const locked = me.lock === p, full = locked && me.lockT >= lockTime(p);
    hx.strokeStyle = hx.fillStyle = RED; hx.lineWidth = 2;
    if (on) {
      if (locked) {
        const z = clamp(2600 / d, 16, 46) * S + (full ? 0 : (1 - me.lockT / lockTime(p)) * 26 * S);
        hx.strokeStyle = full ? RED : '#ffd24a'; corners(s.x, s.y, z, z * 0.45);
        hx.beginPath(); hx.moveTo(s.x, s.y - 7 * S); hx.lineTo(s.x + 7 * S, s.y); hx.lineTo(s.x, s.y + 7 * S); hx.lineTo(s.x - 7 * S, s.y); hx.closePath(); hx.stroke();
        let lx = s.x + z + 34 * S, ly = s.y - z - 46 * S; const lw = 150 * S; if (lx + lw > W - 8) lx = s.x - z - 34 * S - lw; ly = clamp(ly, Math.max(70 * S, H * 0.3), H - 90 * S);   // PREVIEW: keep the lock label below the coach pill and the missile banner
        hx.lineWidth = 1.3; line(s.x + (lx > s.x ? z : -z), s.y - z, lx + (lx > s.x ? 0 : lw), ly + 6);
        hx.textAlign = 'left'; hx.font = `800 ${Math.round(14 * S)}px Rajdhani,Arial Narrow,system-ui`; hx.fillStyle = full ? RED : '#ffd24a';
        hx.fillText(full ? 'LOCK-ON' : 'LOCKING…', lx, ly); hx.fillStyle = HUDC; hx.font = `700 ${Math.round(12.5 * S)}px Rajdhani,Arial Narrow,system-ui`;
        hx.fillText(`${p.name.toUpperCase()} · ${(JETS[p.jet] || {}).type || 'JET'}`, lx, ly + 15 * S); hx.fillText(`DIST: ${Math.round(d)}m`, lx, ly + 29 * S); hx.fillText(d < 900 ? '20MM CANNON LEAD' : full ? 'MISSILE READY' : 'HOLD ON TARGET', lx, ly + 43 * S);
      } else {
        const z = clamp(1800 / d, 9, 24) * S; hx.lineWidth = 1.6; if (CLEAN) { const r = clamp(3200 / d, 14, 34) * S; hx.lineWidth = 3.5; hx.strokeStyle = '#fff'; hx.beginPath(); hx.arc(s.x, s.y, r, 0, 7); hx.stroke(); hx.lineWidth = 2.2; hx.strokeStyle = RED; hx.beginPath(); hx.arc(s.x, s.y, r, 0, 7); hx.stroke(); hx.strokeStyle = hx.fillStyle = RED; if (d < 3000) { hx.font = `800 ${Math.round(11 * S)}px Rajdhani,Arial Narrow,system-ui`; hx.textAlign = 'center'; hx.lineWidth = 3; hx.strokeStyle = 'rgba(0,0,0,.55)'; hx.strokeText(p.name.toUpperCase(), s.x, s.y - r - 6 * S); hx.fillStyle = '#fff'; hx.fillText(p.name.toUpperCase(), s.x, s.y - r - 6 * S); hx.strokeStyle = hx.fillStyle = RED; } } else corners(s.x, s.y, z, z * 0.5);
        hx.textAlign = 'center'; hx.font = `700 ${Math.round(11 * S)}px Rajdhani,Arial Narrow,system-ui`; hx.fillText(`${Math.round(d)}m`, s.x, s.y + z + 12 * S);
      }
      if ((locked || !lead) && d < 1300) lead = p;
    } else if (me.alive) {
      _v2.copy(p.pos).applyMatrix4(camera.matrixWorldInverse); let dx = _v2.x, dy = _v2.y; if (_v2.z > 0 && Math.abs(dx) < 1e-3 && Math.abs(dy) < 1e-3) dy = -1;
      const a = Math.atan2(dy, dx), ex = clamp(W / 2 + Math.cos(a) * R * 1.4, 30, W - 30), ey = clamp(H / 2 - Math.sin(a) * R, 70, H - 30);
      hx.save(); hx.translate(ex, ey); hx.rotate(-a); hx.beginPath(); hx.moveTo(14 * S, 0); hx.lineTo(-8 * S, -10 * S); hx.lineTo(-3 * S, 0); hx.lineTo(-8 * S, 10 * S); hx.closePath(); hx.fill(); hx.restore();
      hx.textAlign = 'center'; hx.font = `700 ${Math.round(11 * S)}px Rajdhani,Arial Narrow,system-ui`; hx.fillText(`${(d / 1000).toFixed(1)}km`, ex - Math.cos(a) * 22 * S, ey + Math.sin(a) * 22 * S + 4);
    }
  }
  if (lead && me.alive) { leadPoint(me.pos, me.speed, lead, _v2); const s = scr(_v2); if (s.ok) { hx.strokeStyle = '#ffe14d'; hx.lineWidth = 2; hx.beginPath(); hx.arc(s.x, s.y, 8 * S, 0, 7); hx.stroke(); hx.beginPath(); hx.arc(s.x, s.y, 1.8, 0, 7); hx.fillStyle = '#ffe14d'; hx.fill(); } }
  // incoming missile warning
  let inc = false, near = null, nd = 1e18; for (const m of missiles) if (m.tid === me.id && me.alive) { const q = m.p.distanceToSquared(me.pos); if (q < 2600 * 2600) { inc = true; if (q < nd) { nd = q; near = m; } } }
  if (near) {   // PREVIEW: say WHO fired and WHERE it is: amber triangle on the missile, or an edge arrow when it is off screen
    const AMB = '#ffb020', d = Math.sqrt(nd), s = scr(near.p), by = G.planes.find(p => p.id === near.owner), who = by ? by.name.toUpperCase() : 'ENEMY', pul = 0.75 + 0.25 * Math.sin(G.time * 16);
    hx.fillStyle = hx.strokeStyle = AMB; hx.lineWidth = 3; hx.textAlign = 'center'; hx.font = `800 ${Math.round(13 * S)}px Rajdhani,Arial Narrow,system-ui`;
    _v2.copy(near.p).applyMatrix4(camera.matrixWorldInverse); const behind = _v2.z > 0;
    if (s.ok && s.x > 20 && s.x < W - 20 && s.y > 20 && s.y < H - 20) { const r = (16 + 10 * pul) * S; hx.beginPath(); hx.moveTo(s.x, s.y - r); hx.lineTo(s.x + r, s.y + r * 0.8); hx.lineTo(s.x - r, s.y + r * 0.8); hx.closePath(); hx.stroke(); hx.fillText(`MISSILE ${Math.round(d)}m`, s.x, s.y + r * 0.8 + 16 * S); }
    else { let dx = _v2.x, dy = _v2.y; if (behind && Math.abs(dx) < 1e-3 && Math.abs(dy) < 1e-3) dy = -1; const a = Math.atan2(dy, dx), ex = clamp(W / 2 + Math.cos(a) * R * 1.15, 40, W - 40), ey = clamp(H / 2 - Math.sin(a) * R * 0.9, 80, H - 40);
      hx.save(); hx.translate(ex, ey); hx.rotate(-a); hx.scale(pul + 0.4, pul + 0.4); hx.beginPath(); hx.moveTo(22 * S, 0); hx.lineTo(-12 * S, -15 * S); hx.lineTo(-5 * S, 0); hx.lineTo(-12 * S, 15 * S); hx.closePath(); hx.fill(); hx.restore(); hx.fillText(`MISSILE ${Math.round(d)}m`, ex - Math.cos(a) * 34 * S, ey + Math.sin(a) * 34 * S + 4); }
    setT('warn', `⚠ ${who} MISSILE${behind ? ' BEHIND' : ''}: FLARES!`);
  }
  $('warn').style.display = inc ? 'block' : 'none'; if (inc) { $('vig').style.opacity = Math.max(+$('vig').style.opacity, 0.35 + 0.3 * Math.sin(G.time * 14)); if ((G.beepT = (G.beepT || 0) - G.dt) <= 0) { G.beepT = 0.32; blip(1300, 0.09, 0.07); } }
  if (G.hitFrom && G.time - G.hitFrom.t < 1.2 && me.alive) {   // PREVIEW: red wedge at the screen edge toward whoever is shooting me
    const sh = G.planes.find(q => q.id === G.hitFrom.id);
    if (sh && sh.alive) { _v2.copy(sh.pos).applyMatrix4(camera.matrixWorldInverse); let dx = _v2.x, dy = _v2.y; if (_v2.z > 0 && Math.abs(dx) < 1e-3 && Math.abs(dy) < 1e-3) dy = -1; const a = Math.atan2(dy, dx), k = 1 - (G.time - G.hitFrom.t) / 1.2, ex = W / 2 + Math.cos(a) * R * 0.78, ey = H / 2 - Math.sin(a) * R * 0.62;
      hx.save(); hx.globalAlpha = 0.35 + 0.65 * k; hx.translate(ex, ey); hx.rotate(-a); hx.fillStyle = '#ff2a2a'; hx.beginPath(); hx.moveTo(26 * S, 0); hx.lineTo(-10 * S, -22 * S); hx.lineTo(-10 * S, 22 * S); hx.closePath(); hx.fill(); hx.restore();
      hx.globalAlpha = 1; hx.fillStyle = '#fff'; hx.textAlign = 'center'; hx.font = `800 ${Math.round(12 * S)}px Rajdhani,Arial Narrow,system-ui`; hx.fillText(sh.name.toUpperCase(), ex - Math.cos(a) * 40 * S, ey + Math.sin(a) * 40 * S + 4); }
  }
  {   // PREVIEW: one-line coach for first-time players (fades out after 2 kills): tells the NEXT action in plain words
    let t = '', best = null, bd = 1e18; for (const p of G.planes) if (p !== me && p.alive) { const d = p.pos.distanceTo(me.pos); if (d < bd) { bd = d; best = p; } }
    if (me.lock && me.lock.alive) { best = me.lock; bd = best.pos.distanceTo(me.pos); }   // coach about the locked target first
    if (me.alive && best && scoreOf(me.id).kills < 2 && !G.mp) { const s2 = scr(best.pos), on = s2.ok && s2.x > 0 && s2.x < W && s2.y > 0 && s2.y < H, full = me.lock && me.lockT >= lockTime(me.lock);
      t = !on ? 'Turn toward the red arrow: that is an enemy' : full && me.missiles > 0 ? 'Locked! Tap MISSILE' : bd < 900 ? 'Close! Hold FIRE (guns)' : me.lock ? 'Keep the enemy in the ring to lock on' : 'Fly at the red ring, then fire'; }
    document.body.classList.toggle('newbie', !!t);   // PREVIEW: dim the secondary buttons while the coach is on so FIRE / MISSILE / STEER / BOOST stand out
    setT('coach', t); $('coach').style.display = t ? 'block' : 'none'; }
  drawRadar(fwd);
  // DOM panels
  const hp = clamp(Math.round(me.hp), 0, 100); setT('hullt', `HULL: ${hp}%`); $('hbar').firstElementChild.style.width = hp + '%'; $('hbar').classList.toggle('low', hp < 35);
  setT('sc', `SCORE: ${fmt(G.pts)}`); setT('kl', `KILLS: ${scoreOf(me.id).kills} / ${KILL_GOAL}`);
  const tm = G.mp ? 'ONLINE' : `${String(Math.floor(G.matchT / 60)).padStart(2, '0')}:${String(Math.floor(G.matchT % 60)).padStart(2, '0')}`; setT('tm', tm); $('tm').style.color = !G.mp && G.matchT < 30 ? '#ff8a7a' : '';
  setT('combo', G.combo > 1 && G.time - G.comboT < 12 ? `COMBO x${G.combo}` : '');
  $('bboost').style.setProperty('--p', (me.boost / 100).toFixed(3)); setT('cboost', `${Math.round(me.boost)}%`);
  setT('cmiss', `${me.missiles}/${T.MISSILES}`); $('bmiss').querySelector('.sweep').style.setProperty('--cd', me.missiles < T.MISSILES ? (1 - me.mReload / T.M_RELOAD).toFixed(3) : 0);
  $('bmiss').classList.toggle('ready', !!(me.lock && me.lockT >= lockTime(me.lock) && me.missiles > 0)); $('bmiss').classList.toggle('cd', me.missiles <= 0);
  setT('nflare', me.flares); setT('cflare', `${me.flares}/${T.FLARES}`); $('bflare').querySelector('.sweep').style.setProperty('--cd', me.flares < T.FLARES ? (1 - me.flReload / T.FL_RELOAD).toFixed(3) : 0); $('bflare').classList.toggle('cd', me.flares <= 0);
  $('bevade').querySelector('.sweep').style.setProperty('--cd', (me.mvCd / 2.2).toFixed(3)); $('bevade').classList.toggle('cd', me.mvCd > 0);
  const m = $('msg'); m.style.display = G.msgT > 0 ? 'block' : 'none'; if (G.msgT > 0) setT('msg', G.msg);
}
function box(x, y, t, side, S) {   // value box with a pointer toward the tape
  const w = hx.measureText(t).width + 16 * S, h = 22 * S, x0 = side < 0 ? x - w : x;
  hx.fillStyle = '#0b1a26b8'; hx.strokeStyle = '#e4f7ffaa'; hx.lineWidth = 1.2; hx.beginPath(); hx.roundRect(x0, y - h / 2, w, h, 4); hx.fill(); hx.stroke();
  hx.fillStyle = HUDC; hx.textAlign = 'center'; hx.fillText(t, x0 + w / 2, y + 5 * S);
}
function tape(x, cy, th, val, step, unit, side, S, fill) {
  hx.strokeStyle = '#e4f7ffcc'; hx.fillStyle = HUDC; hx.lineWidth = 1.4; line(x, cy - th, x, cy + th);
  const px = 26 * S / step;   // pixels per unit
  hx.save(); hx.beginPath(); hx.rect(x - 30, cy - th, 60, th * 2); hx.clip();
  for (let v = Math.ceil((val - th / px) / step) * step; v <= val + th / px; v += step) { const y = cy - (v - val) * px, big = v % (step * 5) === 0; line(x, y, x + side * -1 * (big ? 12 : 6) * S, y); }
  hx.restore();
  if (fill != null) { hx.fillStyle = '#7fe0ff55'; hx.fillRect(x + 6 * S, cy + th - th * 2 * clamp(fill, 0, 1), 5 * S, th * 2 * clamp(fill, 0, 1)); hx.strokeStyle = '#e4f7ff88'; hx.strokeRect(x + 6 * S, cy - th, 5 * S, th * 2); }
  hx.fillStyle = HUDC; hx.beginPath(); const ax = x + side * 4 * S; hx.moveTo(ax, cy); hx.lineTo(ax + side * 9 * S, cy - 6 * S); hx.lineTo(ax + side * 9 * S, cy + 6 * S); hx.closePath(); hx.fill();
  hx.font = `800 ${Math.round(15 * S)}px Rajdhani,Arial Narrow,system-ui`; box(x + side * 14 * S, cy, `${fmt(val)} ${unit}`, side, S);
}
function drawRadar(fwd) {
  const me = G.me, w = rc.width, c = w / 2, r = c - 22; rx.clearRect(0, 0, w, w);
  const hdg = Math.atan2(fwd.x, -fwd.z);
  rx.fillStyle = '#0b1a26c8'; rx.beginPath(); rx.arc(c, c, r, 0, 7); rx.fill();
  rx.strokeStyle = '#d8f3ff99'; rx.lineWidth = 3; rx.stroke(); rx.lineWidth = 1.4; rx.strokeStyle = '#d8f3ff44';
  for (const k of [0.33, 0.66]) { rx.beginPath(); rx.arc(c, c, r * k, 0, 7); rx.stroke(); }
  rx.beginPath(); rx.moveTo(c - r, c); rx.lineTo(c + r, c); rx.moveTo(c, c - r); rx.lineTo(c, c + r); rx.stroke();
  const sw = G.time * 2.2; const gr = rx.createConicGradient ? rx.createConicGradient(sw - Math.PI / 2 - 0.9, c, c) : null;
  if (gr) { gr.addColorStop(0, '#7fe0ff00'); gr.addColorStop(0.14, '#7fe0ff40'); gr.addColorStop(0.145, '#7fe0ff00'); rx.fillStyle = gr; rx.beginPath(); rx.arc(c, c, r, 0, 7); rx.fill(); }
  rx.font = '800 22px Rajdhani,Arial Narrow,system-ui'; rx.textAlign = 'center'; rx.textBaseline = 'middle';
  for (const [l, a] of [['N', 0], ['E', Math.PI / 2], ['S', Math.PI], ['W', -Math.PI / 2]]) { const b = a - hdg; rx.fillStyle = l === 'N' ? '#ffffff' : '#d8f3ffcc'; rx.fillText(l, c + Math.sin(b) * (r + 12), c - Math.cos(b) * (r + 12)); }
  for (const p of G.planes) {
    if (p === me || !p.alive) continue; const e = p.pos.x - me.pos.x, n = -(p.pos.z - me.pos.z), d = Math.hypot(e, n), b = Math.atan2(e, n) - hdg; let rr = d / T.RADAR * r; const edge = rr > r - 6; rr = Math.min(rr, r - 6);
    rx.fillStyle = edge ? '#ff4a3d99' : '#ff4a3d'; const x = c + Math.sin(b) * rr, y = c - Math.cos(b) * rr; rx.beginPath(); rx.arc(x, y, p === me.lock ? 8 : 6, 0, 7); rx.fill();
    if (p === me.lock || p === G.pick) { rx.strokeStyle = '#ff4a3d'; rx.lineWidth = 2; rx.strokeRect(x - 11, y - 11, 22, 22); }
  }
  for (const m of missiles) { const e = m.p.x - me.pos.x, n = -(m.p.z - me.pos.z), d = Math.hypot(e, n); if (d > T.RADAR) continue; const b = Math.atan2(e, n) - hdg; rx.fillStyle = m.tid === me.id ? '#ffe14d' : '#ffffffaa'; rx.fillRect(c + Math.sin(b) * d / T.RADAR * r - 3, c - Math.cos(b) * d / T.RADAR * r - 3, 6, 6); }
  rx.fillStyle = '#ffffff'; rx.beginPath(); rx.moveTo(c, c - 14); rx.lineTo(c - 10, c + 10); rx.lineTo(c, c + 5); rx.lineTo(c + 10, c + 10); rx.closePath(); rx.fill();
}

// ───────────────────────── main loop
function resize() { renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); sizeHud(); }
addEventListener('resize', resize); resize();
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now; G.dt = dt;
  update(dt); updateVisuals(dt); renderer.render(scene, camera); if (G.mode === 'play') drawHud();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
document.addEventListener('visibilitychange', () => { if (document.hidden && G.mode === 'play' && !G.paused && !G.over && !G.mp) setPause(true); });
applySky('day');
window.__df = { CLEAN, applySky, addMissile, missiles, G, T, heightAt, startGame, endGame, setPause, action, camera, THREE, scene, JETS, jetsReady, dropFlares, startRoll, toMenu, drawHud, sim: n => { for (let i = 0; i < n; i++) update(1 / 60); } };   // for tests / debugging
