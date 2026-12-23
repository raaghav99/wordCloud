// (206) ULTRA: photographs instead of paint. A real sky (Poly Haven, CC0) that also lights the scene, hills with real height and rock, photo ground, and standing grass.
import * as THREE from 'three';
import { NOISE } from './look.js?v=604';
import { flashU } from './storm.js?v=604';
const url = f => new URL('./ultra/' + f, import.meta.url).href;
const rad = Math.PI / 180;
// where the sun stands in each photo (measured), the light that goes with it, and the colour of the air at the horizon
export const MOOD = {
  day: { sky: 'day', az: 34.1, el: 48.2, sun: [0xfff0da, 4.0], hemi: 0.10, env: 0.52, exposure: 0.64, air: [0.60, 0.68, 0.84], fog: [260, 3600], haze: 0.00020 },
  dusk: { sky: 'dusk', az: 36.2, el: 13, sun: [0xff9a4c, 5.2], hemi: 0.10, env: 0.62, exposure: 0.86, air: [0.66, 0.52, 0.50], fog: [220, 2900], haze: 0.00036 },
  rain: { sky: 'rain', az: 29.2, el: 50, sun: [0xcfd9e8, 0.5], hemi: 0.16, env: 0.62, exposure: 0.95, air: [0.27, 0.30, 0.335], fog: [70, 1300], haze: 0.0013, dim: 0.42 },
};
export const moodOf = (th, W) => MOOD[W ? (W.rain ? 'rain' : 'dusk') : th.dusk ? 'dusk' : 'day'];
export const envUrl = m => url(`env-${m.sky}.hdr`);
/** turn of the photo, so that its sun stands where this track's sun stands */
export const turnOf = (m, dir) => Math.atan2(dir[2], dir[0]) - m.az * rad;
export function sunOf(m, dir) { const a = Math.atan2(dir[2], dir[0]), e = m.el * rad, R = 170; return [Math.cos(a) * Math.cos(e) * R, Math.sin(e) * R, Math.sin(a) * Math.cos(e) * R]; }

export function ultraSky(m, turn, loader, windU) {
  const t = loader.load(url(`sky-${m.sky}.jpg`)); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.generateMipmaps = false; t.minFilter = t.magFilter = THREE.LinearFilter;
  const mat = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { map: { value: t }, uTurn: { value: turn }, uAir: { value: new THREE.Color(...m.air) }, uDim: { value: m.dim || 1 }, uWind: windU, uFlash: flashU },
    vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform sampler2D map; uniform float uTurn, uDim, uWind, uFlash; uniform vec3 uAir; varying vec3 vP;\n${NOISE}
      void main(){ vec3 d = normalize(vP); float el = asin(clamp(d.y, -0.06, 1.0)); vec2 uv = vec2((atan(d.z, d.x) - uTurn) / 6.2831853 + 0.5, 1.0 - (1.5707963 - el) / 1.6406095);
        vec3 c = min(texture2D(map, uv).rgb, 0.985); c = min(c / (1.0 - c), 5.0); float pk = max(c.r, max(c.g, c.b)); if (pk > 0.8) c *= (0.8 + (pk - 0.8) / (1.0 + (pk - 0.8) / 0.75)) / pk;   // bright cloud is rolled off below 1.55: it keeps its shape, and the glow pass (from 1.6) no longer spreads the whole sky over the screen as a white veil
       
        ${m.dim ? `float up = max(d.y, 0.0); vec2 q = d.xz / (up + 0.16) * 1.5 + vec2(uWind * 0.02, uWind * 0.008); float n = rn(q) * 0.5 + rn(q * 2.3 + 7.0) * 0.3 + rn(q * 5.1 + 3.0) * 0.2;   // the photo's soft cloud, broken into dark moving rain clouds
        c *= uDim * mix(0.34, 1.12, smoothstep(0.22, 0.78, n)); c += vec3(0.55, 0.62, 0.78) * uFlash * (0.25 + n);` : ''}
        c = mix(uAir${m.dim ? ' * (1.0 + 1.2 * uFlash)' : ''}, c, smoothstep(-0.01, ${m.dim ? '0.22' : '0.07'}, d.y));
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
  const o = new THREE.Mesh(new THREE.SphereGeometry(1150, 48, 32), mat); o.name = 'photosky'; o.renderOrder = -10; o.frustumCulled = false; mat.map = t; return o;   // (mat.map: freed with the track)
}

const photo = (loader, f, aniso, srgb) => { const t = loader.load(url(f)); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = aniso; return t; };
const hash = (x, z) => { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); };
const noise = (x, z) => { const i = Math.floor(x), j = Math.floor(z), f = x - i, g = z - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g); return (hash(i, j) * (1 - u) + hash(i + 1, j) * u) * (1 - v) + (hash(i, j + 1) * (1 - u) + hash(i + 1, j + 1) * u) * v; };
const ridge = (x, z) => { let s = 0, a = 0.5, w = 1; for (let k = 0; k < 6; k++) { let n = 1 - Math.abs(noise(x, z) * 2 - 1); n *= n; s += n * a * w; w = Math.min(1, n * 1.6); a *= 0.5; const X = x * 1.62 + z * 1.18; z = -x * 1.18 + z * 1.62; x = X + 11.3; } return s; };
const fbm = (x, z) => { let s = 0, a = 0.5; for (let k = 0; k < 5; k++) { s += noise(x, z) * a; a *= 0.5; const X = x * 1.6 + z * 1.2; z = -x * 1.2 + z * 1.6; x = X + 5.1; } return s; };
// [height of the mountains, height of the hills in front, how much forest 0..1, snow line in m]
const LAND = { riviera: [330, 80, 0.55, 260], ardennes: [0, 120, 0.95, 999], sarthe: [0, 34, 0.8, 999], beach: [0, 0, 0, 999], delhi: [0, 26, 0.35, 999], valley: [360, 62, 0.6, 270] };
/** Hills and mountains around the track: one mesh, about 60,000 triangles, standing still in the world (near hills slide past, far ones do not) */
export function ultraHills(m, th, pts, loader, aniso, sea) {
  const [H, h0, wood, snow] = LAND[th.scene] || LAND.valley; if (!H && !h0) return null;
  let cx = 0, cz = 0; for (const p of pts) { cx += p.x / pts.length; cz += p.z / pts.length; } let R0 = 0; for (const p of pts) R0 = Math.max(R0, Math.hypot(p.x - cx, p.z - cz)); R0 += 170;
  const A = 420, B = 74, R1 = R0 + 2300, pos = new Float32Array((A + 1) * (B + 1) * 3), idx = [], uv = new Float32Array((A + 1) * (B + 1) * 2);
  for (let j = 0; j <= B; j++) for (let i = 0; i <= A; i++) {
    const a = (i % A) / A * 6.2831853, t = j / B, r = R0 + (R1 - R0) * t ** 1.55, x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r, k = (j * (A + 1) + i), d = r - R0, up = Math.min(1, d / 420), s = up * up * (3 - 2 * up);
    let y = h0 * s * (0.25 + 1.5 * fbm(x * 0.0034 + 3, z * 0.0034)) + 5 * s * fbm(x * 0.021, z * 0.021);
    if (H) { const far = Math.max(0, Math.min(1, (d - 620) / 1000)), g = far * far * (3 - 2 * far); y += H * g * (0.22 + 1.05 * ridge(x * 0.00105 + 1.7, z * 0.00105 + 4.2)); }
    if (sea) { const w = ((z - sea.z) * sea.dir + 160) / 260; y *= 1 - Math.max(0, Math.min(1, w)) * (Math.abs(x - cx) < 900 ? 1 : Math.max(0, 1 - (Math.abs(x - cx) - 900) / 500)); }   // open water: hills only at the ends of the bay
    if (j === B) y = -30; pos[k * 3] = x; pos[k * 3 + 1] = y - 0.6; pos[k * 3 + 2] = z; uv[k * 2] = x / 95; uv[k * 2 + 1] = z / 95;
    if (i < A && j < B) { const q = k + A + 1; idx.push(k, k + 1, q, k + 1, q + 1, q); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  { const n = g.attributes.normal; for (let j = 0; j <= B; j++) { const a = j * (A + 1), b = a + A; for (const f of ['X', 'Y', 'Z']) { const v = (n['get' + f](a) + n['get' + f](b)) / 2; n['set' + f](a, v); n['set' + f](b, v); } } }   // no seam where the circle closes
  const mat = new THREE.MeshStandardMaterial({ map: photo(loader, 'hill.jpg', aniso, true), normalMap: photo(loader, 'hill-n.jpg', aniso), normalScale: new THREE.Vector2(1.6, 1.6), roughness: 1, fog: false }), rock = photo(loader, 'rock.jpg', aniso, true); mat.userData.rock = rock; mat.lightMap = null;
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, { uRock: { value: rock }, uAir: { value: new THREE.Color(...m.air) }, uFlash: flashU });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp, vWn;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWp = position; vWn = normal;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp, vWn; uniform sampler2D uRock; uniform vec3 uAir; uniform float uFlash;\n' + NOISE)
      .replace('#include <map_fragment>', `
        vec3 wn = normalize(vWn); float flat1 = wn.y, big = rn(vWp.xz * 0.006), mid = rn(vWp.xz * 0.031 + 5.0), fine = rn(vWp.xz * 0.16);
        vec3 meadow = texture2D(map, vMapUv).rgb * mix(vec3(1.5, 1.45, 1.35), vec3(2.3, 1.95, 1.25), smoothstep(0.35, 0.75, big * 0.6 + mid * 0.4)) * (0.6 + 0.8 * texture2D(map, vMapUv * 0.17).g * 4.0);
        vec3 side = abs(wn.x) > abs(wn.z) ? texture2D(uRock, vWp.zy / vec2(70.0, 45.0)).rgb : texture2D(uRock, vWp.xy / vec2(70.0, 45.0)).rgb;   // cliffs: the picture stands upright, so it is not smeared
        float g1 = dot(side, vec3(0.333)); vec3 stone = mix(vec3(g1), side, 0.25) * vec3(1.0, 0.96, 0.92) * (0.55 + 0.9 * mid);
        float steep = smoothstep(0.86, 0.70, flat1 + (fine - 0.5) * 0.16), high = smoothstep(150.0, 270.0, vWp.y + (mid - 0.5) * 120.0);
        vec3 c = mix(meadow, stone, clamp(steep + high * 0.85, 0.0, 1.0));
        float tree = smoothstep(${(0.72 - wood * 0.42).toFixed(2)}, ${(0.80 - wood * 0.42).toFixed(2)}, mid * 0.45 + big * 0.55) * (1.0 - high) * (1.0 - steep * 0.7), crown = rn(vWp.xz * 0.23) * 0.6 + rn(vWp.xz * 0.57) * 0.4;
        c = mix(c, vec3(0.030, 0.055, 0.022) * (0.45 + 1.5 * crown), tree * 0.94);
        float sn = smoothstep(${snow.toFixed(1)}, ${(snow + 90).toFixed(1)}, vWp.y + (mid - 0.5) * 110.0) * smoothstep(0.62, 0.80, flat1); c = mix(c, vec3(0.86, 0.89, 0.94), sn);
        diffuseColor.rgb = c;`)
      .replace('#include <opaque_fragment>', `#include <opaque_fragment>
        { float dist = length(vViewPosition), a = 1.0 - exp(-dist * ${m.haze.toFixed(5)} * mix(1.25, 0.6, clamp(vWp.y / 420.0, 0.0, 1.0))); gl_FragColor.rgb = mix(gl_FragColor.rgb, uAir * (1.0 + 1.2 * uFlash), a); }`);
  };
  mat.customProgramCacheKey = () => 'ultrahills' + (th.scene || 'v') + m.sky; mat.addEventListener('dispose', () => rock.dispose());
  const o = new THREE.Mesh(g, mat); o.name = 'hills'; o.frustumCulled = false; o.renderOrder = 1; o.onBeforeRender = (r, s, cam, geo, used) => g.setDrawRange(0, used === mat ? Infinity : 0); return o;   // drawn after everything near (hidden parts cost nothing), and not at all in the shading pass
}

/** photo grass for the ground: real blades close by, real colour patches (the same hillside photo) far away */
export function ultraGround(gm, th, loader, aniso, wet) {
  gm.map?.dispose(); gm.normalMap?.dispose(); gm.map = photo(loader, 'grass.jpg', aniso, true); gm.normalMap = photo(loader, 'grass-n.jpg', aniso); gm.map.repeat.set(1100, 1100); gm.normalMap.repeat.set(1100, 1100); gm.normalScale.set(1.2, 1.2);
  const far = photo(loader, 'hill.jpg', aniso, true); gm.addEventListener('dispose', () => far.dispose());
  gm.onBeforeCompile = sh => { sh.uniforms.uFar = { value: far }; sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uFar;\n' + NOISE).replace('#include <map_fragment>', `
      { vec2 wp = vMapUv * 2.727; vec3 a = texture2D(map, vMapUv).rgb, b = texture2D(map, vMapUv * 0.37 + 0.4).rgb; float bl = rn(wp * 0.09); vec3 near1 = mix(a, b, smoothstep(0.35, 0.65, bl));
        vec3 f = texture2D(uFar, wp / 88.0).rgb; float dry = rn(wp * 0.018) * 0.6 + rn(wp * 0.07 + 7.0) * 0.4, l = dot(near1, vec3(0.333));
        vec3 green = mix(vec3(0.52, 0.80, 0.26), vec3(0.95, 0.90, 0.42), smoothstep(${th.dry ? '0.05, 0.5' : '0.45, 0.8'}, dry));
        diffuseColor.rgb = mix(near1, vec3(l), 0.55) * green * (0.55 + 3.2 * dot(f, vec3(0.333)))${wet ? ' * 0.62' : ''}; }`); };
  gm.customProgramCacheKey = () => 'ultraground' + (th.dry ? 'D' : '') + (wet ? 'W' : '');
}
/** the road photo; the wear (rubber lines, dust, puddles) stays the game's own shader */
export function ultraRoad(rm, loader, aniso) {
  rm.map?.dispose(); rm.normalMap?.dispose(); rm.roughnessMap?.dispose(); rm.map = photo(loader, 'road.jpg', aniso, true); rm.normalMap = photo(loader, 'road-n.jpg', aniso); rm.roughnessMap = photo(loader, 'road-r.jpg', aniso);
}
// standing grass: one patch of blades that travels with the car; every blade keeps its own place in the world
export function ultraGrass(o) {
  const { pts, nors, tans, N, HALF_W, BARRIER, windU, th, wet, m } = o, X0 = Math.min(...pts.map(p => p.x)) - 60, Z0 = Math.min(...pts.map(p => p.z)) - 60, SX = Math.max(...pts.map(p => p.x)) + 60 - X0, SZ = Math.max(...pts.map(p => p.z)) + 60 - Z0, S = 1024, D = new Uint8Array(S * S * 4).fill(255), M = 48;
  // a map of the distance to the road (red, 0..48 m) and of the gravel traps (green)
  for (let i = 0; i < N; i++) { const b = pts[(i + 1) % N], a0 = tans[(i - 8 + N) % N], a1 = tans[(i + 8) % N], turn = a0.x * a1.z - a0.z * a1.x, gs = Math.abs(turn) < 0.12 ? 0 : turn > 0 ? -1 : 1;
    for (let h = 0; h < 2; h++) { const x = pts[i].x + (b.x - pts[i].x) * h / 2, z = pts[i].z + (b.z - pts[i].z) * h / 2, n = nors[i], rx = Math.ceil(M / SX * S), rz = Math.ceil(M / SZ * S), ci = Math.round((x - X0) / SX * S - 0.5), cj = Math.round((z - Z0) / SZ * S - 0.5);
      for (let q = -rz; q <= rz; q++) for (let p = -rx; p <= rx; p++) { const u = ci + p, v = cj + q; if (u < 0 || v < 0 || u >= S || v >= S) continue; const dx = X0 + (u + 0.5) / S * SX - x, dz = Z0 + (v + 0.5) / S * SZ - z, d = Math.hypot(dx, dz) / M * 255, k = (v * S + u) * 4; if (d < D[k]) { D[k] = d; D[k + 1] = gs && (dx * n.x + dz * n.z) * gs > 0 ? 255 : 0; } } } }
  const mask = new THREE.DataTexture(D, S, S); mask.minFilter = mask.magFilter = THREE.LinearFilter; mask.needsUpdate = true;
  const P = [], T = [], I = [], BL = 5; for (let b = 0; b < BL; b++) { const a = b / BL * 6.283 + 0.4, x = Math.cos(a * 2.3) * 0.13, z = Math.sin(a * 1.7) * 0.13, w = 0.015, lx = Math.cos(a), lz = Math.sin(a), h = 0.75 + 0.25 * ((b * 37) % 10) / 10, k = P.length / 3;
    for (const [t, s] of [[0, -1], [0, 1], [0.55, -0.8], [0.55, 0.8], [1, 0]]) { const lean = t * t * 0.34; P.push(x - lz * w * s + lx * lean, t * h, z + lx * w * s + lz * lean); T.push(t); } I.push(k, k + 1, k + 2, k + 1, k + 3, k + 2, k + 2, k + 3, k + 4); }
  const n = 10000, R = 33, g = new THREE.InstancedBufferGeometry(), at = new Float32Array(n * 4); for (let i = 0; i < n; i++) { at[i * 4] = Math.random() * 2 * R; at[i * 4 + 1] = Math.random() * 2 * R; at[i * 4 + 2] = Math.random() * 6.283; at[i * 4 + 3] = Math.random(); }
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(P.map((_, i) => i % 3 === 1 ? 1 : 0), 3)); g.setAttribute('aT', new THREE.Float32BufferAttribute(T, 1)); g.setIndex(I); g.setAttribute('aAt', new THREE.InstancedBufferAttribute(at, 4)); g.instanceCount = n;
  const uAt = { value: new THREE.Vector3() }, mat = new THREE.MeshLambertMaterial({ color: 0xffffff, side: THREE.DoubleSide });
  mat.onBeforeCompile = sh => { Object.assign(sh.uniforms, { uAt, uWind: windU, uMask: { value: mask }, uBox: { value: new THREE.Vector4(X0, Z0, SX, SZ) } });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aAt; attribute float aT; uniform vec3 uAt; uniform float uWind; uniform sampler2D uMask; uniform vec4 uBox; varying float vT, vR, vDry;\n' + NOISE)
      .replace('#include <begin_vertex>', `vec2 w = uAt.xz + mod(aAt.xy - uAt.xz, ${(2 * R).toFixed(1)}) - ${R.toFixed(1)}; vec2 mk = texture2D(uMask, (w - uBox.xy) / uBox.zw).rg; float rd = mk.r * ${M.toFixed(1)}, edge = length(w - uAt.xz) / ${R.toFixed(1)};
        float inside = step(rd, ${BARRIER.toFixed(1)}), h = mix(0.30 + 0.30 * aAt.w, 0.09 + 0.07 * aAt.w, inside) * (0.6 + 0.8 * rn(w * 0.16));
        h *= step(${(HALF_W + 1.9).toFixed(1)}, rd) * step(0.55, abs(rd - ${BARRIER.toFixed(1)})) * (1.0 - inside * step(0.5, mk.g)) * smoothstep(1.0, 0.72, edge);
        vT = aT; vR = aAt.w; vDry = rn(w * 0.018) * 0.6 + rn(w * 0.07 + 7.0) * 0.4;
        float c1 = cos(aAt.z), s1 = sin(aAt.z); vec3 transformed = vec3(c1 * position.x - s1 * position.z, position.y, s1 * position.x + c1 * position.z) * vec3(1.0 + step(0.001, h) * 0.4, h, 1.4);
        float sway = sin(uWind * 2.1 + w.x * 0.35 + w.y * 0.22) * 0.10 + sin(uWind * 5.3 + aAt.z * 3.0) * 0.03; transformed.xz += sway * aT * aT * h * 1.6; transformed.xz *= step(0.004, h); transformed += vec3(w.x, -0.08, w.y);`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vT, vR, vDry;').replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);')
      .replace('#include <map_fragment>', `{ vec3 g1 = mix(vec3(0.045, 0.085, 0.018), vec3(0.15, 0.24, 0.045), vT), y1 = mix(vec3(0.09, 0.085, 0.03), vec3(0.36, 0.32, 0.13), vT); diffuseColor.rgb = mix(g1, y1, clamp(smoothstep(${th.dry ? '0.05, 0.5' : '0.5, 0.85'}, vDry) + step(0.93, vR) * 0.7, 0.0, 1.0)) * (0.75 + 0.5 * vR)${wet ? ' * 0.7' : ''}; }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      totalEmissiveRadiance += diffuseColor.rgb * vec3(${m.air.map(v => (v * m.env * 1.1).toFixed(3))}) * (0.45 + 0.55 * vT);   // light of the sky (this cheap material does not read the sky picture)
      #if NUM_DIR_LIGHTS > 0
      { float thru = max(dot(normalize(-vViewPosition), directionalLights[0].direction), 0.0); totalEmissiveRadiance += diffuseColor.rgb * directionalLights[0].color * thru * thru * 0.18 * vT; }
      #endif`); };
  mat.customProgramCacheKey = () => 'ultragrass' + m.sky + (th.dry ? 'D' : '') + (wet ? 'W' : ''); mat.addEventListener('dispose', () => mask.dispose());
  const mesh = new THREE.Mesh(g, mat); mesh.name = 'blades'; mesh.frustumCulled = false; mesh.receiveShadow = true; const f = new THREE.Vector3();
  mesh.onBeforeRender = (r, s, cam, geo, used) => { g.instanceCount = used === mat ? n : 0;   // (the shading pass draws everything with its own plain material: the blades would stand in one heap there)
     cam.getWorldDirection(f); f.y = 0; f.normalize(); uAt.value.copy(cam.position).addScaledVector(f, R * 0.72); }; return mesh;
}
