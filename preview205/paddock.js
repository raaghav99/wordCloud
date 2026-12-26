// (205) The start line and the paddock: painted grid boxes, a chequered line, a steel gantry whose lights follow the start, and a pit building with open, lit garages.
// Everything is made from boxes (nothing to download), merged: 7 draw calls in all. Frame of the building: x along the road, z away from the road (the garages open at z = 1.5).
import * as THREE from 'three';
import { NOISE } from './look.js?v=538';

const V = (x, y, z) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0);
const TEAMS = [0xb3221f, 0x1553a0, 0xd98a12, 0x246b2c, 0x5a2a86, 0x0d6f74, 0x2f3a40];
const LAMP_R = 0.3;
const lamps = { mesh: null, glow: null, key: '' };

function merged(list) {   // [w, h, d, x, y, z, colour]
  const P = [], M = [], C = [], c = new THREE.Color();
  for (const [w, h, d, x, y, z, col] of list) { const b = new THREE.BoxGeometry(w, h, d), g = b.toNonIndexed(); g.translate(x, y, z); P.push(...g.attributes.position.array); M.push(...g.attributes.normal.array); c.set(col); for (let i = 0; i < 36; i++) C.push(c.r, c.g, c.b); g.dispose(); b.dispose(); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(M, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); return g;
}
function bar(list, a, b, t, col) { list.push([a, b, t, col]); }   // a steel tube between two points
function tubes(list) {
  const geos = list.map(([a, b, t, col]) => { const d = b.clone().sub(a), g0 = new THREE.BoxGeometry(t, d.length(), t), g = g0.toNonIndexed(); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, d.clone().normalize())); const m = a.clone().add(b).multiplyScalar(0.5); g.translate(m.x, m.y, m.z); g0.dispose(); return [g, col]; });
  const P = [], M = [], C = [], c = new THREE.Color(); for (const [g, col] of geos) { P.push(...g.attributes.position.array); M.push(...g.attributes.normal.array); c.set(col); for (let i = 0; i < 36; i++) C.push(c.r, c.g, c.b); g.dispose(); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(M, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); return g;
}
const canvas = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };

/** Paint on the road: the chequered line at the start and one box per grid place. slots: [{ x, z, h }] (a car stands with its middle there, looking along h) */
export function gridPaint({ group, pts, tans, HALF_W, slots, wet }) {
  const P = [], U = [], K = [], I = [], quad = (o, h, x0, x1, y0, y1, u, k) => {   // x along the heading, y to the left; k: metres for the squares, or -99
    const fx = Math.cos(h), fz = -Math.sin(h), v = P.length / 3; for (const [x, y, a, b] of [[x0, y0, 0, 0], [x1, y0, 0, 1], [x0, y1, 1, 0], [x1, y1, 1, 1]]) { P.push(o.x + fx * x + fz * y, 0.064, o.z + fz * x - fx * y); U.push(u[0] + (u[1] - u[0]) * a, b); K.push(k ? x : -99, k ? y : 0); } I.push(v, v + 1, v + 2, v + 2, v + 1, v + 3); };
  const full = [0.02, 0.08], num = n => [n / 10 + 0.004, n / 10 + 0.096];
  quad(pts[0], Math.atan2(-tans[0].z, tans[0].x), -1.2, 1.2, -HALF_W + 0.08, HALF_W - 0.08, full, true);
  slots.forEach((s, k) => { quad(s, s.h, 2.75, 2.93, -1.35, 1.35, full); for (const y of [-1.35, 1.17]) quad(s, s.h, 1.1, 2.75, y, y + 0.18, full); quad(s, s.h, 3.35, 4.75, 0.5, -0.5, num(k + 1)); });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('aK', new THREE.Float32BufferAttribute(K, 2)); g.setIndex(I); g.computeVertexNormals();
  const map = canvas(640, 64, (c, w, h) => { c.clearRect(0, 0, w, h); c.fillStyle = '#fff'; c.fillRect(0, 0, 58, h); c.font = 'bold 60px system-ui,sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; for (let k = 1; k < 10; k++) c.fillText(k, k * 64 + 32, h / 2 + 4); });
  const m = new THREE.MeshStandardMaterial({ map, transparent: true, depthWrite: false, side: THREE.DoubleSide, roughness: wet ? 0.35 : 0.75, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  m.onBeforeCompile = sh => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aK; varying vec2 vK, vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvK = aK; vW = position.xz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vK, vW;\n' + NOISE + `
      float sq(float x) { float w = max(fwidth(x), 0.004), t = abs(fract(x * 0.5) * 2.0 - 1.0) - 0.5; return clamp(t / w, -0.5, 0.5) * 2.0 * (1.0 - smoothstep(0.6, 1.2, w)); }   // +1 / -1, grey when it is too small to see`)
      .replace('#include <map_fragment>', `#include <map_fragment>
      { float a = rn(vW * 1.3) * 0.5 + rn(vW * 5.0) * 0.3 + mix(rn(vW * 23.0), 0.5, smoothstep(0.02, 0.06, fwidth(vW.x) + fwidth(vW.y))) * 0.2; vec3 c = vec3(0.74, 0.73, 0.70);
        if (vK.x > -50.0) { float q = 0.5 + 0.5 * sq(vK.x / 0.6) * sq(vK.y / 0.6 + 0.5); c = mix(vec3(0.020), c, q); }   // squares of 60 cm
        diffuseColor.rgb = c * (0.80 + 0.3 * a)${wet ? ' * 0.65' : ''}; diffuseColor.a *= 0.94 * (1.0 - 0.75 * smoothstep(0.60, 0.80, a)); }   // worn through to the asphalt in places`); };
  m.customProgramCacheKey = () => 'gridpaint' + (wet ? 'W' : ''); const mesh = new THREE.Mesh(g, m); mesh.name = 'gridpaint'; mesh.receiveShadow = true; mesh.renderOrder = 1; group.add(mesh);
}

/** The gantry over the start line: two lattice legs outside the kerbs, a lattice beam, a sign on both sides and five double lamps facing the grid */
export function gantry({ group, pts, tans, BARRIER, night, mobile }) {
  const g = new THREE.Group(), half = BARRIER - 1, S = [], steel = 0x8b939c, W = 0.55, lo = 7.3, hi = 9.1;
  for (const s of [-1, 1]) { const c = s * half; for (const x of [-W, W]) for (const z of [-0.4, 0.4]) bar(S, V(x, 0, c + z), V(x, hi, c + z), 0.13, steel);
    for (let k = 0; k < 7; k++) { const y = k * 1.3, t = k % 2 ? 1 : -1; for (const x of [-W, W]) bar(S, V(x, y, c - 0.4 * t), V(x, y + 1.3, c + 0.4 * t), 0.07, steel); for (const z of [-0.4, 0.4]) bar(S, V(-W * t, y, c + z), V(W * t, y + 1.3, c + z), 0.07, steel); } }
  for (const x of [-W, W]) for (const y of [lo, hi]) bar(S, V(x, y, -half - 0.4), V(x, y, half + 0.4), 0.13, steel);
  const n = 20; for (let k = 0; k < n; k++) { const a = -half + k * 2 * half / n, b = a + 2 * half / n, t = k % 2; for (const x of [-W, W]) bar(S, V(x, t ? lo : hi, a), V(x, t ? hi : lo, b), 0.07, steel); for (const y of [lo, hi]) bar(S, V(t ? -W : W, y, a), V(t ? W : -W, y, b), 0.06, steel); }
  const frame = new THREE.Mesh(tubes(S), new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.55, roughness: 0.45 })); frame.castShadow = !mobile; frame.name = 'gantry'; g.add(frame);
  const feet = new THREE.Mesh(merged([[2, 0.7, 1.7, 0, 0.35, -half, 0xb9bcbd], [2, 0.7, 1.7, 0, 0.35, half, 0xb9bcbd], [0.5, 1.25, 7.4, -W - 0.35, 6.35, 0, 0x14171b]]), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 })); feet.castShadow = !mobile; g.add(feet);
  const tex = canvas(1024, 96, (c, w, h) => { c.fillStyle = '#b71c1c'; c.fillRect(0, 0, w, h); c.fillStyle = '#fff'; c.font = '800 62px system-ui,sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('START  FINISH', w / 2, h / 2 + 4); for (const x0 of [0, w - 144]) for (let y = 0; y < 4; y++) for (let x = 0; x < 6; x++) { c.fillStyle = (x + y) % 2 ? '#fff' : '#111'; c.fillRect(x0 + x * 24, y * 24, 24, 24); } });
  const sign = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: night ? 0.8 : 0.12 });
  for (const s of [-1, 1]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(half * 2 - 6, 1.7), sign); p.position.set(s * (W + 0.1), (lo + hi) / 2, 0); p.rotation.y = s * Math.PI / 2; p.name = 'gantrysign'; g.add(p); }
  const lg = new THREE.CircleGeometry(LAMP_R, 20).rotateY(-Math.PI / 2), im = new THREE.InstancedMesh(lg, new THREE.MeshBasicMaterial({ toneMapped: false, fog: false }), 10), m4 = new THREE.Matrix4(); for (let k = 0; k < 10; k++) im.setMatrixAt(k, m4.makeTranslation(-W - 0.62, k % 2 ? 6.05 : 6.68, (Math.floor(k / 2) - 2) * -1.4));
  im.name = 'startlamps'; g.add(im);
  const soft = canvas(64, 64, (c, w) => { const r = c.createRadialGradient(w / 2, w / 2, 1, w / 2, w / 2, w / 2); r.addColorStop(0, 'rgba(255,255,255,.75)'); r.addColorStop(0.3, 'rgba(255,255,255,.22)'); r.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = r; c.fillRect(0, 0, w, w); });
  const glow = new THREE.InstancedMesh(new THREE.PlaneGeometry(2.4, 2.4).rotateY(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: soft, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, fog: false }), 10); for (let k = 0; k < 10; k++) { im.getMatrixAt(k, m4); m4.elements[12] -= 0.06; glow.setMatrixAt(k, m4); }
  glow.name = 'startglow'; g.add(glow); lamps.mesh = im; lamps.glow = glow; lamps.key = ''; startLamps('off');
  g.position.set(pts[0].x, 0, pts[0].z); g.rotation.y = Math.atan2(-tans[0].z, tans[0].x); group.add(g);
}
const DARK = new THREE.Color(0x1a0505), RED = new THREE.Color(1, 0.05, 0.03), GREEN = new THREE.Color(0.01, 0.9, 0.05), NONE = new THREE.Color(0, 0, 0);
/** key: 'r0' .. 'r5' (that many red pairs), 'green', anything else: off. The same words as the lights on the screen. */
export function startLamps(key) {
  if (key === lamps.key || !lamps.mesh) return; lamps.key = key; const n = key[0] === 'r' ? +key[1] : 0, go = key === 'green';
  for (let k = 0; k < 10; k++) { const on = go || Math.floor(k / 2) < n, c = go ? GREEN : RED; lamps.mesh.setColorAt(k, on ? c : DARK); lamps.glow.setColorAt(k, on ? c : NONE); }
  lamps.mesh.instanceColor.needsUpdate = lamps.glow.instanceColor.needsUpdate = true; lamps.glow.visible = go || n > 0;
}

/** Where no grass grows: the concrete in front of the pit building. Set by pitBuilding, cleared by clearPit. */
let apron = null; export const clearPit = () => { apron = null; };
export function onApron(x, z) { if (!apron) return false; const p = V(x, 0, z).applyMatrix4(apron.inv); return Math.abs(p.x) < apron.L / 2 + 4 && p.z > apron.z0 && p.z < 13; }

/** The pit building: M = its place, L = its length, z0 = where the concrete begins (behind the wall) */
export function pitBuilding({ group, M, L, z0, mobile, night, wet }) {
  const S = [], G = [], lit = [], n = Math.floor(L / 6), w = L / n, wall = 0xc3c6c8, dark = 0x3a4047, top = 7.7; let sd = 77; const r = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
  S.push([L, 4.4, 6, 0, 2.2, 9.5, wall], [L, 0.55, 5.4, 0, 4.12, 3.9, 0xd4d6d8], [L + 1, 0.22, 3.2, 0, 4.5, 2.1, 0xaeb3b7]);   // back rooms, ceiling of the garages, balcony
  for (let k = 0; k <= n; k++) S.push([0.45, 3.9, 5, -L / 2 + k * w + (k === 0 ? 0.22 : k === n ? -0.22 : 0), 1.95, 4, wall]);
  for (let k = 0; k < n; k++) { const x = -L / 2 + (k + 0.5) * w, team = TEAMS[Math.floor(k / 2) % TEAMS.length], iw = w - 0.45;
    S.push([iw, 0.62, 0.16, x, 3.62, 1.5, team]);   // the team's colour over the door
    if (k > n - 4 || r() < 0.16) { for (let q = 0; q < 8; q++) S.push([iw, 0.38, 0.1, x, 0.21 + q * 0.41, 1.72 - (q % 2) * 0.03, q % 2 ? 0x9aa0a6 : 0xa9afb5]); continue; }   // a closed roller door
    lit.push([iw, 3.4, 0.06, x, 1.75, 6.46, 0xb9bdc0], [iw, 0.5, 0.07, x, 2.75, 6.43, team], [iw, 0.05, 4.8, x, 0.05, 4.05, 0x83888c]); for (const y of [2.7, 4.7]) lit.push([iw * 0.7, 0.06, 0.22, x, 3.8, y, 0xffffff]);   // back wall, floor, two strip lights
    if (mobile) continue;
    lit.push([1.5, 0.95, 0.6, x - iw / 2 + 1.0, 0.52, 5.9, team], [1.5, 0.06, 0.64, x - iw / 2 + 1.0, 1.03, 5.9, 0x2a2e33], [1.1, 0.62, 0.05, x - 0.3, 1.95, 6.38, 0x16324a], [1.1, 0.62, 0.05, x + 0.95, 1.95, 6.38, 0x10283c]);   // tool chest, two screens
    for (let q = 0; q < 3; q++) lit.push([0.36, 0.7, 0.7, x + iw / 2 - 0.5 - q * 0.42, 0.42, 5.8, 0x16181a]); if (r() < 0.6) lit.push([0.36, 0.7, 0.7, x + iw / 2 - 0.7, 1.14, 5.8, 0x16181a]);   // tyres
  }
  S.push([L, 0.5, 8.4, 0, 4.65, 7.9, wall], [L, 0.35, 8.6, 0, top - 0.1, 8, wall], [L + 2.4, 0.28, 12.4, 0, top + 0.2, 6.9, 0xe2e5e8], [L + 2.4, 0.5, 0.18, 0, top + 0.12, 0.66, 0xb3221f]);
  G.push([L - 0.3, 2.6, 8, 0, 6.2, 7.9, 0x1d3242]);   // the glass front of the upper floor
  for (let k = 0; k <= n * 2; k++) S.push([0.1, 2.6, 0.12, -L / 2 + k * w / 2, 6.2, 3.86, dark]); S.push([L, 0.1, 0.12, 0, 6.9, 3.86, dark]);
  for (let k = 0; k <= n; k++) { S.push([0.06, 1.05, 0.06, -L / 2 + k * w, 5.1, 0.62, dark]); if (k % 2 === 0) S.push([0.18, top - 4.6, 0.18, -L / 2 + k * w, (top + 4.6) / 2, 0.9, 0xd4d6d8]); } S.push([L, 0.07, 0.07, 0, 5.62, 0.62, dark], [L, 0.04, 0.04, 0, 5.2, 0.62, dark], [L, 0.04, 0.04, 0, 4.9, 0.62, dark]);
  for (let k = 0; k < (mobile ? 3 : 7); k++) S.push([2.2 + r() * 1.6, 1, 1.6, -L / 2 + 6 + r() * (L - 22), top + 0.8, 6 + r() * 4, 0x9ea4a9]);   // air conditioning
  const tx = L / 2 - 6; S.push([7, 16, 7, tx, 8, 9, 0xb7bdc6], [8.4, 0.5, 8.4, tx, 19.2, 9, 0xe6e9ee], [7.8, 0.35, 7.8, tx, 16.1, 9, 0xe6e9ee], [0.14, 5, 0.14, tx + 2, 21.8, 10, dark]); G.push([7.5, 2.9, 7.5, tx, 17.6, 9, 0x1d3242]); for (const a of [-1, 0, 1]) for (const b of [-1, 0, 1]) if (a && b || !a !== !b) S.push([0.16, 2.9, 0.16, tx + a * 3.76, 17.6, 9 + b * 3.76, dark]);   // race control
  const put = (geo, mat, name, cast, isNight) => { if (name === 'pitglass') { mat.onBeforeCompile = sh => {   // panes: by day the sky and the far trees in the glass, at night rooms with and without light
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvP = position;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vP;\n' + NOISE).replace('#include <emissivemap_fragment>', `float room = rh(vec2(floor(vP.x / 3.0), floor(vP.y / 9.0) + 3.0)), up = clamp((vP.y - 4.9) / 2.6, 0.0, 1.0); if (vP.y > 9.0) up = clamp((vP.y - 16.2) / 2.8, 0.0, 1.0);
        totalEmissiveRadiance = ${isNight ? 'mix(vec3(0.012, 0.016, 0.024), vec3(0.62, 0.40, 0.18) * (0.45 + 0.75 * up), step(0.35, room))' : 'mix(vec3(0.020, 0.032, 0.026), vec3(0.17, 0.25, 0.33), smoothstep(0.25, 0.55, up + 0.16 * (rn(vec2(vP.x * 0.7, 1.0)) - 0.5) + 0.10 * room)) * (0.75 + 0.35 * room)'};`); }; mat.customProgramCacheKey = () => 'pitglass' + (isNight ? 'N' : 'D'); } const m = new THREE.Mesh(geo, mat); m.matrixAutoUpdate = false; m.matrix.copy(M); m.name = name; m.castShadow = !!cast && !mobile; m.receiveShadow = !mobile; group.add(m); return m; };
  put(merged(S), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82 }), 'pitbuilding', true);
  put(merged(G), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.12, metalness: 0.35, emissive: 0xffffff }), 'pitglass', false, night);
  put(merged(lit), new THREE.MeshBasicMaterial({ vertexColors: true, color: night ? 0xc9c4b8 : 0xb4b4b0 }), 'garages');
  const pave = new THREE.PlaneGeometry(L + 8, 13 - z0).rotateX(-Math.PI / 2).translate(0, 0.03, (13 + z0) / 2), pm = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: wet ? 0.35 : 0.9, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  pm.onBeforeCompile = sh => { sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvP = position.xz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vP;\n' + NOISE).replace('#include <color_fragment>', `#include <color_fragment>
      { float n = rn(vP * 0.5) * 0.6 + rn(vP * 3.1) * 0.4; vec2 fw = fwidth(vP), j = abs(fract(vP / 6.0 + 0.5) - 0.5) * 6.0; float seam = 1.0 - min(smoothstep(0.03, 0.05 + fw.x, j.x), smoothstep(0.03, 0.05 + fw.y, j.y));
        vec3 c = vec3(0.30, 0.295, 0.28) * (0.72 + 0.5 * n); c *= 1.0 - 0.35 * seam * (1.0 - smoothstep(0.1, 0.5, max(fw.x, fw.y))); c = mix(c, vec3(0.06), 0.55 * smoothstep(0.55, 0.85, rn(vec2(vP.x * 0.12, vP.y * 2.6))) * smoothstep(1.2, -1.0, vP.y));   // tyre marks where the cars come in
        float line = smoothstep(0.09 + fw.y, 0.09, abs(vP.y - 0.4)); c = mix(c, vec3(0.62, 0.50, 0.10), line * 0.85); diffuseColor.rgb = c${wet ? ' * 0.55' : ''}; }`); };
  pm.customProgramCacheKey = () => 'apron' + (wet ? 'W' : ''); put(pave, pm, 'apron');
  apron = { inv: M.clone().invert(), L, z0 };
}
