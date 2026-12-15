// Dogfight (Depth Arcade). Arcade 3D dogfight: practice vs AI pilots, or online rooms (up to 8, relay server in room.js).
// Everything is simulated on the client; the room only relays state. Plain ES modules, no build step for the browser.
import * as THREE from 'three';
import { SimplexNoise } from 'three/addons/math/SimplexNoise.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const $ = id => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rnd = (a, b) => a + Math.random() * (b - a);
const TOUCH = matchMedia('(pointer:coarse)').matches || 'ontouchstart' in window;

// ───────────────────────── tuning
const T = {
  WORLD: 16000, BOUND: 6400, CRUISE: 95, BOOST: 155, MIN_V: 55, MAX_V: 190,
  PITCH: 1.5, ROLL: 3.2, YAW: 0.5, BANK_TURN: 0.7,
  BULLET: 480, BULLET_LIFE: 1.7, FIRE_CD: 0.07, DMG: 7, HIT_R: 9, HP: 100, RESPAWN: 3, INVULN: 3,
  RADAR: 3200,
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
  const k = SKIES[key]; G.sky = key;
  skyMat.uniforms.hor.value.set(k.hor); skyMat.uniforms.top.value.set(k.top); SUN.set(...k.sun).normalize(); skyMat.uniforms.sunOn.value = k.sunOn;
  scene.fog.color.set(k.hor); sunLight.color.set(k.light); sunLight.intensity = k.li; sunLight.position.copy(SUN).multiplyScalar(1000);
  hemi.color.set(k.hemiSky); hemi.groundColor.set(k.hemiGnd); hemi.intensity = k.hi; stars.material.opacity = k.stars; moon.material.opacity = k.moon; renderer.toneMappingExposure = k.exp;
  for (const m of cloudMats) m.color.set(k.cloud);
  if (envRT) envRT.dispose(); const es = new THREE.Scene(); es.add(new THREE.Mesh(sky.geometry, skyMat)); envRT = pmrem.fromScene(es, 0, 1, 30000); scene.environment = envRT.texture; scene.environmentIntensity = key === 'night' ? 0.35 : 0.75;
}

// ───────────────────────── terrain
const sn = new SimplexNoise();
function rawHeight(x, z) {
  const v = sn.noise(x / 4200, z / 4200) * 0.62 + sn.noise(x / 1700 + 10, z / 1700) * 0.28 + sn.noise(x / 520 + 30, z / 520) * 0.1;
  const r = Math.hypot(x, z), edge = clamp((r - 5200) / 2200, 0, 1);
  const land = Math.pow(Math.max(0, v + 0.12), 1.35) * 1500;
  return land * (1 - edge) - edge * 30;
}
function heightAt(x, z) { return Math.max(0, rawHeight(x, z)); }   // sea is flat at 0 (also the crash height)
{
  const SEG = 320, geo = new THREE.PlaneGeometry(T.WORLD, T.WORLD, SEG, SEG); geo.rotateX(-Math.PI / 2);
  const p = geo.attributes.position, col = new Float32Array(p.count * 3), c = new THREE.Color();
  for (let i = 0; i < p.count; i++) p.setY(i, Math.max(-25, rawHeight(p.getX(i), p.getZ(i))));
  geo.computeVertexNormals();
  const nrm = geo.attributes.normal;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i), x = p.getX(i), z = p.getZ(i), slope = 1 - nrm.getY(i), n = sn.noise(x / 90, z / 90) * 0.5 + 0.5;
    if (y < 1) c.setRGB(0.1, 0.3, 0.4).lerp(new THREE.Color(0.2, 0.5, 0.55), clamp(y / -25 + 1, 0, 1) * 0.3);
    else if (y < 9) c.setRGB(0.76, 0.69, 0.5);
    else if (y < 420) c.setRGB(0.16 + n * 0.08, 0.34 + n * 0.1, 0.11).lerp(new THREE.Color(0.1, 0.24, 0.1), clamp(y / 420, 0, 1) * 0.6);
    else if (y < 900) c.setRGB(0.42, 0.38, 0.33).lerp(new THREE.Color(0.2, 0.3, 0.14), clamp((650 - y) / 230, 0, 1));
    else c.setRGB(0.93, 0.95, 0.98).lerp(new THREE.Color(0.45, 0.42, 0.4), clamp((1000 - y) / 100, 0, 1));
    if (slope > 0.22 && y > 9) { const strata = Math.sin(y * 0.35 + sn.noise(x / 25, z / 25) * 4) * 0.5 + 0.5, grit = sn.noise(x / 6, z / 6) * 0.5 + 0.5; c.lerp(new THREE.Color(0.2 + strata * 0.1 + grit * 0.06, 0.18 + strata * 0.08 + grit * 0.05, 0.16 + strata * 0.06 + grit * 0.04), clamp((slope - 0.2) * 5, 0, 0.95)); } // dark layered rock
    col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const dc = document.createElement('canvas'); dc.width = dc.height = 256; const g = dc.getContext('2d'), id = g.createImageData(256, 256);
  for (let i = 0; i < 256 * 256; i++) { const v = 170 + Math.random() * 85; id.data[i * 4] = id.data[i * 4 + 1] = id.data[i * 4 + 2] = v; id.data[i * 4 + 3] = 255; }
  g.putImageData(id, 0, 0);
  const tex = new THREE.CanvasTexture(dc); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(900, 900); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  // rock/ground relief: random cracks + blotches as a bump map (procedural, no download)
  const bc = document.createElement('canvas'); bc.width = bc.height = 512; const bg = bc.getContext('2d'); bg.fillStyle = '#808080'; bg.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 2600; i++) { const v = 90 + Math.random() * 90 | 0; bg.fillStyle = `rgb(${v},${v},${v})`; bg.globalAlpha = 0.35; bg.beginPath(); bg.ellipse(Math.random() * 512, Math.random() * 512, 3 + Math.random() * 18, 2 + Math.random() * 8, Math.random() * 3, 0, 6.3); bg.fill(); }
  bg.globalAlpha = 0.5; bg.strokeStyle = '#303030'; for (let i = 0; i < 160; i++) { bg.lineWidth = 1 + Math.random() * 1.5; bg.beginPath(); let x = Math.random() * 512, y = Math.random() * 512; bg.moveTo(x, y); for (let k = 0; k < 6; k++) { x += (Math.random() - 0.5) * 50; y += (Math.random() - 0.5) * 50; bg.lineTo(x, y); } bg.stroke(); }
  const bump = new THREE.CanvasTexture(bc); bump.wrapS = bump.wrapT = THREE.RepeatWrapping; bump.repeat.set(220, 220); bump.anisotropy = 4;
  const land = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, map: tex, bumpMap: bump, bumpScale: 2.2, roughness: 0.95, metalness: 0, envMapIntensity: 0.3 }));
  scene.add(land);
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(80000, 80000).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: 0x1b5f8f, roughness: 0.06, metalness: 0.4, transparent: true, opacity: 0.93, envMapIntensity: 1.3 }));
  sea.position.y = 0.2; scene.add(sea);
  // trees
  const treeGeo = new THREE.ConeGeometry(1, 3.4, 6).translate(0, 1.7, 0), TN = 14000, trees = new THREE.InstancedMesh(treeGeo, new THREE.MeshStandardMaterial({ color: 0x1f4a22, roughness: 1, flatShading: true }), TN);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), pos = new THREE.Vector3(); let k = 0;
  for (let tries = 0; tries < 60000 && k < TN; tries++) {
    const x = rnd(-6500, 6500), z = rnd(-6500, 6500), y = rawHeight(x, z);
    if (y < 14 || y > 520 || sn.noise(x / 300 + 50, z / 300) < -0.1) continue;
    const sc = rnd(10, 22); pos.set(x, y - 1, z); s.set(sc * 0.55, sc, sc * 0.55); m.compose(pos, q, s); trees.setMatrixAt(k++, m);
  }
  trees.count = k; trees.frustumCulled = false; scene.add(trees);
}

// clouds
{
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), gr = g.createRadialGradient(64, 64, 4, 64, 64, 62);
  gr.addColorStop(0, 'rgba(255,255,255,.95)'); gr.addColorStop(0.5, 'rgba(255,255,255,.45)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  for (let i = 0; i < 70; i++) {
    const cx = rnd(-7000, 7000), cz = rnd(-7000, 7000), cy = rnd(1500, 2700), n = 4 + (Math.random() * 5 | 0);
    for (let j = 0; j < n; j++) {
      const cm = new THREE.SpriteMaterial({ map: tex, transparent: true, opacity: rnd(0.55, 0.9), depthWrite: false, color: 0xffffff }); cloudMats.push(cm); const sp = new THREE.Sprite(cm);
      const sz = rnd(500, 1200); sp.scale.set(sz, sz * 0.55, 1); sp.position.set(cx + rnd(-700, 700), cy + rnd(-80, 80), cz + rnd(-700, 700)); scene.add(sp);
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

// ───────────────────────── plane model
const TEAM = [0x3f7bd8, 0xd8483f, 0x3fb870, 0xd8b43f, 0xa05bd6, 0xe07d2f, 0x38b8c8, 0xd864a8];
const glowTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 1, 32, 32, 31); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.3, 'rgba(120,190,255,.7)'); gr.addColorStop(1, 'rgba(60,120,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
const fusGeo = (() => {
  const pts = [[0, 9.5], [0.35, 8.6], [0.8, 7], [1.15, 5], [1.35, 2.5], [1.4, 0], [1.3, -3], [1.1, -6], [0.9, -7.6], [0.55, -8], [0, -8]].map(([r, y]) => new THREE.Vector2(r, y));
  return new THREE.LatheGeometry(pts, 20).rotateX(-Math.PI / 2);   // nose at -z
})();
const wingGeo = (() => {
  const s = new THREE.Shape(); [[0, 3.5], [7.8, -3.2], [7.8, -4.6], [0, -5.2], [-7.8, -4.6], [-7.8, -3.2]].forEach(([x, y], i) => i ? s.lineTo(x, y) : s.moveTo(x, y));
  return new THREE.ExtrudeGeometry(s, { depth: 0.3, bevelEnabled: false }).rotateX(-Math.PI / 2);
})();
const finGeo = new THREE.BoxGeometry(0.18, 3.4, 3.2);
const canopyGeo = new THREE.SphereGeometry(1, 16, 10);
function makePlane(color, jetIdx = 0) {
  const g = new THREE.Group();
  if (JETS.length) {
    const J = JETS[jetIdx % JETS.length], m = J.wrap.clone(true);
    const paint = new THREE.Color(0x8d939a).lerp(new THREE.Color(color), 0.12); // navy-grey fighter paint, team tint only slight
    const mat = new THREE.MeshStandardMaterial({ color: paint, metalness: 0.25, roughness: 0.5, flatShading: false });
    m.traverse(o => { if (o.isMesh) { o.material = mat; } });
    g.add(m);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })); glow.position.set(J.twin ? -1.1 : 0, 0, J.tail); glow.scale.set(6, 6, 1); g.add(glow); g.userData.glow = glow;
    if (J.twin) { const g2 = glow.clone(); g2.material = glow.material; g2.position.x = 1.1; g.add(g2); g.userData.glow2 = g2; }
    { const fm = new THREE.MeshBasicMaterial({ color: 0xff9a3c, transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending, depthWrite: false }), fg = new THREE.ConeGeometry(0.55, 1, 10, 1, true).rotateX(-Math.PI / 2).translate(0, 0, 0.5); g.userData.flames = [];   // afterburner cone: apex points back (+z)
      for (const x of (J.twin ? [-1.1, 1.1] : [0])) { const f = new THREE.Mesh(fg, fm); f.position.set(x, 0, J.tail - 0.4); f.scale.set(1, 1, 3); g.add(f); g.userData.flames.push(f); } }
    for (const [sx, c] of [[-1, 0xff2020], [1, 0x20ff50]]) { const l = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: c, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })); l.position.set(sx * J.span / 2, 0.2, J.tail * 0.3); l.scale.set(1.6, 1.6, 1); g.add(l); (g.userData.nav = g.userData.nav || []).push(l); }
    return g;
  }
  const body = new THREE.MeshStandardMaterial({ color, metalness: 0.55, roughness: 0.38 }), dark = new THREE.MeshStandardMaterial({ color: new THREE.Color(color).multiplyScalar(0.45), metalness: 0.5, roughness: 0.5 });
  g.add(new THREE.Mesh(fusGeo, body));
  const w = new THREE.Mesh(wingGeo, dark); w.position.y = -0.2; g.add(w);
  const tail = new THREE.Mesh(wingGeo, dark); tail.scale.set(0.42, 1, 0.42); tail.position.set(0, -0.15, 6.6); g.add(tail);
  for (const sx of [-1, 1]) { const f = new THREE.Mesh(finGeo, body); f.position.set(sx * 1.2, 1.9, 6); f.rotation.z = -sx * 0.22; g.add(f); }
  const cano = new THREE.Mesh(canopyGeo, new THREE.MeshStandardMaterial({ color: 0x0b1a2e, metalness: 0.9, roughness: 0.05 })); cano.scale.set(0.8, 0.7, 2.2); cano.position.set(0, 0.95, -2.4); g.add(cano);
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })); glow.position.set(0, 0, 8.6); glow.scale.set(6, 6, 1); g.add(glow); g.userData.glow = glow;
  return g;
}
// real jet models (CC0, see CREDITS.txt): normalised to ~16 m, nose toward -z; a procedural jet is the fallback
const JETS = [];
const jetsReady = (async () => {
  const L = new GLTFLoader();
  for (const [file, len] of [['jet-phantom.glb', 24], ['jet-mig.glb', 20]]) {
    try {
      const g = await L.loadAsync('models/' + file), root = g.scene;
      const b = new THREE.Box3().setFromObject(root), c = b.getCenter(new THREE.Vector3()), sz = b.getSize(new THREE.Vector3());
      let top = null; root.traverse(o => { if (o.isMesh) { const p = o.geometry.attributes.position, mw = o.matrixWorld; o.updateWorldMatrix(true, false); for (let i = 0; i < p.count; i++) { const v = new THREE.Vector3().fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld); if (!top || v.y > top.y) top = v; } } });
      const wrap = new THREE.Group(); root.position.sub(c); wrap.add(root);
      if (top) wrap.rotation.y = -Math.atan2(top.x - c.x, top.z - c.z);   // the tall tail fin is on the fuselage axis, behind the centre: turn it to +z (nose at -z)
      wrap.updateMatrixWorld(true); const zl = new THREE.Box3().setFromObject(wrap).getSize(new THREE.Vector3()).z;
      wrap.scale.setScalar(len / zl); wrap.updateMatrixWorld(true);
      const bb = new THREE.Box3().setFromObject(wrap); JETS.push({ wrap, tail: bb.max.z + 0.8, span: bb.max.x - bb.min.x, twin: file.includes('phantom'), name: file });
    } catch (e) { console.warn('jet model failed', file, e); }
  }
})();
const nameTags = new Map();

// ───────────────────────── bullets
const BMAX = 400, bullets = [];
const bMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.45, 0.45, 26), new THREE.MeshBasicMaterial({ color: 0xffd36a, fog: false, blending: THREE.AdditiveBlending, transparent: true }), BMAX);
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
};
function say(t, secs = 2.5) { G.msg = t; G.msgT = secs; }
function scoreOf(id) { let s = G.score.get(id); if (!s) { s = { name: '?', kills: 0, deaths: 0 }; G.score.set(id, s); } return s; }

function newPlane(id, name, colorIdx, opts = {}) {
  const p = {
    id, name, color: colorIdx, isBot: !!opts.bot, isRemote: !!opts.remote, skill: opts.skill || 0.7,
    pos: new THREE.Vector3(), q: new THREE.Quaternion(), speed: T.CRUISE, hp: T.HP, boost: 100, alive: false, respawnAt: 0, invuln: 0, fireCd: 0, lastHit: 0,
    inp: { pitch: 0, roll: 0, yaw: 0, fire: false, boost: false, missile: false }, missiles: T.MISSILES, mReload: 0, mCd: 0, mv: null, mvCd: 0, lock: null, lockT: 0, mesh: makePlane(TEAM[colorIdx % TEAM.length], opts.jet ?? (colorIdx + 1) % 2), tgt: { pos: new THREE.Vector3(), q: new THREE.Quaternion() }, tTrail: 0, burst: 0, rest: 0, aiT: 0, steer: { p: 0, r: 0, y: 0 },
  };
  p.mesh.visible = false; scene.add(p.mesh); G.planes.push(p); scoreOf(id).name = name; return p;
}
function removePlane(p) { scene.remove(p.mesh); G.planes.splice(G.planes.indexOf(p), 1); const t = nameTags.get(p.id); if (t) nameTags.delete(p.id); }
function spawn(p, near) {
  const a = Math.random() * Math.PI * 2, r = near ? rnd(1500, 2600) : rnd(1200, 3200);
  const c = near ? near : new THREE.Vector3(); p.pos.set(c.x + Math.cos(a) * r, rnd(750, 1250), c.z + Math.sin(a) * r);
  const to = _v.set(-p.pos.x * 0.3, 0, -p.pos.z * 0.3).sub(new THREE.Vector3(p.pos.x - (near ? near.x : 0), 0, p.pos.z - (near ? near.z : 0)).multiplyScalar(0));
  if (near) to.set(near.x - p.pos.x, 0, near.z - p.pos.z); else to.set(-p.pos.x, 0, -p.pos.z);
  p.q.setFromUnitVectors(FWD, to.normalize()); p.q.premultiply(_q.setFromAxisAngle(AY, rnd(-0.4, 0.4)));
  p.speed = T.CRUISE; p.hp = T.HP; p.boost = 100; p.alive = true; p.invuln = T.INVULN; p.mesh.visible = true; p.inp = { pitch: 0, roll: 0, yaw: 0, fire: false, boost: false, missile: false }; p.missiles = T.MISSILES; p.mReload = 0; p.lock = null; p.lockT = 0; p.mv = null; p.mvCd = 0;
  p.tgt.pos.copy(p.pos); p.tgt.q.copy(p.q); p.mesh.position.copy(p.pos); p.mesh.quaternion.copy(p.q);
}
function kill(p, by, crash) {
  if (!p.alive) return;
  p.alive = false; p.mesh.visible = false; p.hp = 0; p.respawnAt = G.time + (p === G.me ? T.RESPAWN : 4);
  explosion(p.pos, crash ? 1.2 : 1); sndBoom(p === G.me ? 0.6 : clamp(1 - p.pos.distanceTo(G.me ? G.me.pos : p.pos) / 2500, 0.1, 0.6));
  if (p === G.me) { G.shake = 1; G.camDead.copy(p.pos); }
  if (!p.isRemote) {
    scoreOf(p.id).deaths++; if (by != null && by !== p.id) scoreOf(by).kills++;
    if (G.mp && p === G.me) G.mp.send({ t: 'dead', by: by ?? 0 });
    const bn = by != null && by !== p.id ? scoreOf(by).name : null;
    if (p === G.me) say(bn ? `Shot down by ${bn}` : 'You crashed', T.RESPAWN);
    else if (by === (G.me && G.me.id)) say(`Splash one: ${p.name}`, 2);
  }
}

// ───────────────────────── aerobatic manoeuvres (no buttons: a quick double-push of the same direction)
//  roll twice  -> barrel roll (360° snap roll with a sideways dash: dodges bullets)
//  pull twice  -> Immelmann (half loop up, roll upright: reverses direction and gains height)
//  push twice  -> Split-S (roll inverted, half loop down: reverses direction, trades height for speed)
const MOVES = {
  roll: dir => ({ name: 'BARREL ROLL', cd: 1.6, segs: [{ ax: AZ, ang: -dir * Math.PI * 2, dur: 0.75, dash: dir * 70 }] }),
  immelmann: () => ({ name: 'IMMELMANN', cd: 3, bleed: 10, segs: [{ ax: AX, ang: Math.PI, dur: 0.85 }, { ax: AZ, ang: Math.PI, dur: 0.5 }] }),
  splits: () => ({ name: 'SPLIT-S', cd: 3, bleed: 8, segs: [{ ax: AZ, ang: Math.PI, dur: 0.5 }, { ax: AX, ang: Math.PI, dur: 0.85 }] }),
};
function startMove(p, kind, dir) {
  if (p.mv || p.mvCd > 0 || !p.alive) return;
  const m = MOVES[kind](dir); p.mv = { ...m, i: 0, t: 0 }; p.mvCd = m.cd;
  if (p === G.me) say(m.name, 1);
}
function stepMove(p, dt) {   // returns true while a manoeuvre owns the plane's rotation
  const m = p.mv; if (!m) return false;
  const sg = m.segs[m.i], step = Math.min(dt, sg.dur - m.t);
  p.q.multiply(_q2.setFromAxisAngle(sg.ax, sg.ang / sg.dur * step));
  if (sg.dash) { _v3.copy(AX).applyQuaternion(p.q); p.pos.addScaledVector(_v3, sg.dash * step * 0.5); }
  if (m.bleed) p.speed = Math.max(T.MIN_V + 5, p.speed - m.bleed * step);
  m.t += step; if (m.t >= sg.dur - 1e-6) { m.i++; m.t = 0; if (m.i >= m.segs.length) p.mv = null; }
  return true;
}

// ───────────────────────── flight model (same for player and AI)
function stepFlight(p, dt) {
  const i = p.inp, q = p.q;
  const fwd = _v.copy(FWD).applyQuaternion(q), right = _v2.copy(AX).applyQuaternion(q);
  // boost meter
  const wantBoost = i.boost && p.boost > 3;
  p.boost = clamp(p.boost + (wantBoost ? -32 : 11) * dt, 0, 100);
  const target = wantBoost ? T.BOOST : T.CRUISE;
  p.speed += ((target - p.speed) * 0.9 - fwd.y * 55) * dt; p.speed = clamp(p.speed, T.MIN_V, T.MAX_V);
  p.mvCd = Math.max(0, p.mvCd - dt); const busy = stepMove(p, dt);
  const slow = p.speed < 70 ? (p.speed - 50) / 20 : 1;   // controls get mushy near stall
  const k = 1 - 0.3 * clamp((p.speed - T.CRUISE) / 60, 0, 1);   // and a bit heavier at high speed
  const agile = 1 + 0.5 * clamp((110 - p.speed) / 50, 0, 1);   // slower = tighter turns, but pulling hard bleeds speed
  if (!busy) p.speed -= Math.abs(i.pitch) * 14 * dt;
  _q.identity();
  if (busy) { _q.identity(); } else _q.multiply(_q2.setFromAxisAngle(AX, i.pitch * T.PITCH * k * slow * agile * dt));
  if (!busy) { _q.multiply(_q2.setFromAxisAngle(AZ, -i.roll * T.ROLL * k * dt)); _q.multiply(_q2.setFromAxisAngle(AY, i.yaw * T.YAW * dt)); }
  q.multiply(_q);
  // bank-to-turn + gentle auto-level (assist)
  const bank = right.y;   // <0 means right wing down
  if (!busy) q.premultiply(_q2.setFromAxisAngle(AY, bank * T.BANK_TURN * dt * (Math.abs(i.pitch) < 0.2 ? 0.6 : 1)));
  if (!busy && G.assist && Math.abs(i.roll) < 0.05) q.multiply(_q2.setFromAxisAngle(AZ, -bank * 1.1 * dt));
  if (p.speed < 66) q.premultiply(_q2.setFromAxisAngle(_v3.copy(right).setY(0).normalize(), -0.5 * dt));   // stall: nose drops
  q.normalize();
  fwd.copy(FWD).applyQuaternion(q);
  p.pos.addScaledVector(fwd, p.speed * dt);
  // out of the battle area: turn back
  const r = Math.hypot(p.pos.x, p.pos.z);
  if (r > T.BOUND) { const out = clamp((r - T.BOUND) / 800, 0, 1); _v3.set(-p.pos.x, 0, -p.pos.z).normalize(); const yawErr = Math.atan2(fwd.x * _v3.z - fwd.z * _v3.x, fwd.x * _v3.x + fwd.z * _v3.z); q.premultiply(_q2.setFromAxisAngle(AY, -yawErr * 0.9 * out * dt * 3)); }
  if (p.pos.y > 3800) p.pos.y = 3800;
}
function shoot(p, dt) {
  p.fireCd -= dt;
  if (!p.inp.fire || p.fireCd > 0 || !p.alive) return;
  p.fireCd = T.FIRE_CD;
  _v.copy(FWD).applyQuaternion(p.q); const side = (p.shotSide = -(p.shotSide || 1));
  _v2.copy(AX).applyQuaternion(p.q).multiplyScalar(side * 2.2).add(p.pos).addScaledVector(_v, -2);
  const vel = _v3.copy(_v).multiplyScalar(p.speed + T.BULLET);
  addBullet(p.id, _v2.toArray(), vel.toArray());
  if (G.mp && p === G.me) G.mp.send({ t: 'f', p: _v2.toArray().map(r2), d: vel.toArray().map(r2) });
  if (p === G.me || p.pos.distanceToSquared(G.me.pos) < 1.2e6) sndShot();
}
const r2 = v => Math.round(v * 10) / 10;

// ───────────────────────── homing "turbo" missiles
const missiles = [];
const mGeo = (() => { const g = new THREE.CylinderGeometry(0.35, 0.35, 5, 8).rotateX(Math.PI / 2); const n = new THREE.ConeGeometry(0.35, 1.4, 8).rotateX(-Math.PI / 2).translate(0, 0, -3.2); const f = new THREE.BoxGeometry(2.2, 0.08, 0.9).translate(0, 0, 1.8); const f2 = new THREE.BoxGeometry(0.08, 2.2, 0.9).translate(0, 0, 1.8); return [g, n, f, f2]; })();
const mMat = new THREE.MeshStandardMaterial({ color: 0xe8ecf4, metalness: 0.4, roughness: 0.4 }), mNose = new THREE.MeshStandardMaterial({ color: 0xd04030, metalness: 0.3, roughness: 0.5 });
function addMissile(owner, p, dir, speed, tid) {
  const m = { owner, p: new THREE.Vector3(...p), d: new THREE.Vector3(...dir).normalize(), speed, tid, life: T.M_LIFE, age: 0, mesh: new THREE.Group() };
  m.mesh.add(new THREE.Mesh(mGeo[0], mMat), new THREE.Mesh(mGeo[1], mNose), new THREE.Mesh(mGeo[2], mMat), new THREE.Mesh(mGeo[3], mMat));
  const fl = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, color: 0xffaa55 })); fl.position.z = 3.2; fl.scale.set(5, 5, 1); m.mesh.add(fl);
  m.mesh.position.copy(m.p); scene.add(m.mesh); if (missiles.length > 24) removeMissile(missiles[0]); missiles.push(m); return m;
}
function removeMissile(m) { scene.remove(m.mesh); const i = missiles.indexOf(m); if (i >= 0) missiles.splice(i, 1); }
function fireMissile(p) {
  if (p.missiles <= 0 || p.mCd > 0 || !p.alive) return;
  p.missiles--; p.mCd = 0.6; const tid = p.lock && p.lock.alive && p.lockT >= T.LOCK_TIME ? p.lock.id : -1;
  _v.copy(FWD).applyQuaternion(p.q); _v2.copy(AY).applyQuaternion(p.q).multiplyScalar(-2).addScaledVector(_v, 3).add(p.pos);
  addMissile(p.id, _v2.toArray(), _v.toArray(), p.speed + 60, tid);
  if (G.mp && p === G.me) G.mp.send({ t: 'm', p: _v2.toArray().map(r2), d: _v.toArray().map(r2), v: r2(p.speed + 60), tid });
  blip(500, 0.5, 0.12, 'lp', 0.15);
}
function stepMissiles(dt) {
  for (let i = missiles.length - 1; i >= 0; i--) {
    const m = missiles[i]; m.age += dt; m.life -= dt; let boom = m.life <= 0;
    const tg = m.tid >= 0 ? G.planes.find(p => p.id === m.tid && p.alive) : null;
    if (tg && m.age > 0.35) {   // arm, then steer: turn rate limited, so a hard break can shake it
      _v.copy(tg.pos).sub(m.p).normalize(); const ang = Math.acos(clamp(m.d.dot(_v), -1, 1)), step = Math.min(ang, T.M_TURN * dt);
      if (ang > 1e-4) { _v2.crossVectors(m.d, _v).normalize(); if (_v2.lengthSq() > 0.5) m.d.applyAxisAngle(_v2, step); }
    }
    m.speed = Math.min(T.M_TURBO, m.speed + (m.age > 0.3 ? 260 : 60) * dt);
    m.p.addScaledVector(m.d, m.speed * dt);
    m.mesh.position.copy(m.p); m.mesh.quaternion.setFromUnitVectors(FWD, m.d);
    _v.copy(m.d).multiplyScalar(-m.speed * 0.15);
    smoke.emit(m.p.x, m.p.y, m.p.z, _v.x * 0.2, _v.y * 0.2, _v.z * 0.2, 5, 16, 1.6, 0.92, 0.92, 0.95, 0.5);
    fire.emit(m.p.x - m.d.x * 3, m.p.y - m.d.y * 3, m.p.z - m.d.z * 3, _v.x * 0.3, _v.y * 0.3, _v.z * 0.3, 7, -5, 0.25, 1, 0.65, 0.25, 0.9);
    if (m.p.y < heightAt(m.p.x, m.p.z) + 2) boom = true;
    if (!boom) for (const p of G.planes) { if (!p.alive || p.id === m.owner || p.invuln > 0 && !p.isRemote) continue; if (m.p.distanceToSquared(p.pos) < 22 * 22) { boom = true; break; } }
    if (boom) {
      explosion(m.p, 0.6); const near = G.me ? m.p.distanceTo(G.me.pos) : 1e9; sndBoom(clamp(1 - near / 2500, 0.05, 0.5));
      for (const p of G.planes) {
        if (!p.alive || p.id === m.owner || p.isRemote || p.invuln > 0) continue;   // damage is decided by the victim's own client
        const d = p.pos.distanceTo(m.p); if (d > T.M_RADIUS) continue;
        p.hp -= T.M_DMG * (1 - d / (T.M_RADIUS * 1.4)); p.lastHit = m.owner;
        if (p === G.me) { G.hitFlash = 0.4; G.shake = 1; } if (p.hp <= 0) kill(p, m.owner, false);
      }
      if (G.me && m.owner === G.me.id) G.hitMark = 0.2;
      removeMissile(m);
    }
  }
}
function updateLock(p, dt) {   // best enemy inside the cone in front of the nose; lock builds up while it stays there
  let best = null, bs = 0; _v.copy(FWD).applyQuaternion(p.q);
  for (const o of G.planes) {
    if (o === p || !o.alive) continue; _v2.copy(o.pos).sub(p.pos); const d = _v2.length(); if (d > T.LOCK_RANGE || d < 80) continue;
    const c = _v2.divideScalar(d).dot(_v); if (c > T.LOCK_COS && c > bs) { bs = c; best = o; }
  }
  if (best && best === p.lock) p.lockT += dt; else { p.lock = best; p.lockT = 0; }
  p.mReload += dt; if (p.missiles < T.MISSILES && p.mReload >= T.M_RELOAD) { p.missiles++; p.mReload = 0; }
  p.mCd -= dt;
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
  if (p.aiT <= 0) {   // retarget a few times a second
    p.aiT = rnd(0.6, 1.4); let best = null, bd = 1e12;
    for (const o of G.planes) { if (o === p || !o.alive || o.isRemote && false) continue; let d = o.pos.distanceToSquared(p.pos); if (o === G.me) d *= 0.45; if (d < bd) { bd = d; best = o; } }
    p.target = best;
  }
  for (const m of missiles) if (m.tid === p.id && !p.mv && p.mvCd <= 0 && m.p.distanceToSquared(p.pos) < 650 * 650 && Math.random() < 0.5 * sk) { startMove(p, 'roll', Math.random() < 0.5 ? 1 : -1); break; }
  const tg = p.target && p.target.alive ? p.target : null;
  // ground avoidance first
  const fwd = _v.copy(FWD).applyQuaternion(p.q), ahead = 2.4 * p.speed;
  const gy = Math.max(heightAt(p.pos.x + fwd.x * ahead, p.pos.z + fwd.z * ahead), heightAt(p.pos.x, p.pos.z), heightAt(p.pos.x + fwd.x * ahead * 0.5, p.pos.z + fwd.z * ahead * 0.5));
  const bank = _v2.copy(AX).applyQuaternion(p.q).y;
  if (p.pos.y + fwd.y * ahead < gy + 170 || p.pos.y < gy + 150) { i.pitch = 1; i.roll = clamp(-bank * 3, -1, 1); i.yaw = 0; i.fire = false; i.boost = false; return; }
  if (!tg) { i.pitch = 0; i.roll = clamp(-bank * 2, -1, 1); i.fire = false; return; }
  leadPoint(p.pos, p.speed, tg, _aim);
  _iq.copy(p.q).invert(); const d = _v3.copy(_aim).sub(p.pos); const dist = d.length(); d.divideScalar(dist).applyQuaternion(_iq);   // aim dir in plane space
  const behind = d.z > 0, ang = Math.acos(clamp(-d.z, -1, 1));
  let pitch = clamp(d.y * 4, -1, 1), roll = clamp(d.x * 4, -1, 1), yaw = clamp(-d.x * 1.2, -1, 1);
  if (behind) { pitch = 1; roll = d.x >= 0 ? 1 : -1; }
  else if (ang > 0.5) { pitch = clamp(pitch + 0.6 * Math.sign(d.y || 1), -1, 1); }
  const resp = 0.5 + 0.5 * sk; i.pitch = pitch * resp; i.roll = roll * resp; i.yaw = yaw * resp * 0.5;
  i.boost = dist > 900 && p.boost > 40 || (behind && dist < 500 && p.boost > 30);
  i.missile = !behind && dist > 500 && dist < 2200 && ang < 0.3 && p.lock === tg && p.lockT > T.LOCK_TIME + 0.3 && p.missiles > 0 && p.mCd <= 0 && Math.random() < 0.02 * sk;
  // fire in short bursts when lined up
  p.rest -= dt;
  const cone = (0.045 + 0.03 * (1 - sk)) * (1 + 300 / Math.max(dist, 150));
  if (p.burst > 0) { p.burst -= dt; i.fire = ang < cone * 2.2 && dist < 750; if (p.burst <= 0) p.rest = rnd(0.5, 1.6) / sk; }
  else { i.fire = false; if (!behind && ang < cone && dist < 700 && p.rest <= 0) p.burst = rnd(0.5, 1.1); }
}

// ───────────────────────── input
const keys = new Set(); let mouseFire = false;
addEventListener('keydown', e => { if (e.target.tagName === 'INPUT') return; keys.add(e.code); if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault(); if (e.code === 'KeyI') { G.invert = !G.invert; say(G.invert ? 'Pitch: inverted (flight stick)' : 'Pitch: normal', 1.5); } if (e.code === 'KeyF' && !e.repeat && G.me) G.me.inp.missile = true; if (e.code === 'KeyM') { A.muted = !A.muted; if (A.g) A.g.gain.value = A.muted ? 0 : 0.7; } if (e.code === 'KeyL') { G.assist = !G.assist; say(G.assist ? 'Auto-level ON' : 'Auto-level OFF', 1.5); } if (e.code === 'Escape' && G.mode === 'play') toMenu(); });
addEventListener('keyup', e => keys.delete(e.code));
addEventListener('blur', () => { keys.clear(); mouseFire = false; });
canvas.addEventListener('mousedown', e => { audioInit(); if (e.button === 2) { if (G.me) G.me.inp.missile = true; } else mouseFire = true; }); canvas.addEventListener('contextmenu', e => e.preventDefault()); addEventListener('mouseup', () => { mouseFire = false; });
const touch = { x: 0, y: 0, fire: false, boost: false, missile: false };
if (TOUCH) {
  $('touch').style.display = 'block';
  const st = $('stick'), kn = $('knob'); let sid = null;
  const move = e => { const r = st.getBoundingClientRect(), dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2), m = Math.min(1, Math.hypot(dx, dy) / (r.width / 2)), a = Math.atan2(dy, dx); touch.x = Math.cos(a) * m; touch.y = Math.sin(a) * m; kn.style.transform = `translate(${touch.x * 45}px,${touch.y * 45}px)`; };
  st.addEventListener('pointerdown', e => { sid = e.pointerId; st.setPointerCapture(sid); move(e); audioInit(); });
  st.addEventListener('pointermove', e => { if (e.pointerId === sid) move(e); });
  const end = e => { if (e.pointerId === sid) { sid = null; touch.x = touch.y = 0; kn.style.transform = ''; } };
  st.addEventListener('pointerup', end); st.addEventListener('pointercancel', end);
  for (const [id, k] of [['tfire', 'fire'], ['tboost', 'boost'], ['tmiss', 'missile']]) { const b = $(id); b.addEventListener('pointerdown', e => { touch[k] = true; b.setPointerCapture(e.pointerId); audioInit(); }); const up = () => { touch[k] = false; }; b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); }
}
const push = { roll: { dir: 0, t: -9 }, pitch: { dir: 0, t: -9 } }, held = { roll: 0, pitch: 0 };
function detectPush(me, axis, v, now) {   // an axis going from ~0 to a firm push twice within 0.3 s, same direction
  const d = v > 0.7 ? 1 : v < -0.7 ? -1 : 0, prev = held[axis]; held[axis] = d || (Math.abs(v) < 0.3 ? 0 : prev);
  if (d && d !== prev) { const ps = push[axis]; if (ps.dir === d && now - ps.t < 0.3) { ps.t = -9; return d; } ps.dir = d; ps.t = now; }
  return 0;
}
function readPad() {
  const gp = (navigator.getGamepads && [...navigator.getGamepads()].find(g => g && g.connected)); if (!gp) return null;
  const dz = v => Math.abs(v) < 0.12 ? 0 : v, b = i => !!(gp.buttons[i] && gp.buttons[i].pressed);
  return { roll: dz(gp.axes[0] || 0), pitch: -dz(gp.axes[1] || 0), yaw: dz(gp.axes[2] || 0), fire: b(7) || b(5), boost: b(6) || b(0), missile: b(2) || b(1) };
}
let padMissile = false;
function readInput(p) {
  const k = c => keys.has(c) ? 1 : 0;
  let pitch = (k('KeyW') || k('ArrowUp')) - (k('KeyS') || k('ArrowDown')), roll = (k('KeyD') || k('ArrowRight')) - (k('KeyA') || k('ArrowLeft')), yaw = k('KeyQ') - k('KeyE');
  if (touch.x || touch.y) { pitch = -touch.y; roll = touch.x; }
  const pad = readPad(); let padFire = false, padBoost = false;
  if (pad) { if (pad.roll) roll = pad.roll; if (pad.pitch) pitch = pad.pitch; if (pad.yaw) yaw = pad.yaw; padFire = pad.fire; padBoost = pad.boost; if (pad.missile && !padMissile) p.inp.missile = true; padMissile = pad.missile; }
  if (G.invert) pitch = -pitch;
  { const now = G.time, dr = detectPush(p, 'roll', roll, now), dp = detectPush(p, 'pitch', pitch, now); if (dr) startMove(p, 'roll', dr); else if (dp > 0) startMove(p, 'immelmann'); else if (dp < 0) startMove(p, 'splits'); }
  p.inp.pitch = clamp(pitch, -1, 1); p.inp.roll = clamp(roll, -1, 1); p.inp.yaw = yaw;
  p.inp.fire = !!(k('Space') || mouseFire || touch.fire || padFire); if (touch.missile) { p.inp.missile = true; touch.missile = false; } p.inp.boost = !!(k('ShiftLeft') || k('ShiftRight') || touch.boost || padBoost);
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
function clearPlanes() { for (const p of [...G.planes]) removePlane(p); G.me = null; bullets.length = 0; for (const m of [...missiles]) removeMissile(m); G.score.clear(); }
function startGame(kind, o = {}) {
  clearPlanes(); G.mp = null;
  const name = ($('name').value || 'Pilot').slice(0, 14); localStorage.setItem('df-name', name);
  if (kind === 'online') { G.mp = o.mp; G.me = newPlane(o.mp.id, name, o.mp.id); for (const pl of o.players) addRemote(pl.id, pl.name); }
  else {
    G.me = newPlane(0, name, 0); const n = clamp(+$('nbots').value || 3, 1, 7); G.skill = +$('skill').value;
    for (let k = 0; k < n; k++) { const b = newPlane(G.nextBot++, ['Viper', 'Falcon', 'Maverick', 'Ghost', 'Raptor', 'Nomad', 'Havoc'][k], k + 1, { bot: true, skill: G.skill * rnd(0.85, 1.1) }); }
  }
  applySky(G.mp ? ($('sky').value === 'random' ? 'day' : $('sky').value) : $('sky').value); spawn(G.me); for (const p of G.planes) if (p.isBot) spawn(p, G.me.pos);
  G.mode = 'play'; $('menu').style.display = 'none'; $('hud').style.display = 'block'; $('back').hidden = false; audioInit();
  say(kind === 'online' ? `Room ${G.mp.code} — share this code or the link` : (TOUCH ? 'Stick: steer · FIRE shoots · BOOST' : 'W/S pitch · A/D roll · Space fire · Shift boost'), 6);
  if (kind === 'online') history.replaceState(null, '', '?room=' + G.mp.code);
}
function toMenu() { if (G.mp) { const m = G.mp; G.mp = null; try { m.ws.close(); } catch { /* */ } } clearPlanes(); G.mode = 'menu'; $('menu').style.display = 'flex'; $('hud').style.display = 'none'; $('back').hidden = true; history.replaceState(null, '', location.pathname); }
$('bPractice').onclick = () => jetsReady.then(() => startGame('practice'));
$('bCreate').onclick = () => { const c = Array.from({ length: 4 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ'[Math.random() * 24 | 0]).join(''); G.mp = null; connect(c); };
$('bJoin').onclick = () => { const c = $('code').value.trim().toUpperCase(); if (/^[A-Z0-9]{3,12}$/.test(c)) connect(c); else $('err').textContent = 'Enter a room code (3–12 letters/numbers).'; };
$('name').value = localStorage.getItem('df-name') || '';
$('ctl').innerHTML = TOUCH ? 'Drag the stick to steer (up = climb). Flick the stick twice to one side for a barrel roll, twice up/down for a reverse loop. FIRE to shoot, BOOST to speed up. Keep enemies in the red brackets and shoot at the circle — it shows where to aim.'
  : '<b>W/S</b> climb / dive · <b>A/D</b> roll &amp; turn · <b>Q/E</b> yaw · <b>Space</b> or click: fire · <b>Shift</b>: boost · <b>F</b> or right-click: homing missile · <b>I</b> invert pitch · <b>L</b> auto-level · <b>M</b> mute · <b>Esc</b> menu<br>Moves (no buttons): <b>tap ← or → twice</b> = barrel roll dodge · <b>tap ↑ twice</b> = Immelmann (reverse upward) · <b>tap ↓ twice</b> = Split-S (reverse downward). Gamepad works too. Shoot at the circle on an enemy — it shows where to aim.';
{ const b = $('back'); b.href = location.hostname.endsWith('github.io') ? '../' : 'https://depth-arcade.temp66081.workers.dev/'; b.textContent = '← Depth Arcade'; b.className = ''; const q = new URLSearchParams(location.search).get('room'); if (q && /^[A-Za-z0-9]{3,12}$/.test(q)) { $('code').value = q.toUpperCase(); } }
document.querySelectorAll('#back').forEach(b => b.style.display = 'block');

// ───────────────────────── update
function update(dt) {
  G.time += dt;
  if (G.mode !== 'play') return;
  const me = G.me;
  for (const p of G.planes) {
    if (p.isRemote) {
      if (p.alive) { _v.copy(FWD).applyQuaternion(p.q); p.pos.addScaledVector(_v, p.speed * dt); const a = 1 - Math.exp(-9 * dt); p.pos.lerp(p.tgt.pos, a); p.q.slerp(p.tgt.q, a); }
      continue;
    }
    if (!p.alive) { if (G.time >= p.respawnAt) { if (p === me) { spawn(p); if (G.mp) G.mp.send({ t: 'spawn' }); say('Go!', 1); } else spawn(p, me.pos); } continue; }
    p.invuln = Math.max(0, p.invuln - dt);
    if (p === me) readInput(p); else aiThink(p, dt);
    stepFlight(p, dt); shoot(p, dt); updateLock(p, dt); if (p.inp.missile) { fireMissile(p); if (p === me) p.inp.missile = false; }
    const gy = heightAt(p.pos.x, p.pos.z);
    if (p.pos.y < gy + 3) { kill(p, null, true); }
    // smoke trail: thin contrail always, black smoke when damaged
    p.tTrail -= dt;
    if (p.tTrail <= 0) { p.tTrail = 0.035; _v.copy(AZ).applyQuaternion(p.q).multiplyScalar(8).add(p.pos); const dmg = p.hp < 45; smoke.emit(_v.x, _v.y, _v.z, 0, dmg ? 6 : 0, 0, dmg ? 7 : 4, dmg ? 26 : 12, dmg ? 2.2 : 1.5, dmg ? 0.12 : 0.95, dmg ? 0.12 : 0.97, dmg ? 0.12 : 1, dmg ? 0.7 : 0.35); }
  }
  stepMissiles(dt);
  // bullets
  for (let b = bullets.length - 1; b >= 0; b--) {
    const bl = bullets[b]; _v.copy(bl.p); bl.p.addScaledVector(bl.v, dt); bl.life -= dt; let dead = bl.life <= 0;
    if (!dead && bl.p.y < heightAt(bl.p.x, bl.p.z) + 1) { spark(bl.p); dead = true; }
    if (!dead) for (const p of G.planes) {
      if (!p.alive || p.id === bl.owner || p.invuln > 0) continue;
      const mine = bl.owner === me.id;
      if (p.isRemote && !mine) continue;
      // swept sphere test
      _v2.copy(bl.p).sub(_v); const L = _v2.lengthSq(); let t = L > 0 ? clamp(_v3.copy(p.pos).sub(_v).dot(_v2) / L, 0, 1) : 0;
      if (_v3.copy(_v).addScaledVector(_v2, t).distanceToSquared(p.pos) > T.HIT_R * T.HIT_R) continue;
      dead = true; spark(bl.p);
      if (p.isRemote) { G.hitMark = 0.15; sndHit(); }
      else { p.hp -= T.DMG; p.lastHit = bl.owner; if (p === me) { G.hitFlash = 0.25; G.shake = Math.max(G.shake, 0.35); sndHit(); } if (p.hp <= 0) kill(p, bl.owner, false); }
      if (mine && !p.isRemote) { G.hitMark = 0.15; sndHit(); }
      break;
    }
    if (dead) bullets.splice(b, 1);
  }
  // network state
  if (G.mp && me.alive && G.time - G.mp.last > 0.066) { G.mp.last = G.time; G.mp.send({ t: 's', p: me.pos.toArray().map(r2), q: me.q.toArray().map(v => Math.round(v * 1e4) / 1e4), v: r2(me.speed), hp: me.hp }); }
  G.msgT -= dt; G.hitFlash = Math.max(0, G.hitFlash - dt); G.hitMark = Math.max(0, G.hitMark - dt); G.shake = Math.max(0, G.shake - dt * 1.5);
  if (me.alive && Math.hypot(me.pos.x, me.pos.z) > T.BOUND && G.msgT <= 0) say('Return to the battle area!', 1);
}

function updateVisuals(dt) {
  for (const p of G.planes) {
    if (!p.alive) continue;
    p.mesh.position.copy(p.pos); p.mesh.quaternion.copy(p.q);
    const gl = p.mesh.userData.glow; const boosting = p.inp.boost && p.boost > 3; const gs = boosting ? 5 : 1.8 + (p.speed - 55) * 0.008; gl.scale.setScalar(gs); if (p.mesh.userData.glow2) p.mesh.userData.glow2.scale.setScalar(gs); if (p.mesh.userData.flames) for (const f of p.mesh.userData.flames) f.scale.set(0.7 + gs * 0.12, 0.7 + gs * 0.12, 2 + gs * (boosting ? 2.2 : 1.1) * (0.9 + Math.random() * 0.2)); if (p.mesh.userData.nav) for (const n of p.mesh.userData.nav) n.material.opacity = Math.sin(G.time * 6 + p.id) > 0.3 ? 1 : 0.25; gl.material.opacity = p.invuln > 0 && Math.sin(G.time * 30) > 0 ? 0.3 : 1;
    p.mesh.visible = !(p.invuln > 0 && Math.sin(G.time * 24) > 0.4 && p === G.me);
    if (p.isRemote) p.inp.boost = p.speed > 120;
  }
  const me = G.me;
  if (G.mode === 'play' && me) {
    const dead = !me.alive;
    if (!dead) {
      _v.set(0, 5.5, 24).applyQuaternion(camera.quaternion).add(me.pos);   // spring: camera orientation lags the plane's
      camera.position.lerp(_v, 1 - Math.exp(-14 * dt));
      camera.quaternion.slerp(me.q, 1 - Math.exp(-5.5 * dt));
      // keep the plane in view even when the camera lags
      const off = _v2.copy(me.pos).sub(camera.position); if (off.length() > 60) camera.position.copy(me.pos).addScaledVector(off.normalize(), -60);
    } else { _v.copy(G.camDead).add(_v2.set(Math.sin(G.time * 0.5) * 120, 50, Math.cos(G.time * 0.5) * 120)); camera.position.lerp(_v, 1 - Math.exp(-2 * dt)); camera.lookAt(G.camDead); }
    const fovT = 70 + (me.alive ? clamp((me.speed - T.CRUISE) / 60, 0, 1) * 12 : 0); camera.fov += (fovT - camera.fov) * (1 - Math.exp(-4 * dt)); camera.updateProjectionMatrix();
    if (G.shake > 0) camera.position.add(_v.set(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).multiplyScalar(G.shake * 2.5));
    if (A.eng) { A.eng.o.frequency.value = 55 + me.speed * 0.9 + (me.inp.boost ? 25 : 0); A.eng.f.frequency.value = 300 + me.speed * 2; A.eng.gg.gain.value = A.muted ? 0 : 0.045; }
  } else {   // menu: slow orbit
    const a = G.time * 0.05; camera.position.set(Math.cos(a) * 1800, 520 + Math.sin(G.time * 0.1) * 80, Math.sin(a) * 1800); camera.lookAt(Math.cos(a + 0.6) * 900, 120, Math.sin(a + 0.6) * 900);
    if (A.eng) A.eng.gg.gain.value = 0;
  }
  // bullets instanced
  bMesh.count = bullets.length;
  for (let i = 0; i < bullets.length; i++) { const b = bullets[i]; _o.position.copy(b.p); _o.quaternion.setFromUnitVectors(FWD.clone().negate().negate(), _v.copy(b.v).normalize()); _o.updateMatrix(); bMesh.setMatrixAt(i, _o.matrix); }
  bMesh.instanceMatrix.needsUpdate = true;
  const sc = renderer.domElement.height * 0.5 / Math.tan(camera.fov * Math.PI / 360);
  smoke.mat.uniforms.uScale.value = fire.mat.uniforms.uScale.value = sc;
  smoke.update(dt); fire.update(dt);
}

// ───────────────────────── HUD
const hc = $('hc'), hx = hc.getContext('2d');
const proj = (p, out) => { out.copy(p).project(camera); return out; };
const _p = new THREE.Vector3();
function drawHud() {
  const W = hc.width = innerWidth, H = hc.height = innerHeight; hx.clearRect(0, 0, W, H);
  const me = G.me; if (!me) return;
  hx.lineWidth = 2; hx.font = '13px system-ui'; hx.textAlign = 'center';
  if (G.hitFlash > 0) { hx.fillStyle = `rgba(255,40,40,${G.hitFlash * 1.2})`; hx.fillRect(0, 0, W, H); }
  if (me.alive) {
    // gun pipper 500 m ahead
    _v.copy(FWD).applyQuaternion(me.q).multiplyScalar(500).add(me.pos); proj(_v, _p);
    if (_p.z < 1) { const x = (_p.x * 0.5 + 0.5) * W, y = (-_p.y * 0.5 + 0.5) * H; hx.strokeStyle = G.hitMark > 0 ? '#ff4d4d' : '#cfe8ffcc'; hx.beginPath(); hx.arc(x, y, G.hitMark > 0 ? 16 : 11, 0, 7); hx.moveTo(x - 20, y); hx.lineTo(x - 13, y); hx.moveTo(x + 13, y); hx.lineTo(x + 20, y); hx.stroke(); }
  }
  const R = Math.min(W, H) * 0.4;
  let nearest = null, nd = 1e12;
  for (const p of G.planes) {
    if (p === me || !p.alive) continue; const d = p.pos.distanceTo(me.pos); if (d < nd) { nd = d; nearest = p; }
    proj(p.pos, _p); const behind = _p.z > 1, sx = (_p.x * 0.5 + 0.5) * W, sy = (-_p.y * 0.5 + 0.5) * H, on = !behind && sx > 30 && sx < W - 30 && sy > 30 && sy < H - 30;
    hx.strokeStyle = hx.fillStyle = '#ff5a5a';
    if (on) { const s = clamp(2400 / d, 9, 26); hx.strokeRect(sx - s, sy - s, s * 2, s * 2); hx.fillText(`${p.name} ${Math.round(d)}m`, sx, sy - s - 6); }
    else { _v.copy(p.pos).applyMatrix4(camera.matrixWorldInverse); let dx = _v.x, dy = _v.y; if (_v.z > 0) { dx = -dx; dy = -dy; } const a = Math.atan2(dy, dx), ex = W / 2 + Math.cos(a) * R * 1.35, ey = H / 2 - Math.sin(a) * R; hx.save(); hx.translate(clamp(ex, 24, W - 24), clamp(ey, 24, H - 24)); hx.rotate(-a); hx.beginPath(); hx.moveTo(14, 0); hx.lineTo(-8, -9); hx.lineTo(-8, 9); hx.closePath(); hx.fill(); hx.restore(); }
  }
  if (nearest && nd < 1300 && me.alive) {   // lead indicator
    leadPoint(me.pos, me.speed, nearest, _v2); proj(_v2, _p);
    if (_p.z < 1) { const x = (_p.x * 0.5 + 0.5) * W, y = (-_p.y * 0.5 + 0.5) * H; hx.strokeStyle = '#ffe14d'; hx.beginPath(); hx.arc(x, y, 8, 0, 7); hx.stroke(); }
  }
  if (me.alive && me.lock && me.lock.alive) {
    proj(me.lock.pos, _p); if (_p.z < 1) { const x = (_p.x * 0.5 + 0.5) * W, y = (-_p.y * 0.5 + 0.5) * H, ok = me.lockT >= T.LOCK_TIME, s = ok ? 22 : 34 - me.lockT / T.LOCK_TIME * 12;
      hx.strokeStyle = ok ? '#5dff9a' : '#ffe14d'; hx.beginPath(); hx.moveTo(x, y - s); hx.lineTo(x + s, y); hx.lineTo(x, y + s); hx.lineTo(x - s, y); hx.closePath(); hx.stroke(); hx.fillStyle = hx.strokeStyle; hx.fillText(ok ? 'LOCKED — F / right-click' : 'locking…', x, y + s + 16); }
  }
  // incoming missile warning
  for (const m of missiles) if (m.tid === me.id && me.alive) { hx.fillStyle = `rgba(255,60,60,${0.5 + 0.5 * Math.sin(G.time * 18)})`; hx.font = 'bold 22px system-ui'; hx.fillText('⚠ MISSILE INCOMING — break turn!', W / 2, H * 0.3); hx.font = '13px system-ui'; break; }
  // radar (heading up)
  const rr = 62, cx = 78, cy = 140; hx.fillStyle = '#0a1226aa'; hx.strokeStyle = '#6ea8ff66'; hx.beginPath(); hx.arc(cx, cy, rr, 0, 7); hx.fill(); hx.stroke(); hx.beginPath(); hx.arc(cx, cy, rr / 2, 0, 7); hx.stroke();
  _iq.copy(me.q).invert();
  hx.fillStyle = '#9fd0ff'; hx.beginPath(); hx.moveTo(cx, cy - 6); hx.lineTo(cx - 4, cy + 5); hx.lineTo(cx + 4, cy + 5); hx.fill();
  for (const p of G.planes) {
    if (p === me || !p.alive) continue; _v.copy(p.pos).sub(me.pos); const dy = _v.y; _v.y = 0; const fy = _v2.copy(FWD).applyQuaternion(me.q); const ang = Math.atan2(fy.x, -fy.z); const c = Math.cos(ang), s = Math.sin(ang);
    const rx = _v.x * c - _v.z * s, rz = _v.x * s + _v.z * c; let ux = rx / T.RADAR * rr, uy = rz / T.RADAR * rr; const l = Math.hypot(ux, uy); if (l > rr - 3) { ux *= (rr - 3) / l; uy *= (rr - 3) / l; }
    hx.fillStyle = dy > 150 ? '#ff9a9a' : dy < -150 ? '#a02020' : '#ff4d4d'; hx.beginPath(); hx.arc(cx + ux, cy + uy, 3.5, 0, 7); hx.fill();
  }
  // text HUD
  $('stat').innerHTML = `${Math.round(me.speed * 3.6)} km/h &nbsp; ALT ${Math.max(0, Math.round(me.pos.y))} m<br>MISSILES ${'▮'.repeat(me.missiles)}${'▯'.repeat(T.MISSILES - me.missiles)} &nbsp; BOOST <span style="display:inline-block;width:90px;height:7px;background:#1b2745;border-radius:4px;vertical-align:middle"><i style="display:block;height:100%;width:${me.boost}%;background:#ffb84d;border-radius:4px"></i></span>`;
  $('hpbar').firstElementChild.style.width = clamp(me.hp, 0, 100) + '%';
  const rows = [...G.score.entries()].filter(([id]) => G.planes.some(p => p.id === id)).sort((a, b) => b[1].kills - a[1].kills).slice(0, 8);
  $('score').innerHTML = (G.mp ? `Room <b>${G.mp.code}</b><br>` : '') + rows.map(([id, s]) => `<span style="${id === me.id ? 'color:#ffe14d' : ''}">${s.name} ${s.kills}/${s.deaths}</span>`).join('<br>');
  const m = $('msg'); m.style.display = G.msgT > 0 ? 'block' : 'none'; if (G.msgT > 0) m.textContent = G.msg;
}

// ───────────────────────── main loop
function resize() { renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); }
addEventListener('resize', resize); resize();
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now; G.dt = dt;
  update(dt); updateVisuals(dt); renderer.render(scene, camera); if (G.mode === 'play') drawHud();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
if (new URLSearchParams(location.search).get('room')) $('err').textContent = 'Room code filled in — press Join.';
applySky('day');
window.__df = { applySky, addMissile, missiles, G, T, heightAt, startGame, camera, THREE, scene };   // for tests / debugging
