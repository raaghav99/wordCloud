// AIR LINES (preview 20, owner: "close to the body, like it goes over the car"): streaks of air that start at the nose, follow the
// body's real shape (over the roof and along the flanks, a few cm off the paint), leave at the tail and fade behind the car.
// The car's size is measured once from its model. Each streak is a 6-piece curve with a bright head and a fading tail (additive
// vertex colours, so black = invisible): ~36 streaks x 12 vertices, moved from JS each frame, no textures.
const AIR = { n: 36, seg: 6, mesh: null, s: [], last: 0, pos: null, col: null, dims: null, dimsOf: null };
function airDims() {   // length / width / height of the car body in its own frame (x = forward), measured from the model
  const m = player.mesh;
  if (!m || AIR.dimsOf === m.uuid) return AIR.dims;
  const p = m.position.clone(), r = m.rotation.y; m.position.set(0, 0, 0); m.rotation.y = 0; m.updateMatrixWorld(true);
  const b = new THREE.Box3().setFromObject(m.inner || m); m.position.copy(p); m.rotation.y = r; m.updateMatrixWorld(true);
  const L = b.max.x - b.min.x, W = b.max.z - b.min.z, H = b.max.y;
  AIR.dims = L > 1 && L < 12 && W > 0.8 && H > 0.4 ? { nose: b.max.x, tail: b.min.x, hw: W / 2 * 0.92, cz: (b.max.z + b.min.z) / 2, H: Math.min(H, 1.6) } : { nose: 2.3, tail: -2.3, hw: 0.95, cz: 0, H: 1.15 };
  AIR.dimsOf = m.uuid; return AIR.dims;
}
// where this car's rear-top corners really are (spoiler tips, or the edges of the boot lid), read from its own bodywork
function tipsOf(D) {
  const m = player.mesh;
  if (VTX.of === m.uuid) return VTX.tip;
  m.updateMatrixWorld(true); m.inner.updateMatrixWorld(true);
  const inv = m.inner.matrixWorld.clone().invert(), M = new THREE.Matrix4(), v = new THREE.Vector3(), pts = [];
  m.inner.traverse(o => {
    if (!o.isMesh || !o.visible || /^[drw][1-4]$/.test(o.name)) return;
    M.multiplyMatrices(inv, o.matrixWorld); const P = o.geometry.attributes.position;
    for (let i = 0; i < P.count; i++) pts.push(v.fromBufferAttribute(P, i).applyMatrix4(M).clone());
  });
  if (!pts.length) return { x: D.tail + 0.15, y: D.H * 0.86, l: D.cz - D.hw * 0.85, r: D.cz + D.hw * 0.85 };
  let tail = Infinity, nose = -Infinity; for (const p of pts) { tail = Math.min(tail, p.x); nose = Math.max(nose, p.x); }
  const back = pts.filter(p => p.x < tail + (nose - tail) * 0.16);
  let top = -Infinity; for (const p of back) top = Math.max(top, p.y);
  const high = back.filter(p => p.y > top - 0.14);
  let l = Infinity, r = -Infinity, x = 0; for (const p of high) { l = Math.min(l, p.z); r = Math.max(r, p.z); x += p.x; }
  VTX.of = m.uuid; VTX.tip = { x: x / high.length, y: top - 0.04, l: l + 0.04, r: r - 0.04 };
  return VTX.tip;
}
function airNew(a, fresh) {
  a.top = Math.random() < 0.4;                                    // over the roof, or along a flank
  a.side = Math.random() < 0.5 ? -1 : 1; a.lat = Math.random();   // roof: across the width; flank: low..high on the side
  a.v = 0.75 + Math.random() * 0.5; a.len = 0.22 + Math.random() * 0.25; a.u = fresh ? Math.random() * 1.6 - 0.2 : -0.05 - Math.random() * 0.3;
}
function airInit() {
  const nv = AIR.n * AIR.seg * 2; AIR.pos = new Float32Array(nv * 3); AIR.col = new Float32Array(nv * 3);
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(AIR.pos, 3)); geo.setAttribute('color', new THREE.BufferAttribute(AIR.col, 3));
  AIR.mesh = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending }));
  AIR.mesh.name = 'airlines'; AIR.mesh.frustumCulled = false; AIR.mesh.renderOrder = 5; AIR.mesh.visible = false; scene.add(AIR.mesh);
  for (let i = 0; i < AIR.n; i++) { const a = {}; airNew(a, true); AIR.s.push(a); }
}
// a point of streak a at u (0 = nose, 1 = tail, > 1 = in the air behind the car), in the car's frame: [forward, up, right]
function airAt(a, u, D) {
  const L = D.nose - D.tail, x = D.nose - u * L, uc = Math.min(1, Math.max(0, u)), past = Math.max(0, u - 1);
  if (a.top) {   // over the body: low at the nose, up over the cabin, down to the deck, then on past the tail
    const hump = Math.sin(Math.PI * Math.min(1, uc * 1.25)) ** 0.8, y = D.H * (0.45 + 0.55 * hump) + 0.06 - past * 0.15;
    return [x, y, D.cz + (a.lat - 0.5) * 2 * D.hw * (0.55 + 0.3 * hump)];
  }
  const bulge = Math.sin(Math.PI * uc) ** 0.6;   // along a flank: hugs the side, widest in the middle, opens out behind the car
  return [x, D.H * (0.22 + 0.42 * a.lat) * (0.85 + 0.15 * bulge), D.cz + a.side * (D.hw * (0.82 + 0.18 * bulge) + 0.05 + past * 0.35)];
}
function airStep(t) {
  if (!EXTRA_LINES) { if (AIR.mesh) AIR.mesh.visible = false; return; }
  if (!AIR.mesh) airInit();
  const dt = Math.min(0.1, Math.max(0.001, t - AIR.last)); AIR.last = t;
  const sp = Math.hypot(player.vx, player.vz), k = Math.max(0, Math.min(1, (sp - 30) / 50)) * (state.mode === 'racing' || state.mode === 'finished' ? 1 : 0) * (player.mesh && (player.mesh.visible !== false || settings.cam === 'bumper') ? 1 : 0);
  if (k < 0.02) { AIR.mesh.visible = false; return; }
  AIR.mesh.visible = true;
  const D = airDims(), fx = Math.cos(player.h), fz = -Math.sin(player.h), sx = Math.sin(player.h), sz = Math.cos(player.h), P = AIR.pos, C = AIR.col, S = AIR.seg;
  const bright = 0.22 + 0.4 * k, rate = (sp / Math.max(2, D.nose - D.tail)) * 0.32;   // the air moves past the body faster the faster you go
  AIR.s.forEach((a, i) => {
    a.u += dt * a.v * rate;
    if (a.u - a.len > 1.7) airNew(a, false);
    for (let j = 0; j < S; j++) {
      const o = (i * S + j) * 6;
      for (let e = 0; e < 2; e++) {
        const f = (j + e) / S, u = a.u - f * a.len, q = airAt(a, u, D);
        // bright at the head, fading to nothing at the tail of the streak; fades in at the nose and out far behind the car
        const al = u < 0 ? 0 : bright * (1 - f) * Math.min(1, u * 8) * Math.max(0, Math.min(1, (1.7 - u) / 0.5));
        P[o + e * 3] = player.x + fx * q[0] + sx * q[2]; P[o + e * 3 + 1] = q[1]; P[o + e * 3 + 2] = player.z + fz * q[0] + sz * q[2];
        C[o + e * 3] = C[o + e * 3 + 1] = C[o + e * 3 + 2] = al;
      }
    }
  });
  AIR.mesh.geometry.attributes.position.needsUpdate = true; AIR.mesh.geometry.attributes.color.needsUpdate = true;
}
// WING-TIP VORTICES (preview 21, owner: a trail behind the car, made for daytime): at speed the air spirals off the two tips of the
// rear wing and leaves two thin white wisps behind the car (real racing cars show this in humid air). Each is a ribbon over the
// last ~1 s of the wing tip's path, facing the camera, twisting slowly, widening and fading with age. Normal blending (white
// mist over the grey road, visible in daylight; an additive glow would vanish in the sun). 2 x 48 points, moved from JS.
const VTX = { n: 48, mesh: null, pts: [[], []], last: 0 };
function vortexInit() {
  const n = VTX.n, nv = 2 * n * 2, pos = new Float32Array(nv * 3), al = new Float32Array(nv), uu = new Float32Array(nv), idx = [];
  for (let r = 0; r < 2; r++) for (let i = 0; i < n - 1; i++) { const a = (r * n + i) * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  for (let i = 0; i < nv; i++) uu[i] = i % 2 ? 1 : -1;
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('aA', new THREE.BufferAttribute(al, 1)); geo.setAttribute('aU', new THREE.BufferAttribute(uu, 1)); geo.setIndex(idx);
  VTX.mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: 'attribute float aA; attribute float aU; varying float vA; varying float vU; void main(){ vA=aA; vU=aU; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
    fragmentShader: 'varying float vA; varying float vU; void main(){ float e=abs(vU); float a=vA*(1.0-e*e); if(a<0.005) discard; vec3 c=mix(vec3(1.0),vec3(0.86,0.92,1.0),smoothstep(0.0,0.8,e)); gl_FragColor=vec4(c,a); }' }));   // (preview 22) air cut by the wing tip: soft white, a cool edge
  VTX.mesh.name = 'vortices'; VTX.mesh.frustumCulled = false; VTX.mesh.renderOrder = 6; VTX.mesh.visible = false; scene.add(VTX.mesh);
}
const _vt = new THREE.Vector3(), _vc = new THREE.Vector3(), _vs = new THREE.Vector3();
function vortexStep(t) {
  if (!VTX.mesh) vortexInit();
  const dt = Math.min(0.1, Math.max(0.001, t - VTX.last)); VTX.last = t;
  const sp = Math.hypot(player.vx, player.vz), on = (state.mode === 'racing' || state.mode === 'finished') && player.mesh && player.mesh.visible !== false;
  const k = on && !player.flip && !player.tip ? Math.min(1, sp / 83) : 0;   // (preview 22, owner) opacity straight in proportion to speed: half opacity at ~300 km/h, never more
  const D = airDims(); if (!D) { VTX.mesh.visible = false; return; }   // (no car model yet: still loading)
  const tp = tipsOf(D), ride = player.mesh.inner.position.y;
  const fx = Math.cos(player.h), fz = -Math.sin(player.h), sx = Math.sin(player.h), sz = Math.cos(player.h), MAXAGE = 0.12;   // (preview 22, owner: "very small lines from the spoiler") only ~0.12 s of path: a few metres
  let any = false;
  for (let r = 0; r < 2; r++) {
    const P = VTX.pts[r], side = r ? 1 : -1, wx = tp.x, wl = r ? tp.r : tp.l, wy = tp.y + ride;
    const x = player.x + fx * wx + sx * wl, z = player.z + fz * wx + sz * wl;
    for (const q of P) q.age += dt;
    while (P.length && P[P.length - 1].age > MAXAGE) P.pop();
    if (P[0] && Math.hypot(x - P[0].x, z - P[0].z) > 8) P.length = 0;   // a respawn / teleport: no ribbon across the map
    const head = P[0];
    if (k > 0.1 && (!head || Math.hypot(x - head.x, z - head.z) > 0.25)) { P.unshift({ x, y: wy, z, age: 0, k, sx: sx * side, sz: sz * side, ph: Math.random() * 6.28 }); if (P.length > VTX.n - 1) P.pop(); }
    if (P.length) any = true;
  }
  VTX.mesh.visible = any; if (!any) return;
  const pos = VTX.mesh.geometry.attributes.position.array, al = VTX.mesh.geometry.attributes.aA.array, cp = camera.position;
  for (let r = 0; r < 2; r++) {
    const P = VTX.pts[r], side = r ? 1 : -1, wx = tp.x, wl = r ? tp.r : tp.l;
    // the live tip (point 0) sits on the wing; then the stored points, oldest last
    const live = { x: player.x + fx * wx + sx * wl, y: tp.y + ride, z: player.z + fz * wx + sz * wl, age: 0, k, sx: sx * side, sz: sz * side, ph: 0 };
    const L = [live, ...P];
    for (let i = 0; i < VTX.n; i++) {
      const o = (r * VTX.n + i) * 2, q = L[Math.min(i, L.length - 1)], dead = i >= L.length;
      // a slow spiral round the wake line, growing with age; the wisp also drifts outward and sinks a little
      const a = q.age, ox = 0, oz = 0, oy = 0;   // (preview 22) a clean line exactly along the wing tip's path (no spiral / spread)
      const px = q.x + ox, py = q.y + oy, pz = q.z + oz;
      const j = Math.min(i, L.length - 1), nq = j + 1 < L.length ? L[j + 1] : L[Math.max(0, j - 1)];   // the next point along the trail (or the one before, at its end)
      _vt.set(nq.x - q.x, 0, nq.z - q.z); if (_vt.lengthSq() < 1e-6) _vt.set(fx, 0, fz);
      _vc.set(cp.x - px, cp.y - py, cp.z - pz); _vs.crossVectors(_vt, _vc).normalize().multiplyScalar(0.04 * (1 - 0.6 * a / MAXAGE));   // faces the camera; thin, tapering toward the end
      pos[o * 3] = px - _vs.x; pos[o * 3 + 1] = py - _vs.y; pos[o * 3 + 2] = pz - _vs.z; pos[o * 3 + 3] = px + _vs.x; pos[o * 3 + 4] = py + _vs.y; pos[o * 3 + 5] = pz + _vs.z;
      const f = dead ? 0 : Math.min(1, q.k) * Math.min(1, (i + 1) / 2) * Math.pow(1 - Math.min(1, a / MAXAGE), 1.3) * 0.5;   // at the wing: 0.5 x speed/300 km/h (max half opacity), fading out behind
      al[o] = al[o + 1] = f;
    }
  }
  VTX.mesh.geometry.attributes.position.needsUpdate = true; VTX.mesh.geometry.attributes.aA.needsUpdate = true;
}
// SUN RAYS + LENS FLARE: when the sun is in front of the camera (clear weather, daytime) soft light shafts fan out from it, a warm glow washes
// over the view and a few faint flare ghosts line up toward the middle of the screen. A cheap 2D canvas (blended with "screen"), so it works in
// the Low level, where the heavy post-processing chain of the higher levels (god rays) does not exist.
const SUNFX = { c: null, x: null, W: 0, H: 0, on: false }, _sfv = new THREE.Vector3(), _sff = new THREE.Vector3();
function sunFxStep(t) {
  if (!SUNFX.c && !settings.sunfx) return;   // (preview 115 fix) no full-screen blend canvas while the effect is off
  if (!SUNFX.c) {
    SUNFX.c = document.createElement('canvas'); SUNFX.c.id = 'sunfx';
    SUNFX.c.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:1;mix-blend-mode:screen';
    canvas.after(SUNFX.c); SUNFX.x = SUNFX.c.getContext('2d');
    const fit = () => { SUNFX.W = SUNFX.c.width = Math.max(2, Math.round(innerWidth * 0.5)); SUNFX.H = SUNFX.c.height = Math.max(2, Math.round(innerHeight * 0.5)); };
    fit(); addEventListener('resize', fit);
  }
  const dim = !settings.sunfx || state.mode === 'loading' || track.weather === 'rain' || (track.theme && track.theme.night);   // OFF by default (it brightened the whole picture); settings.sunfx = true turns it on
  _sfv.copy(track.sunOffset).normalize(); camera.getWorldDirection(_sff);
  const facing = _sfv.dot(_sff), str = dim ? 0 : Math.max(0, Math.min(1, (facing - 0.3) / 0.5));
  if (str < 0.02) { if (SUNFX.on) { SUNFX.x.clearRect(0, 0, SUNFX.W, SUNFX.H); SUNFX.on = false; } return; }
  _sfv.multiplyScalar(1000).add(camera.position).project(camera);
  const x = SUNFX.x, W = SUNFX.W, H = SUNFX.H, sx = (_sfv.x * 0.5 + 0.5) * W, sy = (0.5 - _sfv.y * 0.5) * H;
  const edge = Math.max(0, Math.min(1, 1.7 - Math.max(Math.abs(_sfv.x), Math.abs(_sfv.y)))), a = str * edge;   // fades as the sun leaves the screen
  if (a < 0.02) { if (SUNFX.on) { x.clearRect(0, 0, W, H); SUNFX.on = false; } return; }
  SUNFX.on = true; x.clearRect(0, 0, W, H);
  const R = Math.hypot(W, H);
  let g = x.createRadialGradient(sx, sy, 0, sx, sy, R * 0.55);   // warm glow
  g.addColorStop(0, `rgba(255,238,190,${(0.5 * a).toFixed(3)})`); g.addColorStop(0.25, `rgba(255,214,150,${(0.16 * a).toFixed(3)})`); g.addColorStop(1, 'rgba(255,200,120,0)');
  x.fillStyle = g; x.fillRect(0, 0, W, H);
  for (let i = 0; i < 11; i++) {   // light shafts, drifting slowly
    const ang = i * 0.5712 + 0.4 + Math.sin(t * 0.11 + i * 1.7) * 0.07 + t * 0.012, w = 0.035 + 0.03 * ((i * 7) % 5) / 4, len = R * (0.55 + 0.4 * ((i * 3) % 4) / 3);
    const ex = sx + Math.cos(ang) * len, ey = sy + Math.sin(ang) * len, nx = -Math.sin(ang) * len * w, ny = Math.cos(ang) * len * w;
    g = x.createLinearGradient(sx, sy, ex, ey); g.addColorStop(0, `rgba(255,236,190,${(0.20 * a).toFixed(3)})`); g.addColorStop(1, 'rgba(255,236,190,0)');
    x.fillStyle = g; x.beginPath(); x.moveTo(sx, sy); x.lineTo(ex + nx, ey + ny); x.lineTo(ex - nx, ey - ny); x.closePath(); x.fill();
  }
  const cx = W / 2, cy = H / 2;   // flare ghosts along the line through the screen centre
  [[0.45, 0.05, '255,200,120'], [0.8, 0.09, '140,200,255'], [1.25, 0.04, '255,240,200'], [1.7, 0.12, '170,255,200']].forEach(([f, r, col], i) => {
    const px = sx + (cx - sx) * f, py = sy + (cy - sy) * f, rr = R * r;
    g = x.createRadialGradient(px, py, 0, px, py, rr); g.addColorStop(0, `rgba(${col},${(0.22 * a).toFixed(3)})`); g.addColorStop(0.6, `rgba(${col},${(0.07 * a).toFixed(3)})`); g.addColorStop(1, `rgba(${col},0)`);
    x.fillStyle = g; x.beginPath(); x.arc(px, py, rr, 0, 6.2832); x.fill();
  });
}
// SPEED LINES: thin tapered streaks that fly outward from the middle of the screen when the car is fast. A plain 2D canvas over the 3D one,
// so it costs almost nothing and works in every graphics level (Low has no post-processing for the shader version).
const SL = { c: null, x: null, W: 0, H: 0, lines: [], last: 0, on: false };
function speedLinesInit() {
  SL.c = document.createElement('canvas'); SL.c.id = 'speedlines';
  SL.c.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:1';
  canvas.after(SL.c); SL.x = SL.c.getContext('2d');
  { SL.spr = document.createElement('canvas'); SL.spr.width = 128; SL.spr.height = 8; const o = SL.spr.getContext('2d'), g = o.createLinearGradient(0, 0, 128, 0);   // the streak: clear at the inner end, bright at the outer end, rounded
    g.addColorStop(0, 'rgba(235,245,255,0)'); g.addColorStop(1, 'rgba(235,245,255,1)'); o.fillStyle = g; o.beginPath(); o.moveTo(0, 0); o.lineTo(124, 0); o.arc(124, 4, 4, -Math.PI / 2, Math.PI / 2); o.lineTo(0, 8); o.closePath(); o.fill(); }   // a bar as thick as the old stroked line, same fade, rounded outer end
  for (let i = 0; i < 46; i++) SL.lines.push({ a: Math.random() * 6.2832, r: 0.4 + Math.random() * 0.6, v: 0.7 + Math.random() * 0.6, l: 0.5 + Math.random() * 0.8, w: 0.6 + Math.random() * 1.1 });
  const fit = () => { SL.W = SL.c.width = Math.max(2, Math.round(innerWidth * 0.75)); SL.H = SL.c.height = Math.max(2, Math.round(innerHeight * 0.75)); };
  fit(); addEventListener('resize', fit);
}
// (preview 22, owner: "too many lines: only the 2 wing lines") the screen speed streaks and the air lines over the body are switched off;
// set this to true to bring both back
const EXTRA_LINES = false;
function speedLinesStep(t) {
  if (!EXTRA_LINES) { if (SL.on) { SL.x.clearRect(0, 0, SL.W, SL.H); SL.on = false; } return; }
  if (!SL.c) speedLinesInit();
  const dt = Math.min(0.1, Math.max(0.001, t - SL.last)); SL.last = t;
  const sp = Math.hypot(player.vx, player.vz), k = Math.max(0, Math.min(1, (sp - 34) / 52)) * (state.mode === 'racing' || state.mode === 'finished' ? 1 : 0);
  const kk = k * (player.nitroOn ? 1.35 : 1);
  if (kk < 0.02) { if (SL.on) { SL.x.clearRect(0, 0, SL.W, SL.H); SL.on = false; } return; }
  SL.on = true; const x = SL.x, W = SL.W, H = SL.H, cx = W / 2, cy = H * 0.47, R = Math.hypot(W, H) / 2;
  x.clearRect(0, 0, W, H); x.lineCap = 'round';
  for (const s of SL.lines) {
    s.r += dt * s.v * (0.55 + 1.7 * kk);
    if (s.r > 1.12) { s.r = 0.38 + Math.random() * 0.2; s.a = Math.random() * 6.2832; s.l = 0.5 + Math.random() * 0.8; }
    const len = (0.03 + 0.16 * kk) * s.l, r1 = s.r * R, r0 = Math.max(0.3 * R, (s.r - len) * R), ca = Math.cos(s.a), sa = Math.sin(s.a);
    const al = Math.min(1, (s.r - 0.38) * 4) * (1.12 - s.r > 0.1 ? 1 : (1.12 - s.r) * 10) * Math.min(0.42, 0.1 + 0.3 * kk);
    if (al < 0.004 || r1 - r0 < 0.5) continue;
    const lw = s.w * (0.8 + kk);   // (preview 13) one pre-drawn tapered streak, turned and stretched: no new gradient object per line per frame
    x.globalAlpha = al; x.setTransform(ca, sa, -sa, ca, cx + ca * r0, cy + sa * r0); x.drawImage(SL.spr, 0, -lw / 2, r1 - r0 + lw / 2, lw);
  }
  x.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = 1;
}
function updatePostFrame(t) {
  if (motes.visible) {
    const a = moteGeo.attributes.position.array;
    for (let i = 0; i < MOTE_N; i++) {
      const k = i * 3, ph = i * 1.7;
      a[k] = camera.position.x + ((motePos[k] + Math.sin(t * 0.3 + ph) * 2 + 30) % 60 + 60) % 60 - 30;
      a[k + 1] = 0.4 + ((motePos[k + 1] + t * 0.25 * (0.4 + (i % 5) * 0.15)) % 16);
      a[k + 2] = camera.position.z + ((motePos[k + 2] + Math.cos(t * 0.27 + ph) * 2 + 30) % 60 + 60) % 60 - 30;
    }
    moteGeo.attributes.position.needsUpdate = true;
  }
  speedLinesStep(t); sunFxStep(t); airStep(t); vortexStep(t);
  if (!post) return;
  post.grade.uniforms.uTime.value = t % 100;
  if (post.ao) post.ao.enabled = !shed.ao;
  const speed = Math.hypot(player.vx, player.vz), fast = Math.max(0, Math.min(1, (speed - 28) / 55));
  post.grade.uniforms.uSpeed.value = fast * (player.nitroOn ? 1.3 : 1);
  if (post.blur) { post.blur.uniforms.uAmt.value = fast * (player.nitroOn ? 0.10 : 0.06); post.blur.enabled = !shed.fx && post.blur.uniforms.uAmt.value > 0.002; }   // (a pass that has nothing to do is skipped)
  if (post.rays) {
    _sunV.copy(track.sunOffset).normalize(); camera.getWorldDirection(_fwd);
    const facing = _sunV.dot(_fwd);
    _sunV.multiplyScalar(1000).add(camera.position).project(camera);
    post.rays.uniforms.uSun.value.set(_sunV.x * 0.5 + 0.5, _sunV.y * 0.5 + 0.5);
    post.rays.uniforms.uStrength.value = Math.max(0, facing) * (state.mode === 'loading' || track.weather === 'rain' ? 0 : 1); post.rays.enabled = !shed.fx && post.rays.uniforms.uStrength.value > 0.01;
  }
}
