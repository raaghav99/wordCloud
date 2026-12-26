// (205) RED MESA: a desert of red sandstone made in code. Table mountains and needles all around, a rock arch over the road, saguaro cacti, boulders, telegraph poles.
import * as THREE from 'three';
import { NOISE } from './look.js?v=540';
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

// ---------- what moves in the desert: sand blowing over the road and tumbleweeds. Only to look at: nothing here touches how the car drives
const WIND = V(0.86, 0, 0.51), BOX = 170; let life = null;
export const desertOff = () => { life = null; };
export const desertState = () => life && { weeds: life.weeds.map(w => ({ x: w.x, y: w.y, z: w.z })), bursts: life.bursts, sand: life.sand.visible, shown: life.mesh.visible };
/** for tests: puts a tumbleweed at this place */
export const putWeed = (x, z) => { if (life) Object.assign(life.weeds[0], { x, z, y: 1, vy: 0, v: 0, age: 1, s: 1, dead: false }); };
function weedGeo() {   // a ball of thin, bent twigs
  const P = []; let s = 5; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let k = 0; k < 34; k++) { const a = V(r() - 0.5, r() - 0.5, r() - 0.5).normalize(), b = V(r() - 0.5, r() - 0.5, r() - 0.5).cross(a).normalize(), R = 0.55 + 0.45 * r(), arc = 1.6 + r() * 2.2, n = 7, w = 0.022; let p0 = null, q0 = null;
    for (let i = 0; i <= n; i++) { const t = i / n * arc, d = a.clone().multiplyScalar(Math.cos(t)).addScaledVector(b, Math.sin(t)), c = d.clone().multiplyScalar(R * (0.86 + 0.14 * Math.sin(t * 5 + k))), o = a.clone().cross(b).multiplyScalar(w), p = c.clone().add(o), q = c.clone().sub(o).addScaledVector(d, w); if (p0) P.push(...p0, ...q0, ...p, ...p, ...q0, ...q); p0 = p.toArray(); q0 = q.toArray(); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.computeVertexNormals(); return g;
}
function moving(group, mobile, rain) {
  const n = mobile ? 3 : 5, mesh = new THREE.InstancedMesh(weedGeo(), new THREE.MeshStandardMaterial({ color: 0x8f7450, roughness: 1, side: THREE.DoubleSide }), n); mesh.name = 'weeds'; mesh.castShadow = true; mesh.frustumCulled = false; mesh.visible = !rain; group.add(mesh);
  const m = mobile ? 22 : 64, g = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(34, 4.2, 8, 1).rotateX(-Math.PI / 2), B = new Float32Array(m * 3); for (let k = 0; k < m; k++) B.set([Math.random() * BOX, Math.random() * BOX, Math.random()], k * 3);
  g.index = q.index; g.setAttribute('position', q.attributes.position); g.setAttribute('uv', q.attributes.uv); g.setAttribute('aBase', new THREE.InstancedBufferAttribute(B, 3)); g.instanceCount = m;
  const sand = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uT: { value: 0 }, uC: { value: new THREE.Vector2() }, uW: { value: new THREE.Vector2(WIND.x, WIND.z) } },
    vertexShader: `attribute vec3 aBase; uniform float uT; uniform vec2 uC, uW; varying vec2 vU; varying float vF, vP;
      void main() { vec2 c = aBase.xy + uW * uT * (11.0 + 5.0 * aBase.z); c = mod(c - uC + ${(BOX / 2).toFixed(1)}, ${BOX.toFixed(1)}) - ${(BOX / 2).toFixed(1)}; vF = smoothstep(${(BOX * 0.48).toFixed(1)}, ${(BOX * 0.3).toFixed(1)}, length(c)) * (0.70 + 0.30 * sin(uT * 0.9 + aBase.z * 40.0)); vU = uv; vP = aBase.z * 57.0;
        float bend = sin(position.x * 0.16 + uT * 1.6 + vP) * 0.9; vec2 p = c + uC + uW * position.x + vec2(-uW.y, uW.x) * (position.z + bend); gl_Position = projectionMatrix * viewMatrix * vec4(p.x, 0.12, p.y, 1.0); }`,
    fragmentShader: `uniform float uT; varying vec2 vU; varying float vF, vP; ${NOISE}
      void main() { float a = rn(vec2(vU.x * 9.0 - uT * 1.4, vU.y * 2.2 + vP)) * 0.6 + rn(vec2(vU.x * 26.0 - uT * 3.2, vU.y * 5.0 + vP)) * 0.4; a = smoothstep(0.34, 0.66, a) * sin(vU.y * 3.1416) * smoothstep(0.0, 0.25, vU.x) * smoothstep(1.0, 0.7, vU.x) * vF * 0.62; if (a < 0.01) discard; gl_FragColor = vec4(vec3(0.80, 0.47, 0.29), a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` })); sand.name = 'blowsand'; sand.frustumCulled = false; sand.renderOrder = 2; sand.visible = !rain; group.add(sand);
  life = { mesh, sand, weeds: Array.from({ length: n }, () => ({ x: 0, y: -50, z: 0, vy: 0, a: 0, s: 1, i: 0, age: 0, dead: true, v: 6 })), bursts: 0, rain };
}
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _axis = V(WIND.z, 0, -WIND.x), _p = V(), _s = V();
/** one step. car: { x, z, idx }; hit(x, y, z): a tumbleweed was run over */
export function desertStep(dt, car, pts, nors, BARRIER, hit) {
  const L = life; if (!L || L.rain) return; const N = pts.length; L.sand.material.uniforms.uT.value += dt; L.sand.material.uniforms.uC.value.set(car.x, car.z);
  L.weeds.forEach((w, k) => {
    const dx = w.x - car.x, dz = w.z - car.z, far = dx * dx + dz * dz;
    if (w.dead || far > 200 * 200) {   // a new one, well ahead and on the side the wind comes from, so that it rolls over the road when you arrive
      const ahead = Math.round((90 + Math.random() * 90) / Math.hypot(pts[1].x - pts[0].x, pts[1].z - pts[0].z)), i = (car.idx + ahead) % N, up = 8 + Math.random() * 38;
      Object.assign(w, { i, x: pts[i].x - WIND.x * up + (Math.random() - 0.5) * 14, z: pts[i].z - WIND.z * up + (Math.random() - 0.5) * 14, y: 2 + Math.random() * 2, vy: 0, s: 0.55 + Math.random() * 0.55, age: 0, v: 4.5 + Math.random() * 5, dead: false });
    }
    w.age += dt; w.vy -= 9 * dt; w.y += w.vy * dt; const v = w.v * (0.8 + 0.4 * Math.sin(w.age * 1.3 + k)); w.x += WIND.x * v * dt; w.z += WIND.z * v * dt; w.a -= v / w.s * dt;
    let best = 1e9, bi = w.i; for (let j = -14; j <= 14; j += 2) { const i = (w.i + j + N) % N, d = (pts[i].x - w.x) ** 2 + (pts[i].z - w.z) ** 2; if (d < best) { best = d; bi = i; } } w.i = bi;
    const side = (w.x - pts[bi].x) * nors[bi].x + (w.z - pts[bi].z) * nors[bi].z, to = WIND.x * nors[bi].x + WIND.z * nors[bi].z, gap = side < 0 === to > 0 ? Math.abs(side) - BARRIER : BARRIER - Math.abs(side);   // metres to the wall in front of it
    if (w.y <= w.s) { w.y = w.s; w.vy = gap > 0 && gap < 5 ? 5.6 : Math.max(0, -w.vy * 0.45) + (Math.random() < 0.3 ? 1 + Math.random() * 2.2 : 0); }   // it hops over the wall
    if (far < 2.3 * 2.3 && w.y < 2) { hit(w.x, w.y, w.z); L.bursts++; w.dead = true; w.y = -50; }
    const g = w.dead ? 0 : w.s * Math.min(1, w.age * 1.6); L.mesh.setMatrixAt(k, _m.compose(_p.set(w.x, w.y, w.z), _q.setFromAxisAngle(_axis, w.a), _s.setScalar(Math.max(g, 1e-4))));
  });
  L.mesh.instanceMatrix.needsUpdate = true;
}

export function desert({ group, pts, nors, tans, N, BARRIER, far, keepOut, rnd, mobile, free, along, inst, wet }) {
  moving(group, mobile, wet);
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
