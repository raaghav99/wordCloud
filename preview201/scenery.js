// (preview 201) Roadside scenery: a motel, grass tufts, and a train that runs beside one straight and then crosses the road.
// Also the driver for the open-wheel car. world.js calls plant() while it builds a track; game.js calls stepTrain() every step.
import * as THREE from 'three';
import { GLTFLoader } from './vendor/loaders/GLTFLoader.js';

const files = {};
const load = name => (files[name] ||= new Promise((ok, no) => new GLTFLoader().load(`./assets/scn-${name}.glb`, g => ok(g.scene), undefined, no))
  .catch(e => { delete files[name]; console.error('scenery ' + name, e); return null; }));

const OFF = 25;          // distance of the rail line from the road centre where it runs alongside
const CROSS = 45;        // half length of the diagonal that takes it across the road
export const rail = { on: false, ic: 0, pts: [], cum: [], sc: 0, spacing: 1, n: 700 };
export const train = { active: false, s: 0, v: 0, cars: [], runs: 0, lamps: [], t: 0 };

const smooth = k => k * k * (3 - 2 * k);
// point and heading at arc length s along the rail line
export function railAt(s) {
  const c = rail.cum, p = rail.pts, n = p.length;
  let lo = 0, hi = n - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (c[m] <= s) lo = m; else hi = m; }
  const k = (s - c[lo]) / Math.max(1e-6, c[hi] - c[lo]);
  return { x: p[lo][0] + (p[hi][0] - p[lo][0]) * k, z: p[lo][1] + (p[hi][1] - p[lo][1]) * k };
}

function layRails(o, keepOut) {
  const { pts, nors, tans, N, spacing } = o;
  const step = m => Math.round(m / spacing), at = i => ((i % N) + N) % N;
  // the line for crossing sample ic on side s: alongside, a diagonal over the road, alongside on the other side, then straight off into the distance
  const line = (ic, side) => {
    const out = [], A = -step(210), B = step(110);
    for (let k = A; k <= B; k += 2) {
      const i = at(ic + k), d = k * spacing, off = d < -CROSS ? OFF : d > CROSS ? -OFF : OFF - 2 * OFF * smooth((d + CROSS) / (2 * CROSS));
      out.push([pts[i].x + nors[i].x * side * off, pts[i].z + nors[i].z * side * off]);
    }
    const tail = (from, to, len) => { const dx = to[0] - from[0], dz = to[1] - from[1], l = Math.hypot(dx, dz) || 1, r = []; for (let m = 4; m <= len; m += 4) r.push([to[0] + dx / l * m, to[1] + dz / l * m]); return r; };
    return tail(out[1], out[0], 120).reverse().concat(out, tail(out[out.length - 2], out[out.length - 1], 170));
  };
  let best = null;
  for (let ic = 0; ic < N; ic += 4) {
    if (ic < step(230) || ic > N - step(130)) continue;   // not over the start line or the grid
    let bend = 0; const a = tans[ic];
    for (let k = -step(170); k <= step(60); k += 4) { const b = tans[at(ic + k)]; bend = Math.max(bend, Math.acos(Math.max(-1, Math.min(1, a.x * b.x + a.z * b.z)))); }
    for (const side of [1, -1]) {
      const p = line(ic, side); let bad = 0;
      for (let q = 0; q < p.length; q += 3) {
        const [x, z] = p[q];
        if (keepOut.some(([kx, kz, kr]) => (kx - x) ** 2 + (kz - z) ** 2 < (kr * 0.7) ** 2)) bad++;
        for (let j = 0; j < N; j += 4) {   // no other stretch of the road in the way
          const gap = Math.abs(((j - ic + N + N / 2) % N) - N / 2) * spacing; if (gap < 260) continue;
          if ((pts[j].x - x) ** 2 + (pts[j].z - z) ** 2 < 24 * 24) { bad += 2; break; }
        }
      }
      const score = bend * 40 + bad * 3;
      if (!best || score < best.score) best = { score, ic, side, p };
    }
  }
  const p = best.p, cum = [0];
  for (let k = 1; k < p.length; k++) cum.push(cum[k - 1] + Math.hypot(p[k][0] - p[k - 1][0], p[k][1] - p[k - 1][1]));
  Object.assign(rail, { on: true, ic: best.ic, side: best.side, pts: p, cum, spacing, n: N });
  // arc length where the line meets the middle of the road
  let sc = 0, d2 = Infinity; p.forEach(([x, z], k) => { const d = (x - pts[best.ic].x) ** 2 + (z - pts[best.ic].z) ** 2; if (d < d2) { d2 = d; sc = cum[k]; } });
  rail.sc = sc;
}

// is this point on the road (or right beside it)?
function roadDist(o, x, z) { let m = 1e9; for (let i = 0; i < o.N; i += 2) m = Math.min(m, (o.pts[i].x - x) ** 2 + (o.pts[i].z - z) ** 2); return Math.sqrt(m); }
const nearRail = (x, z, d) => { for (let k = 0; k < rail.pts.length; k += 2) { const dx = rail.pts[k][0] - x, dz = rail.pts[k][1] - z; if (dx * dx + dz * dz < d * d) return true; } return false; };

function drawRails(o) {
  const L = rail.cum[rail.cum.length - 1], ribbon = (half, off, y, color, skipRoad) => {
    const pos = [], idx = []; let v = 0, prev = null;
    for (let s = 0; s <= L; s += 2) {
      const a = railAt(s), b = railAt(Math.min(L, s + 1)), c = railAt(Math.max(0, s - 1)), l = Math.hypot(b.x - c.x, b.z - c.z) || 1, nx = -(b.z - c.z) / l, nz = (b.x - c.x) / l;
      if (skipRoad && roadDist(o, a.x, a.z) < o.HALF_W + 1.5) { prev = null; continue; }
      pos.push(a.x + nx * (off + half), y, a.z + nz * (off + half), a.x + nx * (off - half), y, a.z + nz * (off - half));
      if (prev != null) idx.push(prev, prev + 1, v, v, prev + 1, v + 1);
      prev = v; v += 2;
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color, roughness: 0.75, metalness: color === 0x9aa3ad ? 0.6 : 0, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3 }));
    m.receiveShadow = true; o.group.add(m);
  };
  ribbon(2.3, 0, 0.042, 0x6d665c, true);                                     // ballast bed (not across the road)
  for (const e of [-1.15, 1.15]) ribbon(0.09, e, 0.17, 0x9aa3ad, false);     // the two rails (flush enough to drive over)
  const n = Math.floor(L / 1.3), ties = new THREE.InstancedMesh(new THREE.BoxGeometry(0.35, 0.1, 3.4), new THREE.MeshStandardMaterial({ color: 0x4a3527, roughness: 1 }), n);
  const M = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1); let c = 0;
  for (let k = 0; k < n; k++) {
    const s = k * 1.3, a = railAt(s), b = railAt(s + 0.8);
    if (roadDist(o, a.x, a.z) < o.HALF_W + 1.5) continue;
    M.compose(new THREE.Vector3(a.x, 0.09, a.z), q.setFromAxisAngle(up, Math.atan2(-(b.z - a.z), b.x - a.x)), one); ties.setMatrixAt(c++, M);
  }
  ties.count = c; ties.receiveShadow = true; o.group.add(ties);
  // warning posts with two red lamps, just before the crossing on both sides of the road
  train.lamps = [new THREE.MeshBasicMaterial({ color: 0x3a0a0a }), new THREE.MeshBasicMaterial({ color: 0x3a0a0a })];
  const i = ((rail.ic - Math.round(26 / rail.spacing)) % o.N + o.N) % o.N, post = new THREE.MeshStandardMaterial({ color: 0xe8e8e8, roughness: 0.6 });
  for (const side of [-1, 1]) {
    const g = new THREE.Group(), x = o.pts[i].x + o.nors[i].x * side * (o.BARRIER - 1.2), z = o.pts[i].z + o.nors[i].z * side * (o.BARRIER - 1.2);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 4.4, 8), post); pole.position.y = 2.2; g.add(pole);
    for (const s of [-1, 1]) { const bar = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.32, 2.2), post); bar.position.y = 4.3; bar.rotation.x = s * 0.6; g.add(bar);
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.34, 12, 8), train.lamps[s > 0 ? 1 : 0]); lamp.position.set(-0.1, 3.2, s * 0.55); g.add(lamp); }
    g.position.set(x, 0, z); g.rotation.y = Math.atan2(-o.tans[i].z, o.tans[i].x); o.group.add(g);
  }
}

function boxcar(colour) {   // a freight wagon behind the engine, centred on its own middle, 11 m long
  const g = new THREE.Group(), mat = c => new THREE.MeshStandardMaterial({ color: c, roughness: 0.85 });
  const add = (w, h, d, c, x, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(c)); m.position.set(x, y, z); m.castShadow = true; g.add(m); };
  add(10.6, 2.7, 2.9, colour, 0, 2.75, 0); add(10.9, 0.22, 3.1, 0x2b2622, 0, 4.2, 0); add(10.8, 0.35, 2.5, 0x1d1a18, 0, 1.25, 0);
  for (const x of [-3.4, 0, 3.4]) add(0.18, 2.6, 3.0, 0x3b2a20, x, 2.75, 0);
  const wheel = new THREE.CylinderGeometry(0.62, 0.62, 0.22, 16).rotateX(Math.PI / 2), wm = mat(0x222222);
  for (const x of [-4.1, -2.5, 2.5, 4.1]) for (const z of [-1.15, 1.15]) { const w = new THREE.Mesh(wheel, wm); w.position.set(x, 0.66, z); g.add(w); }
  return g;
}

function makeTrain(o) {
  const mine = o.group;
  train.cars = [];
  const engine = new THREE.Group(); mine.add(engine); train.cars.push({ obj: engine, len: 23, at: 11.5 });
  load('train').then(m => { if (!m || !mine.parent) return; const g = m.clone(true); g.traverse(x => { if (x.isMesh) { x.geometry = x.geometry.clone(); x.material = x.material.clone(); x.material.flatShading = true; x.material.roughness = 0.6; x.castShadow = !o.mobile; } }); engine.add(g); });
  [0x7a2f26, 0x2f4a66, 0x5d5a2c].forEach((c, k) => { const w = boxcar(c); mine.add(w); train.cars.push({ obj: w, len: 11, at: 29.2 + k * 11.8 }); });
  for (const c of train.cars) c.obj.visible = false;
}

function placeMotels(o, keepOut) {
  const { pts, nors, tans, N, BARRIER } = o, want = o.mobile ? 1 : 2, placed = [];
  for (const from of [Math.round(N * 0.08), Math.round(N * 0.55)].slice(0, want)) {
    search: for (let k = 0; k < N / 2; k += 3) for (const side of [1, -1]) {
      const i = (from + k) % N, off = BARRIER + 22, x = pts[i].x + nors[i].x * side * off, z = pts[i].z + nors[i].z * side * off;
      if (roadDist(o, x, z) < off - 2 || nearRail(x, z, 24) || keepOut.some(([kx, kz, kr]) => (kx - x) ** 2 + (kz - z) ** 2 < (kr + 14) ** 2) || placed.some(([px, pz]) => (px - x) ** 2 + (pz - z) ** 2 < 100 * 100)) continue;
      placed.push([x, z, Math.atan2(-nors[i].x * side, -nors[i].z * side)]); keepOut.push([x, z, 22]); break search;
    }
  }
  const mine = o.group;
  load('motel').then(m => {
    if (!m || !mine.parent) return;
    for (const [x, z, ry] of placed) {
      const g = m.clone(true);
      g.traverse(q => { if (q.isMesh) { q.geometry = q.geometry.clone(); q.material = q.material.clone(); q.material.flatShading = true; const n = q.material.name; if (n.endsWith('_light') && n !== 'no_light') { q.material.emissive.copy(q.material.color); q.material.emissiveIntensity = 1.6; } q.castShadow = !o.mobile && n === 'house'; q.receiveShadow = true; } });
      g.position.set(x, 0, z); g.rotation.y = ry; mine.add(g);
    }
  });
}

function plantGrass(o, keepOut, sway) {
  const { pts, nors, N, BARRIER, HALF_W } = o, mine = o.group;
  const want = o.mobile ? 500 : 1600, spots = [];
  let seed = 4241; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let t = 0; t < want * 6 && spots.length < want; t++) {
    const i = Math.floor(rnd() * N), side = rnd() < 0.5 ? -1 : 1, inside = rnd() < 0.55;
    const off = inside ? HALF_W + 3 + rnd() * (BARRIER - HALF_W - 4) : BARRIER + 1.2 + rnd() * 7;
    const x = pts[i].x + nors[i].x * side * off + (rnd() - 0.5) * 3, z = pts[i].z + nors[i].z * side * off + (rnd() - 0.5) * 3;
    if (roadDist(o, x, z) < HALF_W + 2.4 || nearRail(x, z, 3.5) || keepOut.some(([kx, kz, kr]) => (kx - x) ** 2 + (kz - z) ** 2 < kr * kr)) continue;
    for (let c = 0; c < 2 && spots.length < want; c++) spots.push([x + (rnd() - 0.5) * 1.8, z + (rnd() - 0.5) * 1.8, rnd(), rnd(), inside]);
  }
  load('grass').then(m => {
    if (!m || !mine.parent) return;
    let src = null; m.traverse(q => { if (q.isMesh) src = q; }); if (!src) return;
    const geo = src.geometry.clone(), mat = new THREE.MeshStandardMaterial({ map: src.material.map, side: THREE.DoubleSide, roughness: 1, emissive: 0x16240a });
    geo.computeVertexNormals(); sway(mat, 7);
    const cells = new Map(); for (const sp of spots) { const key = Math.floor(sp[0] / 130) + ',' + Math.floor(sp[1] / 130); if (!cells.has(key)) cells.set(key, []); cells.get(key).push(sp); }
    const M = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), col = new THREE.Color();
    for (const list of cells.values()) {
      const mesh = new THREE.InstancedMesh(geo, mat, list.length); mesh.name = 'tuft';
      list.forEach(([x, z, r1, r2, inside], k) => { const h = (inside ? 0.45 : 0.75) * (0.7 + 0.7 * r1); M.compose(new THREE.Vector3(x, 0, z), q.setFromAxisAngle(up, r2 * 6.283), new THREE.Vector3(h * 1.1, h, h * 1.1)); mesh.setMatrixAt(k, M); mesh.setColorAt(k, col.setScalar(0.85 + 0.3 * r2)); });
      mesh.computeBoundingSphere(); mine.add(mesh);
    }
  });
}

// called once per track build (forest tracks only); adds keep-out circles so no tree stands on the line or in the motel
export function plant(o, keepOut, sway) {
  train.active = false; train.runs = 0; rail.on = false;
  if (o.theme.deco !== 'forest') return;
  layRails(o, keepOut);
  drawRails(o); makeTrain(o);
  placeMotels(o, keepOut);
  plantGrass(o, keepOut, sway);
  for (let s = 0; s < rail.cum[rail.cum.length - 1]; s += 5) { const p = railAt(s); keepOut.push([p.x, p.z, 6]); }
}
// should the guard rail leave a gap here (where the line passes through it)?
export const railGap = (x, z) => rail.on && nearRail(x, z, 4.5);

export function resetTrain() { train.active = false; train.runs = 0; for (const c of train.cars) c.obj.visible = false; }

// idx = the player's track sample, speed in m/s. Returns 'start' on the step the train sets off.
export function stepTrain(dt, idx, speed, running) {
  if (!rail.on || !train.cars.length) return null;
  train.t += dt;
  let ev = null;
  const n = rail.n, d = (((idx - rail.ic + n + n / 2) % n) - n / 2) * rail.spacing;   // metres of road from the crossing (negative = before it)
  if (running && !train.active && d > -185 && d < -150 && speed > 12) {
    // odd runs: it beats you only if you lift off (arrives a moment after you would at this speed); even runs: it crosses behind you
    const close = train.runs % 2 === 0, T = -d / Math.max(30, speed) + (close ? 0.5 : 2.6), head = rail.sc - 14;
    const s0 = rail.sc - (d * -1) + 25;   // sets off a little ahead of you, alongside the road
    train.v = Math.max(20, Math.min(75, (head - s0) / T));
    train.s = head - train.v * T; train.active = true; train.runs++; ev = 'start';
  }
  if (train.active) {
    train.s += train.v * dt;
    const L = rail.cum[rail.cum.length - 1];
    if (train.s - 70 > L) train.active = false;
    for (const c of train.cars) {
      const mid = train.s - c.at, on = train.active && mid - c.len / 2 > 0 && mid + c.len / 2 < L;
      c.obj.visible = on; if (!on) continue;
      const a = railAt(mid - c.len * 0.35), b = railAt(mid + c.len * 0.35);
      c.obj.position.set((a.x + b.x) / 2, 0.19, (a.z + b.z) / 2); c.obj.rotation.y = Math.atan2(-(b.z - a.z), b.x - a.x);
    }
  }
  const warn = train.active && train.s - 75 < rail.sc + 30 && train.s > rail.sc - 180, blink = Math.floor(train.t * 3) % 2;
  train.lamps.forEach((m, k) => m.color.setHex(warn && k === blink ? 0xff2a1a : 0x3a0a0a));
  return ev;
}

// does a circle at (x, z) touch the train? -> push-out direction and the train's velocity
export function trainHit(x, z, r = 1.1) {
  if (!train.active) return null;
  for (const c of train.cars) {
    if (!c.obj.visible) continue;
    const h = c.obj.rotation.y, fx = Math.cos(h), fz = -Math.sin(h), dx = x - c.obj.position.x, dz = z - c.obj.position.z;
    const along = Math.max(-c.len / 2, Math.min(c.len / 2, dx * fx + dz * fz)), px = c.obj.position.x + fx * along, pz = c.obj.position.z + fz * along;
    const ex = x - px, ez = z - pz, dist = Math.hypot(ex, ez), min = 1.7 + r;
    if (dist < min) { const nx = dist > 0.01 ? ex / dist : -fz, nz = dist > 0.01 ? ez / dist : fx; return { nx, nz, depth: min - dist, vx: fx * train.v, vz: fz * train.v }; }
  }
  return null;
}

// ---------- the driver of the open-wheel car ----------
// Ion X has its canopy painted into the body: cut those triangles out into their own see-through mesh, then seat a driver under it.
export function openCockpit(model) {
  let body = null; model.traverse(o => { if (o.isMesh && o.name === 'body') body = o; });
  if (!body || !body.material.map) return;
  model.updateMatrixWorld(true);
  const geo = body.geometry, pos = geo.attributes.position, uv = geo.attributes.uv, index = geo.index, img = body.material.map.image;
  if (!index || !uv || !img) return;
  const cv = document.createElement('canvas'); cv.width = cv.height = 256; const x = cv.getContext('2d'); x.drawImage(img, 0, 0, 256, 256);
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
