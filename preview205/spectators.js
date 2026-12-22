import * as THREE from 'three';
import BODY from '../preview202/assets/people/body.js';

// Grandstands full of people, a pit building, fans along the fences, tyre stacks, marshal posts and a footbridge.
// Everything is made from a few boxes and cylinders (no downloads): merged / instanced, so it costs about a dozen draw calls.
// Returns circles [x, z, r] that the trees must keep out of.

const SHIRTS = [0xe53935, 0x1e88e5, 0xfdd835, 0x43a047, 0xffffff, 0x8e24aa, 0xff7043, 0x212121, 0x00acc1, 0xf06292, 0x5c6bc0, 0xc0ca33];
const SKINS = [0xf1c27d, 0xe0ac69, 0xc68642, 0x8d5524, 0xffdbac, 0xd9a066];
const SPONSORS = [['SCULTA', '#d32f2f'], ['TURBO', '#1565c0'], ['NITRO', '#f9a825'], ['APEX', '#2e7d32'], ['DRIFT', '#6a1b9a'], ['GRIP', '#ef6c00'], ['BOOST', '#00838f'], ['RACE', '#37474f']];

function canvasTexture(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

// merge boxes (already placed in the world) into one mesh with vertex colours
function merge(list) {
  let n = 0; for (const g of list) n += g.attributes.position.count;
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2), col = new Float32Array(n * 3); let o = 0;
  for (const g of list) {
    const c = g.userData.color, k = g.attributes.position.count;
    pos.set(g.attributes.position.array, o * 3); nor.set(g.attributes.normal.array, o * 3); uv.set(g.attributes.uv.array, o * 2);
    for (let i = 0; i < k; i++) { col[(o + i) * 3] = c.r; col[(o + i) * 3 + 1] = c.g; col[(o + i) * 3 + 2] = c.b; }
    o += k; g.dispose();
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return geo;
}

// the crowd moves: fans bounce and wave, flags flutter. It is all in the vertex shader (one time value, a phase from each fan's place),
// so it costs the CPU nothing however many fans there are
const crowdTime = { value: 0 };
export const tickCrowd = t => { crowdTime.value = t; };
function animate(mat, kind) {
  mat.onBeforeCompile = sh => {
    sh.uniforms.uTime = crowdTime;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;' + (kind === 'person' ? '\nattribute float aPart; attribute float aTile;' : ''))
      .replace('#include <uv_vertex>', '#include <uv_vertex>' + (kind === 'person' ? '\n#ifdef USE_MAP\n vMapUv = (vMapUv + vec2(mod(aTile, 3.0), floor(aTile / 3.0))) * vec2(0.33333334, 0.5);\n#endif' : ''))
      .replace('#include <begin_vertex>', `#include <begin_vertex>
      ${kind === 'person' ? `{ float ph = instanceMatrix[3].x * 0.71 + instanceMatrix[3].z * 1.37, sp = 3.2 + fract(ph * 0.37) * 2.5;
        float cheer = step(0.45, fract(ph * 0.37 + 0.2)), up = max(0.0, sin(uTime * sp + ph));
        transformed.y += up * 0.2 * (1.0 + cheer);
        if (aPart > 2.5 && aPart < 4.5) {   // arms: swing about the shoulder; the cheering half throw them up
          bool left = aPart < 3.5; vec3 piv = vec3(left ? 0.4 : -0.4, 1.1, -0.1); vec3 d = transformed - piv;
          float ang = (left ? 1.0 : -1.0) * (0.12 + 0.1 * sin(uTime * sp * 0.7 + ph) + cheer * up * 2.5), cs = cos(ang), sn = sin(ang);
          transformed = piv + vec3(d.x * cs - d.y * sn, d.x * sn + d.y * cs, d.z);
        }
        transformed.x += sin(uTime * sp * 0.5 + ph) * 0.05;
      }` : `{ float ph = instanceMatrix[3].x * 0.71 + instanceMatrix[3].z * 1.37, sp = 3.2 + fract(ph * 0.37) * 2.5;
        ${kind === 'flag' ? 'transformed.z += sin(uTime * 7.0 + ph + position.x * 5.0) * 0.14 * (position.x - 0.3); transformed.x += sin(uTime * 3.0 + ph) * 0.12 * position.y * 0.3;'
          : 'float up = max(0.0, sin(uTime * sp + ph)); transformed.y += up * 0.14; transformed.x += sin(uTime * sp * 0.5 + ph) * 0.05 * position.y;'} }`}`);
  };
  mat.customProgramCacheKey = () => 'crowd-' + kind;
}
export function addSpectators(o) {
  const { group, pts, tans, nors, N, BARRIER, spacing, mobile, rnd, count, fansK = 1 } = o;
  const keepOut = [], up = new THREE.Vector3(0, 1, 0);
  const dens = mobile ? 0.45 : 1;

  // ----- where do the stands go? on the straightest stretches, with nothing else of the track close behind them -----
  const heading = i => Math.atan2(tans[(i + N) % N].z, tans[(i + N) % N].x);
  const bend = (i, k) => { const a = heading(i); let m = 0; for (let d = -k; d <= k; d += 2) { let df = Math.abs(heading(i + d) - a); if (df > Math.PI) df = 2 * Math.PI - df; m = Math.max(m, df); } return m; };
  const LEN = mobile ? 44 : 56, DEPTH = 1.05, RISE = 0.55, ROWS = 9, SET = BARRIER + 9;
  const kWin = Math.max(2, Math.round((LEN / 2 + 6) / spacing));
  const clear = (i, side, off) => {
    const x = pts[i].x + nors[i].x * side * off, z = pts[i].z + nors[i].z * side * off;
    for (let j = 0; j < N; j += 2) { const dx = pts[j].x - x, dz = pts[j].z - z; if (dx * dx + dz * dz < (off - 3) * (off - 3)) return false; }
    return true;
  };
  const cands = [];
  for (let i = 0; i < N; i += 2) { const b = bend(i, kWin); if (b > 0.07) continue; for (const side of [1, -1]) if (clear(i, side, SET + 14)) cands.push({ i, side, b }); }
  cands.sort((a, b) => a.b - b.b);
  const circ = (a, b) => { const d = Math.abs(a - b) % N; return Math.min(d, N - d); };
  const sites = [];
  const main = cands.filter(c => circ(c.i, 0) < N * 0.14)[0] || cands[0];
  if (main) sites.push(main);
  for (const c of cands) { if (sites.length >= count) break; if (sites.every(s => circ(s.i, c.i) > N * 0.16)) sites.push(c); }

  const boxes = [], roofs = [], boards = [], people = [];
  const mkBox = (w, h, d, x, y, z, M, color, arr) => {
    const g = new THREE.BoxGeometry(w, h, d).toNonIndexed(); g.translate(x, y, z); g.applyMatrix4(M); g.userData.color = new THREE.Color(color); arr.push(g);
  };
  const person = (x, y, z, sc, rot) => people.push({ x, y, z, sc, rot, shirt: SHIRTS[Math.floor(rnd() * SHIRTS.length)], skin: SKINS[Math.floor(rnd() * SKINS.length)], flag: 0, tile: Math.floor(rnd() * 6) });

  sites.forEach(({ i, side }) => {
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion().setFromAxisAngle(up, Math.atan2(-tans[i].z, tans[i].x) + (side < 0 ? Math.PI : 0));
    M.compose(new THREE.Vector3(pts[i].x + nors[i].x * side * SET, 0, pts[i].z + nors[i].z * side * SET), Q, new THREE.Vector3(1, 1, 1));
    const world = (lx, ly, lz) => new THREE.Vector3(lx, ly, lz).applyMatrix4(M);
    // tiers: each row is a concrete step; the seats are the people on it
    for (let r = 0; r < ROWS; r++) mkBox(LEN, RISE * (r + 1), DEPTH, 0, RISE * (r + 1) / 2, DEPTH * (r + 0.5), M, r % 2 ? 0x8f969f : 0x9aa1aa, boxes);
    mkBox(LEN + 1, RISE * ROWS + 1.4, 0.5, 0, (RISE * ROWS + 1.4) / 2, DEPTH * ROWS + 0.25, M, 0x6b727b, boxes);                // back wall
    mkBox(0.5, RISE * ROWS + 0.6, DEPTH * ROWS, -LEN / 2 - 0.25, (RISE * ROWS + 0.6) / 2, DEPTH * ROWS / 2, M, 0x6b727b, boxes);   // side walls
    mkBox(0.5, RISE * ROWS + 0.6, DEPTH * ROWS, LEN / 2 + 0.25, (RISE * ROWS + 0.6) / 2, DEPTH * ROWS / 2, M, 0x6b727b, boxes);
    // roof on posts
    const top = RISE * ROWS + 4.4;
    mkBox(LEN + 3, 0.4, DEPTH * ROWS + 3.4, 0, top, DEPTH * ROWS / 2 - 0.2, M, 0xe6e9ee, roofs);
    mkBox(LEN + 3, 0.5, 0.3, 0, top + 0.35, -1.5, M, 0xd32f2f, roofs);   // red front edge
    for (let k = 0; k <= 5; k++) mkBox(0.35, top, 0.35, -LEN / 2 + k * LEN / 5, top / 2, DEPTH * ROWS - 0.2, M, 0x4b525a, roofs);
    // advertising boards along the front
    const gb = new THREE.BoxGeometry(LEN, 0.9, 0.12).toNonIndexed(); gb.translate(0, 0.55, -0.7); gb.applyMatrix4(M); gb.userData.color = new THREE.Color(0xffffff); boards.push(gb);
    // the crowd: one person every ~0.8 m on every row
    for (let r = 0; r < ROWS; r++) for (let x = -LEN / 2 + 0.6; x < LEN / 2 - 0.4; x += 0.8) {
      if (rnd() > 0.7 * dens + (r > 6 ? -0.1 : 0)) continue;
      const w = world(x + (rnd() - 0.5) * 0.25, RISE * (r + 1), DEPTH * (r + 0.5) + (rnd() - 0.5) * 0.2);
      person(w.x, w.y, w.z, 1, rnd() * 6.28);
    }
    const c = world(0, 0, DEPTH * ROWS / 2); keepOut.push([c.x, c.z, LEN / 2 + 14]);
  });

  // ----- pit building opposite the main stand (long, low, with garage doors) + a control tower -----
  let pitSite = null;
  if (main) {
    const i = main.i, side = -main.side;
    if (clear(i, side, BARRIER + 20)) {
      pitSite = { i, side };
      const L = mobile ? 70 : 90, off = BARRIER + 9;
      const M = new THREE.Matrix4(); M.compose(new THREE.Vector3(pts[i].x + nors[i].x * side * off, 0, pts[i].z + nors[i].z * side * off), new THREE.Quaternion().setFromAxisAngle(up, Math.atan2(-tans[i].z, tans[i].x) + (side < 0 ? Math.PI : 0)), new THREE.Vector3(1, 1, 1));
      const tex = canvasTexture(1024, 128, (c, w, h) => {
        c.fillStyle = '#d9dde3'; c.fillRect(0, 0, w, h);
        for (let x = 10; x < w - 60; x += 96) { c.fillStyle = '#23272e'; c.fillRect(x, 34, 76, 94); c.fillStyle = '#' + ['d32f2f', '1565c0', 'f9a825', '2e7d32'][(x / 96 | 0) % 4]; c.fillRect(x, 20, 76, 12); }
      });
      const bld = new THREE.Mesh(new THREE.BoxGeometry(L, 5.2, 11), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9 }));
      bld.matrixAutoUpdate = false; bld.matrix.multiplyMatrices(M, new THREE.Matrix4().makeTranslation(0, 2.6, 7)); bld.castShadow = !mobile;
      group.add(bld);
      mkBox(L + 2, 0.5, 13, 0, 5.4, 7, M, 0xc9ced6, roofs);
      mkBox(7, 14, 7, L / 2 - 6, 7, 8, M, 0xb7bdc6, boxes); mkBox(7.6, 3, 7.6, L / 2 - 6, 15.4, 8, M, 0x2a4a63, boxes); mkBox(8.2, 0.5, 8.2, L / 2 - 6, 17, 8, M, 0xe6e9ee, roofs);   // control tower
      const c = new THREE.Vector3(0, 0, 8).applyMatrix4(M); keepOut.push([c.x, c.z, L / 2 + 12]);
      // marshals / mechanics standing in front of it
      for (let k = 0; k < 14 * dens; k++) { const w = new THREE.Vector3((rnd() - 0.5) * (L - 8), 0, 0.8 + rnd() * 1.2).applyMatrix4(M); person(w.x, 0, w.z, 1.35, rnd() * 6.28); }
    }
  }

  // ----- fans along the fence at the corners (outside of the bend), some with flags -----
  const fansTarget = Math.round((mobile ? 120 : 260) * fansK);
  let fans = 0;
  for (let t = 0; t < 4000 * fansK && fans < fansTarget; t++) {
    const i = Math.floor(rnd() * N), a0 = tans[(i - 6 + N) % N], a1 = tans[(i + 6) % N], turn = a0.x * a1.z - a0.z * a1.x;
    if (Math.abs(turn) < 0.1) continue;
    const s = turn > 0 ? -1 : 1, off = BARRIER + 2.2 + rnd() * 3.2;
    const x = pts[i].x + nors[i].x * s * off + (rnd() - 0.5) * 2, z = pts[i].z + nors[i].z * s * off + (rnd() - 0.5) * 2;
    if (keepOut.some(([kx, kz, kr]) => (kx - x) ** 2 + (kz - z) ** 2 < kr * kr)) continue;
    person(x, 0, z, 1.35, Math.atan2(-tans[i].z, tans[i].x) + Math.PI / 2 * s);
    if (rnd() < 0.3) people[people.length - 1].flag = 1 + Math.floor(rnd() * SHIRTS.length);
    fans++;
  }

  // ----- tyre stacks on the outside of the corners, marshal posts, a footbridge -----
  const tyres = [];
  for (let t = 0; t < 600 && tyres.length < (mobile ? 70 : 130); t++) {
    const i = Math.floor(rnd() * N), a0 = tans[(i - 8 + N) % N], a1 = tans[(i + 8) % N], turn = a0.x * a1.z - a0.z * a1.x;
    if (Math.abs(turn) < 0.16) continue;
    const s = turn > 0 ? -1 : 1, off = BARRIER + 1.1;
    const x = pts[i].x + nors[i].x * s * off, z = pts[i].z + nors[i].z * s * off;
    if (keepOut.some(([kx, kz, kr]) => (kx - x) ** 2 + (kz - z) ** 2 < kr * kr)) continue;
    for (let h = 0; h < 3; h++) tyres.push([x, 0.2 + h * 0.4, z, (i % 2 ? 0xd32f2f : 0xf5f5f5)]);
  }
  const posts = [];
  for (let k = 0; k < 8; k++) {
    const i = Math.floor((k + 0.3) / 8 * N), s = k % 2 ? 1 : -1, off = BARRIER + 5;
    const x = pts[i].x + nors[i].x * s * off, z = pts[i].z + nors[i].z * s * off;
    if (keepOut.some(([kx, kz, kr]) => (kx - x) ** 2 + (kz - z) ** 2 < kr * kr)) continue;
    posts.push({ x, z, r: Math.atan2(-tans[i].z, tans[i].x) + (s < 0 ? Math.PI : 0) });
  }
  for (const p of posts) {
    const M = new THREE.Matrix4().compose(new THREE.Vector3(p.x, 0, p.z), new THREE.Quaternion().setFromAxisAngle(up, p.r), new THREE.Vector3(1, 1, 1));
    mkBox(2.4, 2.3, 2, 0, 1.15, 0, M, 0xf2f2f2, boxes); mkBox(2.8, 0.25, 2.4, 0, 2.4, 0, M, 0xff6d00, roofs); mkBox(0.08, 4, 0.08, 1.4, 2, 0, M, 0x555a60, boxes); mkBox(0.9, 0.6, 0.04, 1.85, 3.7, 0, M, 0xfdd835, roofs);
    person(p.x, 0, p.z, 1.35, p.r);
    const w = new THREE.Vector3(-2.2, 0, 0.2).applyMatrix4(M); person(w.x, 0, w.z, 1.35, 1);
  }
  // footbridge over the track on a straight (not on the main straight)
  const bi = cands.map(c => c.i).filter(i => circ(i, 0) > N * 0.1 && sites.every(s => circ(s.i, i) > N * 0.05))[0];
  if (bi != null || main) {
    const i = bi != null ? bi : (main.i + Math.round(N * 0.06)) % N, M = new THREE.Matrix4().compose(new THREE.Vector3(pts[i].x, 0, pts[i].z), new THREE.Quaternion().setFromAxisAngle(up, Math.atan2(-tans[i].z, tans[i].x)), new THREE.Vector3(1, 1, 1));
    const half = BARRIER + 3;
    mkBox(3, 0.7, half * 2 + 2, 0, 7.3, 0, M, 0xc9ced6, roofs); mkBox(0.15, 1.1, half * 2 + 2, 1.4, 8.2, 0, M, 0x4b525a, roofs); mkBox(0.15, 1.1, half * 2 + 2, -1.4, 8.2, 0, M, 0x4b525a, roofs);
    for (const s of [-1, 1]) mkBox(1.2, 7, 1.2, 0, 3.5, s * half, M, 0xb7bdc6, boxes);
    const banner = canvasTexture(512, 64, (c, w, h) => { c.fillStyle = '#c62828'; c.fillRect(0, 0, w, h); c.fillStyle = '#fff'; c.font = 'bold 44px system-ui,sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('SCULTA RACER', w / 2, h / 2 + 2); });
    const bm = new THREE.Mesh(new THREE.PlaneGeometry(half * 2 - 2, 2.4), new THREE.MeshBasicMaterial({ map: banner, side: THREE.DoubleSide }));
    bm.matrixAutoUpdate = false; bm.matrix.multiplyMatrices(M, new THREE.Matrix4().compose(new THREE.Vector3(1.55, 8.6, 0), new THREE.Quaternion().setFromAxisAngle(up, Math.PI / 2), new THREE.Vector3(1, 1, 1)));
    group.add(bm);
    for (let k = 0; k < 6 * dens; k++) { const w = new THREE.Vector3((rnd() - 0.5) * 2, 7.65, (rnd() - 0.5) * (half * 2 - 4)).applyMatrix4(M); person(w.x, w.y, w.z, 1.35, rnd() * 6.28); }
  }

  // ----- build the meshes -----
  const stdMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 });
  if (boxes.length) { const m = new THREE.Mesh(merge(boxes), stdMat); m.castShadow = !mobile; m.receiveShadow = true; group.add(m); }
  if (roofs.length) { const m = new THREE.Mesh(merge(roofs), stdMat); m.castShadow = !mobile; group.add(m); }
  if (boards.length) {
    const tex = canvasTexture(1024, 64, (c, w, h) => { const pw = w / SPONSORS.length; SPONSORS.forEach(([t, col], k) => { c.fillStyle = col; c.fillRect(k * pw, 0, pw, h); c.fillStyle = '#fff'; c.font = 'bold 34px system-ui,sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(t, k * pw + pw / 2, h / 2 + 2); }); });
    const m = new THREE.Mesh(merge(boards), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.7 })); group.add(m);
  }
  if (tyres.length) {
    const im = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.5, 0.5, 0.4, 10), new THREE.MeshStandardMaterial({ roughness: 0.9 }), tyres.length), m4 = new THREE.Matrix4(), col = new THREE.Color();
    tyres.forEach(([x, y, z, c], k) => { m4.makeTranslation(x, y, z); im.setMatrixAt(k, m4); im.setColorAt(k, col.setHex(c === 0xd32f2f ? 0x8a2a2a : 0xcfcfcf)); });
    im.castShadow = !mobile; group.add(im);
  }
  if (people.length) {
    // people: Kenney "Blocky Characters" (CC0): 72 triangles each, six looks in ONE texture atlas (one draw call per 150 m cell). Their arms swing
    // and the cheering half throw them up, all in the vertex shader (see animate()).
    const bodyG0 = new THREE.BufferGeometry();
    bodyG0.setAttribute('position', new THREE.Float32BufferAttribute(BODY.pos, 3)); bodyG0.setAttribute('normal', new THREE.Float32BufferAttribute(BODY.nor, 3));
    bodyG0.setAttribute('uv', new THREE.Float32BufferAttribute(BODY.uv, 2)); bodyG0.setAttribute('aPart', new THREE.Float32BufferAttribute(BODY.part, 1)); bodyG0.setIndex(BODY.idx);
    const atlas = new THREE.TextureLoader().load('../preview202/assets/people/atlas.png'); atlas.colorSpace = THREE.SRGBColorSpace; atlas.flipY = false; atlas.magFilter = THREE.NearestFilter; atlas.anisotropy = 4;
    const bodyM = new THREE.MeshStandardMaterial({ map: atlas, roughness: 0.95 });
    animate(bodyM, 'person');
    const poleG = new THREE.BoxGeometry(0.04, 2.3, 0.04).translate(0.3, 1.5, 0), clothG = new THREE.PlaneGeometry(0.8, 0.5).translate(0.7, 2.4, 0);
    const poleM = new THREE.MeshStandardMaterial({ color: 0xdddddd }), clothM = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.8 });
    animate(poleM, 'fan'); animate(clothM, 'flag');
    const cells = new Map(); for (const p of people) { const key = Math.floor(p.x / 150) + ',' + Math.floor(p.z / 150); if (!cells.has(key)) cells.set(key, []); cells.get(key).push(p); }
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), c = new THREE.Color(), one = new THREE.Vector3(1, 1, 1);
    for (const list of cells.values()) {
      const g = bodyG0.clone(), tiles = new Float32Array(list.length), bodies = new THREE.InstancedMesh(g, bodyM, list.length);
      list.forEach((p, k) => {
        const kScale = 0.5 + (p.sc - 1) * 0.857;   // stand rows ~1.0 m (seated / far), fans at the fence ~1.6 m
        m4.compose(new THREE.Vector3(p.x, p.y, p.z), q.setFromAxisAngle(up, p.rot), new THREE.Vector3(kScale, kScale, kScale)); bodies.setMatrixAt(k, m4); tiles[k] = p.tile;
      });
      g.setAttribute('aTile', new THREE.InstancedBufferAttribute(tiles, 1));
      bodies.computeBoundingSphere(); group.add(bodies);
      const flags = list.filter(p => p.flag);
      if (flags.length) {
        const poles = new THREE.InstancedMesh(poleG, poleM, flags.length), cloth = new THREE.InstancedMesh(clothG, clothM, flags.length);
        flags.forEach((p, k) => { m4.compose(new THREE.Vector3(p.x, p.y, p.z), q.setFromAxisAngle(up, p.rot), one); poles.setMatrixAt(k, m4); cloth.setMatrixAt(k, m4); cloth.setColorAt(k, c.setHex(SHIRTS[p.flag - 1])); });
        poles.computeBoundingSphere(); cloth.computeBoundingSphere(); group.add(poles, cloth);
      }
    }
  }
  return keepOut;
}
