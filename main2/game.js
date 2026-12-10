// Babylon.js + Havok version of the racing game.
// Same car model and same track shapes as the three.js version ("main1"),
// but the physics is a real rigid body (Havok) with a per-tyre force model,
// instead of the arcade velocity-decomposition model used by the three.js game.
(async () => {
  const B = BABYLON, V3 = B.Vector3;
  const $ = id => document.getElementById(id);
  const canvas = $('c'), hud = $('hud'), msgEl = $('msg');
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const DEBUG = location.hash === '#debug';

  // ---------- constants ----------
  const N = 700, HALF_W = 10, BARRIER = HALF_W + 6, LAPS = 3;
  const MASS = 1200, G = 9.81, WB = 2.7, TW = 1.76, HCG = 0.5;
  const WHEELS = [  // local x = forward, z = left (when looking along +x), y up
    { x: 1.35, z: 0.88, front: true }, { x: 1.35, z: -0.88, front: true },
    { x: -1.35, z: 0.88, front: false }, { x: -1.35, z: -0.88, front: false }];
  const THEMES = [
    { name: 'Green Valley', scale: 1.6, night: false, ground: [76, 143, 58], skyTop: '#3f86d8', skyBot: '#bcdcf6', fog: '#a9cdf0', fogEnd: 700, road: 0x3a3d42, deco: 'tree',
      ctrl: [[0,-120],[90,-110],[160,-40],[140,50],[70,90],[20,40],[-40,20],[-90,70],[-170,40],[-170,-50],[-100,-100]] },
    { name: 'Desert Dusk', scale: 1.7, night: false, ground: [199, 154, 82], skyTop: '#3a2f6e', skyBot: '#ffb26e', fog: '#eaa36a', fogEnd: 650, road: 0x4a4642, deco: 'rock',
      ctrl: [[0,-110],[100,-100],[170,-30],[150,60],[80,100],[0,80],[-50,110],[-130,90],[-170,20],[-140,-60],[-70,-90]] },
    { name: 'Neon Night', scale: 1.7, night: true, ground: [14, 19, 26], skyTop: '#01030a', skyBot: '#15203c', fog: '#0c1424', fogEnd: 420, road: 0x23262b, deco: 'lamp',
      ctrl: [[0,-100],[120,-100],[180,-20],[120,40],[60,10],[0,50],[60,110],[-20,130],[-120,100],[-170,30],[-120,-30],[-170,-90]] },
  ];

  // ---------- engine / scene ----------
  const engine = new B.Engine(canvas, true, { preserveDrawingBuffer: false, stencil: false }, true);
  const mobile = matchMedia('(pointer:coarse)').matches;
  let renderScale = mobile ? 1.5 : 1; engine.setHardwareScalingLevel(renderScale);
  const scene = new B.Scene(engine);
  scene.skipPointerMovePicking = true; scene.autoClear = true;
  const hk = await HavokPhysics({ locateFile: () => '../vendor/babylon/HavokPhysics.wasm' });
  scene.enablePhysics(new V3(0, -G, 0), new B.HavokPlugin(true, hk));
  const penv = scene.getPhysicsEngine();
  scene.physicsEnabled = false;   // we step the physics ourselves with a fixed sub-step

  const hemi = new B.HemisphericLight('hemi', new V3(0.2, 1, 0.1), scene);
  const sun = new B.DirectionalLight('sun', new V3(-0.45, -0.8, -0.35), scene);
  const shadows = new B.ShadowGenerator(mobile ? 1024 : 2048, sun);
  shadows.useBlurExponentialShadowMap = true; shadows.blurKernel = 8; shadows.darkness = 0.35;
  sun.shadowMinZ = 1; sun.shadowMaxZ = 260; sun.orthoLeft = -26; sun.orthoRight = 26; sun.orthoTop = 26; sun.orthoBottom = -26;
  const cam = new B.FreeCamera('cam', new V3(0, 5, -10), scene); cam.minZ = 0.3; cam.maxZ = 1800; cam.fov = 1.0;

  // ---------- track ----------
  const track = { pts: [], tans: [], lefts: [], idx: 0, theme: null, len: 0 };
  function sampleTrack(th) {
    const P = th.ctrl.map(([x, z]) => [x * th.scale, z * th.scale]), n = P.length, dense = [];
    const dist = (a, b) => Math.pow(Math.hypot(a[0] - b[0], a[1] - b[1]), 0.5);
    const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    for (let i = 0; i < n; i++) {   // centripetal Catmull-Rom, same family the three.js version uses
      const p0 = P[(i - 1 + n) % n], p1 = P[i], p2 = P[(i + 1) % n], p3 = P[(i + 2) % n];
      const t0 = 0, t1 = t0 + dist(p0, p1), t2 = t1 + dist(p1, p2), t3 = t2 + dist(p2, p3);
      for (let s = 0; s < 80; s++) {
        const t = t1 + (t2 - t1) * s / 80;
        const A1 = lerp(p0, p1, (t - t0) / (t1 - t0)), A2 = lerp(p1, p2, (t - t1) / (t2 - t1)), A3 = lerp(p2, p3, (t - t2) / (t3 - t2));
        const B1 = lerp(A1, A2, (t - t0) / (t2 - t0)), B2 = lerp(A2, A3, (t - t1) / (t3 - t1));
        dense.push(lerp(B1, B2, (t - t1) / (t2 - t1)));
      }
    }
    const cum = [0]; for (let i = 1; i <= dense.length; i++) { const a = dense[i - 1], b = dense[i % dense.length]; cum.push(cum[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1])); }
    const total = cum[dense.length], pts = [];
    let j = 0;
    for (let i = 0; i < N; i++) {
      const d = total * i / N; while (cum[j + 1] < d) j++;
      const a = dense[j], b = dense[(j + 1) % dense.length], f = (d - cum[j]) / Math.max(1e-6, cum[j + 1] - cum[j]);
      pts.push(new V3(a[0] + (b[0] - a[0]) * f, 0, a[1] + (b[1] - a[1]) * f));
    }
    track.pts = pts; track.len = total; track.tans = []; track.lefts = [];
    for (let i = 0; i < N; i++) {
      const a = pts[(i - 1 + N) % N], b = pts[(i + 1) % N];
      const tg = new V3(b.x - a.x, 0, b.z - a.z).normalize();
      track.tans.push(tg); track.lefts.push(new V3(-tg.z, 0, tg.x));   // left = forward x up
    }
  }

  // ---------- world (rebuilt per track) ----------
  let worldNodes = [], groundAgg = null, wallAggs = [];
  const mats = {};
  function mat(name, color, o = {}) {
    const m = new B.StandardMaterial(name, scene); m.diffuseColor = color; m.specularColor = o.spec || new B.Color3(0.05, 0.05, 0.05);
    if (o.emissive) m.emissiveColor = o.emissive; m.backFaceCulling = o.cull !== false; return m;
  }
  function noiseTex(name, base, amp, size = 256, scale = 1) {
    const t = new B.DynamicTexture(name, size, scene, true), c = t.getContext();
    c.fillStyle = `rgb(${base[0]},${base[1]},${base[2]})`; c.fillRect(0, 0, size, size);
    for (let i = 0; i < size * size / 3; i++) { const v = (Math.random() - 0.5) * amp; c.fillStyle = `rgba(${v > 0 ? 255 : 0},${v > 0 ? 255 : 0},${v > 0 ? 255 : 0},${Math.abs(v) / 255})`; c.fillRect(Math.random() * size, Math.random() * size, 2, 2); }
    t.update(); t.wrapU = t.wrapV = B.Texture.WRAP_ADDRESSMODE; return t;
  }
  function ribbon(name, off0, off1, y, pts = track.pts, lefts = track.lefts) {
    const a = [], b = [];
    for (let i = 0; i <= N; i++) { const k = i % N; a.push(new V3(pts[k].x + lefts[k].x * off0, y, pts[k].z + lefts[k].z * off0)); b.push(new V3(pts[k].x + lefts[k].x * off1, y, pts[k].z + lefts[k].z * off1)); }
    return B.MeshBuilder.CreateRibbon(name, { pathArray: [a, b], sideOrientation: B.Mesh.DOUBLESIDE }, scene);
  }
  function wallMesh(name, side) {   // solid closed prism along the track, used for visuals and as a static trimesh collider
    const pos = [], idx = [], col = [], d0 = BARRIER - 0.35, d1 = BARRIER + 0.35, h = 1.1;
    for (let i = 0; i < N; i++) {
      const j = (i + 1) % N, base = pos.length / 3, red = Math.floor(i / 5) % 2;
      for (const k of [i, j]) {
        const p = track.pts[k], l = track.lefts[k], s = side;
        const at = (d, y) => pos.push(p.x + l.x * d * s, y, p.z + l.z * d * s);
        at(d0, 0); at(d0, h); at(d1, h); at(d1, 0);
        for (let q = 0; q < 4; q++) col.push(red ? 0.9 : 0.95, red ? 0.12 : 0.95, red ? 0.1 : 0.95, 1);
      }
      for (let e = 0; e < 4; e++) { const a = base + e, b = base + (e + 1) % 4, a2 = base + 4 + e, b2 = base + 4 + (e + 1) % 4; idx.push(a, b, a2, b, b2, a2); }
    }
    const m = new B.Mesh(name, scene), vd = new B.VertexData(), nor = [];
    vd.positions = pos; vd.indices = idx; vd.colors = col; B.VertexData.ComputeNormals(pos, idx, nor); vd.normals = nor; vd.applyToMesh(m);
    return m;
  }
  function disposeWorld() {
    for (const a of wallAggs) a.dispose(); wallAggs = []; if (groundAgg) { groundAgg.dispose(); groundAgg = null; }
    for (const n of worldNodes) n.dispose(false, true); worldNodes = [];
  }
  function buildWorld(idx) {
    const th = THEMES[idx]; track.theme = th; track.idx = idx; sampleTrack(th); disposeWorld();
    const keep = n => { worldNodes.push(n); return n; };
    const c3 = h => B.Color3.FromHexString(h);
    scene.clearColor = B.Color4.FromColor3(c3(th.fog));
    scene.fogMode = B.Scene.FOGMODE_LINEAR; scene.fogColor = c3(th.fog); scene.fogStart = th.night ? 20 : 120; scene.fogEnd = th.fogEnd;
    hemi.intensity = th.night ? 0.55 : 0.85; hemi.diffuse = th.night ? new B.Color3(0.45, 0.55, 0.85) : new B.Color3(1, 1, 1);
    hemi.groundColor = th.night ? new B.Color3(0.1, 0.1, 0.16) : new B.Color3(0.33, 0.42, 0.3);
    sun.intensity = th.night ? 0.5 : 2.0; sun.diffuse = th.night ? new B.Color3(0.55, 0.7, 1) : new B.Color3(1, 0.97, 0.9);

    // sky dome
    const sd = keep(B.MeshBuilder.CreateSphere('sky', { diameter: 1600, sideOrientation: B.Mesh.BACKSIDE, segments: 12 }, scene));
    const st = new B.DynamicTexture('skyt', { width: 4, height: 256 }, scene, false), sc = st.getContext(), gr = sc.createLinearGradient(0, 0, 0, 256);
    gr.addColorStop(0, th.skyTop); gr.addColorStop(0.5, th.skyBot); gr.addColorStop(1, th.fog); sc.fillStyle = gr; sc.fillRect(0, 0, 4, 256); st.update();
    const sm = new B.StandardMaterial('skym', scene); sm.disableLighting = true; sm.emissiveTexture = st; sm.fogEnabled = false; sm.backFaceCulling = false; sd.material = sm; sd.infiniteDistance = true; sd.renderingGroupId = 0;
    if (th.night) { const stars = keep(new B.PointsCloudSystem('stars', 2, scene)); stars.addPoints(500, (p) => { const a = Math.random() * 6.283, e = Math.acos(Math.random() * 0.95); p.position = new V3(Math.sin(e) * Math.cos(a) * 700, Math.cos(e) * 700, Math.sin(e) * Math.sin(a) * 700); p.color = new B.Color4(1, 1, 1, 1); }); stars.buildMeshAsync().then(m => { m.material.fogEnabled = false; worldNodes.push(m); }); }

    // ground (+ static physics floor)
    const ground = keep(B.MeshBuilder.CreateBox('ground', { width: 3200, height: 2, depth: 3200 }, scene)); ground.position.y = -1;
    const gm = mat('gm', B.Color3.White()); const gt = noiseTex('gt', th.ground, 70); gt.uScale = gt.vScale = 160; gm.diffuseTexture = gt; ground.material = gm; ground.receiveShadows = true;
    groundAgg = new B.PhysicsAggregate(ground, B.PhysicsShapeType.BOX, { mass: 0, friction: 0, restitution: 0 }, scene);

    // road, kerbs, centre dashes
    const road = keep(ribbon('road', HALF_W, -HALF_W, 0.03)); const rm = mat('rm', B.Color3.White());
    const rt = noiseTex('rt', [58, 61, 66], 60); rt.uScale = track.len / 18; rt.vScale = 1; rm.diffuseTexture = rt; rm.diffuseColor = B.Color3.FromHexString('#' + th.road.toString(16).padStart(6, '0')).scale(2.2); rm.specularColor = new B.Color3(th.night ? 0.5 : 0.08, th.night ? 0.5 : 0.08, th.night ? 0.55 : 0.08); road.material = rm; road.receiveShadows = true;
    const stripe = new B.DynamicTexture('kt', { width: 64, height: 8 }, scene, true), kc = stripe.getContext(); kc.fillStyle = '#e8e8e8'; kc.fillRect(0, 0, 32, 8); kc.fillStyle = '#d02020'; kc.fillRect(32, 0, 32, 8); stripe.update(); stripe.wrapU = B.Texture.WRAP_ADDRESSMODE; stripe.uScale = N / 2;
    const km = mat('km', B.Color3.White()); km.diffuseTexture = stripe;
    for (const s of [1, -1]) { const k = keep(ribbon('kerb', s * HALF_W, s * (HALF_W + 1.6), 0.05)); k.material = km; }
    const dash = new B.DynamicTexture('dt', { width: 64, height: 4 }, scene, true), dc = dash.getContext(); dc.clearRect(0, 0, 64, 4); dc.fillStyle = '#f2f2f2'; dc.fillRect(0, 0, 24, 4); dash.hasAlpha = true; dash.update(); dash.wrapU = B.Texture.WRAP_ADDRESSMODE; dash.uScale = N / 10;
    const dm = mat('dm', B.Color3.White(), { emissive: new B.Color3(0.25, 0.25, 0.25) }); dm.diffuseTexture = dash; dm.useAlphaFromDiffuseTexture = true;
    keep(ribbon('dash', 0.25, -0.25, 0.06)).material = dm;

    // guard rails (visual + static trimesh colliders)
    const wm = mat('wm', B.Color3.White(), { cull: false }); wm.emissiveColor = new B.Color3(0.15, 0.15, 0.15);
    for (const s of [1, -1]) {
      const w = keep(wallMesh('wall' + s, s)); w.material = wm; w.receiveShadows = true;
      wallAggs.push(new B.PhysicsAggregate(w, B.PhysicsShapeType.MESH, { mass: 0, friction: 0.05, restitution: 0.25 }, scene));
    }

    // start / finish gantry
    const gp = track.pts[0], gl = track.lefts[0], gtn = track.tans[0], gmat = mat('gantry', new B.Color3(0.12, 0.12, 0.14));
    for (const s of [1, -1]) { const post = keep(B.MeshBuilder.CreateBox('gp', { width: 0.6, height: 7, depth: 0.6 }, scene)); post.position.set(gp.x + gl.x * s * (HALF_W + 2), 3.5, gp.z + gl.z * s * (HALF_W + 2)); post.material = gmat; }
    const beam = keep(B.MeshBuilder.CreateBox('gb', { width: 1.2, height: 1.4, depth: (HALF_W + 2) * 2 }, scene)); beam.position.set(gp.x, 7, gp.z); beam.rotation.y = Math.atan2(gl.x, gl.z);
    const bm = mat('bm', new B.Color3(0.9, 0.9, 0.9), { emissive: new B.Color3(0.5, 0.5, 0.5) }); beam.material = bm;

    // scenery: thin-instanced trees / rocks / lamps beyond the rails
    let seed = 1337 + idx * 77; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const items = []; let guard = 0;
    while (items.length < (th.night ? 90 : 230) && guard++ < 4000) {
      const i = Math.floor(rnd() * N), s = rnd() < 0.5 ? 1 : -1, d = BARRIER + 5 + rnd() * (th.deco === 'lamp' ? 4 : 70);
      const p = track.pts[i], l = track.lefts[i], x = p.x + l.x * d * s, z = p.z + l.z * d * s;
      let ok = true; for (let k = 0; k < N; k += 3) { if (Math.hypot(track.pts[k].x - x, track.pts[k].z - z) < BARRIER + 4) { ok = false; break; } }
      if (ok) items.push([x, z, 0.8 + rnd() * 1.1, rnd() * 6.28]);
    }
    const mk = (geo, color, fn, em) => { const m = keep(geo); m.material = mat('d', color, em ? { emissive: em } : {}); const buf = new Float32Array(items.length * 16); items.forEach((it, k) => { fn(it).copyToArray(buf, k * 16); }); m.thinInstanceSetBuffer('matrix', buf, 16, true); m.alwaysSelectAsActiveMesh = true; m.isPickable = false; return m; };
    const M = (x, y, z, sx, sy, sz, ry = 0) => B.Matrix.Compose(new V3(sx, sy, sz), B.Quaternion.RotationYawPitchRoll(ry, 0, 0), new V3(x, y, z));
    if (th.deco === 'tree') {
      mk(B.MeshBuilder.CreateCylinder('trunk', { diameter: 0.7, height: 3, tessellation: 6 }, scene), new B.Color3(0.35, 0.22, 0.1), it => M(it[0], 1.5 * it[2], it[1], it[2], it[2], it[2]));
      mk(B.MeshBuilder.CreateCylinder('crown', { diameterTop: 0, diameterBottom: 4.2, height: 7, tessellation: 7 }, scene), new B.Color3(0.12, 0.38, 0.14), it => M(it[0], 6 * it[2], it[1], it[2], it[2], it[2], it[3]));
    } else if (th.deco === 'rock') {
      mk(B.MeshBuilder.CreatePolyhedron('rock', { type: 1, size: 2 }, scene), new B.Color3(0.45, 0.28, 0.2), it => M(it[0], 1.2 * it[2], it[1], it[2] * 1.4, it[2], it[2] * 1.1, it[3]));
      mk(B.MeshBuilder.CreateCylinder('cactus', { diameter: 0.9, height: 4.5, tessellation: 8 }, scene), new B.Color3(0.25, 0.5, 0.2), it => M(it[0] + 5, 2.2, it[1] + 4, 1, it[2] * 0.8, 1));
    } else {
      mk(B.MeshBuilder.CreateBox('bld', { width: 1, height: 1, depth: 1 }, scene), new B.Color3(0.1, 0.12, 0.2), it => M(it[0], 12 * it[2], it[1], 9 * it[2], 24 * it[2], 9 * it[2], it[3]), new B.Color3(0.04, 0.06, 0.12));
      const lamps = []; for (let i = 0; i < N; i += 14) for (const s of [1, -1]) { const p = track.pts[i], l = track.lefts[i]; lamps.push([p.x + l.x * (BARRIER + 2.5) * s, p.z + l.z * (BARRIER + 2.5) * s]); }
      const lm = keep(B.MeshBuilder.CreateCylinder('lamp', { diameter: 0.4, height: 9, tessellation: 6 }, scene)); lm.material = mat('l', new B.Color3(0.2, 0.2, 0.25));
      const lh = keep(B.MeshBuilder.CreateSphere('lamph', { diameter: 1.2, segments: 6 }, scene)); lh.material = mat('lh', new B.Color3(1, 0.9, 0.6), { emissive: new B.Color3(1, 0.85, 0.55) });
      const b1 = new Float32Array(lamps.length * 16), b2 = new Float32Array(lamps.length * 16);
      lamps.forEach((q, k) => { M(q[0], 4.5, q[1], 1, 1, 1).copyToArray(b1, k * 16); M(q[0], 9.2, q[1], 1, 1, 1).copyToArray(b2, k * 16); });
      lm.thinInstanceSetBuffer('matrix', b1, 16, true); lh.thinInstanceSetBuffer('matrix', b2, 16, true); lm.alwaysSelectAsActiveMesh = lh.alwaysSelectAsActiveMesh = true;
    }
    headlight.setEnabled(th.night);
  }

  // ---------- car ----------
  const chassis = B.MeshBuilder.CreateBox('chassis', { width: 4.3, height: 0.5, depth: 1.8 }, scene); chassis.isVisible = false;
  const headlight = new B.SpotLight('head', new V3(2.2, 0.5, 0), new V3(1, -0.08, 0), 1.1, 6, scene); headlight.parent = chassis; headlight.intensity = 6; headlight.range = 90; headlight.setEnabled(false);
  let body = null;
  try {
    const res = await B.SceneLoader.ImportMeshAsync('', '../assets/', 'car.glb', scene);
    const root = res.meshes[0]; root.parent = chassis; root.position.y = -0.25;
    for (const m of res.meshes) { m.receiveShadows = false; if (m.getTotalVertices && m.getTotalVertices() > 0) shadows.addShadowCaster(m); }
  } catch (e) { msg('Failed to load car model', String(e && e.message || e)); }
  chassis.position.set(0, 0.26, 0);
  const agg = new B.PhysicsAggregate(chassis, B.PhysicsShapeType.BOX, { mass: MASS, friction: 0.0, restitution: 0.05 }, scene);
  body = agg.body; body.setMassProperties({ mass: MASS, centerOfMass: new V3(0, -0.1, 0), inertia: new V3(9000, 2600, 9000) });
  body.setLinearDamping(0); body.setAngularDamping(0.02); body.disablePreStep = false;   // node transform is pushed to the body every step (used by resetCar)
  shadows.getShadowMap().renderList.push(chassis);

  // ---------- input ----------
  const keys = {}, touch = {}, tilt = { on: false, val: 0 };
  let assist = true, lastGasTap = 0;
  addEventListener('keydown', e => {
    keys[e.code] = true;
    if (e.code === 'KeyR') resetCar(true);
    if (e.code === 'KeyT') setAssist(!assist);
    if (e.code.startsWith('Digit') && +e.code.slice(-1) >= 1 && +e.code.slice(-1) <= THEMES.length) switchTrack(+e.code.slice(-1) - 1);
    if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault();
  });
  addEventListener('keyup', e => { keys[e.code] = false; });
  const clearInput = () => { for (const k in keys) keys[k] = false; for (const k in touch) touch[k] = false; document.querySelectorAll('#touch button.on').forEach(b => b.classList.remove('on')); };
  addEventListener('blur', clearInput); document.addEventListener('visibilitychange', () => { if (document.hidden) clearInput(); });
  document.querySelectorAll('#touch button[data-k]').forEach(b => {
    const k = b.dataset.k, up = () => { touch[k] = false; b.classList.remove('on'); };
    b.addEventListener('pointerdown', e => { touch[k] = true; b.classList.add('on'); b.setPointerCapture(e.pointerId); });
    b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up);
  });
  function setAssist(v) { assist = v; $('assist').classList.toggle('on', v); }
  $('assist').addEventListener('click', e => { setAssist(!assist); e.target.blur(); });
  document.querySelectorAll('#tr button[data-t]').forEach(b => b.addEventListener('click', () => { switchTrack(+b.dataset.t); b.blur(); }));
  function onOrient(e) {
    if (e.beta == null || e.gamma == null) return;
    const b = e.beta * Math.PI / 180, g = e.gamma * Math.PI / 180, ux = -Math.cos(b) * Math.sin(g), uy = Math.sin(b);
    const ang = ((screen.orientation && screen.orientation.angle != null) ? screen.orientation.angle : (window.orientation || 0)) * Math.PI / 180;
    let v = (ux * Math.cos(ang) - uy * Math.sin(ang)) / 0.42; if (Math.abs(v) < 0.06) v = 0; tilt.val = clamp(v, -1, 1);   // +1 = left
  }
  $('tilt').addEventListener('click', async e => {
    if (!tilt.on) {
      if (typeof DeviceOrientationEvent !== 'undefined' && DeviceOrientationEvent.requestPermission) { try { if (await DeviceOrientationEvent.requestPermission() !== 'granted') return; } catch (_) { return; } }
      tilt.on = true; addEventListener('deviceorientation', onOrient);
    } else { tilt.on = false; removeEventListener('deviceorientation', onOrient); tilt.val = 0; }
    $('tilt').classList.toggle('on', tilt.on); e.target.blur();
  });
  function msg(t, sub) { msgEl.innerHTML = t ? t + (sub ? `<br><small style="font-size:16px;font-weight:400">${sub}</small>` : '') : ''; }

  // ---------- state ----------
  const S = { mode: 'loading', countdown: 3, t: 0, lap: 0, lapStart: 0, started: false, best: null, last: null, idx: 0, steer: 0, nitro: 1, ax: 0, ay: 0, hand: false,
    tele: { speed: 0, gLat: 0, gLong: 0, slipF: 0, slipR: 0, useF: 0, useR: 0, drift: 0, down: 0, off: false } };
  const tmpM = new B.Matrix();
  function nearestIdx(x, z, from, win = 30) {
    let best = from, bd = 1e12;
    for (let o = -win; o <= win; o++) { const i = (from + o + N) % N, p = track.pts[i], d = (p.x - x) ** 2 + (p.z - z) ** 2; if (d < bd) { bd = d; best = i; } }
    return best;
  }
  function gridPos(back = 8) { const i = (N - back + N) % N, p = track.pts[i], tg = track.tans[i]; return { i, p, tg, h: Math.atan2(tg.z, tg.x) }; }
  function resetCar(full) {
    const g = gridPos(), l = track.lefts[g.i];
    chassis.position.set(g.p.x + l.x * 3, 0.27, g.p.z + l.z * 3);
    // heading: local +x -> world tangent. In Babylon (left-handed) a +yaw maps +x toward -z.
    chassis.rotationQuaternion = B.Quaternion.RotationAxis(V3.Up(), -g.h);
    body.setLinearVelocity(V3.Zero()); body.setAngularVelocity(V3.Zero());
    S.idx = g.i; S.steer = 0; S.nitro = 1; S.ax = S.ay = 0;
    if (full) { S.mode = 'countdown'; S.countdown = 3; S.t = 0; S.lap = 0; S.lapStart = 0; S.started = false; S.best = null; S.last = null; msg(''); }
    camSet = false;
  }
  function switchTrack(i) { if (i === track.idx && S.mode !== 'loading') { resetCar(true); return; } buildWorld(i); resetCar(true); document.querySelectorAll('#tr button[data-t]').forEach(b => b.classList.toggle('on', +b.dataset.t === i)); }

  // ---------- physics: per-tyre force model on top of the Havok rigid body ----------
  const wheelOff = [false, false, false, false];
  function physicsStep(h) {
    chassis.computeWorldMatrix(true);
    const wm = chassis.getWorldMatrix(), q = chassis.rotationQuaternion, pos = chassis.position;
    const Fv = V3.TransformNormal(new V3(1, 0, 0), wm), Lv = V3.TransformNormal(new V3(0, 0, 1), wm);
    const Fh = new V3(Fv.x, 0, Fv.z).normalize(), Lh = new V3(Lv.x, 0, Lv.z).normalize();   // planar forward / left (screen left)
    const v = body.getLinearVelocity(), w = body.getAngularVelocity();
    const vF = v.x * Fh.x + v.z * Fh.z, vL = v.x * Lh.x + v.z * Lh.z, spd = Math.hypot(v.x, v.z);

    // driver input
    const racing = S.mode === 'racing';
    const gasIn = racing && (keys.ArrowUp || keys.KeyW || touch.gas) ? 1 : 0, brakeIn = racing && (keys.ArrowDown || keys.KeyS || touch.brake) ? 1 : 0;
    const handIn = racing && (keys.Space || (gasIn && brakeIn && spd > 8));
    const nitroIn = racing && (keys.ShiftLeft || keys.ShiftRight || keys.KeyN || touch.nitro) && S.nitro > 0.02 && gasIn;
    let st = (keys.ArrowLeft || keys.KeyA || touch.left ? 1 : 0) - (keys.ArrowRight || keys.KeyD || touch.right ? 1 : 0);
    if (tilt.on && racing) st = tilt.val;
    S.steer += (st - S.steer) * Math.min(1, (st === 0 ? 9 : 6) * h);
    const dmax = 0.52 / (1 + (spd / 24) ** 2) + 0.045, delta = S.steer * dmax;   // steering angle, shrinks with speed
    S.hand = !!handIn;

    // aero + loads
    const kDrag = 0.46, drag = kDrag * spd, down = 1.9 * spd * spd;        // N, N
    const wbF = 0.5 - 0.0, dFx = MASS * S.ax * HCG / WB, dFy = MASS * S.ay * HCG / TW;
    const Fz = WHEELS.map((wh, i) => {
      const stat = (MASS * G + down) / 4 + (wh.front ? 0.02 * down : 0.02 * down) ;
      const lt = (wh.front ? -0.5 : 0.5) * dFx + (wh.z > 0 ? -0.5 : 0.5) * dFy;   // accel pushes load rearward; left accel loads the right side
      return Math.max(0.12 * MASS * G / 4, stat + lt);
    });

    // engine / brakes
    const P = 150000 * (nitroIn ? 1.5 : 1), vP = Math.max(spd, 3);
    let drive = gasIn ? Math.min(7800 * (nitroIn ? 1.35 : 1), P / vP) : 0;
    let brakeTot = 0, reverse = 0;
    if (brakeIn && !handIn) { if (vF > 0.8) brakeTot = 1.15 * MASS * G; else reverse = -3200 * (vF > -14 ? 1 : 0); }
    const nitroHeat = nitroIn ? -0.3 : 0.06; S.nitro = clamp(S.nitro + nitroHeat * h, 0, 1);

    let slipF = 0, slipR = 0, useF = 0, useR = 0;
    for (let i = 0; i < 4; i++) {
      const wh = WHEELS[i], dl = wh.front ? delta : 0, cd = Math.cos(dl), sd = Math.sin(dl);
      const f = new V3(Fh.x * cd + Lh.x * sd, 0, Fh.z * cd + Lh.z * sd), s = new V3(Lh.x * cd - Fh.x * sd, 0, Lh.z * cd - Fh.z * sd);
      const pw = V3.TransformCoordinates(new V3(wh.x, 0.02, wh.z), wm), r = new V3(pw.x - pos.x, 0, pw.z - pos.z);
      const vp = new V3(v.x + (w.y * r.z - w.z * r.y * 0), 0, v.z + (-w.y * r.x));      // v + w x r  (planar part; w.y rotates z->x)
      const vl = vp.x * f.x + vp.z * f.z, vs = vp.x * s.x + vp.z * s.z;
      const mu = (wheelOff[i] ? 1.0 : 1.75) * (!wh.front && handIn ? 0.45 : 1);
      // longitudinal demand
      let fx = 0;
      if (!wh.front) fx += (drive + reverse) / 2;
      fx -= Math.tanh(vl * 2.5) * (brakeTot * (wh.front ? 0.6 : 0.4) / 2);
      if (handIn && !wh.front) fx -= Math.tanh(vl * 2.5) * 0.5 * MASS * G / 2 * 0.5;
      fx -= Math.tanh(vl * 2) * Fz[i] * (wheelOff[i] ? 0.12 : 0.015);                      // rolling resistance
      const cap = mu * Fz[i], fxc = clamp(fx, -cap, cap);
      // lateral: Pacejka-style magic formula with friction circle
      const alpha = Math.atan2(vs, Math.abs(vl) + 1.2), mag = Math.sin(1.45 * Math.atan(8.5 * alpha));
      const circle = Math.sqrt(Math.max(0, 1 - (fxc / cap) ** 2)), fy = -cap * mag * circle;
      const use = Math.min(1.5, Math.hypot(fxc, fy) / cap);
      if (wh.front) { slipF += Math.abs(alpha) / 2; useF += use / 2; } else { slipR += Math.abs(alpha) / 2; useR += use / 2; }
      const F = new V3((f.x * fxc + s.x * fy) * h, 0, (f.z * fxc + s.z * fy) * h);
      body.applyImpulse(F, new V3(pw.x, pos.y - 0.1, pw.z));
    }
    // aero drag at the centre of mass
    if (spd > 0.01) body.applyImpulse(new V3(-v.x / spd * drag * spd * h * 0 - v.x * kDrag * spd * h, 0, -v.z * kDrag * spd * h), new V3(pos.x, pos.y - 0.1, pos.z));

    // stability assist: yaw-rate damping toward what the steering asks for (bicycle model); small, capped
    if (assist && spd > 4 && S.mode === 'racing') {
      const wTarget = -vF * Math.tan(delta) / WB, dw = clamp(-(w.y - wTarget) * 1.4 * h, -0.05, 0.05);
      body.applyAngularImpulse(new V3(0, dw * 2600, 0));
    }
    // keep the car from tipping: bleed pitch/roll rate (box collider on a flat floor, no suspension model)
    body.setAngularVelocity(new V3(w.x * (1 - 8 * h), w.y, w.z * (1 - 8 * h)));

    // telemetry (smoothed)
    const T = S.tele, k = Math.min(1, 6 * h);
    const axN = (vF - (S.prevVF ?? vF)) / h, ayN = (vL - (S.prevVL ?? vL)) / h; S.prevVF = vF; S.prevVL = vL;
    S.ax += (clamp(axN, -25, 25) - S.ax) * Math.min(1, 10 * h); S.ay += (clamp(ayN + w.y * 0, -30, 30) - S.ay) * Math.min(1, 10 * h);
    T.speed = spd * 3.6; T.gLat += (-(w.y * vF) / G - T.gLat) * k; T.gLong += (S.ax / G - T.gLong) * k;
    T.slipF += (slipF * 57.3 - T.slipF) * k; T.slipR += (slipR * 57.3 - T.slipR) * k; T.useF += (useF - T.useF) * k; T.useR += (useR - T.useR) * k;
    T.drift = spd > 3 ? Math.abs(Math.atan2(vL, Math.abs(vF))) * 57.3 : 0; T.down = down; T.off = wheelOff.some(Boolean);
    S.vF = vF;
  }

  // ---------- main loop ----------
  let camSet = false, camF = new V3(1, 0, 0), accT = 0, lastT = performance.now(), fpsAcc = 0, fpsN = 0;
  const fmt = t => t == null ? '--' : `${Math.floor(t / 60)}:${(t % 60).toFixed(2).padStart(5, '0')}`;
  function frame() {
    const now = performance.now(), raw = (now - lastT) / 1000; lastT = now; const dt = Math.min(0.05, raw);
    if (S.mode !== 'loading') {
      if (S.mode === 'countdown') { S.countdown -= dt; const c = Math.ceil(S.countdown); msg(c > 0 ? String(c) : 'GO!'); if (S.countdown <= 0) { S.mode = 'racing'; setTimeout(() => { if (S.mode === 'racing') msg(''); }, 700); } }
      else if (S.mode === 'racing') S.t += dt;
      // off-road per wheel (needs world positions)
      chassis.computeWorldMatrix(true); const wm = chassis.getWorldMatrix();
      S.idx = nearestIdx(chassis.position.x, chassis.position.z, S.idx);
      for (let i = 0; i < 4; i++) {
        const pw = V3.TransformCoordinates(new V3(WHEELS[i].x, 0, WHEELS[i].z), wm), j = nearestIdx(pw.x, pw.z, S.idx, 12), p = track.pts[j], l = track.lefts[j];
        wheelOff[i] = Math.abs((pw.x - p.x) * l.x + (pw.z - p.z) * l.z) > HALF_W + 1.6;
      }
      // fixed-step sub-stepping for stable, repeatable physics
      accT += dt; const H = 1 / 120; let n = 0;
      while (accT >= H && n++ < 8) { physicsStep(H); penv._physicsPlugin.executeStep(H, penv._physicsBodies); accT -= H; }
      if (n >= 8) accT = 0;
      lapLogic();
      updateCamera(dt); updateLights(); updateHud();
    }
    scene.render();
    fpsAcc += raw; fpsN++;   // adaptive resolution for slow phones
    if (fpsAcc > 2) { const avg = fpsAcc / fpsN; fpsAcc = fpsN = 0; if (avg > 0.028 && renderScale < 3) { renderScale += 0.25; engine.setHardwareScalingLevel(renderScale); } else if (avg < 0.0185 && renderScale > (mobile ? 1.25 : 1)) { renderScale -= 0.25; engine.setHardwareScalingLevel(renderScale); } }
  }
  let prevIdx = -1;
  function lapLogic() {
    if (S.mode !== 'racing') { prevIdx = S.idx; return; }
    if (prevIdx > N * 0.75 && S.idx < N * 0.25) {
      if (!S.started) { S.started = true; S.lapStart = S.t; }
      else {
        const lt = S.t - S.lapStart; S.lapStart = S.t; S.lap++; S.last = lt; if (S.best == null || lt < S.best) S.best = lt;
        if (S.lap >= LAPS) { S.mode = 'finished'; msg('FINISH', `best ${fmt(S.best)} — press R to race again`); }
        else msg(`Lap ${S.lap}`, fmt(lt)), setTimeout(() => { if (S.mode === 'racing') msg(''); }, 1500);
      }
    }
    prevIdx = S.idx;
  }
  function updateCamera(dt) {
    const v = body.getLinearVelocity(), spd = Math.hypot(v.x, v.z), wm = chassis.getWorldMatrix(), Fv = V3.TransformNormal(new V3(1, 0, 0), wm), Fh = new V3(Fv.x, 0, Fv.z).normalize();
    const want = spd > 6 ? new V3(v.x, 0, v.z).normalize() : Fh;
    const mix = spd > 6 ? Math.min(1, 2.2 * dt) : 1; if (!camSet) { camF.copyFrom(Fh); camSet = true; }
    camF = V3.Lerp(camF, V3.Lerp(Fh, want, 0.5), Math.min(1, 4 * dt * 0 + mix)).normalize();
    const p = chassis.position, back = 8.5 + spd * 0.03, target = new V3(p.x + camF.x * 4, 1.0, p.z + camF.z * 4), dest = new V3(p.x - camF.x * back, 3.0 + spd * 0.01, p.z - camF.z * back);
    cam.position = camSet && cam.position ? V3.Lerp(cam.position, dest, Math.min(1, 9 * dt)) : dest;
    cam.setTarget(target); cam.fov = 1.0 + Math.min(0.25, spd / 220);
  }
  function updateLights() {
    const p = chassis.position; sun.position.set(p.x + 70, 110, p.z + 50); sun.direction = new V3(-0.55, -0.8, -0.4);
  }
  let hudT = 0;
  function updateHud() {
    if ((hudT += 1) % 3) return;
    const T = S.tele, cur = S.mode === 'racing' && S.started ? S.t - S.lapStart : 0, bar = (v, n = 10) => '█'.repeat(Math.round(clamp(v, 0, 1) * n)).padEnd(n, '·');
    hud.innerHTML = `<b>${Math.round(T.speed)}</b> km/h &nbsp;<small>${track.theme.name}</small><br>Lap ${Math.min(S.lap + 1, LAPS)}/${LAPS} &nbsp;${fmt(cur)} &nbsp;best ${fmt(S.best)}<br>` +
      `<small>Nitro ${bar(S.nitro)}${S.hand ? ' &nbsp;HANDBRAKE' : ''}${T.off ? ' &nbsp;OFF-ROAD' : ''}<br>` +
      `lat ${T.gLat.toFixed(2)} g · long ${T.gLong.toFixed(2)} g · drift ${T.drift.toFixed(0)}°<br>` +
      `slip F ${T.slipF.toFixed(1)}° R ${T.slipR.toFixed(1)}° · grip used F ${(T.useF * 100).toFixed(0)}% R ${(T.useR * 100).toFixed(0)}%<br>` +
      `downforce ${Math.round(T.down)} N · assist ${assist ? 'ON' : 'off'}</small>`;
  }

  // ---------- go ----------
  const q = parseInt(new URLSearchParams(location.search).get('track'), 10);
  switchTrack(q >= 1 && q <= THEMES.length ? q - 1 : 0);
  engine.runRenderLoop(frame);
  addEventListener('resize', () => engine.resize());
  if (DEBUG) window.__b2 = { scene, chassis, body, S, track, keys, touch, resetCar, switchTrack, physicsStep, wheelOff, engine };
})();
