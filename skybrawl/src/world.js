/* ===== Sky Brawl · stages and painted backgrounds ===== */
const STAGES = [
  {
    id: 'ruins', name: 'Sunlit Ruins',
    solids: [{ x1: -450, x2: 450, y1: 0, y2: 170 }],
    softs: [{ cx: -250, w: 210, y: -190 }, { cx: 250, w: 210, y: -190 }, { cx: 0, w: 220, y: -365 }],
    spawn: [-300, 300, -120, 120], respawn: { x: 0, y: -470 }, blast: { l: -1450, r: 1450, t: -1100, b: 820 },
    sky: ['#4aa9de', '#8fd3ec', '#d9f1ee', '#fff0c9'], sun: { x: .74, y: .27, r: .55, col: '255,244,208' },
    ridges: [{ col: '#9cc9d4', base: .66, amp: .16, par: .03, f: 1.4, s: 1 }, { col: '#79b0be', base: .73, amp: .15, par: .07, f: 2.1, s: 2 }, { col: '#4f8c9c', base: .83, amp: .13, par: .13, f: 3.1, s: 3 }],
    isles: '#86b6c3', cloud: ['255,255,255', .62], amb: 'petal', haze: '255,240,205',
    rock: ['#8f8672', '#6a6355', '#3d3a36'], grass: ['#8fd45a', '#4ea03c'], stone: ['#c9bfa7', '#8d846f', '#5d5648'], glow: '120,230,255',
    music: 0
  },
  {
    id: 'dusk', name: 'Ember Isles',
    solids: [{ x1: -690, x2: -200, y1: 0, y2: 150 }, { x1: 200, x2: 690, y1: 0, y2: 150 }],
    softs: [{ cx: 0, w: 190, y: -120, amp: 190, sp: .09 }, { cx: -470, w: 200, y: -205 }, { cx: 470, w: 200, y: -205 }],
    spawn: [-500, 500, -330, 330], respawn: { x: 0, y: -470 }, blast: { l: -1500, r: 1500, t: -1100, b: 820 },
    sky: ['#1d3f55', '#9a6a62', '#f08c5e', '#ffd48c'], sun: { x: .5, y: .62, r: .7, col: '255,214,150' },
    ridges: [{ col: '#7d5c62', base: .7, amp: .15, par: .03, f: 1.3, s: 4 }, { col: '#4b4350', base: .77, amp: .14, par: .07, f: 2.0, s: 5 }, { col: '#26323f', base: .86, amp: .12, par: .13, f: 3.2, s: 6 }],
    isles: '#5e4d58', cloud: ['255,170,120', .7], amb: 'ember', haze: '255,196,130',
    rock: ['#6b5a55', '#4a3e3d', '#262124'], grass: ['#c8b45a', '#7e7a3a'], stone: ['#b8a898', '#7c6e66', '#4a403e'], glow: '255,170,90',
    music: 1
  }];

function setupStage(st) {
  for (const p of st.softs) { p.cx0 = p.cx; p.x1 = p.cx - p.w / 2; p.x2 = p.cx + p.w / 2; p.dx = 0; }
  if (!st.geo) st.geo = buildGeo(st);
  return st;
}
function stageStep(st, t) {
  for (const p of st.softs) if (p.amp) { const nc = p.cx0 + Math.sin(t * p.sp * TAU) * p.amp; p.dx = nc - p.cx; p.cx = nc; p.x1 = nc - p.w / 2; p.x2 = nc + p.w / 2; }
}
/* seamless 1-D ridge noise, 4096 period */
const RIDGE = {};
function ridgeFn(layerSeed) {
  if (!RIDGE[layerSeed]) { let s = layerSeed * 7919 + 13; const r = () => (s = (s * 16807) % 2147483647) / 2147483647; RIDGE[layerSeed] = [1, 2, 3, 5, 8, 13].map(k => ({ k, a: 1 / Math.pow(k, .9), p: r() * TAU })); }
  const w = RIDGE[layerSeed]; return u => { let v = 0, n = 0; for (const o of w) { v += Math.sin(u * o.k * TAU / 5 + o.p) * o.a; n += o.a; } return (v / n + 1) * .5; };
}
function buildGeo(st) {
  let s = 4242; const r = () => (s = (s * 16807) % 2147483647) / 2147483647, geo = { rocks: [], crystals: [], vines: [], tufts: [] };
  for (const so of st.solids) {
    const cx = (so.x1 + so.x2) / 2, hw = (so.x2 - so.x1) / 2, depth = (so.y2 - so.y1) + 250, pts = [[so.x1 - 8, so.y1 - 2]];
    const n = 9;
    for (let i = 1; i <= n; i++) { const t = i / n; pts.push([lerp(so.x1 - 8, cx, Math.pow(t, 1.25)) + (r() - .5) * 26 * (1 - t * .5), so.y1 + Math.pow(t, .9) * depth * (.55 + .45 * t) + (r() - .5) * 18]); }
    const L = pts.slice(); for (let i = n; i >= 0; i--) { const q = pts[i]; pts.push([2 * cx - q[0], q[1]]); }
    pts.splice(n + 1, 1);
    const poly = new Path2D(); pts.forEach((q, i) => i ? poly.lineTo(q[0], q[1]) : poly.moveTo(q[0], q[1])); poly.closePath();
    const strata = []; for (let k = 0; k < 7; k++) { const y = so.y1 + 28 + k * (depth / 8) + r() * 12; strata.push({ y, a: r() * TAU, w: 3 + r() * 5 }); }
    const crys = []; for (let k = 0; k < 7; k++) { const x = so.x1 + 30 + r() * (so.x2 - so.x1 - 60), tt = Math.abs(x - cx) / hw; crys.push({ x, y: so.y1 + (so.y2 - so.y1) * .9 + (1 - tt) * depth * .42, h: 16 + r() * 26, w: 7 + r() * 5, a: (r() - .5) * .6 }); }
    const tf = []; for (let x = so.x1 - 4; x < so.x2 + 4; x += 6 + r() * 7) tf.push({ x, h: 5 + r() * 9, l: (r() - .5) * 5 });
    const vi = []; for (let k = 0; k < 8; k++) { const x = so.x1 + 20 + r() * (so.x2 - so.x1 - 40); vi.push({ x, len: 40 + r() * 90, ph: r() * TAU }); }
    const chunks = []; for (let k = 0; k < 4; k++) { const sx = (k % 2 ? 1 : -1) * (hw * (.35 + r() * .5)); chunks.push({ x: cx + sx, y: so.y1 + depth * (.7 + r() * .35), s: 14 + r() * 22, ph: r() * TAU, rot: r() * TAU }); }
    geo.rocks.push({ so, poly, strata, crys, tf, vi, chunks, depth, cx, hw });
  }
  return geo;
}

/* ---------- background ---------- */
const AMB = []; for (let i = 0; i < 46; i++) AMB.push({ x: Math.random(), y: Math.random(), z: .4 + Math.random() * .9, p: Math.random() * TAU, v: .6 + Math.random() });
const CLOUDS = []; for (let i = 0; i < 16; i++) CLOUDS.push({ u: Math.random() * 6, v: .05 + Math.random() * .55, s: .5 + Math.random() * .9, par: .015 + Math.random() * .08, sp: .004 + Math.random() * .01, blobs: Array.from({ length: 6 }, (_, k) => ({ dx: (k - 2.5) * .35 + (Math.random() - .5) * .12, dy: (Math.random() - .5) * .16, r: .35 + Math.random() * .3 })) });
function bgCache(st, W, H) {
  const k = st.id + W + 'x' + H; if (st._bgk === k) return st._bgc;
  const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
  const sk = g.createLinearGradient(0, 0, 0, H); sk.addColorStop(0, st.sky[0]); sk.addColorStop(.45, st.sky[1]); sk.addColorStop(.78, st.sky[2]); sk.addColorStop(1, st.sky[3]);
  g.fillStyle = sk; g.fillRect(0, 0, W, H);
  const sx = W * st.sun.x, sy = H * st.sun.y, sr = Math.max(W, H) * st.sun.r;
  const rg = g.createRadialGradient(sx, sy, 0, sx, sy, sr); rg.addColorStop(0, `rgba(${st.sun.col},.95)`); rg.addColorStop(.08, `rgba(${st.sun.col},.55)`); rg.addColorStop(.4, `rgba(${st.sun.col},.16)`); rg.addColorStop(1, `rgba(${st.sun.col},0)`);
  g.fillStyle = rg; g.fillRect(0, 0, W, H); g.fillStyle = `rgba(${st.sun.col},1)`; g.beginPath(); g.arc(sx, sy, H * .045, 0, TAU); g.fill();
  st._bgk = k; st._bgc = c; return c;
}
function drawBackground(g, W, H, cam, st, t) {
  g.drawImage(bgCache(st, W, H), 0, 0);
  const offY = -cam.y * cam.s;
  // clouds (far) - baked to sprites once per stage
  const cl = st.cloud;
  if (!st.cloudSprites) {
    st.cloudSprites = CLOUDS.map(c => { const cv = document.createElement('canvas'), R = 80; cv.width = 640; cv.height = 240; const q = cv.getContext('2d'); for (const b of c.blobs) { const bx = 320 + b.dx * R * 2, by = 120 + b.dy * R, br = b.r * R; const cg = q.createRadialGradient(bx, by - br * .25, br * .1, bx, by, br); cg.addColorStop(0, `rgba(${cl[0]},${cl[1]})`); cg.addColorStop(1, `rgba(${cl[0]},0)`); q.fillStyle = cg; q.fillRect(bx - br, by - br, br * 2, br * 2); } return cv; });
  }
  CLOUDS.forEach((c, i) => {
    const wrap = W + H * 1.6, x = (((c.u * H + t * c.sp * H - cam.x * cam.s * c.par) % wrap) + wrap) % wrap - H * .8, y = H * c.v + offY * c.par * 2, k = H * .13 * c.s / 80;
    g.drawImage(st.cloudSprites[i], x - 320 * k, y - 120 * k, 640 * k, 240 * k);
  });
  // ridges + far isles
  st.ridges.forEach((L, li) => {
    const fn = ridgeFn(L.s), offX = -cam.x * cam.s * L.par, step = 18;
    g.beginPath(); g.moveTo(0, H);
    for (let px = 0; px <= W + step; px += step) { const u = (px - offX) / H; g.lineTo(px, H * (L.base - L.amp * fn(u * L.f * .5)) + offY * L.par * 3); }
    g.lineTo(W + step, H); g.closePath();
    if (!L.mixed) { const a = hex2(L.col), h = st.haze.split(',').map(Number), k = .16 + li * .02; L.mixed = `rgb(${a.map((v, i) => v + (h[i] - v) * k | 0).join(',')})`; }
    g.fillStyle = L.mixed; g.fill();
    if (li === 0) drawFarIsles(g, W, H, cam, st, t);
  });
  // ambient
  g.globalCompositeOperation = st.amb === 'ember' ? 'lighter' : 'source-over';
  for (const a of AMB) {
    a.x += (st.amb === 'ember' ? .004 * Math.sin(a.p + t) : .02 * a.v) * .016; a.y += (st.amb === 'ember' ? -.03 * a.v : .012 * a.v) * .016; a.p += .01;
    if (a.y < -.05) a.y = 1.05; if (a.y > 1.05) a.y = -.05; if (a.x > 1.05) a.x = -.05;
    const x = (((a.x * W - cam.x * cam.s * .4 * a.z) % (W * 1.1)) + W * 1.1) % (W * 1.1) - W * .05, y = a.y * H;
    if (st.amb === 'ember') { g.fillStyle = `rgba(255,${150 + a.v * 50 | 0},80,${.25 + .35 * Math.abs(Math.sin(a.p * 3))})`; g.beginPath(); g.arc(x, y, 1 + a.z * 1.8, 0, TAU); g.fill(); }
    else { g.fillStyle = `rgba(255,${210 + a.v * 20 | 0},${215},.5)`; g.save(); g.translate(x, y); g.rotate(a.p * 2); g.beginPath(); g.ellipse(0, 0, 4 * a.z, 2 * a.z, 0, 0, TAU); g.fill(); g.restore(); }
  }
  g.globalCompositeOperation = 'source-over';
}
function drawFarIsles(g, W, H, cam, st, t) {
  const par = .1, offX = -cam.x * cam.s * par, offY = -cam.y * cam.s * par * 3;
  g.fillStyle = st.isles; g.globalAlpha = .78;
  for (let i = 0; i < 6; i++) {
    const wrap = W + H, x = (((i * H * .63 + 70 + offX) % wrap) + wrap) % wrap - H * .5, y = H * (.2 + ((i * 37) % 11) / 11 * .3) + offY + Math.sin(t * .4 + i * 2) * 4, w = H * (.1 + ((i * 53) % 7) / 7 * .1);
    g.beginPath(); g.moveTo(x - w, y); g.quadraticCurveTo(x, y - w * .22, x + w, y); g.quadraticCurveTo(x + w * .7, y + w * .35, x + w * .1, y + w * 1.05); g.quadraticCurveTo(x - w * .4, y + w * .4, x - w, y); g.fill();
    g.fillStyle = 'rgba(255,255,255,.38)'; g.fillRect(x + w * .35, y + w * .06, 2.5, w * 1.4); g.fillStyle = st.isles;
  }
  g.globalAlpha = 1;
}

/* ---------- stage drawing (world space) ---------- */
function stoneGrad(g, st, y0, y1) { const q = g.createLinearGradient(0, y0, 0, y1); q.addColorStop(0, st.stone[0]); q.addColorStop(.55, st.stone[1]); q.addColorStop(1, st.stone[2]); return q; }
function drawStageBack(g, st, t) {
  if (st.id === 'ruins') {
    for (const sx of [-1, 1]) {
      const x = sx * 330, top = -300 - (sx > 0 ? 0 : 50);
      g.fillStyle = stoneGrad(g, st, top, 0); g.globalAlpha = .88;
      g.fillRect(x - 34, top, 68, -top); g.fillStyle = 'rgba(0,0,0,.12)'; for (let k = -2; k <= 2; k++) g.fillRect(x + k * 12 - 2, top + 10, 3.5, -top - 10);
      g.fillStyle = st.stone[0]; g.fillRect(x - 44, top - 14, 88, 18); g.fillRect(x - 42, -12, 84, 14);
      g.fillStyle = 'rgba(255,255,255,.18)'; g.fillRect(x - 34, top, 9, -top);
      g.fillStyle = 'rgba(120,180,70,.9)'; g.beginPath(); g.ellipse(x + sx * 14, top - 12, 26, 7, 0, 0, TAU); g.fill(); g.globalAlpha = 1;
    }
    g.save(); g.globalAlpha = .85; g.lineWidth = 34; g.strokeStyle = stoneGrad(g, st, -400, -280); g.beginPath(); g.arc(0, -300, 330, PI + .08, PI + .9); g.stroke(); g.beginPath(); g.arc(0, -300, 330, TAU - .9, TAU - .08); g.stroke(); g.restore();
  } else {
    for (const sx of [-1, 1]) {
      const x = sx * 445; g.fillStyle = st.stone[1]; g.fillRect(x - 7, -190, 14, 190); g.fillStyle = st.stone[0]; g.fillRect(x - 17, -208, 34, 22); g.fillRect(x - 12, -230, 24, 24);
      const fl = .75 + .25 * Math.sin(t * 6 + sx); const lg = g.createRadialGradient(x, -165, 0, x, -165, 70); lg.addColorStop(0, `rgba(255,190,100,${.7 * fl})`); lg.addColorStop(1, 'rgba(255,170,90,0)'); g.fillStyle = lg; g.fillRect(x - 70, -235, 140, 140);
      g.fillStyle = `rgba(255,226,160,${fl})`; g.beginPath(); g.arc(x, -170, 9, 0, TAU); g.fill();
    }
    g.fillStyle = st.stone[1]; g.globalAlpha = .8; for (let i = 0; i < 6; i++) { const x = -110 + i * 44 + Math.sin(t * .8 + i) * 4, y = -40 + Math.sin(t * 1.2 + i * 1.4) * 14; g.save(); g.translate(x, y - 30 + Math.abs(i - 2.5) * 6); g.rotate(Math.sin(t + i) * .1 + (i - 2.5) * .05); g.fillRect(-18, -4, 36, 8); g.restore(); } g.globalAlpha = 1;
  }
}
function drawStage(g, st, t) {
  for (const R of st.geo.rocks) {
    const so = R.so;
    // floating chunks
    for (const c of R.chunks) { const bob = Math.sin(t * .9 + c.ph) * 7; g.save(); g.translate(c.x, c.y + bob); g.rotate(c.rot + Math.sin(t * .5 + c.ph) * .1); g.fillStyle = st.rock[1]; g.beginPath(); g.moveTo(-c.s, 0); g.lineTo(-c.s * .4, -c.s * .8); g.lineTo(c.s * .8, -c.s * .5); g.lineTo(c.s, c.s * .3); g.lineTo(0, c.s * .9); g.closePath(); g.fill(); g.fillStyle = st.rock[0]; g.beginPath(); g.moveTo(-c.s, 0); g.lineTo(-c.s * .4, -c.s * .8); g.lineTo(c.s * .8, -c.s * .5); g.lineTo(0, -c.s * .1); g.closePath(); g.fill(); g.restore(); }
    // vines behind rock
    g.strokeStyle = st.grass[1]; g.lineWidth = 2.5; g.lineCap = 'round';
    for (const v of R.vi) { g.beginPath(); g.moveTo(v.x, so.y1 + 6); g.quadraticCurveTo(v.x + Math.sin(t * 1.2 + v.ph) * 5, so.y1 + v.len * .5, v.x + Math.sin(t * 1.1 + v.ph) * 8, so.y1 + v.len); g.stroke(); }
    // rock body
    const rg = g.createLinearGradient(0, so.y1, 0, so.y1 + R.depth); rg.addColorStop(0, st.rock[0]); rg.addColorStop(.35, st.rock[1]); rg.addColorStop(1, st.rock[2]);
    g.fillStyle = rg; g.fill(R.poly);
    g.save(); g.clip(R.poly);
    for (const s of R.strata) { g.strokeStyle = 'rgba(0,0,0,.14)'; g.lineWidth = s.w; g.beginPath(); for (let x = R.cx - R.hw; x <= R.cx + R.hw; x += 40) g.lineTo(x, s.y + Math.sin(x * .02 + s.a) * 6); g.stroke(); g.strokeStyle = 'rgba(255,255,255,.07)'; g.lineWidth = 2; g.stroke(); }
    const sh = g.createLinearGradient(R.cx - R.hw, 0, R.cx + R.hw, 0); sh.addColorStop(0, 'rgba(255,240,210,.16)'); sh.addColorStop(.5, 'rgba(0,0,0,0)'); sh.addColorStop(1, 'rgba(0,0,0,.28)'); g.fillStyle = sh; g.fillRect(R.cx - R.hw - 20, so.y1, R.hw * 2 + 40, R.depth);
    const sd = g.createLinearGradient(0, so.y1, 0, so.y1 + 70); sd.addColorStop(0, 'rgba(0,0,0,.35)'); sd.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = sd; g.fillRect(R.cx - R.hw - 20, so.y1, R.hw * 2 + 40, 70);
    g.restore();
    // crystals
    g.globalCompositeOperation = 'lighter';
    for (const c of R.crys) { const pu = .65 + .35 * Math.sin(t * 2 + c.x); const cg = g.createRadialGradient(c.x, c.y, 0, c.x, c.y, c.h * 2.2); cg.addColorStop(0, `rgba(${st.glow},${.5 * pu})`); cg.addColorStop(1, `rgba(${st.glow},0)`); g.fillStyle = cg; g.fillRect(c.x - c.h * 2.2, c.y - c.h * 2.2, c.h * 4.4, c.h * 4.4); }
    g.globalCompositeOperation = 'source-over';
    for (const c of R.crys) { g.save(); g.translate(c.x, c.y); g.rotate(c.a); g.fillStyle = `rgb(${st.glow})`; g.beginPath(); g.moveTo(-c.w / 2, 0); g.lineTo(0, c.h); g.lineTo(c.w / 2, 0); g.lineTo(0, -c.h * .15); g.closePath(); g.fill(); g.fillStyle = 'rgba(255,255,255,.55)'; g.beginPath(); g.moveTo(-c.w / 2, 0); g.lineTo(-c.w * .1, c.h * .8); g.lineTo(0, -c.h * .15); g.closePath(); g.fill(); g.restore(); }
    // grass top
    const gg = g.createLinearGradient(0, so.y1 - 12, 0, so.y1 + 14); gg.addColorStop(0, st.grass[0]); gg.addColorStop(1, st.grass[1]);
    g.fillStyle = gg; g.beginPath(); g.roundRect(so.x1 - 12, so.y1 - 10, so.x2 - so.x1 + 24, 26, 12); g.fill();
    g.fillStyle = 'rgba(255,255,255,.28)'; g.fillRect(so.x1 - 4, so.y1 - 9, so.x2 - so.x1 + 8, 3);
    g.fillStyle = st.grass[1]; for (const f of R.tf) { g.beginPath(); g.moveTo(f.x - 2.5, so.y1 - 8); g.lineTo(f.x + f.l, so.y1 - 8 - f.h); g.lineTo(f.x + 2.5, so.y1 - 8); g.fill(); }
    g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(so.x1 - 4, so.y1 + 14, so.x2 - so.x1 + 8, 4);
  }
  for (const p of st.softs) {
    const x = p.x1, w = p.x2 - p.x1, y = p.y;
    g.fillStyle = 'rgba(0,0,0,.22)'; g.beginPath(); g.roundRect(x + 3, y + 4, w, 22, 10); g.fill();
    g.fillStyle = stoneGrad(g, st, y - 6, y + 20); g.beginPath(); g.roundRect(x, y - 4, w, 24, 10); g.fill();
    g.fillStyle = 'rgba(255,255,255,.35)'; g.beginPath(); g.roundRect(x + 4, y - 3, w - 8, 4, 2); g.fill();
    g.fillStyle = 'rgba(0,0,0,.2)'; g.fillRect(x + 8, y + 14, w - 16, 4);
    g.globalCompositeOperation = 'lighter'; const pu = .55 + .45 * Math.sin(t * 2.2 + p.cx * .01);
    for (let i = 1; i < 6; i++) { const rx = x + w * i / 6; const cg = g.createRadialGradient(rx, y + 8, 0, rx, y + 8, 14); cg.addColorStop(0, `rgba(${st.glow},${.75 * pu})`); cg.addColorStop(1, `rgba(${st.glow},0)`); g.fillStyle = cg; g.fillRect(rx - 14, y - 6, 28, 28); }
    g.globalCompositeOperation = 'source-over';
    g.fillStyle = `rgb(${st.glow})`; for (let i = 1; i < 6; i++) { g.beginPath(); g.arc(x + w * i / 6, y + 8, 2.2, 0, TAU); g.fill(); }
    if (p.amp) { g.strokeStyle = 'rgba(0,0,0,.25)'; g.lineWidth = 3; g.beginPath(); g.moveTo(x + 14, y + 20); g.lineTo(x + 14, y + 44); g.moveTo(x + w - 14, y + 20); g.lineTo(x + w - 14, y + 44); g.stroke(); }
  }
}
