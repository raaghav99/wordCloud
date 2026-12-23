// Three rooms by day. Each is a floor, a few simple things at the edge of the picture, its own sunlight and what the varnish reflects.
import * as THREE from 'three';
import { mergeStill } from './merge.js?v=301';
export const ROOMS = { veranda: 'Veranda', living: 'Living room', club: 'Club' };
const FLOOR = -16;
function tex(S, draw, rep) { const c = document.createElement('canvas'); c.width = c.height = S; draw(c.getContext('2d'), S); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; if (rep) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep, rep); } return t; }
let seed = 5; const R = (a = 0, b = 1) => { seed = (seed * 16807) % 2147483647; return a + seed / 2147483647 * (b - a); };
const std = (color, roughness = 0.8, more) => new THREE.MeshStandardMaterial({ color, roughness, ...more });

export function createRooms(scene, renderer) {
  const sun = new THREE.DirectionalLight(0xffffff, 3), hemi = new THREE.HemisphereLight(0xffffff, 0x8a7a66, 1); scene.add(sun, sun.target, hemi); sun.castShadow = true;
  Object.assign(sun.shadow.camera, { left: -72, right: 72, top: 72, bottom: -72, near: 40, far: 330 }); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.12; sun.shadow.radius = 4;
  const pm = new THREE.PMREMGenerator(renderer); let group = null, env = null;
  const reflect = (wall, windows) => { const s = new THREE.Scene(); s.background = new THREE.Color(wall); for (const [x, y, z, w, h, c, k] of windows) { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m); } const t = pm.fromScene(s, 0.03); s.traverse(o => { o.geometry?.dispose(); o.material?.dispose(); }); return t; };
  const add = (geo, mat, x, y, z, o = {}) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); if (o.r) m.rotation.set(...o.r); m.castShadow = o.cast !== false; m.receiveShadow = true; group.add(m); return m; };
  const floor = (map, rough) => add(new THREE.PlaneGeometry(560, 560).rotateX(-Math.PI / 2), std(0xffffff, rough, { map }), 0, FLOOR, 0, { cast: false });
  const stand = (mat, legs = 4) => { for (let i = 0; i < legs; i++) add(new THREE.CylinderGeometry(2.1, 1.6, 13, 12), mat, i % 2 ? 34 : -34, FLOOR + 6.5, i > 1 ? 34 : -34); };
  function plant(x, z, s, pot, leaf) {
    add(new THREE.CylinderGeometry(9 * s, 6.5 * s, 14 * s, 24), pot, x, FLOOR + 7 * s, z); add(new THREE.CylinderGeometry(8.2 * s, 8.2 * s, 1, 24), std(0x3b2a1c, 1), x, FLOOR + 13.8 * s, z);
    const g = new THREE.BufferGeometry(), P = [], I = []; for (let i = 0; i <= 6; i++) { const t = i / 6, w = Math.sin(Math.PI * Math.pow(t, 0.7)) * 3.6; for (const e of [-1, 0, 1]) P.push(e * w, Math.sin(t * 2.1) * 13 - (e ? 0 : 0.7), t * 24); if (i) { const a = i * 3; I.push(a - 3, a - 2, a, a, a - 2, a + 1, a - 2, a - 1, a + 1, a + 1, a - 1, a + 2); } }
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); const n = 22, m = new THREE.InstancedMesh(g, leaf, n), o = new THREE.Object3D(), c = new THREE.Color();
    for (let i = 0; i < n; i++) { o.position.set(x, FLOOR + 13 * s, z); o.rotation.set(-R(0, 0.9), i * 2.4, 0, 'YXZ'); o.scale.setScalar(s * R(0.7, 1.25)); o.updateMatrix(); m.setMatrixAt(i, o.matrix); m.setColorAt(i, c.setHSL(R(0.27, 0.34), R(0.38, 0.55), R(0.24, 0.4))); } m.castShadow = m.receiveShadow = true; group.add(m);
  }
  function chair(x, z, a, wood) { const g = new THREE.Group(), put = (w, h, d, px, py, pz) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wood); m.position.set(px, py, pz); m.castShadow = m.receiveShadow = true; g.add(m); }; put(38, 3, 36, 0, 16, 0); for (const [i, j] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) put(3, 32, 3, i * 17, 0, j * 16); for (let i = -2; i <= 2; i++) put(4, 30, 2, i * 7.6, 34, 17); put(40, 6, 3, 0, 50, 17); g.position.set(x, FLOOR + 16, z); g.rotation.y = a; group.add(g); }
  const SET = {
    veranda() {
      floor(tex(1024, (g, S) => { const n = 8, q = S / n; g.fillStyle = '#a08e79'; g.fillRect(0, 0, S, S); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { g.fillStyle = `hsl(${R(17, 24)},${R(25, 32)}%,${R(47, 53)}%)`; g.beginPath(); g.roundRect(x * q + 3, y * q + 3, q - 6, q - 6, 7); g.fill(); for (let k = 0; k < 26; k++) { g.fillStyle = `rgba(90,40,20,${R(0.02, 0.09)})`; g.fillRect(x * q + R(5, q - 12), y * q + R(5, q - 12), R(2, 9), R(1, 5)); } } }, 3), 0.75);
      const wood = std(0x6b4426, 0.6), pot = std(0xc4673d, 0.85), blue = std(0x3f7fa8, 0.4), leaf = std(0xffffff, 0.6, { side: THREE.DoubleSide }); stand(wood);
      plant(-92, -78, 1.35, pot, leaf); plant(-104, 26, 1, blue, leaf); plant(96, -80, 1.5, pot, leaf);
      for (let i = 0; i < 26; i++) add(new THREE.BoxGeometry(2.2, 62, 2.2), std(0xf4efe4, 0.6), -187 + i * 15, FLOOR + 31, -112); add(new THREE.BoxGeometry(400, 5, 7), std(0xf4efe4, 0.6), 0, FLOOR + 64, -112);   // white railing, the sun comes through it
      sun.position.set(-62, 190, -72); sun.color.set(0xffefcf); sun.intensity = 2.9; hemi.color.set(0xdcecff); hemi.groundColor.set(0xb98a68); hemi.intensity = 1.25;
      return reflect(0xb9c9cf, [[0, 60, -90, 170, 60, 0xffffff, 1.5], [-90, 50, 0, 80, 40, 0xe8f4ff, 1.2], [0, -40, 0, 300, 300, 0xb07a58, 0.5]]);
    },
    living() {
      const wood = new THREE.TextureLoader().load('tex/floor.jpg'); wood.colorSpace = THREE.SRGBColorSpace; wood.wrapS = wood.wrapT = THREE.RepeatWrapping; wood.repeat.set(5, 5); wood.anisotropy = 8; floor(wood, 0.5);
      const rug = tex(1024, (g, S) => { const box = (k, c) => { g.fillStyle = c; g.fillRect(S * k, S * k, S * (1 - 2 * k), S * (1 - 2 * k)); }; box(0, '#e8dcc4'); box(0.018, '#4b6470'); box(0.075, '#e8dcc4'); box(0.09, '#9a5648'); box(0.16, '#e8dcc4'); box(0.17, '#4b6470');
        g.fillStyle = '#d9b878'; for (let i = 0; i < 18; i++) for (const [x, y] of [[i, 0], [i, 17], [0, i], [17, i]]) { g.save(); g.translate(S * (0.125 + x * 0.0441), S * (0.125 + y * 0.0441)); g.rotate(Math.PI / 4); g.fillRect(-9, -9, 18, 18); g.restore(); } });
      add(new THREE.BoxGeometry(212, 1, 212), std(0xffffff, 1, { map: rug }), 0, FLOOR + 0.5, 0, { cast: false }); stand(std(0x4a2c1a, 0.5));
      const cushion = (x, z, c, a) => { const g = new THREE.SphereGeometry(1, 28, 18), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const e = v => Math.sign(v) * Math.pow(Math.abs(v), 0.45); p.setXYZ(i, e(p.getX(i)) * 17, p.getY(i) * 6, e(p.getZ(i)) * 17); } g.computeVertexNormals(); add(g, std(c, 0.95), x, FLOOR + 6.5, z, { r: [0, a, 0] }); }; cushion(-80, 28, 0xc99a55, 0.3); cushion(82, -30, 0x5f8583, -0.4); cushion(78, 58, 0xa8604c, 0.7);
      const cup = std(0xf6f1e6, 0.25); add(new THREE.CylinderGeometry(15, 15, 1.4, 40), std(0x9a6a3c, 0.45), -76, FLOOR + 1.8, -44); add(new THREE.CylinderGeometry(4, 3, 6, 28), cup, -80, FLOOR + 5.4, -46); add(new THREE.CylinderGeometry(3.6, 3.6, 0.3, 28), std(0x7a4320, 0.2), -80, FLOOR + 8.3, -46); add(new THREE.CylinderGeometry(4, 3, 6, 28), cup, -70, FLOOR + 5.4, -39);
      sun.position.set(110, 150, -40); sun.color.set(0xfff0d8); sun.intensity = 2.7; hemi.color.set(0xf5efe4); hemi.groundColor.set(0x9a7454); hemi.intensity = 1.35;
      return reflect(0xc4b8a4, [[95, 45, -20, 60, 60, 0xffffff, 2], [95, 45, 60, 45, 60, 0xffffff, 1.8], [0, 80, 0, 120, 120, 0xfff6e6, 0.9]]);
    },
    club() {
      floor(tex(1024, (g, S) => { g.fillStyle = '#7d9488'; g.fillRect(0, 0, S, S); for (let i = 0; i < 2600; i++) { g.fillStyle = `rgba(${R() > 0.5 ? '225,235,228' : '40,60,52'},${R(0.02, 0.07)})`; g.beginPath(); g.ellipse(R(0, S), R(0, S), R(3, 34), R(2, 18), R(0, 3), 0, 7); g.fill(); } g.strokeStyle = 'rgba(40,58,50,.5)'; g.lineWidth = 3; g.strokeRect(0, 0, S, S); }, 4), 0.55);
      const teak = std(0x8a5a30, 0.5), dark = std(0x3c2616, 0.55); stand(dark); chair(-104, 0, Math.PI / 2, teak); chair(104, -8, -Math.PI / 2, teak); chair(6, -112, 0, teak); group.children[group.children.length - 1].rotation.y = Math.PI;
      add(new THREE.BoxGeometry(420, 90, 4), std(0x4f8069, 0.8), 0, FLOOR + 45, -176, { cast: false }); add(new THREE.BoxGeometry(420, 5, 5), dark, 0, FLOOR + 62, -173, { cast: false });
      add(new THREE.CylinderGeometry(4.2, 4.2, 11, 28), std(0xd8b23c, 0.35), -66, FLOOR + 5.5, -62); add(new THREE.CylinderGeometry(4.4, 4.4, 1.6, 28), std(0xf2ede0, 0.4), -66, FLOOR + 11.8, -62);   // the tin of powder
      add(new THREE.BoxGeometry(30, 1.2, 21), dark, 68, FLOOR + 0.8, -60, { r: [0, 0.3, 0] }); add(new THREE.BoxGeometry(27, 0.3, 18), std(0x2f3b38, 0.9), 68, FLOOR + 1.6, -60, { r: [0, 0.3, 0] });   // the slate for the score
      sun.position.set(60, 170, 70); sun.color.set(0xfffaf0); sun.intensity = 2.5; hemi.color.set(0xeef6f2); hemi.groundColor.set(0x71877b); hemi.intensity = 1.45;
      return reflect(0x9fb3a8, [[0, 85, 30, 26, 120, 0xffffff, 2.2], [45, 85, 0, 26, 120, 0xffffff, 2], [-90, 40, 0, 50, 40, 0xf4fff8, 1.4]]);
    },
  };
  return {
    sun,
    set(id) {
      if (group) { scene.remove(group); const seen = new Set(); group.traverse(o => { o.geometry?.dispose(); o.dispose?.(); if (o.material && !seen.has(o.material)) { seen.add(o.material); o.material.map?.dispose(); o.material.dispose(); } }); }
      seed = 5; group = new THREE.Group(); scene.add(group); env?.dispose(); env = SET[id](); mergeStill(group); scene.environment = env.texture; scene.environmentIntensity = 0.55; scene.background = new THREE.Color({ veranda: 0xcfe3ea, living: 0xd8cbb6, club: 0x86a596 }[id]); sun.shadow.needsUpdate = true;
    },
    shadows(size) { if (sun.shadow.mapSize.x !== size) { sun.shadow.map?.dispose(); sun.shadow.map = null; sun.shadow.mapSize.set(size, size); } sun.shadow.needsUpdate = true; },
  };
}
