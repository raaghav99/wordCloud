// (205) RED MESA: a desert of red sandstone made in code. Table mountains and needles all around, a rock arch over the road, saguaro cacti, boulders, telegraph poles.
import * as THREE from 'three';
import { NOISE } from './look.js?v=523';
const V = (x, y, z) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0), TAU = Math.PI * 2;
const wave = (a, s) => 0.5 * Math.sin(a * 3 + s) + 0.3 * Math.sin(a * 7 + s * 2.3) + 0.2 * Math.sin(a * 13 + s * 4.1);

/** sandstone: layers of red, orange and pale rock, dark streaks running down the cliffs, sand on everything that lies flat. All from the place in the world, so no pictures are needed */
function stone(name, smooth = false) {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, flatShading: !smooth });
  m.onBeforeCompile = sh => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRock; varying vec3 vRockN;').replace('#include <begin_vertex>', `#include <begin_vertex>
      vRockN = normal;
      #ifdef USE_INSTANCING
        vRock = (instanceMatrix * vec4(position, 1.0)).xyz;
      #else
        vRock = position;
      #endif`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vRock; varying vec3 vRockN;\n' + NOISE).replace('#include <map_fragment>', `
      { vec3 n = ${smooth ? 'normalize(vRockN)' : 'normalize(cross(dFdx(vRock), dFdy(vRock)))'}; float flatness = smoothstep(0.50, 0.80, abs(n.y)), across = ${smooth ? 'dot(vRock.xz, vec2(0.7, 0.71))' : 'dot(vRock.xz, normalize(vec2(-n.z, n.x) + 1e-4))'};
        float lay = vRock.y * 0.16 + rn(vRock.xz * 0.013) * 1.6, band = rn(vec2(lay, 3.0)), thin = rn(vec2(lay * 5.0, 9.0));
        vec3 rock = mix(vec3(0.46, 0.155, 0.080), vec3(0.72, 0.30, 0.145), smoothstep(0.25, 0.65, band)); rock = mix(rock, vec3(0.84, 0.50, 0.30), smoothstep(0.66, 0.90, band) * 0.8);
        rock *= 0.80 + 0.34 * thin;
        float near = 1.0 - smoothstep(120.0, 520.0, length(vViewPosition)), streak = rn(vec2(across * 0.22, vRock.y * 0.018)) * 0.65 + rn(vec2(across * 0.9, vRock.y * 0.05)) * 0.35;
        rock *= mix(1.0, 0.62 + 0.62 * streak, 0.85 * (1.0 - flatness)); rock *= mix(1.0, 0.82 + 0.36 * rn(vRock.xz * 1.9 + vRock.y * 1.3), near);
        vec3 sand = vec3(0.66, 0.31, 0.165) * (0.82 + 0.32 * rn(vRock.xz * 0.09) + 0.14 * near * rn(vRock.xz * 0.8));
        diffuseColor.rgb = mix(rock, sand, flatness);${smooth ? ' diffuseColor.rgb = mix(vec3(dot(diffuseColor.rgb, vec3(0.333))), diffuseColor.rgb, 0.84) * 0.88;' : ''} }`);
  };
  m.customProgramCacheKey = () => 'sandstone' + smooth; m.name = name; return m;
}
/** one table mountain (or a needle, when it is narrow): a slope of rubble, two cliffs with a ledge between them, a flat top */
function mesa(P, I, x, z, r, h, turn, long, seg, s) {
  const rows = [[1.62, -0.03], [1.36, 0.13], [1.14, 0.30], [1.02, 0.40], [1, 0.42], [0.98, 0.62], [0.91, 0.645], [0.89, 0.93], [0.86, 0.985], [0.80, 1]], base = P.length / 3, c = Math.cos(turn), n = Math.sin(turn);
  rows.forEach(([f, y], k) => { for (let i = 0; i < seg; i++) { const a = i / seg * TAU, cliff = k > 2 ? 1 : 0.35, edge = 1 + 0.13 * wave(a, s) + cliff * 0.07 * Math.abs(Math.sin(a * 9 + s * 3 + 0.5 * Math.sin(a * 4))) + 0.022 * Math.sin(i * 12.9898 + k * 4.1 + s), q = r * f * edge, u = Math.cos(a) * q * long, v = Math.sin(a) * q; P.push(x + u * c - v * n, h * y * (k > 7 ? 1 + 0.025 * wave(a * 2, s + 1) : 1), z + u * n + v * c); } });
  P.push(x, h * 1.01, z); const top = P.length / 3 - 1, R = rows.length;
  for (let k = 0; k < R - 1; k++) for (let i = 0; i < seg; i++) { const a = base + k * seg + i, b = base + k * seg + (i + 1) % seg; I.push(a, a + seg, b, b, a + seg, b + seg); }
  for (let i = 0; i < seg; i++) I.push(base + (R - 1) * seg + i, top, base + (R - 1) * seg + (i + 1) % seg);
}
/** a cactus: ribbed tubes along bent lines, round at the end; the grooves are dark, the ribs catch the light */
function saguaro(arms, ribs) {
  const P = [], C = [], I = [], seg = ribs * 2, tube = (pts, r) => {
    const curve = new THREE.CatmullRomCurve3(pts), K = pts.length > 3 ? 8 : 6, base = P.length / 3;
    for (let k = 0; k <= K; k++) { const t = k / K, p = curve.getPoint(t), d = curve.getTangent(t), side = V(0, 0, 1).cross(d).normalize(), up2 = d.clone().cross(side), w = r * (k === K ? 0.12 : k === K - 1 ? 0.78 : 0.9 + 0.14 * Math.sin(t * 2.6));
      for (let i = 0; i < seg; i++) { const a = i / seg * TAU, q = w * (i % 2 ? 0.80 : 1.06), g = i % 2 ? 0.45 : 1; P.push(p.x + (side.x * Math.cos(a) + up2.x * Math.sin(a)) * q, p.y + (side.y * Math.cos(a) + up2.y * Math.sin(a)) * q, p.z + (side.z * Math.cos(a) + up2.z * Math.sin(a)) * q); C.push(0.25 * g, 0.36 * g, 0.17 * g); } }
    for (let k = 0; k < K; k++) for (let i = 0; i < seg; i++) { const a = base + k * seg + i, b = base + k * seg + (i + 1) % seg; I.push(a, b, a + seg, b, b + seg, a + seg); }
  };
  tube([V(0, -0.2, 0), V(0.03, 3, 0), V(0, 6.6, 0.02)], 0.42);
  for (const [y, a, out, up] of arms) { const c = Math.cos(a), s = Math.sin(a); tube([V(0, y, 0), V(c * out * 0.8, y + 0.05, s * out * 0.8), V(c * out, y + 0.7, s * out), V(c * out * 1.02, y + up, s * out * 1.02)], 0.27); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); g.computeVertexNormals(); return g;
}
const geoOf = (P, I) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); return g; };

export function desert({ group, pts, nors, tans, N, BARRIER, far, keepOut, rnd, mobile, free, along, inst }) {
  const rock = stone('sandstone');
  // --- the arch over the road: on the straightest free piece of the second half of the lap
  { let best = -1, score = 1e9; for (let i = Math.round(N * 0.3); i < N * 0.9; i += 2) { const a = tans[(i + N - 14) % N], b = tans[(i + 14) % N], bend = 1 - (a.x * b.x + a.z * b.z), ok = [1, -1].every(s => free(pts[i].x + nors[i].x * s * 29, pts[i].z + nors[i].z * s * 29, 9)); if (ok && bend < score) { score = bend; best = i; } }
    if (best >= 0) { const g = new THREE.TorusGeometry(29, 7, mobile ? 10 : 20, mobile ? 30 : 72, Math.PI), p = g.attributes.position, n = g.attributes.normal, t = tans[best], o = pts[best], r = nors[best];
      for (let k = 0; k < p.count; k++) { const x = p.getX(k), y = p.getY(k), z = p.getZ(k), foot = Math.max(0, 1 - y / 15), out = Math.sign(x) * Math.max(0, Math.abs(x) - 29) , d = 1.5 * Math.sin(x * 0.31 + z * 0.5) * Math.cos(y * 0.37 + z * 0.3) + 0.8 * Math.sin(x * 0.9 + y * 0.8) + 0.45 * Math.sin(y * 1.7 + Math.sin(x * 0.4)) + 0.3 * Math.sin(x * 1.9 + z * 1.6 + y), X = x + Math.max(0, n.getX(k) * Math.sign(x)) * Math.sign(x) * d + out * foot * 0.9, Y = Math.max(-1.5, y * 0.88 + (y > 3 ? n.getY(k) * d * 0.9 + 1.2 : -1.5)), Z = z * (1.05 + 0.75 * foot) + n.getZ(k) * d; p.setXYZ(k, o.x + r.x * X + t.x * Z, Y, o.z + r.z * X + t.z * Z); }
      g.computeVertexNormals(); const m = new THREE.Mesh(g, stone('archstone', true)); m.name = 'arch'; m.castShadow = m.receiveShadow = true; m.userData.at = best; group.add(m); for (const s of [1, -1]) keepOut.push([o.x + r.x * s * 30, o.z + r.z * s * 30, 13]); } }
  // --- table mountains: a few that stand near the road, a ring around the whole circuit and long plateaus in the haze behind them
  { const P = [], I = [], seg = mobile ? 30 : 64; let s = 1; const put = (x, z, r, h, long, d) => { if (!far(x, z, BARRIER + d + r * 1.95 * long)) return false; if (keepOut.some(([a, b, c]) => (a - x) ** 2 + (b - z) ** 2 < (c + r * 1.9 * long) ** 2)) return false; mesa(P, I, x, z, r, h, rnd() * TAU, long, seg, s++ * 1.7); keepOut.push([x, z, r * 1.9 * long]); return true; };
    let c = 0; for (let t = 0; t < 900 && c < (mobile ? 4 : 8); t++) { const thin = rnd() < 0.45, r = thin ? 7 + rnd() * 6 : 20 + rnd() * 16; if (put((rnd() - 0.5) * 1000, (rnd() - 0.5) * 860, r, thin ? 42 + rnd() * 30 : 38 + rnd() * 26, thin ? 1 : 1 + rnd() * 0.5, 14)) c++; }
    const ring = mobile ? 12 : 22; for (let k = 0; k < ring; k++) for (let t = 0; t < 14; t++) { const a = (k + rnd() * 0.8) / ring * TAU, thin = rnd() < 0.28, r = thin ? 13 + rnd() * 9 : 42 + rnd() * 50, d = 560 + rnd() * 260; if (put(Math.cos(a) * d * 1.08, Math.sin(a) * d, r, thin ? 85 + rnd() * 50 : 70 + rnd() * 65, thin ? 1 : 1 + rnd() * 0.7, 60)) break; }
    for (let k = 0; k < (mobile ? 7 : 12); k++) { const a = (k + rnd() * 0.6) / (mobile ? 7 : 12) * TAU; mesa(P, I, Math.cos(a) * 1130, Math.sin(a) * 1130, 95 + rnd() * 60, 66 + rnd() * 55, a + Math.PI / 2, 1.8 + rnd() * 0.8, seg, s++ * 1.7); }
    const m = new THREE.Mesh(geoOf(P, I), rock); m.name = 'mesas'; m.receiveShadow = false; group.add(m); }
  // --- boulders, single and in heaps, some close to the wall
  { const g = new THREE.IcosahedronGeometry(1, mobile ? 1 : 2), p = g.attributes.position; for (let k = 0; k < p.count; k++) { const x = p.getX(k), y = p.getY(k), z = p.getZ(k), d = 1 + 0.17 * Math.sin(x * 3.1 + 1) * Math.cos(z * 2.7) + 0.12 * Math.sin(y * 4.3 + x * 2.2) - (y > 0.55 ? (y - 0.55) * 0.5 : 0); p.setXYZ(k, x * d, y * d * 0.8, z * d); } g.computeVertexNormals();
    const L = [], heap = (x, z) => { for (let k = 0, n = 1 + Math.floor(rnd() * 4); k < n; k++) { const s = (k ? 0.5 : 1) * (0.9 + rnd() * rnd() * 3.4); L.push([x + (k ? (rnd() - 0.5) * 7 : 0), s * 0.25, z + (k ? (rnd() - 0.5) * 7 : 0), rnd() * TAU, s * (1 + rnd() * 0.5), s, s]); } };
    along(1500, 2, 30, 6, mobile ? 22 : 46, heap, false); along(1500, 30, 170, 6, mobile ? 14 : 40, heap, false); inst(group, g, rock, L, 'boulders', !mobile); }
  // --- cacti
  { const kinds = [[[2.7, 0.3, 1.15, 2.3], [3.4, 3.5, 1.0, 1.7]], [[2.3, 1.2, 1.2, 2.9], [3.1, 4.1, 1.1, 2.1], [3.8, 2.6, 0.9, 1.3]], []], mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }), n = mobile ? 16 : 40;
    kinds.forEach((arms, k) => { const L = [], f = (x, z) => { const s = (arms.length ? 0.85 : 0.5) + rnd() * 0.5, w = s * (0.95 + rnd() * 0.25); L.push([x, 0, z, rnd() * TAU, w, s, w]); }; along(1200, 1.5, 26, 1.6, n * 0.55, f); along(1200, 26, 150, 1.6, n * 0.45, f); inst(group, saguaro(arms, mobile ? 5 : 8), mat, L, 'cacti', true); }); }
  // --- telegraph poles with their wires beside a stretch of the road
  { const T = [], W = []; let last = null; for (let i = Math.round(N * 0.06); i < N * 0.42; i += 9) { const d = BARRIER + 9, x = pts[i].x + nors[i].x * d, z = pts[i].z + nors[i].z * d; if (!free(x, z, 1)) { last = null; continue; } const a = Math.atan2(-tans[i].z, tans[i].x); T.push([x, 0, z, a]); const ends = [-1.3, 0, 1.3].map(e => V(x + nors[i].x * e, 8.35, z + nors[i].z * e));
      if (last) ends.forEach((e, k) => { for (let q = 0; q < 6; q++) for (const w of [q / 6, (q + 1) / 6]) W.push(last[k].x + (e.x - last[k].x) * w, 8.35 - 4 * w * (1 - w) * 1.1, last[k].z + (e.z - last[k].z) * w); }); last = ends; }
    const g = new THREE.CylinderGeometry(0.11, 0.17, 9, 6).translate(0, 4.5, 0), bar = new THREE.BoxGeometry(0.14, 0.16, 3), wood = new THREE.MeshStandardMaterial({ color: 0x5b4030, roughness: 1 }); inst(group, g, wood, T, 'poles', true); inst(group, bar, wood, T.map(([x, , z, a]) => [x, 8.2, z, a]), 'poles', false);
    if (W.length) { const w = new THREE.BufferGeometry(); w.setAttribute('position', new THREE.Float32BufferAttribute(W, 3)); const l = new THREE.LineSegments(w, new THREE.LineBasicMaterial({ color: 0x2a1c16, transparent: true, opacity: 0.7 })); l.name = 'wires'; group.add(l); } }
}
