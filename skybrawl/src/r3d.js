/* ===== Sky Brawl · Three.js 2.5D renderer: 3D fighters + stages, side-view play plane (z = 0) ===== */
let GL = null;
try { GL = new THREE.WebGLRenderer({ canvas: $('gl'), antialias: true, powerPreference: 'high-performance' }); GL.outputColorSpace = THREE.SRGBColorSpace; } catch (e) { GL = null; }
const R3 = { scene: null, cam: null, hemi: null, sun: null, stage: null, fl: null, stageG: null, upd: null, sunS: null, clouds: [], parts: null, pcfg: null, cw: 0, ch: 0, dpr: 1, fov: 34, shadowTex: null, tmp: new THREE.Vector3(), pitch: 0, yaw: 0, hit: 0 };
const toonGrad = (() => { const t = new THREE.DataTexture(new Uint8Array([78, 138, 204, 255]), 4, 1, THREE.RedFormat); t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true; return t; })();
const OLM = new THREE.MeshBasicMaterial({ color: 0x141a21, side: THREE.BackSide });
const toon = (c, o) => new THREE.MeshToonMaterial(Object.assign({ color: c, gradientMap: toonGrad }, o || {}));
function mk(geo, mat, x, y, z, ol) {
  const m = new THREE.Mesh(geo, mat); m.position.set(x || 0, y || 0, z || 0);
  if (ol) { const o = new THREE.Mesh(geo, OLM); o.scale.setScalar(ol); m.add(o); }
  return m;
}
const sphere = (r, ws = 18, hs = 12) => new THREE.SphereGeometry(r, ws, hs), capsule = (r, len) => new THREE.CapsuleGeometry(r, Math.max(.1, len), 4, 10), box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
function hash(i) { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); }
function glowTex(r, g, b) { const c = document.createElement('canvas'); c.width = c.height = 128; const q = c.getContext('2d'), gr = q.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, `rgba(${r},${g},${b},1)`); gr.addColorStop(.25, `rgba(${r},${g},${b},.55)`); gr.addColorStop(1, `rgba(${r},${g},${b},0)`); q.fillStyle = gr; q.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c); }
function cloudTex() { const c = document.createElement('canvas'); c.width = 256; c.height = 128; const q = c.getContext('2d'); for (let i = 0; i < 12; i++) { const x = 40 + hash(i) * 176, y = 64 + (hash(i + 9) - .5) * 24, r = 22 + hash(i + 3) * 26, gr = q.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, 'rgba(255,255,255,.9)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); q.fillStyle = gr; q.fillRect(0, 0, 256, 128); } return new THREE.CanvasTexture(c); }

/* ---------- fighter models (procedural, ~1 unit = 1 px of the 2D sim) ---------- */
function buildModel(ch) {
  const C = ch.col, tw = ch.weight > 1.2 ? 1.18 : 1, lr = (ch.weight > 1.2 ? 12.5 : 10.5) / 2, ar = (ch.weight > 1.2 ? 10.5 : 8.5) / 2, mats = [];
  const T = (c, o) => { const m = toon(c, o); m.userData.e0 = m.emissive.clone(); mats.push(m); return m; };
  const skin = T(C.skin), main = T(C.main), dark = T(C.dark), acc = T(C.acc), hair = T(C.hair), eyeW = T('#fffdf5'), eyeK = T('#1a1620');
  const root = new THREE.Group(), pivot = new THREE.Group(), body = new THREE.Group(); root.add(pivot); pivot.position.y = 48; pivot.add(body); body.position.y = -48;
  const pelvis = new THREE.Group(); body.add(pelvis);
  const torso = new THREE.Group(); pelvis.add(torso);
  const tmesh = mk(capsule(11.5 * tw, 10), main, 0, 16.5, 0, 1.12); tmesh.scale.z = .78; torso.add(tmesh);
  torso.add(mk(new THREE.CylinderGeometry(12.2 * tw, 12.2 * tw, 5.5, 14), dark, 0, 3, 0, 1.1));
  const buckle = mk(box(3, 5, 4), acc, 11.4 * tw, 3, 0); torso.add(buckle); torso.add(mk(sphere(3.6, 10, 8), acc, 9 * tw, 18, 0));
  const head = new THREE.Group(); head.position.y = 33; torso.add(head); const hg = new THREE.Group(); hg.position.y = 16; head.add(hg);
  hg.add(mk(sphere(13.2), skin, 0, 0, 0, 1.09));
  const eyes = []; for (const z of [-1, 1]) { const e = new THREE.Group(); e.position.set(10.4, 1.5, z * 5.4); e.add(mk(sphere(2.9, 10, 8), eyeW, 0, 0, 0)); e.add(mk(sphere(1.7, 8, 6), eyeK, 1.1, 0, 0)); hg.add(e); eyes.push(e); }
  const brows = []; for (const z of [-1, 1]) { const b = mk(box(1.6, 1.4, 5.6), eyeK, 11.2, 6.4, z * 5.4); hg.add(b); brows.push(b); }
  const hs = C.hairStyle; let tail = null;
  const cap = (r, th) => new THREE.SphereGeometry(r, 18, 10, 0, TAU, 0, th);
  if (hs === 'hood') { const h = mk(cap(15.4, PI * .66), hair, -2.5, 1, 0, 1.06); h.rotation.z = .5; hg.add(h); const pt = mk(new THREE.ConeGeometry(7, 20, 8), hair, -16, 4, 0, 1.08); pt.rotation.z = 1.9; hg.add(pt); hg.add(mk(box(2, 3, 12), acc, 9.8, 7.8, 0)); }
  else { const h = mk(cap(14.2, PI * .52), hair, -1.5, 1.2, 0, 1.07); h.rotation.z = .42; hg.add(h); }
  if (hs === 'spike') { [[-5, 14, .3, 15], [-11, 9, 1.0, 14], [2, 15, -.2, 13], [-14, 2, 1.45, 12]].forEach(([x, y, r, l], i) => { const c = mk(new THREE.ConeGeometry(4.6, l, 7), hair, x, y, (i % 3 - 1) * 3.2, 1.1); c.rotation.z = r; hg.add(c); }); }
  if (hs === 'beard') { hg.add(mk(sphere(9.2, 14, 10), hair, 5.5, -7.6, 0, 1.1)); const b = hg.children[hg.children.length - 1]; b.scale.set(1, 1.05, 1.15); hg.add(mk(box(2.6, 2.4, 9), hair, 10.8, 3.8, 0)); }
  if (hs === 'pony') { tail = new THREE.Group(); tail.position.set(-12, 6, 0); hg.add(tail); const t = mk(capsule(4.2, 18), hair, -3, -9, 0, 1.15); t.rotation.z = .35; tail.add(t); tail.add(mk(sphere(3.4, 8, 6), acc, 0, 0, 0)); }
  // scarf
  const scarf = new THREE.Group(); scarf.position.set(-3, 31, 0); torso.add(scarf); const sc = []; let par = scarf; for (let i = 0; i < 4; i++) { const g = new THREE.Group(); g.position.x = i ? -9.5 : 0; par.add(g); g.add(mk(box(11, 6.5 - i * .6, 3), acc, -4, 0, 0, 1.12)); par = g; sc.push(g); }
  const mkArm = (z, m1, m2, pad) => {
    const a = new THREE.Group(); a.position.set(0, 31, z * 9.6 * tw); torso.add(a);
    a.add(mk(capsule(ar, 19 - ar * 2 + ar), m1, 0, -9.5, 0, 1 + 2 / ar));
    if (pad) { a.add(mk(sphere(8.2 * tw, 14, 10), main, 0, 0, 0, 1.12)); a.add(mk(sphere(2.6, 8, 6), acc, 2, 2, z * 6)); }
    const el = new THREE.Group(); el.position.y = -19; a.add(el); el.add(mk(capsule(ar * .92, 19 - ar * 2 + ar), skin, 0, -9.5, 0, 1 + 2 / ar)); el.add(mk(sphere(ar * 1.02 + .6, 10, 8), skin, 0, -19, 0, 1.2));
    return { g: a, el };
  };
  const aF = mkArm(1, main, skin, true), aB = mkArm(-1, dark, skin, false);
  const mkLeg = (z, m1) => {
    const l = new THREE.Group(); l.position.set(0, 0, z * 6.4); pelvis.add(l);
    l.add(mk(capsule(lr, 23 - lr * 2 + lr), m1, 0, -11.5, 0, 1 + 2 / lr));
    const kn = new THREE.Group(); kn.position.y = -23; l.add(kn); kn.add(mk(capsule(lr * .92, 23 - lr * 2 + lr), dark, 0, -11.5, 0, 1 + 2 / lr));
    const bt = new THREE.Group(); bt.position.y = -23; kn.add(bt); bt.add(mk(box(17, 7.5, 11.5), dark, 3.4, -1.4, 0, 1.12)); bt.add(mk(box(4, 3, 12), acc, 8, 1.2, 0));
    return { g: l, kn, bt };
  };
  const lF = mkLeg(1, main), lB = mkLeg(-1, dark);
  const W = buildWeapon(ch, C), W2 = ch.weapon === 'blades' ? buildWeapon(ch, C) : null; body.add(W); if (W2) body.add(W2);
  return { root, pivot, body, pelvis, torso, head, hg, aF, aB, lF, lB, W, W2, eyes, brows, scarf: sc, tail, mats, yaw: .4, ch };
}
function buildWeapon(ch, C) {
  const g = new THREE.Group(), met = toon(C.metal, { emissive: ch.weapon === 'blades' ? C.acc : '#202830', emissiveIntensity: ch.weapon === 'blades' ? .35 : .25 }), wood = toon('#6a452b'), gold = toon('#d9b44a'), acc = toon(C.acc, { emissive: C.acc, emissiveIntensity: .25 }), len = WEAPONS[ch.weapon].len;
  g.userData.mats = [met, wood, gold, acc];
  const blade = (L, w, th, m, y0) => { const s = new THREE.Shape(); s.moveTo(-w, 0); s.lineTo(-w * .85, -(L - w * 3)); s.lineTo(0, -L); s.lineTo(w * .85, -(L - w * 3)); s.lineTo(w, 0); s.closePath(); const geo = new THREE.ExtrudeGeometry(s, { depth: th, bevelEnabled: true, bevelThickness: .8, bevelSize: .8, bevelSegments: 1 }); geo.translate(0, y0, -th / 2); return mk(geo, m, 0, 0, 0, 1.0); };
  if (ch.weapon === 'sword') {
    g.add(mk(new THREE.CylinderGeometry(2.4, 2.4, 14, 8), wood, 0, 3, 0, 1.25)); g.add(mk(sphere(3.6, 8, 6), acc, 0, 11, 0)); g.add(mk(box(21, 5, 7), gold, 0, -4.5, 0, 1.12)); const b = blade(len, 4.4, 2.8, met, -6); g.add(b);
  } else if (ch.weapon === 'hammer') {
    g.add(mk(new THREE.CylinderGeometry(3, 3, len + 18, 8), wood, 0, -len / 2 + 5, 0, 1.2)); g.add(mk(box(7, 3, 7), acc, 0, 0, 0)); g.add(mk(box(7, 3, 7), acc, 0, 9, 0));
    g.add(mk(box(46, 28, 28), toon('#bdc4cc', { emissive: '#222a32', emissiveIntensity: .25 }), 0, -len + 1, 0, 1.07)); g.add(mk(box(48, 6, 30), toon('#8a939d'), 0, -len + 11, 0)); g.add(mk(box(48, 6, 30), toon('#8a939d'), 0, -len - 9, 0)); g.add(mk(sphere(4, 8, 6), acc, 0, -len + 1, 15.5));
  } else if (ch.weapon === 'spear') {
    g.add(mk(new THREE.CylinderGeometry(2.4, 2.4, len + 20, 8), wood, 0, -len / 2 + 10, 0, 1.25)); g.add(mk(new THREE.ConeGeometry(6, 26, 4), met, 0, -len - 3, 0, 1.2)); g.children[g.children.length - 1].scale.z = .35;
    const tl = mk(box(4, 16, 2), acc, 0, -len + 18, 0); tl.rotation.z = .2; g.add(tl); g.add(mk(sphere(3.4, 8, 6), gold, 0, -len + 8, 0));
  } else {
    g.add(mk(new THREE.CylinderGeometry(2, 2, 11, 8), wood, 0, 4, 0, 1.25)); g.add(mk(box(13, 3.4, 6), gold, 0, -2, 0, 1.1)); const b = blade(len + 12, 3.6, 2.2, met, -3); b.rotation.z = 0; g.add(b);
  }
  return g;
}
function flashModel(M, f) {
  const k = f.flash > 0 ? f.flash * .85 : 0, dd = f.state === 'dodge' ? .55 : 0, sp = f.state === 'atk' && f.mv && f.mv.special ? .5 + .3 * Math.sin(f.anim * 40) : 0;
  const rdy = f.meter >= 100 && f.alive ? .12 + .1 * Math.sin(f.anim * 6) : 0;
  const all = M.mats.concat(M.W.userData.mats, M.W2 ? M.W2.userData.mats : []);
  const hit = k > 0 || dd > 0 || sp > 0 || rdy > 0;
  for (const m of all) {
    if (!hit) { if (m.userData.hot) { m.emissive.copy(m.userData.e0 || m.emissive); m.userData.hot = false; } continue; }
    const e = m.userData.e0 || m.emissive; if (!m.userData.e0) m.userData.e0 = m.emissive.clone();
    m.emissive.setRGB(Math.max(e.r, k + sp + rdy * 1.5, dd * .15), Math.max(e.g, k + sp * .8 + rdy * .9, dd * .5), Math.max(e.b, k + sp * .3, dd * .8)); m.userData.hot = true;
  }
}
function poseModel(M, f, P, R, t) {
  const ch = f.ch, sc = ch.scale, face = f.face;
  M.pelvis.position.y = -R.hip[1]; M.torso.rotation.z = -P.lean; M.head.rotation.z = -(P.lean * .3 + P.head);
  M.aF.g.rotation.z = P.af[0] + P.lean; M.aF.el.rotation.z = P.af[1]; M.aB.g.rotation.z = P.ab[0] + P.lean; M.aB.el.rotation.z = P.ab[1];
  for (const [L, a] of [[M.lF, P.lf], [M.lB, P.lb]]) { L.g.rotation.z = a[0]; L.kn.rotation.z = -a[1]; L.bt.rotation.z = -.4 * (a[0] - a[1]); }
  const hz = 9.6 * (ch.weight > 1.2 ? 1.18 : 1);
  M.W.position.set(R.fa[2], -R.fa[3], hz); M.W.rotation.z = P.wa;
  if (M.W2) { M.W2.position.set(R.ba[2], -R.ba[3], -hz); M.W2.rotation.z = P.ab[0] + P.ab[1] - .1; }
  else if (ch.weapon === 'hammer') { /* two-handed: back hand follows the shaft */ M.aB.g.rotation.z = P.af[0] + P.lean - .1; M.aB.el.rotation.z = P.af[1] + .1; }
  const wv = clamp(-f.vx * face * .016, -1, 1) - .45 + (f.grounded ? 0 : (f.vy > 0 ? -.4 : .35));
  M.scarf.forEach((g, i) => { g.rotation.z = (i ? 1 : 0) * (.2 + Math.sin(t * 8 + i * 1.2) * .22 * (1 + Math.abs(f.vx) / 320)) - (i ? wv * .12 : -.35 - wv * .3) * (i ? 1 : 1); });
  if (M.tail) M.tail.rotation.z = Math.sin(t * 7) * .2 + clamp(f.vx * face * -.0012, -.5, .5) + (f.grounded ? 0 : .4);
  const ang = P.brow > 0, hurt = P.brow < 0;
  M.brows.forEach(b => { b.rotation.z = ang ? -.5 : hurt ? .55 : -.08; b.position.y = ang ? 5.6 : 6.6; });
  const bl = hurt ? .35 : (Math.sin(t * .9) > .985 ? .15 : 1); M.eyes.forEach(e => e.scale.y = bl);
}

/* ---------- stage ---------- */
function disposeTree(o) { o.traverse(n => { if (n.geometry) n.geometry.dispose(); if (n.material && n.material !== OLM) { (Array.isArray(n.material) ? n.material : [n.material]).forEach(m => m.dispose()); } }); }
function jitterGeo(geo, amp, seed) { const p = geo.attributes.position; for (let i = 0; i < p.count; i++) { const k = Math.round(p.getX(i) * 7) + '_' + Math.round(p.getY(i) * 7) + '_' + Math.round(p.getZ(i) * 7); let h = 0; for (let c = 0; c < k.length; c++) h = (h * 31 + k.charCodeAt(c) + seed) | 0; p.setXYZ(i, p.getX(i) + (hash(h) - .5) * amp, p.getY(i) + (hash(h + 5) - .5) * amp, p.getZ(i) + (hash(h + 9) - .5) * amp); } geo.computeVertexNormals(); return geo; }
function buildIsland(s, st, seed) {
  const g = new THREE.Group(), w = s.x2 - s.x1, cx = (s.x1 + s.x2) / 2, dz = 300, rock = st.rock, T = c => toon(c, { flatShading: false });
  const hgt = 230 + w * .3, cone = jitterGeo(new THREE.CylinderGeometry(.5, .13, 1, 9, 3), .18, seed); cone.scale(w * 1.04, hgt, dz * .92);
  const body = mk(cone, new THREE.MeshToonMaterial({ color: rock[0], gradientMap: toonGrad, flatShading: true }), cx, -s.y1 - 16 - hgt / 2, 0); g.add(body);
  const under = jitterGeo(new THREE.ConeGeometry(.5, 1, 7, 2), .25, seed + 3); under.scale(w * .55, hgt * .8, dz * .5); under.rotateX(PI); g.add(mk(under, new THREE.MeshToonMaterial({ color: rock[1], gradientMap: toonGrad, flatShading: true }), cx + (hash(seed) - .5) * w * .2, -s.y1 - 16 - hgt - hgt * .35, 0));
  g.add(mk(box(w + 6, 8, dz), T(rock[1]), cx, -s.y1 - 18, 0, 1.0)); g.add(mk(box(w + 2, 18, dz - 6), T(st.grass[1]), cx, -s.y1 - 9, 0)); g.add(mk(box(w + 4, 7, dz - 4), T(st.grass[0]), cx, -s.y1 - 3.5, 0));
  g.children[g.children.length - 1].geometry.translate(0, 0, 0);
  const front = mk(box(w + 5, 15, 8), T(st.grass[0]), cx, -s.y1 - 7.5, dz / 2 - 2); g.add(front);
  for (let i = 0; i < 9; i++) { const x = s.x1 + 20 + hash(seed + i) * (w - 40), c = mk(new THREE.ConeGeometry(2.4 + hash(i + seed) * 1.6, 9 + hash(i * 3 + seed) * 8, 4), T(st.grass[0]), x, -s.y1 + 4, 40 + hash(i + 40 + seed) * 90); g.add(c); }
  for (let i = 0; i < 4; i++) { const x = s.x1 + w * (.12 + hash(seed + i * 7) * .76), r = 22 + hash(seed + i) * 26, d = jitterGeo(new THREE.ConeGeometry(r, 80 + hash(seed + i * 2) * 120, 6, 1), .2, seed + i); d.rotateX(PI); g.add(mk(d, new THREE.MeshToonMaterial({ color: rock[2], gradientMap: toonGrad, flatShading: true }), x, -s.y1 - hgt * .7 - 40, (hash(seed + i * 9) - .5) * dz * .6)); }
  const gl = st.glow.split(',').map(Number), gm = new THREE.MeshBasicMaterial({ color: new THREE.Color(gl[0] / 255, gl[1] / 255, gl[2] / 255), fog: false });
  for (let i = 0; i < 3; i++) { const x = s.x1 + w * (.1 + .8 * hash(seed + i * 5 + 1)), z = -dz / 2 + 30 + hash(seed + i * 3) * 50, h = 24 + hash(seed + i) * 40; const cr = mk(new THREE.OctahedronGeometry(10, 0), gm, x, -s.y1 + h * .6, z); cr.scale.set(.8, h / 10, .8); g.add(cr); }
  return g;
}
function buildPillar(x, y, z, h, st, broken) { const g = new THREE.Group(), s = toon(st.stone[0]), d = toon(st.stone[1]); g.add(mk(box(46, 12, 46), d, x, y + 6, z, 1.04)); const c = mk(new THREE.CylinderGeometry(15, 17, h, 10), s, x, y + 12 + h / 2, z, 1.05); g.add(c); if (broken) { c.rotation.z = .04; g.add(mk(box(26, 14, 24), s, x + 30, y + 7, z + 28)); } else g.add(mk(box(44, 12, 44), d, x, y + 12 + h + 6, z, 1.04)); return g; }
function buildSky(st) {
  const g = new THREE.Group(), c = document.createElement('canvas'); c.width = 4; c.height = 256; const q = c.getContext('2d'), gr = q.createLinearGradient(0, 0, 0, 256); st.sky.forEach((col, i) => gr.addColorStop(i / (st.sky.length - 1), col)); q.fillStyle = gr; q.fillRect(0, 0, 4, 256);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; R3.scene.background = tex;
  const sc = st.sun.col.split(',').map(Number), sm = new THREE.SpriteMaterial({ map: glowTex(sc[0], sc[1], sc[2]), blending: THREE.AdditiveBlending, depthWrite: false, fog: false, transparent: true, opacity: .95 }); const sun = new THREE.Sprite(sm); sun.scale.set(2600 * st.sun.r, 2600 * st.sun.r, 1); g.add(sun); R3.sunS = sun;
  st.ridges.forEach((r, i) => { const fn = ridgeFn(r.s), pts = [], z = -2600 - i * 700, k = 3.3 + i * .9; pts.push(new THREE.Vector2(-16000, -4000)); for (let x = -16000; x <= 16000; x += 140) pts.push(new THREE.Vector2(x, -520 * k * .35 + (fn((x / 16000 + 1) * 2048 * 0 + x * .0018) * 1) * 620 * r.amp * k * 3.2 - i * 40)); pts.push(new THREE.Vector2(16000, -4000)); const m = mk(new THREE.ShapeGeometry(new THREE.Shape(pts)), new THREE.MeshBasicMaterial({ color: r.col, fog: false }), 0, 0, z); g.add(m); });
  const ct = cloudTex(), cc = st.cloud[0].split(',').map(Number); R3.clouds = [];
  for (let i = 0; i < 18; i++) { const m = new THREE.SpriteMaterial({ map: ct, transparent: true, opacity: (.35 + hash(i) * .4) * st.cloud[1] + .15, depthWrite: false, color: new THREE.Color(cc[0] / 255, cc[1] / 255, cc[2] / 255), fog: false }), s = new THREE.Sprite(m), z = -500 - hash(i + 4) * 2400, sz = 700 + hash(i + 8) * 1100; s.scale.set(sz * 2, sz, 1); s.position.set(-3500 + hash(i + 11) * 7000, -700 + hash(i + 2) * 900 + (z < -1600 ? 200 : 0), z); g.add(s); R3.clouds.push({ s, v: 6 + hash(i) * 14, z }); }
  for (let i = 0; i < 6; i++) { const z = -900 - hash(i + 20) * 1700, x = -2600 + hash(i + 30) * 5200, w = 380 + hash(i + 40) * 520, y = -420 + hash(i + 50) * 520, ig = buildIsland({ x1: -w / 2, x2: w / 2, y1: 0 }, st, 40 + i); ig.scale.set(1, 1, .5); ig.position.set(x, y, z); g.add(ig); }
  return g;
}
function buildStage3D(st) {
  if (R3.stageG) { R3.scene.remove(R3.stageG); disposeTree(R3.stageG); }
  const G3 = new THREE.Group(); R3.stageG = G3; G3.add(buildSky(st));
  const hz = new THREE.Color(...st.haze.split(',').map(v => v / 255));
  R3.scene.fog = new THREE.Fog(hz, 1600, 7200);
  R3.hemi.color.set(st.sky[1]); R3.hemi.groundColor.set(st.rock[1]); R3.hemi.intensity = st.id === 'dusk' ? 1.05 : 1.15; R3.sun.color.set(`rgb(${st.sun.col})`); R3.sun.intensity = 1.7;
  st.solids.forEach((s, i) => G3.add(buildIsland(s, st, 7 + i * 13)));
  if (st.id === 'ruins') {
    G3.add(buildPillar(-390, 0, -90, 110, st, false)); G3.add(buildPillar(390, 0, -90, 76, st, true)); G3.add(buildPillar(-320, 0, 80, 40, st, true));
    const lint = mk(box(250, 20, 42), toon(st.stone[0]), -240 + 0, -0 + 140, -90, 1.03); lint.position.set(-390 + 125, 12 + 110 + 12 + 10, -90); G3.add(lint);
  } else { const em = new THREE.MeshBasicMaterial({ color: 0xff7a32, fog: false }); for (let i = 0; i < 6; i++) { const x = -640 + i * 250 + hash(i) * 60, r = mk(new THREE.OctahedronGeometry(8, 0), em, x, -156 - hash(i) * 40, 20); G3.add(r); } }
  R3.platMesh = st.softs.map((p, i) => {
    const g = new THREE.Group(); g.add(mk(box(p.w, 14, 120), toon(st.stone[0]), 0, -7, 0, 1.03)); g.add(mk(box(p.w - 8, 9, 112), toon(st.stone[1]), 0, -17, 0)); g.add(mk(box(p.w * .7, 2.4, 5), new THREE.MeshBasicMaterial({ color: `rgb(${st.glow})`, fog: false }), 0, 0.6, 55));
    const d = new THREE.ConeGeometry(p.w * .32, 60, 6); d.rotateX(PI); g.add(mk(d, new THREE.MeshToonMaterial({ color: st.rock[1], gradientMap: toonGrad, flatShading: true }), 0, -52, 0)); g.position.set(p.cx, -p.y, 0); G3.add(g); return g;
  });
  const n = 150, pos = new Float32Array(n * 3), geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); R3.pn = n; R3.ph = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { R3.ph[i * 3] = hash(i) * 3000 - 1500; R3.ph[i * 3 + 1] = hash(i + 7) * 1200 - 500; R3.ph[i * 3 + 2] = hash(i + 13) * 700 - 400; }
  const em = st.amb === 'ember', pm = new THREE.PointsMaterial({ color: em ? 0xffa050 : 0xffd6e4, size: em ? 7 : 9, sizeAttenuation: true, transparent: true, opacity: em ? .9 : .8, depthWrite: false, blending: em ? THREE.AdditiveBlending : THREE.NormalBlending, fog: false });
  const pts = new THREE.Points(geo, pm); pts.frustumCulled = false; G3.add(pts); R3.parts = pts; R3.amb = st.amb;
  R3.scene.add(G3); R3.stage = st;
}
function updateStage3D(t, dt) {
  const st = G.stage; st.softs.forEach((p, i) => { const g = R3.platMesh[i]; if (g) g.position.x = p.cx; });
  for (const c of R3.clouds) { c.s.position.x += c.v * dt; if (c.s.position.x > 4200) c.s.position.x = -4200; }
  const pos = R3.parts.geometry.attributes.position, em = R3.amb === 'ember';
  for (let i = 0; i < R3.pn; i++) { const h = R3.ph, sp = em ? 40 : 22; h[i * 3] += (em ? 12 : -26) * dt + Math.sin(t * .8 + i) * .4; h[i * 3 + 1] += (em ? sp : -sp * .6) * dt; if (h[i * 3 + 1] > 800) h[i * 3 + 1] = -500; if (h[i * 3 + 1] < -500) h[i * 3 + 1] = 800; if (h[i * 3] > 1500) h[i * 3] = -1500; if (h[i * 3] < -1500) h[i * 3] = 1500; pos.setXYZ(i, h[i * 3] + R3.camX * .0, h[i * 3 + 1], h[i * 3 + 2]); }
  pos.needsUpdate = true;
}

/* ---------- scene setup / per-frame ---------- */
function initGL() {
  if (!GL || R3.scene) return; R3.scene = new THREE.Scene(); R3.cam = new THREE.PerspectiveCamera(R3.fov, 1, 20, 14000);
  R3.hemi = new THREE.HemisphereLight(0xffffff, 0x888888, 1.1); R3.scene.add(R3.hemi);
  R3.sun = new THREE.DirectionalLight(0xffffff, 1.7); R3.sun.position.set(-500, 900, 800); R3.scene.add(R3.sun);
  const c = document.createElement('canvas'); c.width = c.height = 64; const q = c.getContext('2d'), gr = q.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(0,0,0,.55)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); q.fillStyle = gr; q.fillRect(0, 0, 64, 64); R3.shadowTex = new THREE.CanvasTexture(c);
}
function syncFighters() {
  if (R3.fl === G.fighters) return;
  if (R3.fl) for (const f of R3.fl) if (f.m) { R3.scene.remove(f.m.root); R3.scene.remove(f.shadow); disposeTree(f.m.root); f.m = null; }
  R3.fl = G.fighters;
  for (const f of G.fighters) { f.m = buildModel(f.ch); R3.scene.add(f.m.root); f.shadow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: R3.shadowTex, transparent: true, depthWrite: false, fog: false })); f.shadow.rotation.x = -PI / 2; R3.scene.add(f.shadow); f.pad = null; }
}
function frameFighter(f, t) {
  const M = f.m; if (!M) return; const ch = f.ch, sc = ch.scale, face = f.face, st = f.state;
  M.root.visible = f.alive; f.shadow.visible = f.alive; if (!f.alive) return;
  const P = poseOf(f), R = rig(f, P);
  poseModel(M, f, P, R, f.anim);
  const sq = f.squash, shk = f.shakeT > 0 ? (Math.random() - .5) * 5 : 0, stretch = Math.hypot(f.vx, f.vy) > 900 && st === 'hurt' ? .1 : 0;
  M.root.position.set(f.x + shk, -f.y + (f.shakeT > 0 ? (Math.random() - .5) * 4 : 0), 0);
  M.body.scale.set(face * sc * (1 + sq * .12 - stretch * .6), sc * (1 - sq * .14 + stretch), sc);
  const tgt = st === 'atk' ? .1 : st === 'dodge' ? .08 : st === 'hurt' ? .22 : Math.abs(f.vx) > 60 ? .34 : .62; M.yaw += (tgt - M.yaw) * Math.min(1, .2); M.body.rotation.y = -face * M.yaw;
  let rz = -f.rot * face; if (st === 'dodge') { const p = c01(f.dt / .34); rz = f.dodgeAir ? -p * TAU * face : (Math.abs(f.vx) > 60 ? -p * TAU * sgn(f.vx) : 0); }
  M.pivot.rotation.z = rz; M.pivot.scale.setScalar(1);
  M.body.visible = !(f.inv > 0 && st !== 'dodge' && st !== 'spawn' && f.inv < 3 && ((f.anim * 22) | 0) % 2 === 0 && f.inv > .05 && f.state !== 'atk');
  flashModel(M, f);
  const sy = shadowY(f.x, f.y), sh = f.shadow;
  if (sy < 1e8) { const d = clamp((sy - f.y) / 420, 0, 1), s = 54 * sc * (1 - d * .45); sh.position.set(f.x, -sy + 1.5, 0); sh.scale.set(s * 1.1, s * .75, 1); sh.material.opacity = .85 * (1 - d * .75); sh.visible = true; } else sh.visible = false;
}
function frame3D(cw, ch, dt) {
  if (!GL) return; initGL(); const st = G.stage;
  if (R3.stage !== st) buildStage3D(st);
  syncFighters();
  const dpr = Math.min(window.devicePixelRatio || 1, COARSE ? 1.6 : 2); if (R3.cw !== cw || R3.ch !== ch || R3.dpr !== dpr) { GL.setPixelRatio(dpr); GL.setSize(cw, ch, false); R3.cam.aspect = cw / ch; R3.cw = cw; R3.ch = ch; R3.dpr = dpr; }
  const k = R3.fov * PI / 360, vh = ch / cam.s, dist = (vh / 2) / Math.tan(k) / (1 + G.punch);
  // 2.5D camera: tilts up/down with the action and swings sideways with the camera's travel
  const ty = -cam.y, tgYaw = clamp(cam.x / 2600, -.2, .2) + Math.sin(G.bgT * .13) * .012, tgPitch = .13 + clamp((cam.y + 120) / 3600, -.05, .07);
  R3.yaw += (tgYaw - R3.yaw) * Math.min(1, dt * 3); R3.pitch += (tgPitch - R3.pitch) * Math.min(1, dt * 3);
  const sh = G.shake, ox = sh ? (Math.random() - .5) * sh * 1.6 : 0, oy = sh ? (Math.random() - .5) * sh * 1.6 : 0;
  const cp = Math.cos(R3.pitch), c = R3.cam;
  c.position.set(cam.x + Math.sin(R3.yaw) * dist * cp + ox, ty + Math.sin(R3.pitch) * dist + oy, Math.cos(R3.yaw) * dist * cp); c.lookAt(cam.x + ox * .6, ty + oy * .6, 0);
  c.rotateZ((Math.random() - .5) * sh * .0012 + (G.endT > 0 ? Math.sin(G.bgT * 2) * .01 : 0)); c.updateMatrixWorld(); R3.camX = cam.x;
  c.fov = R3.fov; c.updateProjectionMatrix();
  updateStage3D(G.bgT, dt);
  const sp = R3.sunS; if (sp) { const fw = new THREE.Vector3(); c.getWorldDirection(fw); const rt = new THREE.Vector3().crossVectors(fw, c.up).normalize(), up = new THREE.Vector3().crossVectors(rt, fw).normalize(), D = 5200, vh2 = Math.tan(k) * D; sp.position.copy(c.position).addScaledVector(fw, D).addScaledVector(rt, (st.sun.x - .5) * 2 * vh2 * c.aspect).addScaledVector(up, (.5 - st.sun.y) * 2 * vh2); }
  for (const f of G.fighters) frameFighter(f, G.bgT);
  GL.render(R3.scene, c);
}
/* world (x, y-down) -> screen px on the play plane; k = px per world unit there */
const PJ = { x: 0, y: 0, k: 1 };
function pj(x, y) {
  const v = R3.tmp.set(x, -y, 0), c = R3.cam; v.applyMatrix4(c.matrixWorldInverse); const zc = -v.z; v.applyMatrix4(c.projectionMatrix); PJ.x = (v.x * .5 + .5) * R3.cw; PJ.y = (-v.y * .5 + .5) * R3.ch; PJ.k = (R3.ch / 2) / (Math.tan(R3.fov * PI / 360) * Math.max(10, zc)); return PJ;
}

/* ---------- character portraits (menu cards + HUD) rendered once from the same 3D models ---------- */
const PORT = [];
function makePortraits() {
  if (!GL) return; initGL(); const sc = new THREE.Scene(), cm = new THREE.PerspectiveCamera(30, 3 / 4, 10, 2000), rt = new THREE.WebGLRenderTarget(240, 320, { samples: 4 });
  sc.add(new THREE.HemisphereLight(0xdff2ff, 0x806a58, 1.15)); const dl = new THREE.DirectionalLight(0xfff0d0, 1.8); dl.position.set(-200, 400, 500); sc.add(dl);
  cm.position.set(40, 66, 360); cm.lookAt(0, 54, 0); const prevPR = GL.getPixelRatio(), buf = new Uint8Array(240 * 320 * 4);
  CHARS.forEach((ch, i) => {
    const M = buildModel(ch); sc.add(M.root); const fk = { ch, x: 0, y: 0, face: 1, state: 'free', anim: 2.3, runPh: 0, vx: 0, vy: 0, grounded: true, squash: 0, rot: 0, flash: 0, inv: 0, mv: null, slot: 0, at: 0, dt: 0, meter: 0, alive: true, dodgeAir: false };
    const P = poseOf(fk), R = rig(fk, P); poseModel(M, fk, P, R, 2.3); M.body.scale.set(ch.scale, ch.scale, ch.scale); M.body.rotation.y = -.85; M.W.rotation.z += .0;
    const oc = new THREE.Color(); GL.getClearColor(oc); const oa = GL.getClearAlpha(); GL.setClearColor(0x000000, 0); GL.setRenderTarget(rt); GL.clear(); GL.render(sc, cm); GL.readRenderTargetPixels(rt, 0, 0, 240, 320, buf); GL.setRenderTarget(null); GL.setClearColor(oc, oa);
    const cv = document.createElement('canvas'); cv.width = 240; cv.height = 320; const q = cv.getContext('2d'), id = q.createImageData(240, 320);
    for (let y = 0; y < 320; y++) id.data.set(buf.subarray((319 - y) * 240 * 4, (320 - y) * 240 * 4), y * 240 * 4);
    q.putImageData(id, 0, 0); PORT[i] = cv; sc.remove(M.root); disposeTree(M.root);
  });
  rt.dispose();
}
