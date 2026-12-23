// Joins still objects that look the same into one, so the phone gets a few big drawing orders in place of many small ones.
import * as THREE from 'three';
export function mergeStill(group) {
  group.updateMatrixWorld(true); const inv = group.matrixWorld.clone().invert(), sets = new Map(), mt = new THREE.Matrix4();
  group.traverse(o => { if (!o.isMesh || o.isInstancedMesh) return; const m = o.material, k = [m.type, m.color?.getHex(), m.roughness, m.side, m.map?.uuid, m.clearcoat, o.castShadow, o.receiveShadow].join(); (sets.get(k) || sets.set(k, []).get(k)).push(o); });
  for (const list of sets.values()) {
    if (list.length < 2) continue; const P = [], N = [], U = [], I = [];
    for (const o of list) { const g = o.geometry.clone().applyMatrix4(mt.multiplyMatrices(inv, o.matrixWorld)), a = g.attributes, base = P.length / 3; for (const v of a.position.array) P.push(v); for (const v of a.normal.array) N.push(v); for (const v of a.uv.array) U.push(v); if (g.index) for (const v of g.index.array) I.push(v + base); else for (let i = 0; i < a.position.count; i++) I.push(i + base); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I);
    const m = new THREE.Mesh(g, list[0].material); m.castShadow = list[0].castShadow; m.receiveShadow = list[0].receiveShadow; for (const o of list) o.removeFromParent(); group.add(m);
  }
}
