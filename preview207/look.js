// (204) The picture's "film": colour curve and sunlit haze, written into the shaders every material already uses.
// No extra pass and no extra memory: the old High / Ultra levels got this look by redrawing the whole screen several times.
import * as THREE from 'three';
export const LOOK = new URLSearchParams(location.search).get('look') !== '0';   // ?look=0: the picture of preview 202, to compare
export const TONE = LOOK ? THREE.CustomToneMapping : THREE.ACESFilmicToneMapping;
if (LOOK) {
  const C = THREE.ShaderChunk;
  // Colours stay true up to 0.76, only the brightest part is rolled off (Khronos neutral), then a light grade: more contrast and colour, cool shadows, warm light.
  C.tonemapping_pars_fragment = C.tonemapping_pars_fragment.replace('vec3 CustomToneMapping( vec3 color ) { return color; }', `
vec3 CustomToneMapping( vec3 color ) {
  color = NeutralToneMapping( color );
  float l = dot( color, vec3( 0.2126, 0.7152, 0.0722 ) );
  color = max( mix( vec3( l ), color, 1.10 ), 0.0 );
  vec3 s = color * color * ( 3.0 - 2.0 * min( color, 1.0 ) );
  color = mix( color, s, 0.32 );
  color *= mix( vec3( 0.93, 0.99, 1.08 ), vec3( 1.03, 1.0, 0.955 ), smoothstep( 0.02, 0.45, l ) );
  return clamp( color, 0.0, 1.0 );
}`);
  // Haze: thin close by, thicker far away, and golden when you look toward the sun.
  C.fog_pars_vertex = C.fog_pars_vertex.replace('varying float vFogDepth;', 'varying float vFogDepth;\n\tvarying vec3 vFogView;');
  C.fog_vertex = C.fog_vertex.replace('vFogDepth = - mvPosition.z;', 'vFogDepth = - mvPosition.z;\n\tvFogView = mvPosition.xyz;');
  C.fog_pars_fragment = C.fog_pars_fragment.replace('varying float vFogDepth;', 'varying float vFogDepth;\n\tvarying vec3 vFogView;');
  C.fog_fragment = `#ifdef USE_FOG
	{ float fogFactor = smoothstep( fogNear, fogFar, vFogDepth );
	  fogFactor = max( fogFactor, 0.34 * ( 1.0 - exp( - vFogDepth * 0.0022 ) ) );
	  vec3 haze = fogColor;
	  #if defined( STANDARD ) && NUM_DIR_LIGHTS > 0
	    float toSun = max( dot( normalize( vFogView ), directionalLights[ 0 ].direction ), 0.0 );
	    haze += directionalLights[ 0 ].color * 0.10 * toSun * toSun * toSun * toSun;
	  #endif
	  gl_FragColor.rgb = mix( gl_FragColor.rgb, haze, fogFactor ); }
#endif`;
}
// Noise for the ground shaders (patches of dry grass, dirt on the kerbs and walls)
export const NOISE = `float rh(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float rn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(rh(i),rh(i+vec2(1,0)),f.x), mix(rh(i+vec2(0,1)),rh(i+vec2(1,1)),f.x), f.y); }`;
/** Dirt and wear on painted concrete (kerbs, walls): patches, tyre marks and a darker foot. */
export function grime(mat, key, code) {
  mat.onBeforeCompile = sh => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vGp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvGp = position;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vGp;\n' + NOISE).replace('#include <color_fragment>', '#include <color_fragment>\n' + code);
  };
  mat.customProgramCacheKey = () => 'grime-' + key;
  return mat;
}
// (205) REAR LIGHTS. None of the car models has lights of its own, so nobody could see a car brake. Two red lamps sit on the real rear surface of each body (found once per model with
// a ray from behind); on a wet road they stretch into two long streaks. Shared pictures and materials; per car one small mesh for the lamps and one for the streaks.
let sg = null; const lampAt = new Map();
function lampParts() {
  const pic = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'), d = x.createImageData(w, h); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const [r, g, b] = f((i / (w - 1) - 0.5) * 2, j / (h - 1)), o = (j * w + i) * 4; d.data[o] = 255 * r; d.data[o + 1] = 255 * g; d.data[o + 2] = 255 * b; d.data[o + 3] = 255; } x.putImageData(d, 0, 0); return new THREE.CanvasTexture(c); };
  const streak = pic(32, 128, (u, v) => { const side = Math.max(0, 1 - u * u), a = side * side * Math.min(1, v * 9) * (1 - v) ** 1.6 * (0.82 + 0.18 * Math.sin(v * 60 + Math.sin(v * 23) * 2)); return [a, a, a]; });
  const lamp = pic(64, 32, (u, w) => { const v = w * 2 - 1, core = Math.max(0, 1 - ((u / 0.42) ** 4 + (v / 0.3) ** 4)), halo = Math.max(0, 1 - Math.hypot(u, v)) ** 2; return [Math.min(1, core + halo * 0.6), core * 0.3 + halo * 0.05, core * 0.22 + halo * 0.03]; });
  const beam = pic(64, 128, (u, v) => { const one = c => Math.exp(-(((u - c * 0.34) / 0.40) ** 2)), edge = Math.max(0, 1 - u * u) ** 1.2, up = Math.min(1, v * 3.2), a = (one(-1) + one(1)) * 0.66 * edge * up * up * (3 - 2 * up) * Math.max(0, 1 - v) ** 1.25; return [Math.min(1, a), Math.min(1, a) * 0.93, Math.min(1, a) * 0.78]; });
  const mat = (map, r, g, b, off) => new THREE.MeshBasicMaterial({ map, color: new THREE.Color(r, g, b), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: off });
  return { lamp: [mat(lamp, 0.8, 0.8, 0.8, -4), mat(lamp, 2.4, 2.2, 2.2, -4)], wet: [mat(streak, 0.55, 0.05, 0.03, -5), mat(streak, 1.5, 0.14, 0.08, -5)], beam: [mat(beam, 0.20, 0.20, 0.20, -5), mat(beam, 0.40, 0.40, 0.40, -5)] };
}
function rearOf(body, key) {
  if (lampAt.has(key)) return lampAt.get(key);
  const b = new THREE.Box3().setFromObject(body), w = b.max.z - b.min.z, h = b.max.y - b.min.y, ray = new THREE.Raycaster(), dir = new THREE.Vector3(1, 0, 0), out = [];
  const hit = (y, z) => { ray.set(new THREE.Vector3(b.min.x - 1, y, z), dir); const r = ray.intersectObject(body, false)[0]; return r && r.point.x < b.min.x + (b.max.x - b.min.x) * 0.3 ? r.point.x : null; };
  for (const s of [-1, 1]) { let best = null; for (const fy of [0.56, 0.62, 0.5, 0.68, 0.44]) { for (const fz of [0.36, 0.31]) { const y = b.min.y + h * fy, z = (b.max.z + b.min.z) / 2 + s * w * fz, x = hit(y, z); if (x != null) { best = [x, y, z]; break; } } if (best) break; } out.push(best || [b.min.x + 0.1, b.min.y + h * 0.55, s * w * 0.34]); }
  const x = Math.min(out[0][0], out[1][0]), y = (out[0][1] + out[1][1]) / 2; out.forEach(o => { o[0] = x; o[1] = y; });   // both sides the same
  lampAt.set(key, out); return out;
}
const quads = (list, map) => { const p = [], ix = []; const uv = []; list.forEach((q, k) => { p.push(...q.flat()); uv.push(...map); const o = k * 4; ix.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); }); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix); return g; };
export function rearLights(root, key) {   // (root stands at the origin, not turned)
  const body = root.inner.getObjectByName('body'); if (!LOOK || !body) return;
  sg ||= lampParts(); root.updateMatrixWorld(true); const at = rearOf(body, key), x0 = Math.min(at[0][0], at[1][0]);
  const l = new THREE.Mesh(quads(at.map(([x, y, z]) => [[x - 0.05, y + 0.17, z - 0.34], [x - 0.05, y + 0.17, z + 0.34], [x - 0.05, y - 0.17, z - 0.34], [x - 0.05, y - 0.17, z + 0.34]]), [0, 1, 1, 1, 0, 0, 1, 0]), sg.lamp[0]);
  const w = new THREE.Mesh(quads(at.map(([, , z]) => [[0, 0, z - 0.26], [0, 0, z + 0.26], [-1, 0, z - 0.36], [-1, 0, z + 0.36]]), [0, 1, 1, 1, 0, 0, 1, 0]), sg.wet[0]);
  l.name = 'rearlamps'; w.name = 'wetlights'; l.renderOrder = 4; w.renderOrder = 3; w.position.set(x0 + 0.3, 0.085, 0); l.visible = w.visible = false;
  root.inner.worldToLocal(l.position.set(0, 0, 0)); root.inner.add(l); root.add(w); root.lamps = l; root.wet = w;
  const x1 = new THREE.Box3().setFromObject(body).max.x, b = new THREE.Mesh(quads([[[0, 0, -1.7], [0, 0, 1.7], [25, 0, -4.6], [25, 0, 4.6]]], [0, 1, 1, 1, 0, 0, 1, 0]), sg.beam[0]);   // headlight pool on the road
  b.name = 'headpool'; b.renderOrder = 3; b.position.set(x1 - 0.1, 0.085, 0); b.visible = false; root.add(b); root.beam = b;
}
/** lamps, streaks and headlight pool of one car; pool: 0 = off (day), 1 = rain, 2 = night */
export function rearStep(root, dim, rain, brake, pool = 0) {
  const l = root.lamps, w = root.wet; if (!l) return; const k = brake ? 1 : 0;
  l.visible = dim || brake; l.material = sg.lamp[k]; w.visible = rain; if (rain) { w.material = sg.wet[k]; w.scale.x = brake ? 7.5 : 5; }
  const b = root.beam; b.visible = pool > 0; if (pool) b.material = sg.beam[pool - 1];
}
export function rearFree(root) { for (const m of [root.lamps, root.wet, root.beam]) if (m) { m.removeFromParent(); m.geometry.dispose(); } root.lamps = root.wet = root.beam = null; }
// A soft dark patch under each car: the light that cannot get under the body. (Real ambient occlusion redraws the scene; this is one small quad per car.)
let cs = null;
export function contactShadow(root) {
  if (!LOOK) return null;
  if (!cs) {
    const c = document.createElement('canvas'); c.width = 128; c.height = 64; const x = c.getContext('2d'), d = x.createImageData(128, 64);
    for (let j = 0; j < 64; j++) for (let i = 0; i < 128; i++) {
      const u = Math.max(0, (Math.abs(i / 127 - 0.5) * 2 - 0.62) / 0.38), v = Math.max(0, (Math.abs(j / 63 - 0.5) * 2 - 0.42) / 0.58), k = Math.max(0, 1 - Math.hypot(u, v));
      d.data[(j * 128 + i) * 4 + 3] = 215 * k * k * (3 - 2 * k);
    }
    x.putImageData(d, 0, 0);
    cs = { geo: new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), mat: new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, toneMapped: false }) };
  }
  const b = new THREE.Box3().setFromObject(root.inner), m = new THREE.Mesh(cs.geo, cs.mat);
  m.name = 'contact'; m.scale.set((b.max.x - b.min.x) * 1.16, 1, (b.max.z - b.min.z) * 1.36); m.position.set((b.max.x + b.min.x) / 2, 0.075, (b.max.z + b.min.z) / 2); m.renderOrder = 2;
  root.add(m); root.contact = m; return m;
}
