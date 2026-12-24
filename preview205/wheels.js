// (205) WHEELS: tyre, rim, brake disc and the spoke picture of one wheel are one shape with one material per car: 4 drawings instead of 24.
// While a wheel turns fast its spokes blur into a disc, as a camera sees it.
import * as THREE from 'three';

let rimTex = null;
function rimPicture() {   // the alloy: a ring, five spokes, a hub, drawn once
  if (rimTex) return rimTex;
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
  x.translate(64, 64); x.strokeStyle = '#d5dae3'; x.fillStyle = '#d5dae3'; x.lineWidth = 9; x.beginPath(); x.arc(0, 0, 58, 0, 7); x.stroke();
  for (let i = 0; i < 5; i++) { x.rotate(Math.PI * 2 / 5); x.beginPath(); x.moveTo(-9, 0); x.lineTo(-5, -57); x.lineTo(5, -57); x.lineTo(9, 0); x.fill(); }
  x.beginPath(); x.arc(0, 0, 17, 0, 7); x.fill(); x.fillStyle = '#2a2f3a'; x.beginPath(); x.arc(0, 0, 7, 0, 7); x.fill();
  rimTex = new THREE.CanvasTexture(c); rimTex.colorSpace = THREE.SRGBColorSpace; return rimTex;
}
export const isRimPicture = t => t === rimTex;

/** parts: [{ geo, mat, dz }] of one wheel, each around its own centre; side: +1 / -1 = which way the outside looks */
export function wheelGeometry(parts, side) {
  const P = [], M = [], C = [], U = [], W = [], v = new THREE.Vector3(); let R = 0, out = 0;   // position, normal, colour, picture, (roughness, metalness, 1 = spoke picture)
  for (const { geo, mat, dz } of parts) {
    const p = geo.attributes.position, n = geo.attributes.normal, ix = geo.index, count = ix ? ix.count : p.count;
    for (let k = 0; k < count; k++) { const i = ix ? ix.getX(k) : k; v.fromBufferAttribute(p, i); P.push(v.x, v.y, v.z + dz); v.fromBufferAttribute(n, i); M.push(v.x, v.y, v.z); C.push(mat.color.r, mat.color.g, mat.color.b); U.push(0.5, 0.5); W.push(mat.roughness, mat.metalness, 0); }   // (0.5, 0.5 = the hub: a solid spot, so the shadow keeps the tyre)
    geo.computeBoundingBox(); const b = geo.boundingBox; R = Math.max(R, (b.max.y - b.min.y) / 2); out = Math.max(out, side * ((side > 0 ? b.max.z : b.min.z) + dz));
  }
  { const r = R * 0.745, z = side * (out + 0.012);   // one alloy that fills the opening of the tyre, in front of the dark rim (there were three, one inside the other, and the rim cut through them)
    const quad = [[-1, -1], [1, -1], [1, 1], [-1, 1]]; for (const [order, nz] of [[[0, 1, 2, 0, 2, 3], 1], [[0, 2, 1, 0, 3, 2], -1]]) for (const q of order) { const [a, e] = quad[q]; P.push(a * r, e * r, z); M.push(0, 0, nz); C.push(1, 1, 1); U.push((a + 1) / 2, (e + 1) / 2); W.push(0.38, 0.55, 1); }
  }
  const g = new THREE.BufferGeometry(), set = (name, a, n) => g.setAttribute(name, new THREE.Float32BufferAttribute(a, n)); set('position', P, 3); set('normal', M, 3); set('color', C, 3); set('uv', U, 2); set('aW', W, 3);
  g.computeBoundingBox(); g.computeBoundingSphere(); return g;
}

/** one for each car: its uniform `blur` = how far the wheel turns while the picture is taken (radians) */
export function wheelMaterial() {
  const m = new THREE.MeshStandardMaterial({ map: rimPicture(), alphaTest: 0.5, vertexColors: true, name: 'wheel' }), blur = m.userData.blur = { value: 0 };
  m.onBeforeCompile = sh => { sh.uniforms.uBlur = blur;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aW; varying vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = aW;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vW; uniform float uBlur;').replace('#include <map_fragment>', `
      { vec4 t = texture2D(map, vMapUv); vec2 dx = dFdx(vMapUv), dy = dFdy(vMapUv);
        if (vW.z > 0.5) {
          if (uBlur > 0.02) { vec2 q = vMapUv - 0.5; vec4 s = vec4(0.0);   // the spokes, smeared round the hub
            for (int i = 0; i < 18; i++) { float a = ((float(i) + 0.5) / 18.0 - 0.5) * uBlur, c = cos(a), n = sin(a); vec4 k = textureGrad(map, mat2(c, n, -n, c) * q + 0.5, dx, dy); s += vec4(k.rgb * k.a, k.a); }
            s /= 18.0; t = vec4(s.rgb + vec3(0.012) * (1.0 - s.a), mix(t.a, 1.0 - step(0.485, length(q)), smoothstep(0.02, 0.3, uBlur))); }
          diffuseColor *= t; } }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vW.x;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vW.y;'); };
  m.customProgramCacheKey = () => 'wheel'; return m;
}
const FULL = Math.PI * 2 / 5;   // one spoke to the next: more cannot be seen
export const setBlur = (m, turn) => { if (m) m.userData.blur.value = Math.min(FULL, Math.abs(turn) / 100); };   // turn: radians per second, the shutter is open for 1/100 s
