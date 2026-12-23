// (preview 201) A motel beside the track, and the driver of the open-wheel car. world.js calls plant() while it builds a track.
import * as THREE from 'three';
import { GLTFLoader } from '../preview202/vendor/loaders/GLTFLoader.js';

const files = {};
const load = name => (files[name] ||= new Promise((ok, no) => new GLTFLoader().load(`../preview202/assets/scn-${name}.glb`, g => ok(g.scene), undefined, no))
  .catch(e => { delete files[name]; console.error('scenery ' + name, e); return null; }));

// one motel, a little way past the start; adds a keep-out circle so no tree stands in it
export function plant(o, keepOut) {
  if (o.theme.deco !== 'forest' || o.theme.scene) return;   // (the motel stands in the valley only)
  const { pts, nors, N, BARRIER } = o, mine = o.group, off = BARRIER + 22;
  let spot = null;
  for (let k = 0; k < N / 2 && !spot; k += 3) for (const side of [1, -1]) {
    const i = (Math.round(N * 0.08) + k) % N, x = pts[i].x + nors[i].x * side * off, z = pts[i].z + nors[i].z * side * off;
    if (pts.some(p => (p.x - x) ** 2 + (p.z - z) ** 2 < (off - 2) ** 2) || keepOut.some(([kx, kz, kr]) => (kx - x) ** 2 + (kz - z) ** 2 < (kr + 14) ** 2)) continue;
    spot = [x, z, Math.atan2(-nors[i].x * side, -nors[i].z * side)]; keepOut.push([x, z, 22]); break;
  }
  if (!spot) return;
  load('motel').then(m => {
    if (!m || !mine.parent) return;
    const g = m.clone(true);
    g.traverse(q => { if (!q.isMesh) return; q.geometry = q.geometry.clone(); q.material = q.material.clone(); q.material.flatShading = true;
      const n = q.material.name; if (n.endsWith('_light') && n !== 'no_light') { q.material.emissive.copy(q.material.color); q.material.emissiveIntensity = 1.6; } });
    g.position.set(spot[0], 0, spot[1]); g.rotation.y = spot[2]; mine.add(g);
  });
}

// ---------- the driver of the open-wheel car ----------
// Ion X has its canopy painted into the body: cut those triangles out into their own see-through mesh, then seat a driver under it.
export function openCockpit(model) {
  let body = null; model.traverse(o => { if (o.isMesh && o.name === 'body') body = o; });
  if (!body || !body.material.map) return;
  model.updateMatrixWorld(true);
  const geo = body.geometry, pos = geo.attributes.position, uv = geo.attributes.uv, index = geo.index, img = body.material.map.image;
  if (!index || !uv || !img) return;
  const cv = document.createElement('canvas'); cv.width = cv.height = 256; const x = cv.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0, 256, 256);
  const px = x.getImageData(0, 0, 256, 256).data, flip = body.material.map.flipY, keep = [], glass = [], v = new THREE.Vector3(), inv = model.matrixWorld.clone().invert(), M = inv.multiply(body.matrixWorld);
  for (let t = 0; t < index.count; t += 3) {
    let cx = 0, cy = 0, cz = 0, u = 0, w = 0;
    for (let k = 0; k < 3; k++) { const i = index.getX(t + k); v.fromBufferAttribute(pos, i).applyMatrix4(M); cx += v.x / 3; cy += v.y / 3; cz += v.z / 3; u += uv.getX(i) / 3; w += uv.getY(i) / 3; }
    const tx = Math.min(255, Math.max(0, Math.floor((u % 1 + 1) % 1 * 256))), ty0 = Math.min(255, Math.max(0, Math.floor((w % 1 + 1) % 1 * 256))), o = ((flip ? 255 - ty0 : ty0) * 256 + tx) * 4;
    const dark = px[o] + px[o + 1] + px[o + 2] < 180;
    const list = dark && cx > -0.35 && cx < 1.9 && cy > 0.62 && Math.abs(cz) < 0.6 ? glass : keep;
    list.push(index.getX(t), index.getX(t + 1), index.getX(t + 2));
  }
  if (!glass.length) return;
  body.geometry = geo.clone(); body.geometry.setIndex(keep);
  const g2 = geo.clone(); g2.setIndex(glass);
  const win = new THREE.Mesh(g2, new THREE.MeshStandardMaterial({ name: 'glass', color: 0x6fb4e8, transparent: true, opacity: 0.22, roughness: 0.08, metalness: 0.4, depthWrite: false, side: THREE.DoubleSide }));
  win.name = 'canopy'; win.position.copy(body.position); win.quaternion.copy(body.quaternion); win.scale.copy(body.scale);
  body.parent.add(win);
}
export function seatDriver(carInner) {
  const seat = new THREE.Group(); seat.name = 'driver';
  seat.position.set(0.3, 0.42, 0); seat.rotation.z = 0.22; seat.scale.setScalar(0.82); carInner.add(seat);
  load('driver').then(m => { if (!m) return; const g = m.clone(true); g.traverse(o => { if (o.isMesh) { o.castShadow = false; o.material.roughness = 0.7; } }); seat.add(g); });
}
