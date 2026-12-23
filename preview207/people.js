// (205) Spectators with human proportions, made here from rounded tubes (no download). One body for the fence (about 270 triangles) and a light one for the stands.
// Every person has their own shirt, trousers, skin, hair or cap; all of it sits in instance attributes, so a whole block of people is one draw call.
import * as THREE from 'three';
const SHIRT = [0xf2f2ee, 0xe8e6df, 0x23304d, 0x2b2d33, 0xb3262a, 0x2f5f9e, 0x7c8794, 0xd9b13b, 0x3f6b4a, 0xc7683a, 0x8fb4cf, 0x5b3a57, 0xd8d2c4, 0x1d1f24, 0xa9343a];
const SKIN = [0xe6b594, 0xd29c74, 0xb37a50, 0x8a5a3a, 0x5f3c28, 0xeec3a5], PANTS = [0x2c3a55, 0x3a4a68, 0x24262b, 0x6d6452, 0x8b8371, 0x43464d, 0xb9ad94], HAIR = [0x1a1512, 0x2b1d14, 0x4a3220, 0x7a5a36, 0x8d8983, 0x120f0e];
// what a vertex wears: 0 trousers, 1 shirt, 2 skin, 3 hair or cap, 4 shoes
function body(fine) {
  const pos = [], nor = [], part = [], wear = [], idx = [];
  // rings: [x, y, z, rx, rz, wear]; smooth all round; the last ring is closed
  const tube = (rings, sides, p, close = true) => {
    const b = pos.length / 3; rings.forEach(([x, y, z, rx, rz, w], k) => { const a = rings[Math.max(0, k - 1)], c = rings[Math.min(rings.length - 1, k + 1)], dy = c[1] - a[1], dr = (c[3] - a[3]), l = Math.hypot(dy, dr) || 1;
      for (let i = 0; i < sides; i++) { const t = (i + 0.5) / sides * Math.PI * 2, cs = Math.cos(t), sn = Math.sin(t); pos.push(x + cs * rx, y, z + sn * rz); const nx = cs * Math.abs(dy) / l, nz = sn * Math.abs(dy) / l, ny = -dr * Math.sign(dy || 1) / l; nor.push(nx, ny, nz); part.push(p); wear.push(w); } });
    const up = rings[rings.length - 1][1] > rings[0][1];
    for (let k = 0; k + 1 < rings.length; k++) for (let i = 0; i < sides; i++) { const j = (i + 1) % sides, A = b + k * sides + i, B = b + k * sides + j, C = A + sides, D = B + sides; if (up) idx.push(A, C, B, B, C, D); else idx.push(A, B, C, B, D, C); }
    if (close) { const e = b + (rings.length - 1) * sides; for (let i = 1; i + 1 < sides; i++) if (up) idx.push(e, e + i + 1, e + i); else idx.push(e, e + i, e + i + 1); }
  };
  const n = fine ? 7 : 5;
  for (const s of [1, -1]) {
    tube(fine ? [[s * .1, .9, 0, .088, .095, 0], [s * .1, .5, .01, .062, .068, 0], [s * .105, .1, 0, .05, .055, 0]] : [[s * .1, .9, 0, .088, .095, 0], [s * .105, .06, 0, .05, .06, 0]], n, s > 0 ? 0 : 1, false);
    if (fine) tube([[s * .105, .0, .04, .055, .13, 4], [s * .105, .07, .035, .05, .12, 4], [s * .105, .12, .0, .045, .06, 4]], 6, s > 0 ? 0 : 1);
    const a = s > 0 ? 3 : 4;   // the arm hangs from the shoulder; the shader lifts it
    tube(fine ? [[s * .2, 1.45, 0, .055, .06, 1], [s * .225, 1.2, 0, .05, .055, 1], [s * .228, 1.17, 0, .036, .038, 2], [s * .235, .92, .02, .028, .03, 2], [s * .235, .8, .03, .032, .04, 2]] : [[s * .2, 1.45, 0, .058, .06, 1], [s * .225, 1.18, 0, .048, .05, 1], [s * .235, .82, .02, .032, .036, 2]], fine ? 6 : 4, a);
  }
  tube(fine ? [[0, .84, 0, .165, .11, 0], [0, .93, 0, .17, .115, 1], [0, 1.12, 0, .165, .11, 1], [0, 1.34, 0, .2, .12, 1], [0, 1.47, 0, .165, .09, 1], [0, 1.51, 0, .06, .055, 2]] : [[0, .86, 0, .165, .11, 1], [0, 1.32, 0, .2, .12, 1], [0, 1.5, 0, .1, .07, 1]], fine ? 9 : 6, 2);
  // head: chin to crown; hair (or a cap) is a slightly larger shell over the top and back
  tube(fine ? [[0, 1.49, 0, .05, .05, 2], [0, 1.55, .01, .06, .07, 2], [0, 1.62, .01, .077, .095, 2], [0, 1.7, .005, .08, .1, 2], [0, 1.76, 0, .06, .075, 2]] : [[0, 1.5, 0, .05, .05, 2], [0, 1.6, .01, .078, .095, 2], [0, 1.7, 0, .078, .095, 2]], fine ? 9 : 6, 5);
  tube(fine ? [[0, 1.6, -.028, .083, .085, 3], [0, 1.7, -.014, .09, .104, 3], [0, 1.765, -.008, .07, .085, 3], [0, 1.795, -.005, .03, .04, 3]] : [[0, 1.62, -.025, .086, .088, 3], [0, 1.72, -.012, .088, .1, 3], [0, 1.79, 0, .04, .05, 3]], fine ? 9 : 6, 5);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('aPart', new THREE.Float32BufferAttribute(part, 1)); g.setAttribute('aWear', new THREE.Float32BufferAttribute(wear, 1)); g.setIndex(idx); return g;
}
const mats = {};
/** One material for everybody; `time` is the shared clock of the crowd. Movement is all in the vertex shader. */
function personMat(time, fine) {
  if (mats[fine]) return mats[fine];
  const m = mats[fine] = new THREE.MeshStandardMaterial({ roughness: 0.9 }); m.name = 'people';
  m.onBeforeCompile = sh => {
    sh.uniforms.uTime = time;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
uniform float uTime; attribute float aPart, aWear; attribute vec3 aSkin, aPants, aHair; varying vec3 vWear; varying vec3 vBody;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
  { float ph = instanceMatrix[3].x * 0.71 + instanceMatrix[3].z * 1.37, r1 = fract(ph * 0.37), r2 = fract(ph * 1.93), sp = 2.6 + r1 * 2.2;
    vWear = aWear < 0.5 ? aPants : aWear < 1.5 ? vec3(-1.0) : aWear < 2.5 ? aSkin : aWear < 3.5 ? aHair : vec3(0.035);
    vBody = aPart > 4.5 && aWear < 2.5 ? position : vec3(0.0, 0.0, -1.0);
    float cheer = step(0.62, r2), up = max(0.0, sin(uTime * sp + ph)), y = position.y;
    if (aPart > 2.5 && aPart < 4.5) {   // arms: one in three throws them up, one in five holds them up (a phone, a scarf), the rest let them hang
      float s = aPart < 3.5 ? 1.0 : -1.0; vec3 piv = vec3(s * 0.19, 1.43, 0.0), d = transformed - piv;
      float hold = step(0.42, r2) * (1.0 - cheer), ang = s * (0.1 + 0.06 * sin(uTime * sp * 0.6 + ph) + cheer * (0.5 + up * 2.0)), fw = hold * (1.9 + 0.1 * sin(uTime + ph)), cf = cos(fw), sf = sin(fw), cs = cos(ang), sn = sin(ang);
      d = vec3(d.x, d.y * cf + d.z * sf, d.z * cf - d.y * sf);
      transformed = piv + vec3(d.x * cs - d.y * sn, d.x * sn + d.y * cs, d.z);
    }
    transformed.y += cheer * up * 0.13;
    float lean = smoothstep(0.0, 1.7, y); transformed.x += sin(uTime * sp * 0.4 + ph) * 0.035 * lean; transformed.z += sin(uTime * 0.7 + ph * 2.0) * 0.02 * lean;
  }`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWear; varying vec3 vBody;').replace('#include <color_fragment>', `
  { vec3 shirt = vec3(1.0);
    #ifdef USE_INSTANCING_COLOR
      shirt = vColor.rgb;
    #elif defined( USE_COLOR ) || defined( USE_COLOR_ALPHA )
      shirt = vColor.rgb;
    #endif
    diffuseColor.rgb = vWear.x < 0.0 ? shirt : vWear;
    ${fine ? `if (vBody.z > 0.06) { vec2 e = vec2(abs(vBody.x) - 0.031, vBody.y - 1.665); diffuseColor.rgb *= 1.0 - 0.8 * smoothstep(0.013, 0.007, length(e * vec2(0.8, 1.3)));   // eyes, mouth
      diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.72, 0.42, 0.4), smoothstep(0.007, 0.003, abs(vBody.y - 1.592)) * smoothstep(0.03, 0.022, abs(vBody.x))); }` : ''}
  }`);
  };
  m.customProgramCacheKey = () => 'people-' + fine; return m;
}
const geos = {};
/** list: [{ x, y, z, rot (the way they look), sc, seed 0..1 }] -> one mesh for everybody in it */
export function peopleMesh(list, time, fine) {
  const base = geos[fine] ||= body(fine), g = new THREE.BufferGeometry(); g.setIndex(base.index); for (const k in base.attributes) g.setAttribute(k, base.attributes[k]);
  const n = list.length, mesh = new THREE.InstancedMesh(g, personMat(time, fine), n), at = { aSkin: new Float32Array(n * 3), aPants: new Float32Array(n * 3), aHair: new Float32Array(n * 3) };
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), c = new THREE.Color(), up = new THREE.Vector3(0, 1, 0), r = (s, k) => { const v = Math.sin(s * 9173.3 + k * 78.233) * 43758.5453; return v - Math.floor(v); }, pick = (a, v) => a[Math.floor(v * a.length)];
  list.forEach((p, k) => {
    const s = p.seed, h = p.sc * (0.93 + 0.13 * r(s, 1)), w = h * (0.94 + 0.2 * r(s, 2));
    m4.compose(new THREE.Vector3(p.x, p.y, p.z), q.setFromAxisAngle(up, p.rot), new THREE.Vector3(w, h, w)); mesh.setMatrixAt(k, m4); mesh.setColorAt(k, c.setHex(pick(SHIRT, r(s, 3))));
    c.setHex(pick(SKIN, r(s, 4))).toArray(at.aSkin, k * 3); c.setHex(pick(PANTS, r(s, 5))).toArray(at.aPants, k * 3); c.setHex(r(s, 6) < 0.3 ? pick(SHIRT, r(s, 7)) : pick(HAIR, r(s, 7))).toArray(at.aHair, k * 3);
  });
  for (const k in at) g.setAttribute(k, new THREE.InstancedBufferAttribute(at[k], 3));
  mesh.name = 'people'; mesh.computeBoundingSphere(); return mesh;
}

// (205) Shadows of the people by the fence. The sun's shadow map only covers the ground near the car, so each person gets one flat quad on the ground that points away from the sun,
// with legs, body and head drawn in the shader (soft towards the head). In rain and at night it is a soft patch around the feet. One draw call per group of people.
const sunU = { uSun: { value: new THREE.Vector4(0.6, 0.4, 0, 0) } }; let shGeo = null, shMat = null;
/** x, z: where the shadows point (metres per metre of height); soft: 1 = no direct sun; k: how dark */
export function setPeopleSun(x, z, soft, k) { const l = Math.hypot(x, z), m = l > 2.2 ? 2.2 / l : 1; sunU.uSun.value.set(x * m, z * m, soft, k); }
export function peopleShadows(list) {
  if (!shGeo) {
    shGeo = new THREE.BufferGeometry(); shGeo.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, -1, 0, 1, 1, 0, 1], 3)); shGeo.setIndex([0, 1, 2, 1, 3, 2]);
    shMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, uniforms: sunU,
      vertexShader: `uniform vec4 uSun; varying vec2 vP; varying float vFar;
        void main() { float h = instanceMatrix[1].y * 1.75, l = length(uSun.xy); vec2 d = l > 0.001 ? uSun.xy / l : vec2(1.0, 0.0), s = vec2(-d.y, d.x); float len = uSun.z > 0.5 ? 1.1 : max(0.5, l * h);
          vec2 o = s * position.x * (uSun.z > 0.5 ? 0.55 : 0.42) + d * (uSun.z > 0.5 ? (position.z - 0.5) * len : position.z * len - 0.08);
          vP = vec2(position.x, position.z); vec4 v = viewMatrix * vec4(instanceMatrix[3].xyz + vec3(o.x, 0.02, o.y), 1.0); vFar = 1.0 - smoothstep(60.0, 110.0, -v.z); gl_Position = projectionMatrix * v; }`,
      fragmentShader: `uniform vec4 uSun; varying vec2 vP; varying float vFar;
        void main() { float a; if (uSun.z > 0.5) a = pow(max(0.0, 1.0 - length(vec2(vP.x, vP.y * 2.0 - 1.0))), 1.4);
          else { float y = vP.y, x = abs(vP.x), b = 0.1 + 0.22 * y, legs = smoothstep(b, -b, abs(x - 0.26) - 0.16) * smoothstep(0.52, 0.42, y), body = smoothstep(b, -b, x - 0.52) * smoothstep(0.4, 0.5, y) * smoothstep(0.88, 0.8, y), head = smoothstep(1.0 + b, 1.0 - b, length(vec2(x / 0.27, (y - 0.9) / 0.085)));
            a = max(max(legs, body), head) * (1.0 - 0.35 * y); }
          a *= uSun.w * vFar; if (a < 0.01) discard; gl_FragColor = vec4(0.0, 0.0, 0.0, a); }` });
  }
  const g = new THREE.BufferGeometry(); g.setIndex(shGeo.index); g.setAttribute('position', shGeo.attributes.position);
  const m = new THREE.InstancedMesh(g, shMat, list.length), m4 = new THREE.Matrix4(); list.forEach((p, k) => m.setMatrixAt(k, m4.makeScale(p.sc, p.sc, p.sc).setPosition(p.x, p.y, p.z)));
  m.name = 'peopleshadow'; m.renderOrder = 2; m.computeBoundingSphere(); m.boundingSphere.radius += 4; return m;
}
