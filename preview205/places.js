// (204) What makes each place look like itself: sea, harbour town, yachts, beach, city towers, camp site, Ferris wheel, floodlights.
// All made in code (nothing to download), merged or instanced: a place costs about 5 - 15 draw calls.
import * as THREE from 'three';
import { NOISE } from './look.js?v=533';
import { desert, desertOff } from './desert.js?v=533';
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
export const inSea = (sea, x, z, margin = 0) => !!sea && ((z - sea.z) * sea.dir > -margin || !!(sea.open && sea.open(x, z)));
// (205) a harbour: between x = quay[0] and quay[1] nothing is built or planted between the road and the water, so the boats are seen from the car
function openView(sea, pts) {
  const [a, b] = sea.quay, edge = new Map(), key = x => Math.round(x / 10); for (const p of pts) for (let k = -2; k <= 2; k++) { const i = key(p.x) + k, v = p.z * sea.dir; if (!(edge.get(i) > v)) edge.set(i, v); }
  sea.open = (x, z) => x > a && x < b && z * sea.dir > (edge.get(key(x)) ?? Infinity);
}
// a boat hull seen from above: pointed bow at +x, straight stern, sides that lean in towards the water
function hullGeo(L, W, H) {
  const s = new THREE.Shape(); s.moveTo(-L / 2, -W * 0.44); s.lineTo(L * 0.05, -W / 2); s.quadraticCurveTo(L * 0.36, -W * 0.46, L / 2, 0); s.quadraticCurveTo(L * 0.36, W * 0.46, L * 0.05, W / 2); s.lineTo(-L / 2, W * 0.44); s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: H, bevelEnabled: false, curveSegments: 5 }).rotateX(-Math.PI / 2), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), bow = Math.max(0, x / (L / 2)) ** 2; if (p.getY(i) < H / 2) { p.setX(i, x * 0.88); p.setZ(i, p.getZ(i) * 0.72); } else p.setY(i, H * (1 + 0.28 * bow)); }
  g.computeVertexNormals(); return g;
}

function water(group, sea, windU, night) {
  const g = new THREE.PlaneGeometry(3000, 1400).rotateX(-Math.PI / 2); g.translate(0, -0.05, sea.z + sea.dir * 700);
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.16, metalness: 0.0, envMapIntensity: 2.4, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
  m.onBeforeCompile = sh => { sh.uniforms.uWind = windU; sh.uniforms.uShore = { value: new THREE.Vector2(sea.z, sea.dir) }; const quay = !!sea.quay;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWp = position;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp; uniform float uWind; uniform vec2 uShore;\n' + NOISE)
      .replace('#include <map_fragment>', `float shore = (vWp.z - uShore.x) * uShore.y${quay ? '' : ' + (rn(vWp.xz * 0.03) - 0.5) * 14.0'};   // metres from the beach
        if (shore < 0.0) discard;
        vec3 sea = mix(vec3(${night ? '0.01,0.03,0.05' : '0.10,0.46,0.46'}), vec3(${night ? '0.004,0.012,0.025' : '0.012,0.13,0.22'}), smoothstep(0.0, 75.0, shore));
        float swash = shore - 4.0 - 3.0 * sin(uWind * 0.55 + rn(vWp.xz * 0.02) * 6.0), foam = exp(-swash * swash * 0.35) + 0.6 * smoothstep(0.62, 0.8, rn(vec2(vWp.x * 0.09, shore * 0.22 - uWind * 0.35))) * exp(-shore * 0.035);
        diffuseColor.rgb = mix(sea, vec3(0.86, 0.93, 0.95), clamp(foam${quay ? ' * 0.12' : ''}, 0.0, 0.9));`)
      .replace('#include <normal_fragment_maps>', `{ vec2 w = vWp.xz; float far = 1.0 / (1.0 + length(vViewPosition) * 0.012);
        float a = rn(w * 0.35 + uWind * 0.5) + 0.5 * rn(w * 0.9 - uWind * 0.8), dx = rn((w + vec2(0.7, 0.0)) * 0.35 + uWind * 0.5) + 0.5 * rn((w + vec2(0.7, 0.0)) * 0.9 - uWind * 0.8) - a, dz = rn((w + vec2(0.0, 0.7)) * 0.35 + uWind * 0.5) + 0.5 * rn((w + vec2(0.0, 0.7)) * 0.9 - uWind * 0.8) - a;
        normal = normalize((viewMatrix * vec4(normalize(vec3(-dx * (0.10 + 0.5 * far), 1.0, -dz * (0.10 + 0.5 * far))), 0.0)).xyz); }`); };
  m.customProgramCacheKey = () => 'sea' + (night ? 1 : 0) + (sea.quay ? 'q' : '');
  const w = new THREE.Mesh(g, m); w.name = 'sea'; group.add(w);
}

function facade() {   // four floors by four windows, shutters and balconies
  return paint(256, 256, (x, w, h) => { x.fillStyle = '#f4efe6'; x.fillRect(0, 0, w, h);
    for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) { const X = i * 64, Y = j * 64; x.fillStyle = '#d9d2c4'; x.fillRect(X, Y + 60, 64, 4); x.fillStyle = '#e9e2d4'; x.fillRect(X + 17, Y + 9, 30, 43);
      x.fillStyle = '#22303c'; x.fillRect(X + 21, Y + 12, 22, 38); x.fillStyle = 'rgba(170,205,230,.55)'; x.beginPath(); x.moveTo(X + 21, Y + 12); x.lineTo(X + 43, Y + 12); x.lineTo(X + 21, Y + 38); x.fill(); x.fillStyle = '#f4efe6'; x.fillRect(X + 31, Y + 12, 2, 38);
      x.fillStyle = (i + j) % 3 ? '#6f8f86' : '#8b6f5a'; x.fillRect(X + 9, Y + 11, 9, 40); x.fillRect(X + 46, Y + 11, 9, 40); if (j % 2) { x.fillStyle = 'rgba(40,40,44,.85)'; x.fillRect(X + 6, Y + 50, 52, 2); for (let k = 0; k < 13; k++) x.fillRect(X + 7 + k * 4, Y + 40, 1, 11); } }
  });
}
// (205) a skyline of real towers: slabs with plant rooms, stepped towers, lift cores, round towers. The windows are worked out in the shader, in metres, from the size and place of each block:
// sharp from 100 m, calm from 900 m. By day glass and concrete; at night whole floors dark or lit, each window with its own light. list: [x, _, z, turn, width, floors, depth, colour]
const FLOOR = 3.7;
function towerMat(night, round, homes) {   // homes: small windows, everybody has their own
  const m = std({ roughness: 0.7 });
  m.onBeforeCompile = sh => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec4 vT; varying vec3 vB;').replace('#include <begin_vertex>', `#include <begin_vertex>
      { vec3 sc = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz)); vec3 o = instanceMatrix[3].xyz; float W = ${round ? '3.1416 * sc.x' : '(abs(normal.x) > 0.5 ? sc.z : sc.x)'};
        vT = vec4(uv.x, o.y + position.y * sc.y, W, abs(normal.y)); vB = vec3(fract(o.x * 0.0137 + o.z * 0.0291) * 50.0, o.y + sc.y, sc.y < 6.5 || sc.x < 4.0 ? 0.0 : ${round ? '1.0' : '1.0 + step(0.5, abs(normal.x)) * 2.0 + step(0.0, normal.x + normal.z)'}); }`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec4 vT; varying vec3 vB; ${NOISE}
      float bar(float v, float a, float b, float w) { float k = max(w, 0.02); return mix(clamp((v - a) / k + 0.5, 0.0, 1.0) - clamp((v - b) / k + 0.5, 0.0, 1.0), b - a, smoothstep(0.7, 1.3, w)); }
      vec3 towerLight;`).replace('#include <color_fragment>', `#include <color_fragment>
      towerLight = vec3(0.0);
      if (vT.w < 0.5 && vB.z > 0.5) { float seed = floor(vB.x * 40.0), st = ${homes ? '0.2' : 'rh(vec2(seed, 3.0))'}, bay = ${homes ? '2.6 + 1.2 * rh(vec2(seed, 8.0))' : 'st < 0.4 ? 4.6 : 3.4'}; vec2 q = vec2(vT.x * floor(vT.z / bay + 0.5), vT.y / ${FLOOR}), fw = fwidth(q), c = floor(q), f = fract(q); vec2 id = c + vec2(seed * 7.0 + vB.z * 131.0, seed);
        float mx = st < 0.4 ? ${homes ? '0.31' : '0.20'} : st < 0.75 ? 0.06 : 0.14, my = st < 0.4 ? ${homes ? '0.34' : '0.26'} : st < 0.75 ? 0.20 : 0.05;   // flats with separate windows, offices with bands of glass, glass between tall fins
        float win = bar(f.x, mx, 1.0 - mx, fw.x) * bar(f.y, my, ${homes ? '0.80' : '0.94'}, fw.y), near = 1.0 - smoothstep(${night ? '0.45, 1.0' : homes ? '0.12, 0.42' : '0.22, 0.7'}, max(fw.x, fw.y)), r = rh(id), r2 = rh(id + 17.3), r3 = rh(id + 41.9);
        float core = st < 0.4 ? step(0.78, rh(vec2(c.x, seed + 2.0))) : 0.0; win *= 1.0 - core * near * 0.9;   // stairwells without windows
        vec3 wall = diffuseColor.rgb * (0.90 + 0.16 * rn(vec2(vT.x * 9.0, vT.y * 0.05) + seed)); wall *= 1.0 - 0.28 * bar(f.y, 0.0, 0.09, fw.y);
        vec3 pane = mix(vec3(0.055, 0.085, 0.115), vec3(0.30, 0.42, 0.52), clamp(vT.y / 130.0, 0.0, 1.0) * 0.6 + 0.4 * mix(0.5, r, near)); if (st < 0.4) pane *= mix(1.0, 0.65 + 0.7 * r2, near);
        ${night ? '' : homes ? 'win = mix(0.17, win, near);' : 'win = mix(0.52, win, 0.45 + 0.55 * near);   // (far windows fade into the wall: no shimmer)'}
        diffuseColor.rgb = mix(wall, pane${night ? ' * 0.35' : ''}, win);
        ${night ? `float p = ${homes ? '0.22' : '0.05'} + 0.30 * pow(rh(vec2(seed, 11.0)), 1.6), fr = rh(vec2(c.y, seed + 5.0)); float pf = ${homes ? 'false' : 'fr > 0.91'} ? 0.85 : fr < 0.30 ? p * 0.15 : p;
        float on = mix(p, step(r, pf), near); vec3 lamp = mix(vec3(1.0, 0.66, 0.32), vec3(0.80, 0.90, 1.0), fr > 0.91 ? 1.0 : step(0.80, r2) * near) * (0.35 + 0.95 * mix(0.5, r3 * r3 * 1.4, near));
        towerLight = lamp * on * win * 1.25 + vec3(0.20, 0.13, 0.07) * exp(-vT.y / 16.0);
        float ew = max(fwidth(vT.y), 0.05), ed = vB.y - vT.y, edge = clamp((ed - 0.4) / ew + 0.5, 0.0, 1.0) - clamp((ed - 1.7) / ew + 0.5, 0.0, 1.0), rs = rh(vec2(seed, 23.0)); if (${homes ? 'false' : 'rs > 0.62'}) towerLight += edge * (rs > 0.88 ? vec3(0.15, 0.85, 0.95) : rs > 0.75 ? vec3(0.95, 0.95, 1.0) : vec3(1.0, 0.62, 0.25)) * 1.1;` : ''} }
      else diffuseColor.rgb *= 0.62;`).replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += towerLight;');
  };
  m.customProgramCacheKey = () => 'tower' + (night ? 'N' : 'D') + (round ? 'R' : '') + (homes ? 'H' : ''); return m;
}
function skyline(group, list, night) {
  const box = [], tube = [], top = []; list.forEach(([x, , z, r, w, fl, d, c], k) => { const H = fl * FLOOR, t = Math.abs(Math.sin(k * 12.9898) * 43758.5453) % 1, u = Math.abs(Math.sin(k * 78.233) * 9631.77) % 1; let hi = H;
    const put = (a, y, sw, h, sd) => a.push([x, y, z, r, w * sw, h, a === tube ? w * sw : d * sd, c]);
    if (t < 0.32) { put(box, 0, 1, H, 1); put(box, H, 0.45, 4, 0.5); hi += 4; }
    else if (t < 0.62) { const a = Math.round(fl * 0.6) * FLOOR, b = Math.round(fl * 0.86) * FLOOR; put(box, 0, 1, a, 1); put(box, a, 0.78, b - a, 0.8); put(box, b, 0.52, Math.max(7, H - b), 0.55); hi = b + Math.max(7, H - b); }
    else if (t < 0.82) { put(box, 0, 1, H, 0.72); put(box, 0, 0.36, H + 7.4, 1.05); hi = H + 7.4; }
    else { put(tube, 0, 1, H, 1); put(tube, H, 0.7, 5, 1); hi = H + 5; }
    if (fl > 22 && u > 0.45) { const m = 10 + u * 16; tube.push([x, hi, z, 0, 0.9, m, 0.9, 0x9aa3ad]); hi += m; } if (hi > 95) top.push(x, hi + 1, z); });
  inst(group, B(1, 1, 1).translate(0, 0.5, 0), towerMat(night, false), box, 'towers'); inst(group, new THREE.CylinderGeometry(0.5, 0.5, 1, 20).translate(0, 0.5, 0), towerMat(night, true), tube, 'towers');
  if (night && top.length) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(top, 3)); const p = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xff2a1c, size: 3.2, sizeAttenuation: false, transparent: true, depthWrite: false, fog: false }));
    p.name = 'warnlights'; p.onBeforeRender = () => { p.material.opacity = 0.25 + 0.75 * Math.max(0, Math.sin(performance.now() * 0.0021)); }; group.add(p); }   // red lights for aircraft, slowly on and off
}
// (205) the low town at the feet of the towers: blocks of two to six floors in streets, stair heads and water tanks on the flat roofs, at night with street lamps.
// from .. to: the part of the horizon (angle); near .. deep: how far out it stands. It never comes closer than 80 m to the middle of the road.
function lowTown(group, { far, night, cols, count, from, to, near, deep, tank }) {
  let sd = 4242; const r = () => (sd = (sd * 16807) % 2147483647) / 2147483647, L = [], T = [], P = [];
  for (let k = 0; k < count * 3 && L.length < count; k++) { const a = from + (to - from) * r(), d = near + (deep - near) * Math.pow(r(), 1.4), x = Math.cos(a) * d, z = Math.sin(a) * d * 0.92; if (!far(x, z, 80)) continue;
    const turn = Math.round(a / 0.5) * 0.5 + (r() < 0.5 ? 0 : Math.PI / 2), fl = (night ? 2 : 3) + Math.floor(r() * r() * 6), w = 11 + r() * 15, dp = 9 + r() * 8, col = cols[Math.floor(r() * cols.length)], H = fl * FLOOR; L.push([x, 0, z, turn, w, H, dp, col]);
    const on = (fx, fz) => { const c = Math.cos(turn), n = Math.sin(turn), u = fx * w, v = fz * dp; return [x + u * c + v * n, z - u * n + v * c]; };
    if (r() < 0.6) { const [u, v] = on(0.28, 0.2); L.push([u, H, v, turn, 3.6, 2.7, 3.4, col]); }   // the head of the stairs
    if (tank && r() < 0.7) for (let q = 0; q < 1 + r() * 2; q++) { const [u, v] = on(-0.3 + q * 0.17, -0.18); T.push([u, H + 0.7, v, 0, 1.5, 1.7, 1.5, r() < 0.75 ? 0x15171a : 0xd8dadb]); }
    if (night && r() < 0.6) { const [u, v] = on(0.7, 0.8); P.push(u, 6, v); } }
  inst(group, B(1, 1, 1).translate(0, 0.5, 0), towerMat(night, false, true), L, 'lowtown'); if (T.length) inst(group, new THREE.CylinderGeometry(0.5, 0.5, 1, 8).translate(0, 0.5, 0), std({ roughness: 0.6 }), T, 'tanks');
  if (P.length) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); const m = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xffb766, size: 2.4, sizeAttenuation: false, transparent: true, opacity: 0.85, depthWrite: false, fog: false })); m.name = 'streetlamps'; group.add(m); }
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
  const { group, th, pts, nors, tans, N, BARRIER, far, keepOut, rnd, mobile, windU } = o, sea = th.sea, S = th.scene; spin = []; desertOff();
  const free = (x, z, r) => far(x, z, BARRIER + 3 + r) && !inSea(sea, x, z, 14 + r) && !keepOut.some(([a, b, c]) => (a - x) ** 2 + (b - z) ** 2 < (c + r) ** 2);
  const rot = i => Math.atan2(-tans[i].z, tans[i].x), pick = a => a[Math.floor(rnd() * a.length)];
  const along = (tries, off0, off1, r, want, f, take = true) => { let c = 0; for (let t = 0; t < tries && c < want; t++) { const i = Math.floor(rnd() * N), s = rnd() < 0.5 ? 1 : -1, d = BARRIER + off0 + r + (off1 - off0) * rnd(), x = pts[i].x + nors[i].x * s * d, z = pts[i].z + nors[i].z * s * d; if (!free(x, z, r)) continue; f(x, z, rot(i), i, s); if (take) keepOut.push([x, z, r]); c++; } return c; };
  if (sea && sea.quay) openView(sea, pts);
  if (sea) water(group, sea, windU, th.night);
  // something real to look at from the start: one big thing near the main straight, on the side that is free
  const landmark = (r, off) => { for (let k = 0; k < N / 2; k += 4) for (const s of [1, -1]) { const i = (12 + k) % N, x = pts[i].x + nors[i].x * s * (BARRIER + off + r), z = pts[i].z + nors[i].z * s * (BARRIER + off + r); if (free(x, z, r)) { keepOut.push([x, z, r]); return [x, z, rot(i) + (s > 0 ? 0 : Math.PI)]; } } return null; };

  if (S === 'mesa') desert({ ...o, free, along, inst });
  if (S === 'riviera') {
    const cols = [0xf6d9a8, 0xf2b995, 0xefe3c8, 0xe8a487, 0xf7e7b5, 0xdfc7b0, 0xf3cfc0, 0xffffff], L = [];
    along(2600, 3, 14, 10, mobile ? 60 : 90, (x, z, r) => L.push([x, 0, z, r, 14 + 4 * Math.floor(rnd() * 2), 3 + Math.floor(rnd() * 4), 13, pick(cols)]));
    along(2600, 34, 130, 11, mobile ? 70 : 140, (x, z, r) => L.push([x, 0, z, r, 14 + 4 * Math.floor(rnd() * 3), 5 + Math.floor(rnd() * 6), 15, pick(cols)]));
    houses(group, L, facade(), 'houses', 3.3, 3.6, 0xb5583a);
    // the harbour: a stone quay with lamps, motor boats moored stern-on, piers, and big yachts lying behind them
    const [qa, qb] = sea.quay, mid = (qa + qb) / 2, D = sea.dir, stone = [[B(1500, 1.5, 3.4), 0xd8cfbd, 0, 0.15, sea.z + D * 0.4], [B(1500, 0.16, 0.9), 0xf1ebdf, 0, 0.98, sea.z + D * 1.7]];
    for (let x = qa + 40; x < qb; x += 84) stone.push([B(3, 0.7, 46), 0xb9aa90, x, 0.25, sea.z + D * 25]);
    const q = new THREE.Mesh(merged(stone), std({ vertexColors: true, roughness: 0.9 })); q.name = 'quay'; group.add(q);
    const boat = merged([[hullGeo(11, 3.3, 1.5), 0xffffff], [B(10, 0.2, 3.0), 0xc8a06a, -0.6, 1.46, 0], [B(4.6, 1.0, 2.3), 0xf6f8fa, -0.5, 2.0, 0], [B(3.9, 0.5, 2.36), 0x15212d, -0.2, 2.12, 0], [B(3.2, 0.14, 2.3), 0xffffff, -1.1, 3.2, 0], [B(0.1, 0.9, 1.9), 0xdfe3e7, -2.4, 2.8, 0], [B(0.1, 0.9, 1.9), 0xdfe3e7, 0.2, 2.8, 0], [B(0.07, 2.4, 0.07), 0xc9ced4, -1.2, 4.3, 0]]);
    const big = merged([[hullGeo(46, 9.4, 4.2), 0xfafcff], [B(40, 0.35, 8.9), 0xc39a66, -2.4, 4.15, 0], [B(27, 2.5, 7.6), 0xf7f9fb, -4, 5.5, 0], [B(25.5, 1.1, 7.7), 0x101a24, -3.4, 5.7, 0], [B(18, 2.4, 6.6), 0xf7f9fb, -5, 8, 0], [B(16.6, 1.1, 6.7), 0x101a24, -4.4, 8.2, 0], [B(9.5, 1.9, 5.2), 0xf7f9fb, -6, 10.1, 0], [B(8.6, 0.8, 5.3), 0x101a24, -5.6, 10.3, 0], [B(0.7, 5, 0.7), 0xe6eaee, -7, 13, 0], [B(0.5, 0.3, 4.2), 0xe6eaee, -7, 13.6, 0], [B(47, 0.35, 0.2), 0x1d3f66, -1, 2.6, 0]]);
    const Y = [], G = [], tint = [0xffffff, 0xffffff, 0xf4f1e8, 0xd9e6ef, 0x9fb7cc, 0xf0dfc4], rock = a => { const m = std({ vertexColors: true, roughness: 0.3 }); m.customProgramCacheKey = () => 'boat';   // they roll and rise a little, each in its own time
      m.onBeforeCompile = sh => { sh.uniforms.uWind = windU; sh.uniforms.uRock = { value: a }; sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uWind, uRock;').replace('#include <begin_vertex>', `#include <begin_vertex>
        { float ph = instanceMatrix[3].x * 0.37 + instanceMatrix[3].z * 0.21, roll = uRock * (sin(uWind * 1.25 + ph) + 0.4 * sin(uWind * 2.1 + ph * 1.7)); transformed.yz += vec2(position.z, -position.y) * roll; transformed.y += uRock * 1.6 * sin(uWind * 0.9 + ph * 1.3); }`); }; return m; };
    for (let x = qa + 6; x < qb; x += mobile ? 11 : 7.4) { if (Math.abs((x - qa - 40 + 42) % 84 - 42) < 4 || rnd() < 0.12) continue; const k = 0.8 + rnd() * 0.45; Y.push([x + rnd(), -0.25, sea.z + D * (4 + 5.8 * k), -D * Math.PI / 2 + (rnd() - 0.5) * 0.06, k, k, k, pick(tint)]); }
    for (let k = 0; k < (mobile ? 6 : 9); k++) G.push([qa + 40 + (qb - qa - 60) * (k + 0.2 + rnd() * 0.5) / (mobile ? 6 : 9), -0.4, sea.z + D * (62 + (k % 3) * 20 + rnd() * 6), (k % 2 ? Math.PI : 0) + (rnd() - 0.5) * 0.3, ...Array(3).fill(1.15 + rnd() * 0.5)]);
    for (let k = 0; k < (mobile ? 14 : 30); k++) Y.push([mid + (rnd() - 0.5) * 1100, -0.25, sea.z + D * (170 + rnd() * 330), rnd() * 6.283, 1.2, 1.2, 1.2, pick(tint)]);
    inst(group, boat, rock(0.05), Y, 'yachts'); inst(group, big, rock(0.008), G, 'superyachts');
    sea.palms = []; for (let x = qa + 24; x < qb; x += 28) sea.palms.push([x + rnd() * 3, sea.z - D * (4.5 + rnd())]);   // (world.js plants them)
    const lamp = []; for (let x = qa + 10; x < qb; x += 28) lamp.push([x, 0, sea.z - D * 2.6]);
    inst(group, merged([[new THREE.CylinderGeometry(0.07, 0.12, 5, 6), 0x24313a, 0, 2.5, 0], [B(1.5, 0.08, 0.08), 0x24313a, 0, 4.8, 0], [new THREE.SphereGeometry(0.24, 8, 6), 0xfffaf0, -0.75, 4.6, 0], [new THREE.SphereGeometry(0.24, 8, 6), 0xfffaf0, 0.75, 4.6, 0]]), std({ vertexColors: true, roughness: 0.5 }), lamp, 'quaylamps');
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
    skyline(group, L, false); lowTown(group, { far, night: false, cols: [0xd9b48a, 0xe8d9bd, 0xc98d68, 0xf1ece0, 0xb9c7cc, 0xdcc27e, 0xc7a79a], count: mobile ? 280 : 900, from: 0, to: 6.283, near: 570, deep: 880, tank: !mobile });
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
    const L = []; for (let k = 0; k < (mobile ? 50 : 90); k++) { const a = -0.5 + rnd() * 1.5, d = 680 + rnd() * 280; L.push([Math.cos(a) * d, 0, Math.sin(a) * d, rnd() * 3, 24, 8 + 4 * Math.floor(rnd() * 9), 22]); } 
    const cols = [0x2b333f, 0x39404a, 0x4a4540, 0x232b38]; L.forEach((t, k) => { const a = Math.atan2(t[2], t[0]); t[5] = Math.max(7, Math.round(t[5] * (0.5 + 0.95 * Math.exp(-(((a - 0.2) / 0.34) ** 2))))); t[4] += k % 3 * 5; t[7] = cols[k % 4]; }); skyline(group, L, true); lowTown(group, { far, night: true, cols: [0x3a3f49, 0x4a4540, 0x2f3642, 0x55504a], count: mobile ? 80 : 210, from: -0.62, to: 1.12, near: 610, deep: 860 });   // (the city rises towards its middle)
    const D = []; for (let k = 0; k < 40; k++) { const a = rnd() * 6.283, d = 700 + rnd() * 300; D.push([Math.cos(a) * d, -6, Math.sin(a) * d, rnd() * 3, 90 + rnd() * 120, 16 + rnd() * 22, 60 + rnd() * 60]); } inst(group, new THREE.SphereGeometry(1, 14, 7), std({ color: 0x6d5138, roughness: 1 }), D, 'dunes');
  }
}
