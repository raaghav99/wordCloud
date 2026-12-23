// (205) the concrete wall takes damage. The wall is one big shape with 20 points per piece of track and side; a hit piece is taken out of it and drawn again in fine steps, pushed out, with a broken
// top edge and bare concrete. Only for the eye: the wall still stops the car. At most MAX pieces are broken at a time (the oldest one is whole again), so the memory stays small.
import * as THREE from 'three';
const hash = n => { const v = Math.sin(n * 127.1) * 43758.5453; return v - Math.floor(v); };
const PROFILE = [[0, 0], [0.2, 0.32], [0.3, 1.02], [0.36, 1.1], [0.62, 1.1], [0.8, 0]], STEPS = 16, MAX = 24, STONES = 90;
const chunk = (() => { const g = new THREE.IcosahedronGeometry(0.62, 0), a = g.attributes.position; for (let k = 0; k < a.count; k++) { const h = 0.62 + 0.75 * hash(Math.round(a.getX(k) * 9) * 3 + Math.round(a.getY(k) * 9) * 7 + Math.round(a.getZ(k) * 9) * 13); a.setXYZ(k, a.getX(k) * h * 1.25, a.getY(k) * h * 0.8, a.getZ(k) * h); } g.computeVertexNormals(); return g; })(), stoneMat = new THREE.MeshStandardMaterial({ color: 0x77736c, roughness: 0.95 });
let R = null;   // { wall, group, pts, nors, N, off, broken: Map(key → { hits, mesh }), stones, head }
export function railReady(wall, group, pts, nors, N, off) { R = { wall, group, pts, nors, N, off, broken: new Map(), posts: new Map(), stones: null, head: 0 }; }
export const railGone = () => { R = null; };
export const railState = () => R && { broken: R.broken.size, stones: R.stones ? R.stones.count : 0 };
function show(key, on) {   // the piece in the big wall: its 10 triangles fold to nothing, or come back
  const ix = R.wall.geometry.index, a = ix.array, from = key * 30, v0 = key * 20, side = key % 2 ? [0, 2, 1, 2, 3, 1] : [0, 1, 2, 2, 1, 3];
  for (let k = 0; k < 5; k++) for (let q = 0; q < 6; q++) a[from + k * 6 + q] = on ? v0 + k * 4 + side[q] : v0;
  ix.addUpdateRange(from, 30); ix.needsUpdate = true;
  // the steel post in this piece or at its end goes with it
  const P = R.group.getObjectByName('railposts'); if (P) for (const i of [key >> 1, ((key >> 1) + 1) % R.N]) if (i % 7 === 0) { const n = (i / 7) * 2 + key % 2, m = P.instanceMatrix.array; if (on) { if (R.posts.has(n)) { m[n * 16 + 13] = R.posts.get(n); R.posts.delete(n); } } else if (!R.posts.has(n)) { R.posts.set(n, m[n * 16 + 13]); m[n * 16 + 13] = -5; } P.instanceMatrix.needsUpdate = true; }
}
function heal(key) { const b = R.broken.get(key); if (!b) return; show(key, true); R.group.remove(b.mesh); b.mesh.geometry.dispose(); R.broken.delete(key); }
export function railWhole() { if (!R) return; for (const k of [...R.broken.keys()]) heal(k); if (R.stones) R.stones.count = 0; R.head = 0; }
function shape(key, b) {
  const i = key >> 1, s = key % 2 ? -1 : 1, j = (i + 1) % R.N, A = R.pts[i], B = R.pts[j], na = R.nors[i], nb = R.nors[j], len = Math.hypot(B.x - A.x, B.z - A.z), pos = [], col = [], idx = [];
  const src = R.wall.geometry.attributes.color, c0 = [src.getX(key * 20), src.getY(key * 20), src.getZ(key * 20)], raw = [0.50, 0.47, 0.43]; let v = 0;
  const deep = u => { let d = 0; for (const h of b.hits) d = Math.max(d, h.d * Math.exp(-(((u * len - h.at) / h.w) ** 2))); return d; };
  for (let k = 0; k < PROFILE.length - 1; k++) { for (let q = 0; q <= STEPS; q++) { const u = q / STEPS, edge = Math.round((i + u) * STEPS), D = deep(u), r = hash(edge), x = A.x + (B.x - A.x) * u, z = A.z + (B.z - A.z) * u, nx = na.x + (nb.x - na.x) * u, nz = na.z + (nb.z - na.z) * u;
    for (const [o, y] of [PROFILE[k], PROFILE[k + 1]]) { const h = y / 1.1, out = o + D * (0.25 + 0.75 * h) * (0.85 + 0.3 * hash(edge + y * 7)), low = y - Math.max(0, D - 0.12) * h * (0.5 + 1.1 * r), bare = Math.min(1, D * 3.2 * (0.4 + 0.9 * hash(edge * 3 + k)));
      pos.push(x + nx * s * (R.off + out), Math.max(0, low), z + nz * s * (R.off + out)); for (let m = 0; m < 3; m++) col.push(c0[m] + (raw[m] - c0[m]) * bare); } }
    for (let q = 0; q < STEPS; q++) { const a = v + q * 2; if (s > 0) idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); else idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } v += (STEPS + 1) * 2; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
// a hit at (x, z) near piece i of the track, on side s (1 or -1), with this speed into the wall (m/s). Returns how deep it went, 0 = the wall held
export function railHit(x, z, i, s, speed) {
  if (!R || speed < 5) return 0;
  const d = Math.min(0.8, 0.08 + (speed - 5) * 0.034), w = 0.5 + d * 1.6;
  for (const e of [-1, 0, 1]) { const p = (i + e + R.N) % R.N, A = R.pts[p], B = R.pts[(p + 1) % R.N], len = Math.hypot(B.x - A.x, B.z - A.z), at = ((x - A.x) * (B.x - A.x) + (z - A.z) * (B.z - A.z)) / len; if (at < -2.2 * w || at > len + 2.2 * w) continue;
    const key = p * 2 + (s > 0 ? 0 : 1); let b = R.broken.get(key);
    if (b) { R.broken.delete(key); R.group.remove(b.mesh); b.mesh.geometry.dispose(); } else { while (R.broken.size >= MAX) heal(R.broken.keys().next().value); b = { hits: [] }; show(key, false); }
    b.hits.push({ at, d, w }); if (b.hits.length > 6) b.hits.shift();
    b.mesh = new THREE.Mesh(shape(key, b), R.wall.material); b.mesh.name = 'railbroken'; b.mesh.castShadow = b.mesh.receiveShadow = true; R.group.add(b.mesh); R.broken.set(key, b); }
  if (d > 0.2) {   // stones that stay at the foot of the wall
    if (!R.stones) { R.stones = new THREE.InstancedMesh(chunk, stoneMat, STONES); R.stones.name = 'railstones'; R.stones.count = 0; R.stones.frustumCulled = false; R.stones.castShadow = true; R.group.add(R.stones); }
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), n = R.nors[i], t = { x: -n.z, z: n.x };
    for (let k = 0; k < 4 + d * 8; k++) { const f = 0.08 + Math.random() * Math.random() * 0.3, a = (Math.random() - 0.5) * 5, o = -0.2 - Math.random() * Math.random() * 2.6; q.setFromEuler(e.set(Math.random() * 6, Math.random() * 6, Math.random() * 6)); m.compose(new THREE.Vector3(x + t.x * a + n.x * s * o, f * 0.35, z + t.z * a + n.z * s * o), q, new THREE.Vector3(f, f, f)); R.stones.setMatrixAt(R.head, m); R.head = (R.head + 1) % STONES; R.stones.count = Math.max(R.stones.count, R.head || STONES); }
    R.stones.instanceMatrix.needsUpdate = true; }
  return d;
}
export const railChunk = () => { const o = new THREE.Mesh(chunk, stoneMat), f = 0.12 + Math.random() * 0.3; o.scale.setScalar(f); return o; };   // one that flies (the game moves it and takes it away)
