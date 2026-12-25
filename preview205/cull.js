// (205) One drawing for things that stand all round the track (people, flags, their shadows): the instances are sorted into squares, and only the squares in view are put into the buffers.
// Asked right before each picture; the buffers change only when a square comes into view or leaves it.
import * as THREE from 'three';
import { reach } from './smooth.js?v=537';
let views = [];
export const cullReset = () => { views = []; };
/** mesh: an InstancedMesh with everybody in it; cell: size of a square in metres; pad: how far the shader may move a point (metres) */
export function cull(mesh, cell, pad = 1) {
  const n = mesh.count, M = mesh.instanceMatrix.array, squares = new Map(); for (let k = 0; k < n; k++) { const key = Math.floor(M[k * 16 + 12] / cell) + ',' + Math.floor(M[k * 16 + 14] / cell); if (!squares.has(key)) squares.set(key, []); squares.get(key).push(k); }
  const order = [...squares.values()].flat(), attrs = [mesh.instanceMatrix, mesh.instanceColor, ...Object.values(mesh.geometry.attributes).filter(a => a.isInstancedBufferAttribute)].filter(Boolean);
  const all = attrs.map(a => { const w = a.itemSize, full = new a.array.constructor(n * w); order.forEach((k, i) => { for (let j = 0; j < w; j++) full[i * w + j] = a.array[k * w + j]; }); a.setUsage(THREE.DynamicDrawUsage); return { a, w, full }; });
  mesh.geometry.computeBoundingSphere(); const b = mesh.geometry.boundingSphere, reach = b.center.length() + b.radius, F = all[0].full; let start = 0;
  const cells = [...squares.values()].map(l => { const c = new THREE.Vector3(), end = start + l.length; for (let i = start; i < end; i++) c.x += F[i * 16 + 12], c.y += F[i * 16 + 13], c.z += F[i * 16 + 14]; c.divideScalar(l.length); let r = 0;
    for (let i = start; i < end; i++) { const o = i * 16, s = Math.max(Math.hypot(F[o], F[o + 1], F[o + 2]), Math.hypot(F[o + 4], F[o + 5], F[o + 6]), Math.hypot(F[o + 8], F[o + 9], F[o + 10])); r = Math.max(r, Math.hypot(F[o + 12] - c.x, F[o + 13] - c.y, F[o + 14] - c.z) + reach * s); }
    const q = { start, end, seen: false, sphere: new THREE.Sphere(c, r + pad) }; start = end; return q; });
  mesh.frustumCulled = false; mesh.count = 0; mesh.visible = false; mesh.userData.picked = true; mesh.userData.everybody = F;   // (F: every matrix, for tests)
  views.push({ mesh, cells, all }); return mesh;
}
/** fr: what the camera sees */
export function cullView(fr, cam) {
  for (const V of views) {
    const R = reach(/^people/.test(V.mesh.name) ? 'people' : 'extra'), all = R === Infinity, near = c => R >= 0 && c.sphere.center.distanceTo(cam.position) - c.sphere.radius < (c.seen ? R + 8 : R);   // (a weak processor: only the near ones)
    let dirty = false; for (const c of V.cells) { const s = fr.intersectsSphere(c.sphere) && (all || near(c)); if (s !== c.seen) { c.seen = s; dirty = true; } } if (!dirty) continue;
    let n = 0; for (const c of V.cells) if (c.seen) { for (const { a, w, full } of V.all) a.array.set(full.subarray(c.start * w, c.end * w), n * w); n += c.end - c.start; }
    V.mesh.count = n; V.mesh.visible = n > 0; for (const { a, w } of V.all) { a.clearUpdateRanges(); if (n) { a.addUpdateRange(0, n * w); a.needsUpdate = true; } }
  }
}
