// Dogfight preview 2 (Depth Arcade): the cut-down 3D dogfight. One loop: you are the blue-ish jet, enemies are red and marked with a big ring or arrow,
// fly at them, the gun aims and fires by itself, 3 hearts, count your kills, quick respawn. Offline bots only. Plain ES modules.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const $ = id => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rnd = (a, b) => a + Math.random() * (b - a);
const CLEAN = true;   // flat, Brawl-style look (always on in this preview)
const TOUCH = matchMedia('(pointer:coarse)').matches || 'ontouchstart' in window;

// ───────────────────────── tuning
const T = {
  WORLD: 16000, BOUND: 6400, CRUISE: 100, MIN_V: 70, MAX_V: 190,
  PITCH: 1.5, ROLL: 3.2, YAW: 0.5, BANK_TURN: 0.7,
  BULLET: 480, BULLET_LIFE: 1.7, FIRE_CD: 0.09, DMG: 0.1, BOT_DMG: 0.07, HIT_R: 10, HP: 3, RESPAWN: 1.5, BOT_RESPAWN: 2.2, INVULN: 2,
  AIM_COS: 0.965, AIM_RANGE: 1100, FIRE_RANGE: 950,   // aim assist: an enemy inside ~15 degrees and 1100 m is auto-aimed; inside 950 m the gun fires by itself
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
const _m4 = new THREE.Matrix4(), _o = new THREE.Object3D(), _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion();
const AX = new THREE.Vector3(1, 0, 0), AY = new THREE.Vector3(0, 1, 0), AZ = new THREE.Vector3(0, 0, 1), FWD = new THREE.Vector3(0, 0, -1);
function addBullet(owner, p, v) { if (bullets.length >= BMAX) bullets.shift(); bullets.push({ owner, p: new THREE.Vector3(...p), v: new THREE.Vector3(...v), life: T.BULLET_LIFE }); }
// ───────────────────────── audio (tiny WebAudio synth)
const A = { ctx: null, eng: null, g: null, noise: null, muted: localStorage.getItem('df2-mute') === '1' };
function paintMute() { const b = document.getElementById('pmute'); if (b) b.textContent = A.muted ? '🔇 SOUND OFF' : '🔊 SOUND ON'; }
function toggleMute() { A.muted = !A.muted; try { localStorage.setItem('df2-mute', A.muted ? '1' : '0'); } catch (e) { } if (A.g) A.g.gain.value = A.muted ? 0 : 0.7; paintMute(); }
document.getElementById('pmute').addEventListener('click', toggleMute); paintMute();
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

// ───────────────────────── game state (preview 2: ONE loop: fly at the marked enemy, the gun aims and fires itself, 3 hearts, count your kills)
const G = {
  mode: 'menu', planes: [], me: null, nextBot: 101, time: 0, skill: 0.6, msg: '', msgT: 0, shake: 0, hitFlash: 0, score: new Map(), camDead: new THREE.Vector3(), hitMark: 0,
  paused: false, shots: 0, hits: 0, target: null, tgtT: 0, aimT: 0, best: +(localStorage.getItem('df2-best') || 0), assist: true, camUp: new THREE.Vector3(0, 1, 0), killFx: 0,
};
function say(t, secs = 2.5) { G.msg = t; G.msgT = secs; }
function scoreOf(id) { let s = G.score.get(id); if (!s) { s = { name: '?', kills: 0, deaths: 0 }; G.score.set(id, s); } return s; }

function newPlane(id, name, colorIdx, opts = {}) {
  const jet = opts.jet ?? 0;
  const p = {
    id, name, color: colorIdx, isBot: !!opts.bot, skill: opts.skill || 0.6, jet,
    pos: new THREE.Vector3(), q: new THREE.Quaternion(), speed: T.CRUISE, hp: T.HP, alive: false, respawnAt: 0, invuln: 0, fireCd: 0, lastHit: 0,
    inp: { pitch: 0, roll: 0, yaw: 0, fire: false }, mesh: makePlane(jet), tTrail: 0, burst: 0, rest: 0, aiT: 0,
  };
  if (opts.bot) p.mesh.traverse(o => { if (o.isMesh && o.material && o.material.color && !o.material.transparent) { o.material = o.material.clone(); o.material.color.lerp(new THREE.Color(0xff3b30), 0.6); } });   // enemies read red at a glance
  p.mesh.visible = false; scene.add(p.mesh); G.planes.push(p); scoreOf(id).name = name; return p;
}
function removePlane(p) { scene.remove(p.mesh); G.planes.splice(G.planes.indexOf(p), 1); }
function spawn(p, near) {
  const a = Math.random() * Math.PI * 2, r = near ? rnd(1100, 1700) : rnd(0, 400);
  const c = near ? near : new THREE.Vector3(); p.pos.set(c.x + Math.cos(a) * r, near ? rnd(800, 1200) : 1000, c.z + Math.sin(a) * r);
  const to = near ? _v.set(near.x - p.pos.x, 0, near.z - p.pos.z) : _v.set(-p.pos.x, 0, -p.pos.z + 1);
  p.q.setFromUnitVectors(FWD, to.normalize()); p.q.premultiply(_q.setFromAxisAngle(AY, near ? rnd(-0.4, 0.4) : 0));
  p.speed = T.CRUISE; p.hp = T.HP; p.alive = true; p.invuln = T.INVULN; p.mesh.visible = true; p.inp = { pitch: 0, roll: 0, yaw: 0, fire: false };
  p.mesh.position.copy(p.pos); p.mesh.quaternion.copy(p.q);
}
const COARSE = matchMedia('(pointer:coarse)').matches;
function buzz(ms) { if (COARSE && navigator.vibrate) navigator.vibrate(ms); }   // phones: buzz when you take a hit
function kill(p, by, crash) {
  if (!p.alive) return;
  p.alive = false; p.mesh.visible = false; p.hp = 0; p.respawnAt = G.time + (p === G.me ? T.RESPAWN : T.BOT_RESPAWN);
  explosion(p.pos, crash ? 1.2 : 1); sndBoom(p === G.me ? 0.6 : clamp(1 - p.pos.distanceTo(G.me ? G.me.pos : p.pos) / 2500, 0.1, 0.6));
  scoreOf(p.id).deaths++; if (by != null && by !== p.id) scoreOf(by).kills++;
  if (p === G.me) { const ended = G.streak | 0; G.streak = 0; G.shake = 1; G.camDead.copy(p.pos); const bn = by != null && by !== p.id ? scoreOf(by).name : null; say((bn ? 'SHOT DOWN BY ' + bn.toUpperCase() : 'YOU CRASHED') + (ended >= 2 ? ' · STREAK OF ' + ended + ' ENDED' : ''), T.RESPAWN); }
  else if (G.me && by === G.me.id) { G.killFx = 1; G.streak = (G.streak | 0) + 1; say(G.streak > 1 ? '+1 KILL · STREAK x' + G.streak : '+1 KILL', 1.2); const k = scoreOf(G.me.id).kills; if (k > G.best) { G.best = k; localStorage.setItem('df2-best', k); } }
  if (G.target === p) G.target = null;
}
// ───────────────────────── flight model (same for player and AI)
function stepFlight(p, dt) {
  const i = p.inp, q = p.q;
  const fwd = _v.copy(FWD).applyQuaternion(q), right = _v2.copy(AX).applyQuaternion(q);
  p.speed += (((p.isBot ? T.CRUISE * 0.9 : T.CRUISE) - p.speed) * 0.9 - fwd.y * 55) * dt; p.speed = clamp(p.speed, T.MIN_V, T.MAX_V);
  const busy = false;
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
// aim assist: the target (nearest enemy, see pickTarget) inside the aim cone gets the bullets steered at its lead point
function aimAt(p) {
  const t = p === G.me && G.assist ? G.target : null; if (!t || !t.alive) return null;
  _v.copy(FWD).applyQuaternion(p.q); const d = _v2.copy(t.pos).sub(p.pos), dist = d.length(); if (dist > T.AIM_RANGE || dist < 30 || d.divideScalar(dist).dot(_v) < T.AIM_COS) return null;
  return leadPoint(p.pos, p.speed, t, _lead).sub(p.pos).normalize();
}
const _lead = new THREE.Vector3();
function shoot(p, dt) {
  p.fireCd -= dt;
  if (!p.inp.fire || p.fireCd > 0 || !p.alive) return;
  p.fireCd = T.FIRE_CD;
  const ad = aimAt(p); _v.copy(FWD).applyQuaternion(p.q); const side = (p.shotSide = -(p.shotSide || 1));
  _v2.copy(AX).applyQuaternion(p.q).multiplyScalar(side * 1.6).add(p.pos).addScaledVector(_v, -6);
  const vel = _v3.copy(ad || _v).multiplyScalar(p.speed + T.BULLET);
  addBullet(p.id, _v2.toArray(), vel.toArray());
  if (p === G.me) G.shots++;
  if (p === G.me || p.pos.distanceToSquared(G.me.pos) < 1.2e6) sndShot();
}
const r2 = v => Math.round(v * 10) / 10;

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
  const tg = p.target && p.target.alive ? p.target : null;
  const fwd = _v.copy(FWD).applyQuaternion(p.q), ahead = 2.4 * p.speed;
  const bank = _v2.copy(AX).applyQuaternion(p.q).y;
  if (p.pos.y + fwd.y * ahead < 200 || p.pos.y < 180) { i.pitch = 1; i.roll = clamp(-bank * 3, -1, 1); i.yaw = 0; i.fire = false; return; }
  if (!tg) { i.pitch = 0; i.roll = clamp(-bank * 2, -1, 1); i.fire = false; return; }
  leadPoint(p.pos, p.speed, tg, _aim);
  _iq.copy(p.q).invert(); const d = _v3.copy(_aim).sub(p.pos); const dist = d.length(); d.divideScalar(dist).applyQuaternion(_iq);
  const behind = d.z > 0, ang = Math.acos(clamp(-d.z, -1, 1));
  let pitch = clamp(d.y * 4, -1, 1), roll = clamp(d.x * 4, -1, 1), yaw = clamp(-d.x * 1.2, -1, 1);
  if (behind) { pitch = 1; roll = d.x >= 0 ? 1 : -1; }
  else if (ang > 0.5) { pitch = clamp(pitch + 0.6 * Math.sign(d.y || 1), -1, 1); }
  const resp = 0.5 + 0.5 * sk; i.pitch = pitch * resp; i.roll = roll * resp; i.yaw = yaw * resp * 0.5;
  p.rest -= dt;
  const cone = (0.045 + 0.03 * (1 - sk)) * (1 + 300 / Math.max(dist, 150));
  if (p.burst > 0) { p.burst -= dt; i.fire = ang < cone * 2.2 && dist < 750; if (p.burst <= 0) p.rest = rnd(0.5, 1.6) / sk; }
  else { i.fire = false; if (!behind && ang < cone && dist < 700 && p.rest <= 0) p.burst = rnd(0.5, 1.1); }
}


function updateVisuals(dt) {
  for (const p of G.planes) {
    if (!p.alive) continue;
    p.mesh.position.copy(p.pos); p.mesh.quaternion.copy(p.q);
    animJet(p.mesh, false, p.speed, false, G.time, p.id);
    p.mesh.visible = !(p === G.me && p.invuln > 0 && Math.sin(G.time * 30) > 0.75);
  }
  const me = G.me;
  if (G.mode === 'play' && me) {
    if (me.alive) {
      // chase camera: follows heading and pitch, but only a third of the roll, so the horizon never spins
      _v.copy(FWD).applyQuaternion(me.q); _v2.copy(AY).applyQuaternion(me.q); G.camUp.copy(AY).lerp(_v2, 0.3).normalize();
      _m4.lookAt(_v3.set(0, 0, 0), _v, G.camUp); _q2.setFromRotationMatrix(_m4);
      _v3.set(0, 5, 20).applyQuaternion(_q2).add(me.pos);
      if (G.camFresh) { camera.position.copy(_v3); camera.quaternion.copy(_q2); G.camFresh = false; }
      camera.position.lerp(_v3, 1 - Math.exp(-14 * dt));
      camera.quaternion.slerp(_q2, 1 - Math.exp(-6 * dt));
    } else { _v.copy(G.camDead).add(_v2.set(Math.sin(G.time * 0.5) * 120, 50, Math.cos(G.time * 0.5) * 120)); camera.position.lerp(_v, 1 - Math.exp(-2 * dt)); camera.lookAt(G.camDead); }
    const fovT = 70; camera.fov += (fovT - camera.fov) * (1 - Math.exp(-4 * dt)); camera.updateProjectionMatrix();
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


// ───────────────────────── input: one thumb. Drag anywhere to steer (the stick jumps to where the thumb lands); the gun fires by itself. Keys: WASD / arrows, Space = shoot anyway
const keys = new Set(); const stick = { x: 0, y: 0, id: null, ox: 0, oy: 0 };
const stickEl = $('stick'), knobEl = $('knob');
function placeStick(x, y) { const R = stickEl.offsetWidth / 2; stickEl.style.left = (x - R) + 'px'; stickEl.style.top = (y - R) + 'px'; }
function restStick() { placeStick(innerWidth / 2, innerHeight - stickEl.offsetWidth / 2 - Math.max(24, innerHeight * 0.06) - 24); }
{
  const pad = $('pad');
  const move = e => { const R = stickEl.offsetWidth / 2, dx = e.clientX - stick.ox, dy = e.clientY - stick.oy, m = Math.min(1, Math.hypot(dx, dy) / (R * 0.8)), a = Math.atan2(dy, dx); stick.x = Math.cos(a) * m; stick.y = Math.sin(a) * m; };
  pad.addEventListener('pointerdown', e => { if (stick.id !== null) return; e.preventDefault(); audioInit(); stick.id = e.pointerId; try { pad.setPointerCapture(e.pointerId); } catch { /* */ } stick.ox = e.clientX; stick.oy = e.clientY; placeStick(e.clientX, e.clientY); stickEl.classList.add('on'); $('stlab').style.display = 'none'; move(e); });
  pad.addEventListener('pointermove', e => { if (e.pointerId === stick.id) move(e); });
  const end = e => { if (e.pointerId === stick.id) { stick.id = null; stick.x = stick.y = 0; stickEl.classList.remove('on'); restStick(); } };
  pad.addEventListener('pointerup', end); pad.addEventListener('pointercancel', end); pad.addEventListener('lostpointercapture', end);
  $('bpause').addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); setPause(true); });
}
addEventListener('keydown', e => {
  if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
  if (e.repeat) return; keys.add(e.code); audioInit();
  if ((e.code === 'Escape' || e.code === 'KeyP') && G.mode === 'play') setPause(!G.paused);
  if (e.code === 'KeyM') toggleMute();
});
addEventListener('keyup', e => keys.delete(e.code)); addEventListener('blur', () => keys.clear());
function readInput(p) {
  const k = c => keys.has(c) ? 1 : 0;
  let pitch = (k('KeyW') || k('ArrowUp')) - (k('KeyS') || k('ArrowDown')), roll = (k('KeyD') || k('ArrowRight')) - (k('KeyA') || k('ArrowLeft')), kx = roll, ky = -pitch;
  if (stick.id !== null) { const c = v => Math.sign(v) * Math.pow(Math.abs(v), 1.35); pitch = -c(stick.y); roll = c(stick.x); kx = stick.x; ky = stick.y; }
  if (stick.id === null) { const m = Math.hypot(kx, ky); if (m > 1) { kx /= m; ky /= m; } }
  knobEl.style.transform = `translate(calc(-50% + ${kx * 62}%), calc(-50% + ${ky * 62}%))`; stickEl.classList.toggle('on', stick.id !== null || !!(kx || ky));
  p.inp.pitch = clamp(pitch, -1, 1); p.inp.roll = clamp(roll, -1, 1); p.inp.yaw = 0;
  p.inp.fire = !!(keys.has('Space') || G.aimOn);   // auto-fire: the gun shoots whenever the target is inside the ring and in range
}

// ───────────────────────── game flow
const BOTN = ['Red 1', 'Red 2', 'Red 3'];
function clearPlanes() { for (const p of [...G.planes]) removePlane(p); G.me = null; G.target = null; bullets.length = 0; G.score.clear(); }
function startGame() {
  clearPlanes(); G.camFresh = true;
  G.me = newPlane(0, 'You', 0, { jet: 0 });
  for (let k = 0; k < 2; k++) newPlane(G.nextBot++, BOTN[k], k + 1, { bot: true, skill: G.skill * rnd(0.9, 1.1), jet: 1 });
  applySky('day'); spawn(G.me); for (const p of G.planes) if (p.isBot) spawn(p, G.me.pos);
  Object.assign(G, { shots: 0, hits: 0, paused: false, target: null, aimOn: false, hitFrom: null });
  G.mode = 'play'; $('menu').style.display = 'none'; $('hud').style.display = 'block'; $('back').style.display = 'none'; $('pause').style.display = 'none'; if (G.show) G.show.visible = false; audioInit(); restStick();
  $('stlab').style.display = ''; say('FLY AT THE RED RING', 2);
}
function setPause(on) { G.paused = !!on; $('pause').style.display = on ? 'flex' : 'none'; stick.id = null; stick.x = stick.y = 0; }
function toMenu() { clearPlanes(); G.mode = 'menu'; G.paused = false; for (const id of ['hud', 'pause']) $(id).style.display = 'none'; $('menu').style.display = 'flex'; $('back').style.display = 'block'; if (G.show) G.show.visible = true; }
$('resume').onclick = () => setPause(false); $('quit').onclick = () => toMenu();
$('bPlay').onclick = () => jetsReady.then(() => startGame());
$('ctl').textContent = TOUCH ? 'Drag your thumb anywhere to steer. That is all.' : 'W A S D or arrow keys steer (or drag with the mouse) · Space shoots too · P pauses';
{ const b = $('back'); b.href = location.hostname.endsWith('github.io') ? '../' : 'https://depth-arcade.temp66081.workers.dev/'; }
function buildShow() { if (G.show) scene.remove(G.show); G.show = makePlane(0); G.show.position.set(0, 1000, 0); G.show.visible = G.mode === 'menu'; scene.add(G.show); }
jetsReady.then(buildShow);

// ───────────────────────── update
function pickTarget() {   // the ONE enemy that gets the ring, the arrow and the auto-aim: the nearest, favouring one that is in front of me
  const me = G.me; let best = null, bs = 1e18; _v.copy(FWD).applyQuaternion(me.q);
  for (const o of G.planes) { if (o === me || !o.alive) continue; _v2.copy(o.pos).sub(me.pos); const d = _v2.length(), c = _v2.divideScalar(d).dot(_v), sc = d * (1.6 - 0.6 * c) * (o === G.target ? 0.75 : 1); if (sc < bs) { bs = sc; best = o; } }
  G.target = best;
}
function update(dt) {
  G.time += dt;
  if (G.mode !== 'play' || G.paused) return;
  const me = G.me;
  if (me.alive) {
    pickTarget(); const t = G.target; let on = false;
    if (t) { _v.copy(FWD).applyQuaternion(me.q); _v2.copy(t.pos).sub(me.pos); const d = _v2.length(); on = !!aimAt(me) && d < T.FIRE_RANGE; G.tDist = d; }
    G.aimOn = on;
  } else G.aimOn = false;
  for (const p of G.planes) {
    if (!p.alive) { if (G.time >= p.respawnAt) { if (p === me) { spawn(p); G.camFresh = true; say('GO!', 0.8); } else spawn(p, me.alive ? me.pos : undefined); } continue; }
    p.invuln = Math.max(0, p.invuln - dt);
    if (p === me) readInput(p); else aiThink(p, dt);
    stepFlight(p, dt); shoot(p, dt);
    if (p.pos.y < 3) kill(p, null, true);
    p.tTrail -= dt;
    if (p.tTrail <= 0) { p.tTrail = 0.035; _v.copy(AZ).applyQuaternion(p.q).multiplyScalar(9).add(p.pos); const dmg = p.hp < 1.1; smoke.emit(_v.x, _v.y, _v.z, 0, dmg ? 6 : 0, 0, dmg ? 7 : 3, dmg ? 26 : 10, dmg ? 2.2 : 1.2, dmg ? 0.12 : 0.95, dmg ? 0.12 : 0.97, dmg ? 0.12 : 1, dmg ? 0.7 : 0.3); }
  }
  for (let b = bullets.length - 1; b >= 0; b--) {
    const bl = bullets[b]; _v.copy(bl.p); bl.p.addScaledVector(bl.v, dt); bl.life -= dt; let dead = bl.life <= 0;
    if (!dead && bl.p.y < 1) { spark(bl.p); dead = true; }
    if (!dead) for (const p of G.planes) {
      if (!p.alive || p.id === bl.owner || p.invuln > 0) continue;
      const mine = bl.owner === me.id;
      _v2.copy(bl.p).sub(_v); const L = _v2.lengthSq(); let t = L > 0 ? clamp(_v3.copy(p.pos).sub(_v).dot(_v2) / L, 0, 1) : 0;
      if (_v3.copy(_v).addScaledVector(_v2, t).distanceToSquared(p.pos) > T.HIT_R * T.HIT_R) continue;
      dead = true; spark(bl.p);
      p.hp -= mine ? T.DMG : T.BOT_DMG; p.lastHit = bl.owner;
      if (p === me) { buzz(28); G.hitFlash = 0.3; G.shake = Math.max(G.shake, 0.35); sndHit(); G.hitFrom = { id: bl.owner, t: G.time }; const h = $('hearts'); h.classList.remove('hurt'); void h.offsetWidth; h.classList.add('hurt'); }
      if (mine) { G.hitMark = 0.15; sndHit(); G.hits++; }
      if (p.hp <= 1e-6) kill(p, bl.owner, false);
      break;
    }
    if (dead) bullets.splice(b, 1);
  }
  G.msgT -= dt; G.hitFlash = Math.max(0, G.hitFlash - dt); G.hitMark = Math.max(0, G.hitMark - dt); G.shake = Math.max(0, G.shake - dt * 1.5); G.killFx = Math.max(0, G.killFx - dt * 2);
  if (me.alive && Math.hypot(me.pos.x, me.pos.z) > T.BOUND && G.msgT <= 0) say('TURN BACK', 1);
}

// ───────────────────────── HUD (canvas: reticle, enemy ring / arrow, hit wedge; DOM: hearts, kills, coach)
const hc = $('hc'), hx = hc.getContext('2d');
let HW = 0, HH = 0, HD = 1;
function sizeHud() { HD = Math.min(devicePixelRatio || 1, 2); HW = innerWidth; HH = innerHeight; hc.width = HW * HD; hc.height = HH * HD; const v = Math.max(0.78, Math.min(1.25, Math.min(innerWidth, innerHeight) / 560)); document.documentElement.style.setProperty('--s', innerHeight < 500 ? 0.8 : v > 1 ? 1 : v); }
const _p = new THREE.Vector3();
function scr(v) { _p.copy(v).project(camera); return { x: (_p.x * 0.5 + 0.5) * HW, y: (-_p.y * 0.5 + 0.5) * HH, ok: _p.z < 1 && _p.z > -1 }; }
const txtCache = new Map();
function setT(id, s) { if (txtCache.get(id) !== s) { txtCache.set(id, s); $(id).textContent = s; } }
const RED = '#ff3b30', FONT = '900 {n}px system-ui,"Segoe UI",Arial,sans-serif';
const font = n => FONT.replace('{n}', Math.round(n));
function ring(x, y, r, col, w) { hx.lineWidth = w + 5; hx.strokeStyle = '#0a1c3acc'; hx.beginPath(); hx.arc(x, y, r, 0, 7); hx.stroke(); hx.lineWidth = w; hx.strokeStyle = col; hx.beginPath(); hx.arc(x, y, r, 0, 7); hx.stroke(); }
function arrow(x, y, a, size, col) {   // big chevron arrow pointing along angle a (canvas coords: a = atan2(dy, dx) in screen space)
  hx.save(); hx.translate(x, y); hx.rotate(a); hx.beginPath(); hx.moveTo(size, 0); hx.lineTo(-size * 0.7, -size * 0.85); hx.lineTo(-size * 0.25, 0); hx.lineTo(-size * 0.7, size * 0.85); hx.closePath();
  hx.lineJoin = 'round'; hx.lineWidth = 6; hx.strokeStyle = '#fff'; hx.stroke(); hx.fillStyle = col; hx.fill(); hx.restore();
}
function drawHud() {
  const me = G.me; if (!me) return;
  const W = HW, H = HH, S = clamp(Math.min(W, H) / 560, 0.8, 1.35);
  hx.setTransform(HD, 0, 0, HD, 0, 0); hx.clearRect(0, 0, W, H); hx.lineCap = 'round'; hx.lineJoin = 'round';
  $('vig').style.opacity = Math.min(1, G.hitFlash * 2.4);
  const tg = G.target && G.target.alive ? G.target : null; let coach = '';
  if (me.alive) {
    // reticle: the ring IS the aim zone. Enemy inside it = the gun aims and fires on its own
    _v.copy(FWD).applyQuaternion(me.q); _v2.copy(AY).applyQuaternion(me.q);
    const c0 = scr(_v3.copy(_v).multiplyScalar(1000).add(me.pos)), up = Math.tan(Math.acos(T.AIM_COS)) * 1000, c1 = scr(_lead.copy(_v).multiplyScalar(1000).addScaledVector(_v2, up).add(me.pos));
    const cx = c0.ok ? c0.x : W / 2, cy = c0.ok ? c0.y : H / 2, zr = c0.ok && c1.ok ? clamp(Math.hypot(c1.x - c0.x, c1.y - c0.y), 34 * S, Math.min(W, H) * 0.3) : 60 * S;
    const col = G.aimOn ? '#ffe14d' : '#ffffff';
    hx.save(); hx.setLineDash(G.aimOn ? [] : [10 * S, 8 * S]); ring(cx, cy, zr, col, G.aimOn ? 4 : 3); hx.restore();
    hx.fillStyle = col; hx.beginPath(); hx.arc(cx, cy, 4 * S, 0, 7); hx.fill();
    if (G.hitMark > 0) { hx.strokeStyle = '#ffe14d'; hx.lineWidth = 4; for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { hx.beginPath(); hx.moveTo(cx + sx * zr * 0.55, cy + sy * zr * 0.55); hx.lineTo(cx + sx * zr * 0.85, cy + sy * zr * 0.85); hx.stroke(); } }
    if (G.aimOn && tg) { leadPoint(me.pos, me.speed, tg, _lead); const s = scr(_lead); if (s.ok) { hx.fillStyle = '#ffe14d'; hx.beginPath(); hx.arc(s.x, s.y, 6 * S, 0, 7); hx.fill(); hx.lineWidth = 2; hx.strokeStyle = '#0a1c3a'; hx.stroke(); } }
    hx.textAlign = 'center'; hx.font = font(15 * S); hx.fillStyle = col; hx.strokeStyle = '#0a1c3acc'; hx.lineWidth = 4; const rl = G.aimOn ? 'FIRING' : 'AIM ZONE'; hx.strokeText(rl, cx, cy + zr + 20 * S); hx.fillText(rl, cx, cy + zr + 20 * S);
  }
  // enemies: the target gets a big ring (or a big arrow when it is off screen); any other enemy gets a small red ring
  const R = Math.min(W, H) * 0.36;
  for (const p of G.planes) {
    if (p === me || !p.alive) continue; const d = p.pos.distanceTo(me.pos), s = scr(p.pos), isT = p === tg, on = s.ok && s.x > 30 && s.x < W - 30 && s.y > 90 && s.y < H - 30;
    if (on) {
      const r = (isT ? clamp(7000 / d, 30, 70) : clamp(3500 / d, 16, 34)) * S;
      ring(s.x, s.y, r, RED, isT ? 6 : 4);
      if (isT) {
        const f = clamp(p.hp / T.HP, 0, 1); hx.strokeStyle = '#7dff7d'; hx.lineWidth = 6; hx.beginPath(); hx.arc(s.x, s.y, r + 9 * S, -Math.PI / 2, -Math.PI / 2 + f * Math.PI * 2); hx.stroke();   // enemy health: green arc around the ring
        hx.save(); hx.translate(s.x, s.y - r - 22 * S); hx.beginPath(); hx.moveTo(-13 * S, -9 * S); hx.lineTo(13 * S, -9 * S); hx.lineTo(0, 11 * S); hx.closePath(); hx.lineWidth = 5; hx.strokeStyle = '#fff'; hx.stroke(); hx.fillStyle = RED; hx.fill(); hx.restore();
        hx.textAlign = 'center'; hx.font = font(16 * S); hx.fillStyle = '#fff'; hx.strokeStyle = '#0a1c3acc'; hx.lineWidth = 4; const tt = `ENEMY ${d >= 1000 ? (d / 1000).toFixed(1) + ' km' : Math.round(d) + ' m'}`; hx.strokeText(tt, s.x, s.y - r - 46 * S); hx.fillText(tt, s.x, s.y - r - 46 * S);
      }
    } else if (isT && me.alive) {
      _v2.copy(p.pos).applyMatrix4(camera.matrixWorldInverse); let dx = _v2.x, dy = _v2.y; if (Math.abs(dx) < 1e-3 && Math.abs(dy) < 1e-3) dy = -1; if (_v2.z > 0) { dx = -dx; dy = -dy; if (Math.abs(dx) < 0.05 * Math.abs(dy)) dx = dx < 0 ? -1 : 1; }
      const a = Math.atan2(dy, dx), pul = 1 + 0.12 * Math.sin(G.time * 10), ex = clamp(W / 2 + Math.cos(a) * W * 0.5, 54 * S, W - 54 * S), ey = clamp(H / 2 - Math.sin(a) * H * 0.5, 120 * S, H - 90 * S);
      arrow(ex, ey, -Math.atan2(ey - H / 2, -(W / 2 - ex)) * 0 + Math.atan2(ey - H / 2, ex - W / 2), 30 * S * pul, RED);
      hx.textAlign = 'center'; hx.font = font(15 * S); hx.fillStyle = '#fff'; hx.strokeStyle = '#0a1c3acc'; hx.lineWidth = 4; const tt = `ENEMY ${d >= 1000 ? (d / 1000).toFixed(1) + ' km' : Math.round(d) + ' m'}`; const lx = clamp(ex - Math.cos(Math.atan2(ey - H / 2, ex - W / 2)) * 60 * S, 70 * S, W - 70 * S), ly = clamp(ey - Math.sin(Math.atan2(ey - H / 2, ex - W / 2)) * 44 * S, 120 * S, H - 40 * S); hx.strokeText(tt, lx, ly); hx.fillText(tt, lx, ly);
    }
  }
  if (G.hitFrom && G.time - G.hitFrom.t < 1.0 && me.alive) {   // red wedge at the screen edge toward whoever is shooting me
    const sh = G.planes.find(q => q.id === G.hitFrom.id);
    if (sh && sh.alive) { _v2.copy(sh.pos).applyMatrix4(camera.matrixWorldInverse); let dx = _v2.x, dy = _v2.y; if (_v2.z > 0) { dx = -dx; dy = -dy; } const a = Math.atan2(-dy, dx), k = 1 - (G.time - G.hitFrom.t);
      hx.save(); hx.globalAlpha = 0.4 + 0.6 * k; arrow(W / 2 + Math.cos(a) * R * 1.15, H / 2 + Math.sin(a) * R * 0.9, a, 24 * S, '#ff1a1a'); hx.restore(); }
  }
  // coach (until 3 kills): the NEXT thing to do, in plain words
  if (me.alive && tg && scoreOf(me.id).kills < 3) { const s2 = scr(tg.pos), on = s2.ok && s2.x > 0 && s2.x < W && s2.y > 0 && s2.y < H; coach = !on ? 'Turn toward the red arrow' : G.aimOn ? 'Firing! Stay on it' : G.tDist < 1500 ? 'Put the enemy inside the ring' : 'Fly at the red ring'; }
  setT('coach', coach); $('coach').style.display = coach ? 'block' : 'none';
  // DOM
  document.querySelectorAll('.heart').forEach((h, i) => h.style.setProperty('--f', clamp(me.hp - i, 0, 1).toFixed(2)));
  $('hearts').classList.toggle('low', me.alive && me.hp > 0 && me.hp <= 1);   // last heart: pulse
  const kn = scoreOf(me.id).kills; if (txtCache.get('kn') !== String(kn)) { setT('kn', String(kn)); const k = $('kills'); k.classList.add('pop'); setTimeout(() => k.classList.remove('pop'), 180); }
  setT('best', (G.best ? 'BEST ' + G.best : '') + (G.shots >= 20 ? (G.best ? ' · ' : '') + 'ACC ' + Math.round(100 * G.hits / G.shots) + '%' : ''));
  const m = $('msg'); m.style.display = G.msgT > 0 ? 'block' : 'none'; if (G.msgT > 0) setT('msg', G.msg);
}

// ───────────────────────── main loop
function resize() { renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); sizeHud(); if (G.mode === 'play' && stick.id === null) restStick(); }
addEventListener('resize', resize); resize();
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now; G.dt = dt;
  update(dt); updateVisuals(dt); renderer.render(scene, camera); if (G.mode === 'play') drawHud();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
document.addEventListener('visibilitychange', () => { if (document.hidden && G.mode === 'play' && !G.paused) setPause(true); });
applySky('day');
window.__df = { toggleMute, get muted() { return A.muted; }, buzz, drawHud, get streak() { return G.streak | 0; }, CLEAN, G, T, startGame, setPause, toMenu, drawHud, camera, THREE, scene, JETS, jetsReady, bullets, kill, spawn, sim: n => { for (let i = 0; i < n; i++) update(1 / 60); } };   // for tests / debugging
