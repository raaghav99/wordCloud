// (204) Trees made in code: no files to download. Each kind has a near and a far version, in the form world.js uses for its tree models:
// { name, h, w, parts: [{ geo, mat, matrix }], minY, sizeY }. Leaves are small cards with a painted leaf cluster; their normals point
// away from the crown's middle, so the whole crown is lit like one soft, round shape.
import * as THREE from 'three';
import { NOISE } from './look.js?v=523';
let seed = 1; const R = () => (seed = (seed * 16807) % 2147483647) / 2147483647, V = (x, y, z) => new THREE.Vector3(x, y, z);

// a picture with see-through gaps; the hidden pixels get the mean colour, so edges never turn black at a distance
function cutout(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d', { willReadFrequently: true }); draw(x, w, h);
  const d = x.getImageData(0, 0, w, h).data; let r = 0, g = 0, b = 0, n = 0;
  for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 200) { r += d[i]; g += d[i + 1]; b += d[i + 2]; n++; }
  for (let i = 0; i < d.length; i += 4) if (d[i + 3] < 120) { d[i] = r / n; d[i + 1] = g / n; d[i + 2] = b / n; }
  const t = new THREE.DataTexture(new Uint8Array(d.buffer), w, h, THREE.RGBAFormat); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}
const leafTex = (hue, sat, lit) => cutout(128, 128, (x, w) => {
  for (let i = 0; i < 230; i++) {
    const a = R() * 6.283, d = Math.sqrt(R()) * w * 0.43, r = 4 + R() * 5.5, deep = i < 90;
    x.save(); x.translate(w / 2 + Math.cos(a) * d, w / 2 + Math.sin(a) * d * 0.92); x.rotate(R() * 6.283);
    x.fillStyle = `hsl(${hue + (R() - 0.5) * 22},${sat + (R() - 0.5) * 14}%,${(deep ? lit * 0.55 : lit) * (0.75 + R() * 0.55)}%)`; x.beginPath(); x.ellipse(0, 0, r, r * 0.5, 0, 0, 7); x.fill(); x.restore();
  }
});
const firTex = () => cutout(128, 128, (x, w) => {   // one drooping branch: the stem runs from the bottom (v = 0) to the tip
  x.lineCap = 'round'; for (let y = 0; y < 116; y += 2.2) { const len = 56 * Math.pow(1 - y / 124, 0.75) * (0.75 + R() * 0.4);
    for (const s of [-1, 1]) for (let k = 0; k < 2; k++) { x.strokeStyle = `hsl(${112 + R() * 26},${26 + R() * 16}%,${10 + R() * 15 + y * 0.05}%)`; x.lineWidth = 2.6 + R() * 1.6; x.beginPath(); x.moveTo(w / 2, y); x.quadraticCurveTo(w / 2 + s * len * 0.5, y + 3 + R() * 4, w / 2 + s * len, y + 7 + R() * 12); x.stroke(); } }
});
const palmTex = () => cutout(64, 128, (x, w) => {   // a palm leaf: two combs of narrow blades
  x.lineCap = 'round'; for (let y = 3; y < 122; y += 3.1) { const len = 30 * Math.sin(Math.PI * Math.min(1, 0.12 + y / 136)) ** 0.6; for (const s of [-1, 1]) { x.strokeStyle = `hsl(${84 + R() * 22},${36 + R() * 14}%,${21 + R() * 15}%)`; x.lineWidth = 2.5; x.beginPath(); x.moveTo(w / 2, y); x.lineTo(w / 2 + s * len, Math.min(126, y + 9 + R() * 4)); x.stroke(); } }
  x.strokeStyle = '#8d9a4e'; x.lineWidth = 2.6; x.beginPath(); x.moveTo(w / 2, 0); x.lineTo(w / 2, 122); x.stroke();
});
class Mesher {
  p = []; n = []; u = []; c = []; i = [];
  quad(o, ax, ay, nrm, col) {   // o: middle of the lower edge, ax: half width, ay: height
    const b = this.p.length / 3; for (const [s, t] of [[-1, 0], [1, 0], [-1, 1], [1, 1]]) { this.p.push(o.x + ax.x * s + ay.x * t, o.y + ax.y * s + ay.y * t, o.z + ax.z * s + ay.z * t); const m = nrm(t, s); this.n.push(m.x, m.y, m.z); this.u.push((s + 1) / 2, t); const k = col(t); this.c.push(k, k, k); }
    this.i.push(b, b + 1, b + 2, b + 2, b + 1, b + 3);
  }
  tube(pts, rad, sides, rgb) {   // a bent, tapering branch
    const b = this.p.length / 3; pts.forEach((q, j) => { const d = pts[Math.min(j + 1, pts.length - 1)].clone().sub(pts[Math.max(0, j - 1)]).normalize(), e = V(1, 0, 0.3).cross(d).normalize(), f = d.clone().cross(e);
      for (let k = 0; k <= sides; k++) { const a = k / sides * 6.283, m = e.clone().multiplyScalar(Math.cos(a)).addScaledVector(f, Math.sin(a)); this.p.push(q.x + m.x * rad[j], q.y + m.y * rad[j], q.z + m.z * rad[j]); this.n.push(m.x, m.y, m.z); this.u.push(0, 0); const v = 0.8 + 0.4 * R(); this.c.push(rgb[0] * v, rgb[1] * v, rgb[2] * v); } });
    for (let j = 0; j < pts.length - 1; j++) for (let k = 0; k < sides; k++) { const a = b + j * (sides + 1) + k, c = a + sides + 1; this.i.push(a, a + 1, c, c, a + 1, c + 1); }
  }
  geo() { const g = new THREE.BufferGeometry(); for (const [k, a, s] of [['position', this.p, 3], ['normal', this.n, 3], ['uv', this.u, 2], ['color', this.c, 3]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, s)); g.setIndex(this.i); return g; }
}
// a crown: blobs = [x, y, z, radius]; the cards sit on the blobs' surface, darker low down and inside
function crown(M, blobs, cards, size, mid) {
  const tot = blobs.reduce((a, b) => a + b[3] ** 2, 0);
  for (const [bx, by, bz, r] of blobs) for (let k = 0, n = Math.round(cards * r * r / tot); k < n; k++) {
    const y = 1 - 2 * (k + 0.5) / n, a = k * 2.39996 + R() * 0.6, q = Math.sqrt(1 - y * y), dir = V(Math.cos(a) * q, y, Math.sin(a) * q), rr = r * (0.72 + 0.28 * R()), c = V(bx, by, bz).addScaledVector(dir, rr), sz = size * (0.8 + 0.45 * R());
    const face = dir.clone().add(V(R() - 0.5, R() - 0.5, R() - 0.5).multiplyScalar(1.3)).normalize(), ax = V(0, 1, 0).cross(face).normalize(), ay = face.clone().cross(ax).normalize(), t = R() * 6.283, A = ax.clone().multiplyScalar(Math.cos(t)).addScaledVector(ay, Math.sin(t)), B = ay.multiplyScalar(Math.cos(t)).addScaledVector(ax, -Math.sin(t));
    const out = c.clone().sub(mid).normalize(), dark = Math.min(1.12, 0.5 + 0.42 * (c.y - mid.y + r) / (2 * r) + 0.28 * Math.max(0, out.y));
    M.quad(c.clone().addScaledVector(B, -sz / 2), A.multiplyScalar(sz / 2), B.multiplyScalar(sz), () => out.clone().add(V(0, 0.25, 0)).normalize(), () => dark);
  }
}
const bark = () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0, envMapIntensity: 0.4 });
function leafMat(tex) {
  const m = new THREE.MeshStandardMaterial({ map: tex, vertexColors: true, roughness: 0.85, metalness: 0, envMapIntensity: 0.35, side: THREE.DoubleSide, alphaTest: 0.42 });
  m.userData.leaf = true; return m;
}
function broad(sd, far, { H, w, trunk, col, tex, blobs }) {
  seed = sd; const M = new Mesher(), T = new Mesher(), sides = far ? 4 : 7, lean = (R() - 0.5) * 0.06, mid = V(lean, trunk + (1 - trunk) * 0.42, 0), top = V(lean * 1.5, trunk + 0.18, 0.01);
  T.tube([V(0, -0.02, 0), V(0, 0.03, 0), V(lean * 0.6, trunk * 0.6, 0.008), top], [0.040, 0.024, 0.019, 0.011], sides, col);
  const B = blobs.map(([x, y, z, r]) => [x + lean, y, z, r]);
  if (!far) for (const [x, y, z, r] of B) { const s = V(lean * 0.8, trunk * (0.75 + 0.35 * R()), 0.005); T.tube([s, V((s.x + x) / 2, (s.y + y) / 2 - 0.02, (s.z + z) / 2), V(x, y - r * 0.2, z)], [0.013, 0.009, 0.004], 4, col); }
  const k = Math.min(1, blobs[0][3] / 0.2 + 0.35) * (H < 4 ? 2.2 : 1); crown(M, B, far ? 34 : 130, (far ? 0.27 : 0.165) * k, mid);
  return { h: H, w, parts: [{ geo: T.geo(), mat: null }, { geo: M.geo(), mat: tex }] };
}
function fir(sd, far, { H, w, tex }) {
  seed = sd; const M = new Mesher(), T = new Mesher(), tiers = far ? 10 : 19, per = far ? 4 : 6;
  T.tube([V(0, -0.02, 0), V(0, 0.03, 0), V(0, 0.92, 0)], [0.022, 0.016, 0.003], far ? 4 : 6, [0.17, 0.115, 0.075]);
  for (let t = 0; t < tiers; t++) { const f = t / tiers, y = 0.17 + 0.8 * f, len = (0.225 * Math.pow(1 - f, 0.85) + 0.028) * (0.9 + 0.2 * R()), off = R() * 6.283;
    for (let k = 0; k < per; k++) { const a = off + k / per * 6.283 + (R() - 0.5) * 0.3, d = V(Math.cos(a), 0, Math.sin(a)), s = V(-d.z, 0, d.x), tip = d.clone().multiplyScalar(len); tip.y = -len * (0.62 + 0.3 * R()) * (1 - f * 0.35);
      M.quad(V(0, y, 0), s.clone().multiplyScalar(len * (far ? 0.85 : 0.62)), tip, (tt, sx) => d.clone().multiplyScalar(0.75).add(V(0, 0.62, 0)).addScaledVector(s, sx * 0.35).normalize(), tt => (0.42 + 0.62 * tt) * (0.8 + 0.3 * f)); } }
  M.quad(V(0, 0.9, 0), V(0.02, 0, 0), V(0, 0.1, 0), () => V(0, 0.7, 0.7), () => 1);
  return { h: H, w, parts: [{ geo: T.geo(), mat: null }, { geo: M.geo(), mat: tex }] };
}
function palm(sd, far, { H, w, tex }) {
  seed = sd; const M = new Mesher(), T = new Mesher(), lean = 0.1, at = t => V(lean * t * t, t * 0.86, 0.02 * t), n = far ? 8 : 15, top = at(1);
  const ts = far ? [0, 0.5, 1] : [0, 0.04, 0.25, 0.5, 0.75, 1]; T.tube(ts.map(at), ts.map(t => 0.017 + 0.012 * Math.max(0, 1 - t * 9) - 0.004 * t), far ? 4 : 7, [0.34, 0.28, 0.2]);
  for (let k = 0; k < n; k++) { const a = k / n * 6.283 + R() * 0.3, d = V(Math.cos(a), 0, Math.sin(a)), s = V(-d.z, 0, d.x), up = 0.13 - 0.2 * (k % 3) / 2, L = 0.2 + 0.05 * R(), p1 = d.clone().multiplyScalar(L).add(V(0, up * 0.8, 0)), p2 = d.clone().multiplyScalar(L * 0.8).add(V(0, -0.12 - 0.08 * R(), 0));
    const N2 = () => V(d.x * 0.35, 0.85, d.z * 0.35).normalize(), b = M.u.length;   // two pieces: out, then hanging down
    M.quad(top.clone(), s.clone().multiplyScalar(0.058), p1, N2, t => 0.6 + 0.4 * t); M.quad(top.clone().add(p1), s.clone().multiplyScalar(0.058), p2, N2, () => 1);
    for (let q = b; q < b + 8; q += 2) M.u[q + 1] *= 0.5; for (let q = b + 8; q < b + 16; q += 2) M.u[q + 1] = 0.5 + 0.5 * M.u[q + 1]; }
  return { h: H, w, parts: [{ geo: T.geo(), mat: null }, { geo: M.geo(), mat: tex }] };
}
let made = null;
/** All tree models; made once, kept for the whole visit. Far versions are named tl_*, near versions th_*. */
export function makeTrees() {
  if (made) return made;
  seed = 4711; const wood = bark(), oak = leafMat(leafTex(92, 40, 27)), ash = leafMat(leafTex(78, 44, 33)), birch = leafMat(leafTex(70, 46, 37)), needle = leafMat(firTex()), frond = leafMat(palmTex()), cyp = leafMat(leafTex(108, 34, 19)), scrub = leafMat(leafTex(62, 30, 34));
  const kinds = {
    a: far => broad(11, far, { H: 11.5, w: 0.28, trunk: 0.27, col: [0.17, 0.125, 0.085], tex: oak, blobs: [[0, 0.66, 0, 0.25], [0.2, 0.52, 0.06, 0.18], [-0.19, 0.54, -0.07, 0.19], [0.03, 0.5, -0.2, 0.17], [-0.04, 0.54, 0.2, 0.17], [0.04, 0.83, 0.02, 0.15]] }),
    b: far => broad(29, far, { H: 9, w: 0.2, trunk: 0.24, col: [0.2, 0.155, 0.11], tex: ash, blobs: [[0.02, 0.6, 0, 0.27], [0.2, 0.5, 0.1, 0.17], [-0.2, 0.47, 0.02, 0.18], [0, 0.82, 0.02, 0.17], [0.03, 0.48, -0.19, 0.17]] }),
    c: far => broad(43, far, { H: 12.5, w: 0.14, trunk: 0.3, col: [0.52, 0.5, 0.46], tex: birch, blobs: [[0, 0.5, 0, 0.14], [0.05, 0.64, 0.03, 0.15], [-0.04, 0.77, -0.02, 0.12], [0.01, 0.9, 0, 0.085], [-0.09, 0.56, 0.05, 0.1], [0.08, 0.5, -0.08, 0.1]] }),
    d: far => fir(61, far, { H: 15, w: 0.24, tex: needle }), e: far => fir(83, far, { H: 11, w: 0.14, tex: needle }), p: far => palm(97, far, { H: 12, w: 0.5, tex: frond }),
    y: far => broad(7, far, { H: 12, w: 0.2, trunk: 0.1, col: [0.2, 0.15, 0.1], tex: cyp, blobs: [[0, 0.2, 0, 0.085], [0, 0.34, 0, 0.1], [0, 0.49, 0, 0.1], [0, 0.64, 0, 0.085], [0, 0.77, 0, 0.065], [0, 0.89, 0, 0.042]] }),
    s: far => broad(19, far, { H: 2.6, w: 0.2, trunk: 0.1, col: [0.25, 0.19, 0.13], tex: scrub, blobs: [[0, 0.5, 0, 0.42], [0.42, 0.36, 0.1, 0.32], [-0.36, 0.38, -0.2, 0.34], [0.05, 0.36, 0.42, 0.3]] }),
  };
  made = []; for (const [k, f] of Object.entries(kinds)) for (const far of [true, false]) {
    const m = f(far); m.name = (far ? 'tl_' : 'th_') + k; if (!far) m.w = 0; m.minY = 0; m.sizeY = 1; m.made = true;
    for (const p of m.parts) { p.mat ||= wood; p.matrix = new THREE.Matrix4(); } made.push(m);
  }
  return made;
}
/** Soft shadows on the ground for trees that cast no real shadow (built-in graphics, phones): one draw call for the whole forest. list: [x, z, height, turn] */
export function treeShadows(list, sun) {
  const t = cutoutShadow(), g = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), im = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ map: t, transparent: true, opacity: 0.62, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, fog: false }), list.length);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), L = Math.hypot(sun.x, sun.z), long = Math.min(2.6, L / sun.y), ang = Math.atan2(sun.z, -sun.x);   // away from the sun, longer when it is low
  q.setFromAxisAngle(V(0, 1, 0), ang);
  list.forEach(([x, z, h], k) => { const ln = h * (0.62 + long * 0.62), c = h * long * 0.42; m.compose(V(x - sun.x / L * c, -0.02, z - sun.z / L * c), q, V(ln, 1, h * 0.62)); im.setMatrixAt(k, m); });
  im.name = 'treeshadows'; im.frustumCulled = false; im.renderOrder = 1; return im;
}
let shTex = null;
function cutoutShadow() {
  if (shTex) return shTex; seed = 99;
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
  for (let i = 0; i < 240; i++) { const a = R() * 6.283, d = Math.sqrt(R()) * 46, r = 7 + R() * 9, gx = 64 + Math.cos(a) * d, gy = 64 + Math.sin(a) * d, g = x.createRadialGradient(gx, gy, 0, gx, gy, r); g.addColorStop(0, 'rgba(8,14,6,.3)'); g.addColorStop(1, 'rgba(8,14,6,0)'); x.fillStyle = g; x.fillRect(gx - r, gy - r, 2 * r, 2 * r); }
  return shTex = new THREE.CanvasTexture(c);
}

// (205) Computers: the sun's shadow map only covers 70 m around the car, so every tree further away stood on the ground without a shadow. Each tree gets one flat quad that points away
// from the sun, with trunk and crown drawn in the shader (round, fir or palm). Where the real shadow is drawn, this one fades out. One draw call for the whole track.
const SHAPE = {   // crown: radius, middle, half height (all per metre of tree height), kind 0 round, 1 fir, 2 palm
  a: [0.35, 0.64, 0.30, 0], b: [0.33, 0.63, 0.32, 0], c: [0.18, 0.69, 0.29, 0], d: [0.23, 0.17, 0, 1], e: [0.23, 0.17, 0, 1], p: [0.36, 0.84, 0.05, 2], y: [0.1, 0.52, 0.42, 0], s: [0.72, 0.45, 0.42, 0] };
const farU = { uSun: { value: new THREE.Vector4() }, uAt: { value: new THREE.Vector3() }, uR: { value: new THREE.Vector3() }, uU: { value: new THREE.Vector3() }, uFog: { value: new THREE.Vector2() } }; let farMat = null, farQuad = null;
/** list: [x, z, height, turn 0..1, kind letter]; sun: the direction to the sun; at: the point the shadow map follows; soft: rain or night, a soft patch under the crown */
export function farTreeShadows(list, sun, at, soft, dark, fog) {
  const l = Math.hypot(sun.x, sun.z) / sun.y, k = Math.min(4.4, l) / l, d = sun.clone().normalize();
  farU.uSun.value.set(-sun.x / sun.y * k, -sun.z / sun.y * k, soft ? 1 : 0, dark); farU.uAt.value = at; farU.uR.value.set(0, 1, 0).cross(d).normalize(); farU.uU.value.copy(d).cross(farU.uR.value).normalize(); farU.uFog.value.set(fog.near, fog.far);
  farQuad ||= new Float32Array([-1, 0, 0, 1, 0, 0, -1, 0, 1, 1, 0, 1]);
  farMat ||= new THREE.ShaderMaterial({ name: 'treefar', transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, uniforms: farU,
    vertexShader: `attribute vec4 aT; attribute vec4 aC; uniform vec4 uSun; uniform vec3 uAt, uR, uU; uniform vec2 uFog; varying vec2 vP; varying vec4 vC; varying vec3 vI; varying float vA;
      void main() { float l = length(uSun.xy), h = aT.z, r = aC.x * h; vec2 d = l > 0.001 ? uSun.xy / l : vec2(1.0, 0.0), s = vec2(-d.y, d.x); bool soft = uSun.z > 0.5;
        float mid = aC.w == 1.0 ? 0.0 : aC.y * h * l, ext = aC.w == 1.0 ? r : length(vec2(r, aC.z * h * l)), from = soft ? -r * 1.3 : min(-0.4, mid - ext * 1.15), to = soft ? r * 1.3 : aC.w == 1.0 ? max(r, 0.98 * h * l) + 0.5 : mid + ext * 1.15;
        vP = vec2(mix(from, to, position.z), position.x * r * 1.3); vC = vec4(r, mid, ext, aC.w); vI = vec3(h, l, aT.w);
        vec3 w = vec3(aT.x + d.x * vP.x + s.x * vP.y, 0.02, aT.y + d.y * vP.x + s.y * vP.y), q = vec3(aT.x, 0.0, aT.y); vec4 v = viewMatrix * vec4(w, 1.0);
        vec3 o = q - uAt; float box = max(abs(dot(o, uR)), abs(dot(o, uU))), real = (1.0 - smoothstep(60.0, 70.0, box)) * (1.0 - smoothstep(66.0, 76.0, distance(q.xz, cameraPosition.xz)));   // the tree has a real shadow here
        vA = uSun.w * (1.0 - real) * (1.0 - smoothstep(uFog.x, uFog.y, -v.z)); gl_Position = vA < 0.01 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * v; }`,
    fragmentShader: NOISE + `
      uniform vec4 uSun; varying vec2 vP; varying vec4 vC; varying vec3 vI; varying float vA;
      void main() { float a, r = vC.x, h = vI.x, l = vI.y, n = rn(vP * 9.0 / h + vI.z * 40.0) * 0.6 + rn(vP * 22.0 / h + vI.z * 90.0) * 0.4;
        if (uSun.z > 0.5) a = pow(max(0.0, 1.0 - length(vP) / (r * 1.25)), 1.2);
        else { float e, trunk = smoothstep(0.36, 0.1, abs(vP.y)) * step(-0.3, vP.x);
          if (vC.w == 1.0) { float b = 0.15 * h * l, t = clamp((vP.x - b) / (0.83 * h * l), 0.0, 1.0); e = vP.x < b ? length(vec2(vP.x - b * 0.5, vP.y)) / r : min(length(vP - vec2(b, 0.0)) / r, abs(vP.y) / max(0.05, r * (1.0 - t))); trunk *= step(vP.x, b);
            a = smoothstep(1.12, 0.78, e + (n - 0.5) * 0.5) * 0.95; }
          else if (vC.w == 2.0) { vec2 c = (vP - vec2(vC.y, 0.0)) / vec2(vC.z / r, 1.0); float R = length(c), f = abs(sin(atan(c.y, c.x) * 4.5 + vI.z * 6.283)) / 4.5 * R; e = R / r;
            a = max(smoothstep(0.075, 0.03, f / h) * smoothstep(1.05, 0.85, e), smoothstep(0.3, 0.1, e)); trunk *= step(vP.x, vC.y); }
          else { e = length((vP - vec2(vC.y, 0.0)) / vec2(vC.z, r)); a = smoothstep(1.1, 0.8, e + (n - 0.5) * 0.6) * (0.72 + 0.28 * smoothstep(0.3, 0.5, n)); trunk *= step(vP.x, vC.y); }
          a = max(a, trunk); }
        a *= vA; if (a < 0.01) discard; gl_FragColor = vec4(0.0, 0.0, 0.0, a); }` });
  const g = new THREE.InstancedBufferGeometry(), T = new Float32Array(list.length * 4), C = new Float32Array(list.length * 4); list.forEach(([x, z, h, turn, kind], i) => { T.set([x, z, h, turn], i * 4); C.set(SHAPE[kind] || SHAPE.a, i * 4); });
  g.setAttribute('position', new THREE.BufferAttribute(farQuad, 3)); g.setIndex([0, 1, 2, 1, 3, 2]); g.setAttribute('aT', new THREE.InstancedBufferAttribute(T, 4)); g.setAttribute('aC', new THREE.InstancedBufferAttribute(C, 4)); g.instanceCount = list.length;
  const m = new THREE.Mesh(g, farMat); m.name = 'treeshadows'; m.frustumCulled = false; m.renderOrder = 2; return m;
}

// (205) GRASS. Clumps of thin, bent blades in the colour of the lawn under them (the same dry patches as the ground shader in world.js), lit like the lawn. Far blades get a little wider (never thinner
// than the picture can show) and sink into the ground before the distance where world.js stops drawing them. short: meadow; tall: what the mower leaves at the foot of the walls.
export const GRASS_FAR = 85, grassU = { wind: null, dry: { value: 0 }, sand: { value: 0 } };
const blades = {};   // one set per graphics level
export function makeGrass(mobile) {
  const lv = mobile ? 'lo' : 'hi'; if (blades[lv]) return blades[lv];
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.9, side: THREE.DoubleSide }); mat.userData.sway = true;
  mat.onBeforeCompile = sh => { sh.uniforms.uWind = grassU.wind; sh.uniforms.uDry = grassU.dry; sh.uniforms.uSand = grassU.sand;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aW; attribute vec2 aB; uniform float uWind, uDry; varying vec3 vG;\n' + NOISE).replace('#include <begin_vertex>', `
      vec3 root = instanceMatrix[3].xyz, transformed = position; float gd = distance(cameraPosition.xz, root.xz);
      transformed += aW * clamp(gd / 13.0, 1.0, 3.6); transformed.y *= 1.0 - smoothstep(${(GRASS_FAR * 0.62).toFixed(1)}, ${GRASS_FAR.toFixed(1)}, gd);
      { float ph = root.x * 0.35 + root.z * 0.28, gust = 0.5 + 0.5 * sin(uWind * 0.9 - root.x * 0.06 - root.z * 0.045), a = position.y * aB.x * (0.10 + 0.22 * gust); transformed.x += a * sin(uWind * 2.6 + ph + aB.y * 4.0); transformed.z += a * 0.7 * cos(uWind * 2.1 + ph + aB.y * 5.0); }
      { vec2 wp = vec2(root.x + 1500.0, 1500.0 - root.z); float dry = rn(wp * 0.018) * 0.55 + rn(wp * 0.07 + 7.0) * 0.3 + rn(wp * 0.31) * 0.15; vG = vec3(aB.x, aB.y, max(uDry, smoothstep(0.34, 0.68, dry))); }`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uSand; varying vec3 vG;').replace('#include <color_fragment>', `#include <color_fragment>
      { vec3 lawn = mix(vec3(0.078, 0.117, 0.019), vec3(0.157, 0.160, 0.026), vG.z), straw = vec3(0.30, 0.245, 0.105); lawn = mix(lawn, vec3(0.135, 0.125, 0.048), uSand);
        vec3 g = mix(lawn * (0.80 + 0.45 * vG.y), straw, smoothstep(0.90 - 0.45 * vG.z - 0.2 * uSand, 1.0, fract(vG.y * 7.31)) * 0.75);
        diffuseColor.rgb *= g * mix(0.42, 1.38, vG.x); }`).replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);'); };
  mat.customProgramCacheKey = () => 'tree-sway9-blades';
  const clump = (sd, n, rad, lo, hi, lean) => { seed = sd; const P = [], W = [], A = [], Nn = [], I = [];
    for (let k = 0; k < n; k++) { const a = R() * 6.283, d = Math.sqrt(R()) * rad, x = Math.cos(a) * d, z = Math.sin(a) * d, h = lo + (hi - lo) * R() * (1 - 0.45 * d / rad), b = a + (R() - 0.5) * 2.2, l = h * lean * (0.35 + R()), f = R() * 6.283, w = 0.011 + 0.009 * R(), r = R(), v = P.length / 3;
      for (const [t, wd] of [[0, 1], [0.55, 0.85], [1, 0]]) for (const s of wd ? [-1, 1] : [0]) { const bend = t * t * l; P.push(x + Math.cos(b) * bend, h * (t - 0.18 * t * t * lean), z + Math.sin(b) * bend); W.push(Math.cos(f) * w * wd * s, 0, Math.sin(f) * w * wd * s); A.push(t, r); const nx = Math.cos(b) * 0.25, nz = Math.sin(b) * 0.25; Nn.push(nx, 0.94, nz); }
      I.push(v, v + 1, v + 2, v + 2, v + 1, v + 3, v + 2, v + 3, v + 4); }
    const g = new THREE.BufferGeometry(); for (const [k, a, c] of [['position', P, 3], ['normal', Nn, 3], ['aW', W, 3], ['aB', A, 2]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, c)); g.setIndex(I); return g; };
  const model = (name, geo) => ({ name, h: 1, w: 0, minY: 0, sizeY: 1, made: true, parts: [{ geo, mat, matrix: new THREE.Matrix4() }] });
  return blades[lv] = [model('gr_short', clump(51, mobile ? 12 : 24, 0.42, 0.13, 0.34, 0.75)), model('gr_tall', clump(77, mobile ? 14 : 24, 0.32, 0.26, 0.70, 0.5))];
}
