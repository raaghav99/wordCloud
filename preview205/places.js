// (204) What makes each place look like itself: sea, harbour town, yachts, beach, city towers, camp site, Ferris wheel, floodlights.
// All made in code (nothing to download), merged or instanced: a place costs about 5 - 15 draw calls.
import * as THREE from 'three';
import { NOISE } from './look.js?v=500';
const V = (x, y, z) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0);
let spin = [];
export const tickPlaces = dt => { for (const s of spin) s.rotation.z += dt * 0.12; };

const paint = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t; };
// several simple shapes in one mesh: [geometry, colour, x, y, z, rotation y]
function merged(list) {
  const P = [], M = [], C = [], c = new THREE.Color();
  for (const [g0, col, x = 0, y = 0, z = 0, r = 0] of list) { const g = g0.index ? g0.toNonIndexed() : g0; if (r) g.rotateY(r); g.translate(x, y, z); P.push(...g.attributes.position.array); M.push(...g.attributes.normal.array); c.set(col); for (let i = 0; i < g.attributes.position.count; i++) C.push(c.r, c.g, c.b); g.dispose(); g0.dispose(); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(M, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); return g;
}
const B = (w, h, d) => new THREE.BoxGeometry(w, h, d), std = o => new THREE.MeshStandardMaterial({ roughness: 0.8, ...o });
function inst(group, geo, mat, list, name, shadow) {   // list: [x, y, z, turn, sx, sy, sz, colour]
  if (!list.length) return null;
  const im = new THREE.InstancedMesh(geo, mat, list.length), m = new THREE.Matrix4(), q = new THREE.Quaternion(), c = new THREE.Color();
  list.forEach(([x, y, z, r = 0, sx = 1, sy = 1, sz = 1, col], k) => { im.setMatrixAt(k, m.compose(V(x, y, z), q.setFromAxisAngle(UP, r), V(sx, sy, sz))); if (col != null) im.setColorAt(k, c.set(col)); });
  im.name = name; im.castShadow = !!shadow; im.computeBoundingSphere(); group.add(im); return im;
}

/** Is this point in the water (with a margin)? sea: { z, dir } = everything beyond z in direction dir (+1 / -1) */
export const inSea = (sea, x, z, margin = 0) => !!sea && (z - sea.z) * sea.dir > -margin;

function water(group, sea, windU, night) {
  const g = new THREE.PlaneGeometry(3000, 1400).rotateX(-Math.PI / 2); g.translate(0, -0.05, sea.z + sea.dir * 700);
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.16, metalness: 0.0, envMapIntensity: 2.4, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
  m.onBeforeCompile = sh => { sh.uniforms.uWind = windU; sh.uniforms.uShore = { value: new THREE.Vector2(sea.z, sea.dir) };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWp = position;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp; uniform float uWind; uniform vec2 uShore;\n' + NOISE)
      .replace('#include <map_fragment>', `float shore = (vWp.z - uShore.x) * uShore.y + (rn(vWp.xz * 0.03) - 0.5) * 14.0;   // metres from the beach
        if (shore < 0.0) discard;
        vec3 sea = mix(vec3(${night ? '0.01,0.03,0.05' : '0.10,0.46,0.46'}), vec3(${night ? '0.004,0.012,0.025' : '0.012,0.13,0.22'}), smoothstep(0.0, 75.0, shore));
        float swash = shore - 4.0 - 3.0 * sin(uWind * 0.55 + rn(vWp.xz * 0.02) * 6.0), foam = exp(-swash * swash * 0.35) + 0.6 * smoothstep(0.62, 0.8, rn(vec2(vWp.x * 0.09, shore * 0.22 - uWind * 0.35))) * exp(-shore * 0.035);
        diffuseColor.rgb = mix(sea, vec3(0.86, 0.93, 0.95), clamp(foam, 0.0, 0.9));`)
      .replace('#include <normal_fragment_maps>', `{ vec2 w = vWp.xz; float far = 1.0 / (1.0 + length(vViewPosition) * 0.012);
        float a = rn(w * 0.35 + uWind * 0.5) + 0.5 * rn(w * 0.9 - uWind * 0.8), dx = rn((w + vec2(0.7, 0.0)) * 0.35 + uWind * 0.5) + 0.5 * rn((w + vec2(0.7, 0.0)) * 0.9 - uWind * 0.8) - a, dz = rn((w + vec2(0.0, 0.7)) * 0.35 + uWind * 0.5) + 0.5 * rn((w + vec2(0.0, 0.7)) * 0.9 - uWind * 0.8) - a;
        normal = normalize((viewMatrix * vec4(normalize(vec3(-dx * (0.10 + 0.5 * far), 1.0, -dz * (0.10 + 0.5 * far))), 0.0)).xyz); }`); };
  m.customProgramCacheKey = () => 'sea' + (night ? 1 : 0);
  const w = new THREE.Mesh(g, m); w.name = 'sea'; group.add(w);
}

function facade() {   // four floors by four windows, shutters and balconies
  return paint(256, 256, (x, w, h) => { x.fillStyle = '#f4efe6'; x.fillRect(0, 0, w, h);
    for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) { const X = i * 64, Y = j * 64; x.fillStyle = '#d9d2c4'; x.fillRect(X, Y + 60, 64, 4); x.fillStyle = '#e9e2d4'; x.fillRect(X + 17, Y + 9, 30, 43);
      x.fillStyle = '#22303c'; x.fillRect(X + 21, Y + 12, 22, 38); x.fillStyle = 'rgba(170,205,230,.55)'; x.beginPath(); x.moveTo(X + 21, Y + 12); x.lineTo(X + 43, Y + 12); x.lineTo(X + 21, Y + 38); x.fill(); x.fillStyle = '#f4efe6'; x.fillRect(X + 31, Y + 12, 2, 38);
      x.fillStyle = (i + j) % 3 ? '#6f8f86' : '#8b6f5a'; x.fillRect(X + 9, Y + 11, 9, 40); x.fillRect(X + 46, Y + 11, 9, 40); if (j % 2) { x.fillStyle = 'rgba(40,40,44,.85)'; x.fillRect(X + 6, Y + 50, 52, 2); for (let k = 0; k < 13; k++) x.fillRect(X + 7 + k * 4, Y + 40, 1, 11); } }
  });
}
function glass(night) {
  return paint(128, 256, (x, w, h) => { x.fillStyle = night ? '#0b1018' : '#8fa3b3'; x.fillRect(0, 0, w, h); for (let j = 0; j < 16; j++) for (let i = 0; i < 8; i++) { const v = Math.random(); x.fillStyle = night ? (v < 0.4 ? '#ffd890' : '#141c28') : `hsl(208,${18 + v * 16}%,${30 + v * 26}%)`; x.fillRect(i * 16 + 2, j * 16 + 3, 12, 11); } });
}
// houses with real windows whatever their size: the picture repeats per floor
function houses(group, list, tex, name, floor, bay, roofCol, emissive) {
  if (!list.length) return;
  const by = new Map(); for (const h of list) { const k = Math.round(h[5]) + 'x' + Math.round(h[4] / bay); (by.get(k) || by.set(k, []).get(k)).push(h); }
  const mat = std({ map: tex, roughness: 0.75, ...(emissive ? { emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: emissive } : {}) });
  for (const [k, L] of by) { const [fl, by2] = k.split('x').map(Number), g = B(1, 1, 1).translate(0, 0.5, 0), uv = g.attributes.uv, n = g.attributes.normal;
    for (let i = 0; i < uv.count; i++) if (Math.abs(n.getY(i)) > 0.5) uv.setXY(i, 0.01, 0.01); else uv.setXY(i, uv.getX(i) * by2 / 4, uv.getY(i) * fl / 4);
    inst(group, g, mat, L.map(([x, , z, r, w, f, d, c]) => [x, 0, z, r, w, f * floor, d, c]), name); }
  if (roofCol) { const g = new THREE.ConeGeometry(0.76, 1, 4, 1).rotateY(Math.PI / 4).translate(0, 0.5, 0); inst(group, g, std({ color: roofCol, flatShading: true, roughness: 0.9 }), list.map(([x, , z, r, w, f, d]) => [x, f * floor, z, r, w, 3.2, d]), name + '-roofs'); }
}

/** Dress the track. o: { group, th, pts, nors, tans, N, BARRIER, far(x,z,d), keepOut, rnd, mobile, windU } */
export function dressPlace(o) {
  const { group, th, pts, nors, tans, N, BARRIER, far, keepOut, rnd, mobile, windU } = o, sea = th.sea, S = th.scene; spin = [];
  const free = (x, z, r) => far(x, z, BARRIER + 3 + r) && !inSea(sea, x, z, 14 + r) && !keepOut.some(([a, b, c]) => (a - x) ** 2 + (b - z) ** 2 < (c + r) ** 2);
  const rot = i => Math.atan2(-tans[i].z, tans[i].x), pick = a => a[Math.floor(rnd() * a.length)];
  const along = (tries, off0, off1, r, want, f, take = true) => { let c = 0; for (let t = 0; t < tries && c < want; t++) { const i = Math.floor(rnd() * N), s = rnd() < 0.5 ? 1 : -1, d = BARRIER + off0 + r + (off1 - off0) * rnd(), x = pts[i].x + nors[i].x * s * d, z = pts[i].z + nors[i].z * s * d; if (!free(x, z, r)) continue; f(x, z, rot(i), i, s); if (take) keepOut.push([x, z, r]); c++; } return c; };
  if (sea) water(group, sea, windU, th.night);
  // something real to look at from the start: one big thing near the main straight, on the side that is free
  const landmark = (r, off) => { for (let k = 0; k < N / 2; k += 4) for (const s of [1, -1]) { const i = (12 + k) % N, x = pts[i].x + nors[i].x * s * (BARRIER + off + r), z = pts[i].z + nors[i].z * s * (BARRIER + off + r); if (free(x, z, r)) { keepOut.push([x, z, r]); return [x, z, rot(i) + (s > 0 ? 0 : Math.PI)]; } } return null; };

  if (S === 'riviera') {
    const cols = [0xf6d9a8, 0xf2b995, 0xefe3c8, 0xe8a487, 0xf7e7b5, 0xdfc7b0, 0xf3cfc0, 0xffffff], L = [];
    along(2600, 3, 14, 10, mobile ? 60 : 90, (x, z, r) => L.push([x, 0, z, r, 14 + 4 * Math.floor(rnd() * 2), 3 + Math.floor(rnd() * 4), 13, pick(cols)]));
    along(2600, 34, 130, 11, mobile ? 70 : 140, (x, z, r) => L.push([x, 0, z, r, 14 + 4 * Math.floor(rnd() * 3), 5 + Math.floor(rnd() * 6), 15, pick(cols)]));
    houses(group, L, facade(), 'houses', 3.3, 3.6, 0xb5583a);
    const hull = merged([[B(9, 1.5, 2.8), 0xffffff, 0, 0.7, 0], [new THREE.ConeGeometry(1.42, 3.6, 4).rotateZ(-Math.PI / 2).scale(1, 0.53, 1), 0xffffff, 6.2, 0.75, 0], [B(5, 1.1, 2.2), 0xf2f4f6, -0.6, 2, 0], [B(4.4, 0.55, 2.24), 0x16222e, -0.5, 2.05, 0], [B(3, 0.9, 1.9), 0xffffff, -1.4, 3, 0], [B(0.12, 5, 0.12), 0xc9ced4, 0.4, 5, 0], [B(8.9, 0.24, 2.84), 0x1d4e89, 0, 1.2, 0]]);
    const Y = []; for (let k = 0; k < (mobile ? 46 : 80); k++) { const row = Math.floor(k / 16); Y.push([-300 + (k % 16) * 34 + (rnd() - 0.5) * 6, -0.2, sea.z + sea.dir * (26 + row * 42 + rnd() * 8), Math.PI / 2 + (rnd() - 0.5) * 0.25, 1 + rnd() * 0.9, 1 + rnd() * 0.7, 1 + rnd() * 0.6]); }
    inst(group, hull, std({ vertexColors: true, roughness: 0.35 }), Y, 'yachts');
  }
  if (S === 'beach') {
    const um = new THREE.ConeGeometry(1.7, 0.8, 8, 1, true).translate(0, 2.3, 0), pole = new THREE.CylinderGeometry(0.05, 0.05, 2.4, 5).translate(0, 1.2, 0), U = [], T = [], cols = [0xe53935, 0xfdd835, 0x1e88e5, 0xffffff, 0x00acc1, 0xff7043];
    for (let k = 0; k < (mobile ? 150 : 260); k++) { const x = (rnd() - 0.5) * 1300, z = sea.z - sea.dir * (9 + rnd() * 26); if (!far(x, z, BARRIER + 4)) continue; U.push([x, 0, z, rnd() * 6, 1, 1, 1, pick(cols)]); T.push([x + 1.3, 0.12, z + rnd() - 0.5, rnd() * 0.5 + 1.3, 1, 1, 1, pick(cols)]); }
    inst(group, um, std({ side: THREE.DoubleSide }), U, 'umbrellas'); inst(group, pole, std({ color: 0xdddddd }), U.map(u => u.slice(0, 7)), 'poles'); inst(group, B(1.9, 0.08, 0.8), std({}), T, 'towels');
    const L = [], cols2 = [0xffffff, 0xf7ead2, 0xbfe3e0, 0xf9c9b6, 0xcfe0f2]; along(1500, 34, 120, 14, mobile ? 26 : 44, (x, z, r) => L.push([x, 0, z, r, 20 + 4 * Math.floor(rnd() * 3), 6 + Math.floor(rnd() * 9), 15, pick(cols2)])); houses(group, L, facade(), 'hotels', 3.2, 4);
    const lm = landmark(9, 30); if (lm) { const g = merged([[new THREE.CylinderGeometry(2.2, 3.6, 24, 14), 0xffffff, 0, 12, 0], [new THREE.CylinderGeometry(2.75, 3.0, 4.5, 14), 0xd32f2f, 0, 8, 0], [new THREE.CylinderGeometry(2.4, 2.6, 4.2, 14), 0xd32f2f, 0, 17, 0], [new THREE.CylinderGeometry(3.1, 3.1, 0.5, 14), 0x30363d, 0, 24.2, 0], [new THREE.CylinderGeometry(1.6, 1.6, 2.6, 10), 0xfff3c0, 0, 25.6, 0], [new THREE.ConeGeometry(2.2, 2, 10), 0xd32f2f, 0, 27.8, 0]]), m = new THREE.Mesh(g, std({ vertexColors: true, roughness: 0.6 })); m.position.set(lm[0], 0, lm[1]); m.name = 'lighthouse'; group.add(m); }
  }
  if (S === 'sarthe') {
    const lm = landmark(24, 8);
    if (lm) { const g = new THREE.Group(), wheel = new THREE.Group(), parts = [], R = 19, night = 0xf4f6f8;
      for (const z of [-1.3, 1.3]) { parts.push([new THREE.TorusGeometry(R, 0.28, 5, 40), night, 0, 0, z], [new THREE.TorusGeometry(R * 0.5, 0.16, 4, 28), night, 0, 0, z]); for (let k = 0; k < 12; k++) parts.push([B(0.18, R * 2, 0.18).rotateZ(k / 12 * Math.PI), night, 0, 0, z]); }
      const cc = [0xe53935, 0xfdd835, 0x1e88e5, 0x43a047]; for (let k = 0; k < 20; k++) { const a = k / 20 * 6.283; parts.push([new THREE.IcosahedronGeometry(1.35, 0), cc[k % 4], Math.cos(a) * R, Math.sin(a) * R, 0]); }
      const w = new THREE.Mesh(merged(parts), std({ vertexColors: true, roughness: 0.5, emissive: 0x442a12 })); wheel.add(w); wheel.position.y = R + 4; g.add(wheel);
      const leg = []; for (const z of [-2.4, 2.4]) for (const s of [-1, 1]) leg.push([B(0.7, 25, 0.7).rotateZ(s * 0.36), 0xdfe3e8, -s * 4.4, 11.6, z]); leg.push([B(20, 0.8, 9), 0x59616b, 0, 0.4, 0]); g.add(new THREE.Mesh(merged(leg), std({ vertexColors: true })));
      g.position.set(lm[0], 0, lm[1]); g.rotation.y = lm[2]; g.name = 'wheel'; group.add(g); spin.push(wheel); }
    const tent = new THREE.ConeGeometry(2.6, 2.3, 4, 1).rotateY(Math.PI / 4).translate(0, 1.15, 0), T = [], C = [], cols = [0x2f7fd0, 0xe0592a, 0x3c9a58, 0xf0c23a, 0xd8dde2, 0x8b4fb0];
    along(2600, 8, 60, 3, mobile ? 150 : 260, (x, z) => T.push([x, 0, z, rnd() * 6, 0.8 + rnd() * 0.7, 0.9 + rnd() * 0.4, 0.8 + rnd() * 0.5, pick(cols)]));
    along(1600, 8, 60, 4.5, mobile ? 36 : 70, (x, z, r) => C.push([x, 0, z, r + (rnd() - 0.5)])); inst(group, tent, std({ flatShading: true }), T, 'tents');
    inst(group, merged([[B(6.4, 2.3, 2.3), 0xf3f4f5, 0, 1.6, 0], [B(6.42, 0.3, 2.32), 0x2a6db0, 0, 1.15, 0], [B(3.4, 0.6, 2.34), 0x1c2731, -0.5, 1.95, 0], [B(0.8, 0.7, 2.5), 0x222222, 1.9, 0.35, 0], [B(0.8, 0.7, 2.5), 0x222222, -1.9, 0.35, 0]]), std({ vertexColors: true, roughness: 0.5 }), C, 'campers');
  }
  if (S === 'delhi') {
    const L = [], cols = [0xffffff, 0xd8e2ea, 0xe9dcc8]; for (let k = 0; k < (mobile ? 70 : 120); k++) { const a = rnd() * 6.283, d = 640 + rnd() * 330; L.push([Math.cos(a) * d, 0, Math.sin(a) * d * 0.9, rnd() * 3, 24 + 8 * Math.floor(rnd() * 2), 12 + 4 * Math.floor(rnd() * 6), 22, pick(cols)]); }
    houses(group, L, glass(false), 'towers', 3.6, 4);
    const lm = landmark(26, 24);
    if (lm) { const sand = 0xc9764f, white = 0xf3ebdd, arch = 0x4a2a20, p = [[B(44, 1.6, 34), sand, 0, 0.8, 0], [B(26, 11, 22), sand, 0, 7, 0], [B(27.5, 0.9, 23.5), white, 0, 12.8, 0], [new THREE.CylinderGeometry(6.6, 6.9, 3, 20), white, 0, 14.6, 0], [new THREE.SphereGeometry(7.2, 22, 14), white, 0, 19.6, 0], [new THREE.ConeGeometry(0.7, 4.4, 8), 0xd9ab3c, 0, 28.4, 0], [B(6.5, 8, 0.6), arch, 0, 5.6, -11.1], [B(6.5, 8, 0.6), arch, 0, 5.6, 11.1]];   // a red sandstone pavilion with a white dome
      for (const [x, z] of [[-9.5, -7.5], [9.5, -7.5], [-9.5, 7.5], [9.5, 7.5]]) p.push([new THREE.CylinderGeometry(1.9, 1.9, 2.2, 10), sand, x, 14.2, z], [new THREE.SphereGeometry(2.1, 12, 8), white, x, 16, z]);
      for (const [x, z] of [[-20, -15], [20, -15], [-20, 15], [20, 15]]) p.push([new THREE.CylinderGeometry(1.2, 1.7, 22, 10), sand, x, 11, z], [new THREE.CylinderGeometry(1.8, 1.8, 0.6, 10), white, x, 22, z], [new THREE.SphereGeometry(1.5, 12, 8), white, x, 23.6, z]);
      for (const z of [-11.15, 11.15]) for (const x of [-9, 9]) p.push([B(3.4, 5, 0.5), arch, x, 4.2, z]);
      const m = new THREE.Mesh(merged(p), std({ vertexColors: true, roughness: 0.85 })); m.position.set(lm[0], 0, lm[1]); m.rotation.y = lm[2]; m.name = 'pavilion'; group.add(m); }
    const F = [], P = [], tri = [0xff8f1f, 0xffffff, 0x1f8a3b]; for (let i = 0; i < N; i += 14) for (const s of [1, -1]) { const x = pts[i].x + nors[i].x * s * (BARRIER + 2.2), z = pts[i].z + nors[i].z * s * (BARRIER + 2.2); if (keepOut.some(([a, b, c]) => (a - x) ** 2 + (b - z) ** 2 < c * c)) continue; P.push([x, 0, z]); F.push([x, 0, z, rot(i), 1, 1, 1, tri[(i / 14) % 3]]); }
    inst(group, new THREE.CylinderGeometry(0.05, 0.06, 5.4, 5).translate(0, 2.7, 0), std({ color: 0xdedede }), P, 'flagpoles'); inst(group, new THREE.PlaneGeometry(0.95, 3).translate(0.52, 3.8, 0), std({ side: THREE.DoubleSide }), F, 'flags');
  }
  if (S === 'gulf') {
    const P = [], G = []; for (let i = 0; i < N; i += 16) for (const s of [(i / 16) % 2 ? 1 : -1]) { const x = pts[i].x + nors[i].x * s * (BARRIER + 5), z = pts[i].z + nors[i].z * s * (BARRIER + 5); if (!far(x, z, BARRIER + 2)) continue; P.push([x, 0, z, rot(i) + (s > 0 ? 0 : Math.PI)]); G.push(x, 17.4, z); }
    inst(group, merged([[new THREE.CylinderGeometry(0.16, 0.3, 17, 7), 0x8c949c, 0, 8.5, 0], [B(5, 1.6, 0.5).rotateX(0.5), 0x3a4048, 0, 17.3, -0.3]]), std({ vertexColors: true, metalness: 0.4, roughness: 0.5 }), P, 'masts');
    inst(group, B(4.7, 1.3, 0.1).rotateX(0.5).translate(0, 17.2, -0.62), new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false, fog: false }), P, 'lamps');
    const glow = paint(64, 64, (x, w) => { const g = x.createRadialGradient(w / 2, w / 2, 1, w / 2, w / 2, w / 2); g.addColorStop(0, 'rgba(235,244,255,.9)'); g.addColorStop(0.18, 'rgba(205,225,255,.35)'); g.addColorStop(1, 'rgba(190,215,255,0)'); x.fillStyle = g; x.fillRect(0, 0, w, w); });
    const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(G, 3)); const pt = new THREE.Points(lg, new THREE.PointsMaterial({ map: glow, size: 20, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })); pt.name = 'glow'; group.add(pt);
    const L = []; for (let k = 0; k < (mobile ? 50 : 90); k++) { const a = -0.5 + rnd() * 1.5, d = 680 + rnd() * 280; L.push([Math.cos(a) * d, 0, Math.sin(a) * d, rnd() * 3, 24, 8 + 4 * Math.floor(rnd() * 9), 22]); } houses(group, L, glass(true), 'towers', 3.6, 4, 0, 1.1);
    const D = []; for (let k = 0; k < 40; k++) { const a = rnd() * 6.283, d = 700 + rnd() * 300; D.push([Math.cos(a) * d, -6, Math.sin(a) * d, rnd() * 3, 90 + rnd() * 120, 16 + rnd() * 22, 60 + rnd() * 60]); } inst(group, new THREE.SphereGeometry(1, 14, 7), std({ color: 0x6d5138, roughness: 1 }), D, 'dunes');
  }
}
