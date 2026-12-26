// The board, its frame, the nets, the coins and the striker. One unit = 1 cm, the playing surface is y = 0, the player at the bottom sits at +z.
import * as THREE from 'three';
import { mergeStill } from './merge.js?v=304';
import { P, POCKETS } from './physics.js?v=304';
const INK = '#2b1a10', RED = '#c23a2b', FRAME_W = 6.6, FRAME_H = 2.3;
const image = src => new Promise(ok => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src; });   // a missing picture never stops the game
function canvasTex(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }

function paintBoard(g, S, wood) {
  const K = S / 78, X = x => S / 2 + x * K, Y = y => S / 2 - y * K, line = (w, ...p) => { g.lineWidth = w * K; g.beginPath(); p.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](X(x), Y(y))); g.stroke(); };
  const ring = (x, y, r, w) => { g.lineWidth = w * K; g.beginPath(); g.arc(X(x), Y(y), r * K, 0, 7); g.stroke(); }, disc = (x, y, r, c) => { g.fillStyle = c; g.beginPath(); g.arc(X(x), Y(y), r * K, 0, 7); g.fill(); };
  g.fillStyle = '#e9cf9f'; g.fillRect(0, 0, S, S);
  if (wood) { g.drawImage(wood, 0, 0, S, S); g.globalCompositeOperation = 'multiply'; g.fillStyle = '#ffe2b0'; g.fillRect(0, 0, S, S); g.globalCompositeOperation = 'source-over'; }
  g.strokeStyle = INK; g.lineCap = 'round'; g.lineJoin = 'round';
  for (let k = 0; k < 4; k++) {   // one side at a time, turned by 90 degrees
    g.save(); g.translate(S / 2, S / 2); g.rotate(k * Math.PI / 2); g.translate(-S / 2, -S / 2);
    const y0 = -P.BASE_Y - 1.6, y1 = -P.BASE_Y + 1.6, xe = P.REACH; line(0.34, [-xe, y0], [xe, y0]); line(0.14, [-xe, y1], [xe, y1]);
    for (const s of [-1, 1]) { disc(s * xe, -P.BASE_Y, 1.52, RED); g.strokeStyle = INK; ring(s * xe, -P.BASE_Y, 1.52, 0.16); }
    // corner arrow with its curl
    const a = [-24.6, -24.6], b = [-14.2, -14.2]; line(0.14, a, b); line(0.14, [a[0] + 1.6, a[1] + 0.2], a, [a[0] + 0.2, a[1] + 1.6]);
    g.lineWidth = 0.14 * K; g.beginPath(); g.arc(X(-12.7), Y(-12.7), 2.1 * K, Math.PI * 0.95, Math.PI * 0.55); g.stroke();
    g.restore();
  }
  // the flower in the middle
  ring(0, 0, 8.5, 0.34); ring(0, 0, 7.9, 0.12);
  for (let i = 0; i < 16; i++) {
    const a = i / 16 * Math.PI * 2, l = i % 2 ? 4.7 : 7.6, w = i % 2 ? 0.16 : 0.2, tip = [Math.cos(a) * l, Math.sin(a) * l], p = s => [Math.cos(a + s * w) * l * 0.5, Math.sin(a + s * w) * l * 0.5];
    g.beginPath(); g.moveTo(X(Math.cos(a) * 1.7), Y(Math.sin(a) * 1.7)); g.lineTo(X(p(1)[0]), Y(p(1)[1])); g.lineTo(X(tip[0]), Y(tip[1])); g.lineTo(X(p(-1)[0]), Y(p(-1)[1])); g.closePath(); g.fillStyle = i % 2 ? INK : RED; g.fill(); g.lineWidth = 0.1 * K; g.stroke();
  }
  disc(0, 0, P.COIN_R + 0.1, RED); ring(0, 0, P.COIN_R + 0.1, 0.16);
}

function frameGeo() {   // four sides, cut at 45 degrees where they meet, with a rounded top edge
  const W = FRAME_W, H = FRAME_H, prof = [[0, -1], [0, H - 0.55], [0.08, H - 0.25], [0.28, H - 0.07], [0.6, H], [W - 0.6, H], [W - 0.28, H - 0.07], [W - 0.08, H - 0.25], [W, H - 0.55], [W, -3.2]], pos = [], uv = [], idx = [];
  for (let k = 0; k < 4; k++) {
    const c = Math.cos(k * Math.PI / 2), s = Math.sin(k * Math.PI / 2), i0 = pos.length / 3; let run = 0;
    prof.forEach(([u, y], i) => { if (i) run += Math.hypot(u - prof[i - 1][0], y - prof[i - 1][1]); for (const e of [-1, 1]) { const x = e * (P.HALF + u), z = P.HALF + u; pos.push(x * c + z * s, y, -x * s + z * c); uv.push(run / 26 + k * 0.31, x / 60 + k * 0.17); } });
    for (let i = 0; i < prof.length - 1; i++) { const a = i0 + i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}

export async function createBoard(scene, { size = 2048, gloss = true } = {}) {
  const [maple, rose] = await Promise.all([image('tex/maple.jpg'), image('tex/rosewood.jpg')]), group = new THREE.Group(); scene.add(group);
  const E = 39, shape = new THREE.Shape([[-E, -E], [E, -E], [E, E], [-E, E]].map(([x, y]) => new THREE.Vector2(x, y)));
  for (const [x, y] of POCKETS) { const h = new THREE.Path(); h.absarc(x, y, P.POCKET_R, 0, Math.PI * 2, true); shape.holes.push(h); }
  const top = new THREE.ShapeGeometry(shape, 40), uv = top.attributes.uv, po = top.attributes.position; for (let i = 0; i < uv.count; i++) uv.setXY(i, po.getX(i) / 78 + 0.5, po.getY(i) / 78 + 0.5); top.rotateX(-Math.PI / 2);
  const map = canvasTex(size, size, (g, S) => paintBoard(g, S, maple)); map.anisotropy = 16;
  const surf = gloss ? new THREE.MeshPhysicalMaterial({ map, roughness: 0.42, clearcoat: 0.3, clearcoatRoughness: 0.3 }) : new THREE.MeshStandardMaterial({ map, roughness: 0.36 });
  const face = new THREE.Mesh(top, surf); face.receiveShadow = true; group.add(face);
  const rw = canvasTex(1024, 1024, (g, S) => { g.fillStyle = '#6b2f18'; g.fillRect(0, 0, S, S); if (rose) g.drawImage(rose, 0, 0, S, S); g.globalCompositeOperation = 'multiply'; g.fillStyle = '#b98a70'; g.fillRect(0, 0, S, S); }); rw.wrapS = rw.wrapT = THREE.RepeatWrapping;
  const frame = new THREE.Mesh(frameGeo(), new THREE.MeshStandardMaterial({ map: rw, roughness: 0.3 })); frame.castShadow = frame.receiveShadow = true; group.add(frame);
  const net = canvasTex(256, 64, (g, w, h) => { g.fillStyle = '#3b2717'; g.fillRect(0, 0, w, h); g.strokeStyle = '#e2d2ac'; g.lineWidth = 4; for (let i = -2; i < 8; i++) { g.beginPath(); g.moveTo(i * 32, 0); g.lineTo(i * 32 + h, h); g.moveTo(i * 32 + h, 0); g.lineTo(i * 32, h); g.stroke(); } }); net.wrapS = net.wrapT = THREE.RepeatWrapping; net.repeat.set(2, 1);
  const netGeo = new THREE.LatheGeometry([[2.7, -0.9], [2.65, -2.2], [2.3, -4], [1.5, -5.4], [0, -6]].map(([x, y]) => new THREE.Vector2(x, y)), 28), netMat = new THREE.MeshStandardMaterial({ map: net, side: THREE.DoubleSide, roughness: 0.9 });
  const rimGeo = new THREE.CylinderGeometry(P.POCKET_R, P.POCKET_R, 1, 40, 1, true).translate(0, -0.5, 0), rimMat = new THREE.MeshStandardMaterial({ color: 0x5e3d22, side: THREE.BackSide, roughness: 0.7 });
  const darkGeo = new THREE.CircleGeometry(4.2, 28).rotateX(-Math.PI / 2), darkMat = new THREE.MeshBasicMaterial({ color: 0x17100b });
  for (const [x, y] of POCKETS) for (const [g, m, dy] of [[netGeo, netMat, 0], [rimGeo, rimMat, 0], [darkGeo, darkMat, -6.3]]) { const o = new THREE.Mesh(g, m); o.position.set(x, dy, -y); group.add(o); }
  mergeStill(group); return group;
}

// ───────────── coins and striker
const lathe = pts => { const g = new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), 44), p = g.attributes.position, uv = g.attributes.uv, R = pts.reduce((m, q) => Math.max(m, q[0]), 0); for (let i = 0; i < uv.count; i++) uv.setXY(i, p.getX(i) / R / 2 + 0.5, p.getZ(i) / R / 2 + 0.5); return g; };
function coinGeo(r, h) { return lathe([[0, h - 0.09], [r * 0.2, h - 0.09], [r * 0.26, h], [r * 0.44, h], [r * 0.48, h - 0.09], [r * 0.54, h - 0.09], [r * 0.58, h], [r * 0.76, h], [r * 0.79, h - 0.07], [r * 0.82, h - 0.07], [r * 0.85, h], [r * 0.93, h - 0.02], [r * 0.985, h - 0.12], [r, h - 0.26], [r, 0.24], [r * 0.98, 0.1], [r * 0.92, 0], [0, 0]].reverse()); }
const grain = (base, dark, n) => canvasTex(256, 256, (g, S) => { g.fillStyle = base; g.fillRect(0, 0, S, S); g.strokeStyle = dark; for (let i = 0; i < n; i++) { g.globalAlpha = 0.05 + Math.random() * 0.13; g.lineWidth = 1 + Math.random() * 3; const y = Math.random() * S; g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(S * 0.3, y + 9, S * 0.7, y - 9, S, y + 4); g.stroke(); } });
const strikerTop = () => canvasTex(512, 512, (g, S) => {
  const c = S / 2; g.fillStyle = '#17627a'; g.fillRect(0, 0, S, S);
  const ring = (r, w, col) => { g.strokeStyle = col; g.lineWidth = w; g.beginPath(); g.arc(c, c, r, 0, 7); g.stroke(); }; ring(214, 10, '#f3ead2'); ring(186, 5, '#e0a52e');
  for (let i = 0; i < 8; i++) { g.save(); g.translate(c, c); g.rotate(i * Math.PI / 4); g.fillStyle = i % 2 ? '#e0a52e' : '#f7f0dc'; g.beginPath(); g.moveTo(0, -30); g.quadraticCurveTo(44, -92, 0, -164); g.quadraticCurveTo(-44, -92, 0, -30); g.fill(); g.restore(); }
  g.fillStyle = '#c23a2b'; g.beginPath(); g.arc(c, c, 30, 0, 7); g.fill();
});
export function createPieces(scene) {
  const mat = (o) => new THREE.MeshStandardMaterial(o), M = {
    w: mat({ map: grain('#e2bd7c', '#7a4a1c', 80), roughness: 0.42 }), b: mat({ map: grain('#2b2320', '#000', 60), roughness: 0.34 }), q: mat({ map: grain('#c4281f', '#5a0c08', 50), roughness: 0.26 }), s: mat({ map: strikerTop(), roughness: 0.16 }) };
  const coin = coinGeo(P.COIN_R, 0.92), strikerG = lathe([[0, 0], [P.STRIKER_R * 0.95, 0], [P.STRIKER_R, 0.12], [P.STRIKER_R, 0.76], [P.STRIKER_R * 0.985, 0.9], [P.STRIKER_R * 0.94, 0.97], [P.STRIKER_R * 0.86, 1], [0, 1]]), all = new Map();
  // each colour is one batch of coins
  const batch = {}; for (const [k, n] of [['w', 9], ['b', 9], ['q', 1], ['s', 1]]) { const m = batch[k] = new THREE.InstancedMesh(k === 's' ? strikerG : coin, M[k], n); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.count = 0; scene.add(m); }
  const make = p => { const m = new THREE.Object3D(); m.rotation.order = 'ZXY'; const o = { m, n: batch[p.kind].count++, f: null, lift: 0, turn: Math.random() * 6 }; all.set(p.id, o); return o; };
  let netFill = [0, 0, 0, 0];
  return {
    reset() { for (const o of all.values()) { o.f = null; o.lift = 0; } netFill = [0, 0, 0, 0]; },
    /** true while something is still dropping or landing */
    sync(ps, dt) {
      let busy = false;
      for (const p of ps) {
        const o = all.get(p.id) || make(p), m = o.m;
        if (p.inPlay) {
          if (o.f) { netFill[o.f.k] = Math.max(0, netFill[o.f.k] - 1); o.f = null; o.lift = p.kind === 's' ? 0 : 5; }   // it comes back from the net: a short drop onto the board
          o.lift = Math.max(0, o.lift - dt * 14); o.turn += p.spin * dt; m.position.set(p.x, o.lift, -p.y); m.rotation.set(0, o.turn, 0); if (o.lift > 0) busy = true; continue;
        }
        if (!p.fall) { m.position.y = -50; continue; }
        if (!o.f) { const k = POCKETS.findIndex(q => q[0] === p.fall.px && q[1] === p.fall.py); o.f = { k, x: p.x, y: 0, z: -p.y, vx: p.fall.vx * 0.3, vz: -p.fall.vy * 0.3, vy: 0, tilt: 0, dir: Math.atan2(p.fall.vx, -p.fall.vy), rest: -5 + Math.min(3, netFill[k]++) * 0.8, lean: 0.25 + Math.random() * 0.4 }; }
        const f = o.f, cx = p.fall.px, cz = -p.fall.py;
        if (f.y > f.rest) {
          busy = true; f.vy -= 420 * dt; f.y = Math.max(f.rest, f.y + f.vy * dt); f.x += f.vx * dt; f.z += f.vz * dt; f.tilt += (1.1 - f.tilt) * Math.min(1, dt * 13);
          const dx = f.x - cx, dz = f.z - cz, d = Math.hypot(dx, dz), lim = 0.9; if (d > lim && f.y < -0.35) { f.x = cx + dx / d * lim; f.z = cz + dz / d * lim; f.vx *= -0.2; f.vz *= -0.2; }
        } else f.tilt += (f.lean - f.tilt) * Math.min(1, dt * 10);
        m.position.set(f.x, f.y, f.z); m.rotation.set(Math.cos(f.dir) * f.tilt, o.turn, -Math.sin(f.dir) * f.tilt);
      }
      for (const p of ps) { const o = all.get(p.id); o.m.updateMatrix(); batch[p.kind].setMatrixAt(o.n, o.m.matrix); } for (const k in batch) batch[k].instanceMatrix.needsUpdate = true;
      return busy;
    },
  };
}

// ───────────── aim guide: the striker's path, where it touches, and where that coin goes
export function createGuide(scene) {
  const dots = (color, r) => { const m = new THREE.InstancedMesh(new THREE.CircleGeometry(r, 12).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.92, depthTest: false }), 120); m.frustumCulled = false; m.renderOrder = 5; m.count = 0; scene.add(m); return m; };
  const ringM = (a, b, color, o) => { const m = new THREE.Mesh(new THREE.RingGeometry(a, b, 44).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: o, depthTest: false })); m.renderOrder = 4; m.visible = false; scene.add(m); return m; };
  const path = dots(0x1a120c, 0.34), coin = dots(0x1f5c8f, 0.34), ghost = ringM(P.STRIKER_R - 0.2, P.STRIKER_R, 0x1a120c, 0.9), halo = ringM(P.STRIKER_R + 0.35, P.STRIKER_R + 0.75, 0x1f7a4d, 0.9), mt = new THREE.Matrix4();
  const set = (m, pts, gap) => { let n = 0, carry = P.STRIKER_R + 0.8; for (let i = 1; i < pts.length; i++) { const [x0, y0] = pts[i - 1], [x1, y1] = pts[i], L = Math.hypot(x1 - x0, y1 - y0); let t = carry; for (; t < L && n < 120; t += gap) { mt.makeTranslation(x0 + (x1 - x0) * t / L, 1.1, -(y0 + (y1 - y0) * t / L)); m.setMatrixAt(n++, mt); } carry = t - L; } m.count = n; m.instanceMatrix.needsUpdate = true; };
  // an arrow head at the end of each line, with the point exactly on the end
  const headM = (color, k) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, -2.6 * k, 0, -1.35 * k, -1.9 * k, 0, 0, 0, 0, 0, -1.9 * k, 0, 0, -2.6 * k, 0, 1.35 * k], 3)); const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color, depthTest: false, side: THREE.DoubleSide })); m.renderOrder = 6; m.visible = false; scene.add(m); return m; }, HEAD = 2.6, head = headM(0x1a120c, 1.15), coinHead = headM(0x1f5c8f, 1);
  /** puts the head `back` before the end of the last piece of the line; gives the line without the part under the head */
  const point = (m, pts, back) => { const n = pts.length, [x0, y0] = pts[n - 2], [x1, y1] = pts[n - 1], L = Math.hypot(x1 - x0, y1 - y0), ux = (x1 - x0) / L, uy = (y1 - y0) / L, room = L - back - (n === 2 ? P.STRIKER_R : 0); m.visible = room > HEAD; if (!m.visible) return pts; m.position.set(x1 - ux * back, 1.1, -(y1 - uy * back)); m.rotation.y = Math.atan2(uy, ux); const cut = back + HEAD; return [...pts.slice(0, -1), [x1 - ux * cut, y1 - uy * cut]]; };
  return { head, coinHead,
    hide() { path.count = coin.count = 0; ghost.visible = head.visible = coinHead.visible = false; },
    show(g, c) { set(path, point(head, g.pts, g.coin ? P.STRIKER_R : 0), 1.5); coinHead.visible = false; ghost.visible = !!g.coin; coin.count = 0; if (g.coin) { ghost.position.set(g.x, 1.1, -g.y); if (c) { const dx = g.coin.x - g.x, dy = g.coin.y - g.y, d = Math.hypot(dx, dy); set(coin, point(coinHead, [[g.coin.x, g.coin.y], [g.coin.x + dx / d * 15, g.coin.y + dy / d * 15]], 0), 1.3); } } },
    halo(on, x, y, ok, now) { halo.visible = on; if (!on) return; halo.position.set(x, 0.06, -y); halo.material.color.setHex(ok ? 0x1f7a4d : 0xc23a2b); halo.material.opacity = 0.6 + Math.sin(now / 220) * 0.3; },
  };
}
