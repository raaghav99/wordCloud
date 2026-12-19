/* ===== Sky Brawl · characters, effects, camera, HUD ===== */
const L0 = 23, L1 = 23, A0 = 19, A1 = 19, REST = { sword: 2.35, hammer: 3.45, spear: 3.0, blades: 1.9 };
const easeOut = t => 1 - (1 - t) * (1 - t), easeIn = t => t * t, c01 = t => t < 0 ? 0 : t > 1 ? 1 : t;
const hex2 = c => { const n = parseInt(c.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; };
const mixc = (c, t, to = 255) => { const a = hex2(c); return `rgb(${a[0] + (to - a[0]) * t | 0},${a[1] + (to - a[1]) * t | 0},${a[2] + (to - a[2]) * t | 0})`; };
const KEYS = {
  slash: { rest: [.5, .6, 0], wind: [2.9, .9, -.18], swing: [.15, .2, .3] },
  smash: { rest: [.5, .6, 0], wind: [3.2, .3, -.28], swing: [.05, .1, .42] },
  thrust: { rest: [.4, .6, 0], wind: [-.1, 1.6, -.1], swing: [1.45, .1, .3] },
  upper: { rest: [.5, .6, 0], wind: [-.6, .5, -.12], swing: [3.0, .15, .16] },
  low: { rest: [.5, .6, 0], wind: [-.5, .3, -.1], swing: [1.0, .3, .22] }
};
function kf(a, b, t) { return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)]; }

function poseOf(f) {
  const ch = f.ch, w = WEAPONS[ch.weapon], t = f.anim, R = REST[ch.weapon];
  const P = { lean: .04, lf: [.1, .15], lb: [-.08, .1], af: [.4, .7], ab: [-.15, .4], wa: R, two: false, head: 0, hy: 0, brow: 0, mouth: 0 };
  const sp = Math.abs(f.vx), air = !f.grounded;
  if (f.state === 'atk' && f.mv) {
    const mv = f.mv, K = KEYS[mv.anim], wnd = c01(f.at / mv.su), sw = c01((f.at - mv.su) / mv.ac), rc = c01((f.at - mv.su - mv.ac) / mv.re);
    let k; if (f.at < mv.su) k = kf(K.rest, K.wind, easeOut(wnd)); else if (f.at < mv.su + mv.ac) k = kf(K.wind, K.swing, easeIn(Math.min(1, sw * 1.15))); else k = kf(K.swing, K.rest, easeOut(rc));
    P.af = [k[0], k[1]]; P.lean = k[2]; P.wa = k[0] + k[1] + (mv.anim === 'thrust' ? 0 : .08); P.brow = 1; P.mouth = 1;
    if (mv.anim === 'smash' || ch.weapon === 'hammer') { P.two = true; P.ab = [k[0] * .9 + .1, k[1] * .8]; } else if (ch.ab2 || ch.weapon === 'blades') { P.two = true; P.ab = [lerp(.2, k[0], .8) - .35, k[1] + .2]; } else P.ab = [-.3 + k[0] * .15, .5];
    const st = mv.anim === 'low' ? 1 : 0, wd = (mv.anim === 'thrust' || mv.anim === 'smash' || mv.anim === 'slash') ? 1 : .4;
    if (!air) {
      const s2 = f.at < mv.su ? wnd : f.at < mv.su + mv.ac ? 1 : 1 - rc * .7;
      P.lf = [.7 * s2 * wd + .1 + st * .3, .6 * s2 + .1 + st * 1.1]; P.lb = [-.65 * s2 * wd, .35 * s2 + st * .6];
    } else { P.lf = [.5, 1.0]; P.lb = [-.3, .8]; }
  } else if (f.state === 'hurt') {
    P.lean = -.32; P.af = [2.5, .5]; P.ab = [2.0, .7]; P.lf = [.55, .7]; P.lb = [-.45, .6]; P.wa = 3.0; P.brow = -1; P.mouth = 2;
  } else if (f.state === 'dodge') {
    P.lean = .65; P.af = [1.1, 1.8]; P.ab = [.6, 1.9]; P.lf = [.9, 1.6]; P.lb = [-.3, 1.5]; P.wa = 2.6; P.head = .3;
  } else if (f.state === 'spawn') {
    P.af = [1.35, .15]; P.ab = [-1.35, .15]; P.lf = [.1, .05]; P.lb = [-.1, .05]; P.wa = 2.6; P.lean = 0;
  } else if (air) {
    if (f.vy < -100) { P.lf = [.75, 1.15]; P.lb = [-.35, .9]; P.af = [2.4, .3]; P.ab = [1.2, .5]; P.lean = .06; P.wa = R + .3; }
    else { P.lf = [.35, .55]; P.lb = [-.45, .35]; P.af = [1.9, .5]; P.ab = [-1.5, .4]; P.lean = -.02; P.wa = R + .2; }
  } else if (sp > 40) {
    const ph = f.runPh, c = f.ch;
    P.lf = [Math.sin(ph) * 1.0, Math.max(0, Math.cos(ph)) * 1.25 + .12]; P.lb = [Math.sin(ph + PI) * 1.0, Math.max(0, Math.cos(ph + PI)) * 1.25 + .12];
    P.af = [-Math.sin(ph) * .8 + .5, .8]; P.ab = [Math.sin(ph) * .8 - .1, .5]; P.lean = .1 + sp / c.run * .12; P.wa = R - .6 + Math.sin(ph * 2) * .06;
  } else {
    const br = Math.sin(t * 2.6); P.lean = .04 + br * .012; P.hy = br * .8; P.af = [.45 + br * .03, .75]; P.ab = [-.15, .4];
  }
  return P;
}
function rig(f, P) {
  const hy = -Math.max(L0 * Math.cos(P.lf[0]) + L1 * Math.cos(P.lf[0] - P.lf[1]), L0 * Math.cos(P.lb[0]) + L1 * Math.cos(P.lb[0] - P.lb[1])) + P.hy, hip = [0, hy];
  const sh = [hip[0] + Math.sin(P.lean) * 33, hip[1] - Math.cos(P.lean) * 33], hd = [sh[0] + Math.sin(P.lean * 1.3 + P.head) * 17, sh[1] - Math.cos(P.lean * 1.3 + P.head) * 17];
  const ar = (a) => { const ex = sh[0] + Math.sin(a[0]) * A0, ey = sh[1] + Math.cos(a[0]) * A0; return [ex, ey, ex + Math.sin(a[0] + a[1]) * A1, ey + Math.cos(a[0] + a[1]) * A1]; };
  return { hip, sh, hd, fa: ar(P.af), ba: ar(P.ab) };
}
function weaponTip(f) {
  const P = poseOf(f), R = rig(f, P), w = WEAPONS[f.ch.weapon], s = f.ch.scale, hx = R.fa[2], hy = R.fa[3], tx = hx + Math.sin(P.wa) * w.len, ty = hy + Math.cos(P.wa) * w.len;
  return { hx: f.x + f.face * hx * s, hy: f.y + hy * s, tx: f.x + f.face * tx * s, ty: f.y + ty * s };
}
/* ---------- camera ---------- */
const cam = { x: 0, y: -120, s: 1, w: 1, h: 1 };
function updateCam(dt, cw, ch) {
  const live = G.fighters.filter(f => f.alive || (f.respawnT > .9 && G.mode !== 'menu')); let minX = -380, maxX = 380, minY = -300, maxY = 60;
  if (G.fighters.length) { minX = 1e9; maxX = -1e9; minY = 1e9; maxY = -1e9; for (const f of live) { minX = Math.min(minX, f.x); maxX = Math.max(maxX, f.x); minY = Math.min(minY, f.y - 120); maxY = Math.max(maxY, f.y + 20); } if (!live.length) { minX = -200; maxX = 200; minY = -250; maxY = 40; } }
  minX = Math.min(minX, -80); maxX = Math.max(maxX, 80); maxY = Math.max(maxY, -20); minY = Math.min(minY, -330);
  const padX = 270, padY = 190; let bw = maxX - minX + padX * 2, bh = maxY - minY + padY * 2;
  bw = Math.max(bw, 1020); bh = Math.max(bh, COARSE && cw / ch > 1.7 ? 540 : 620);
  let ts = Math.min(cw / bw, ch / bh);
  const b = G.stage ? G.stage.blast : { l: -1450, r: 1450, t: -1100, b: 800 };
  ts = Math.max(ts, Math.min(cw / (b.r - b.l), ch / (b.b - b.t)) * 1.35);
  let tx = (minX + maxX) / 2, ty = (minY + maxY) / 2 + 40;
  const vw = cw / ts, vh = ch / ts; tx = clamp(tx, b.l + vw / 2, b.r - vw / 2); ty = clamp(ty, b.t + vh / 2, b.b - vh / 2);
  if (!(vw < b.r - b.l)) tx = 0; if (!(vh < b.b - b.t)) ty = (b.t + b.b) / 2;
  const k = 1 - Math.exp(-dt * 4.2), ks = 1 - Math.exp(-dt * 3);
  if (cam.init !== G.stage) { cam.x = tx; cam.y = ty; cam.s = ts; cam.init = G.stage; }
  cam.x += (tx - cam.x) * k; cam.y += (ty - cam.y) * k; cam.s += (ts - cam.s) * ks; cam.w = cw; cam.h = ch;
}

/* ---------- effects: drawn on the 2D overlay, positioned with the 3D camera projection ---------- */
const FONT = () => getComputedStyle(document.body).fontFamily;
function drawFX(g) {
  g.lineCap = 'round'; g.lineJoin = 'round';
  for (const tr of G.trails) {
    const k = tr.life / tr.max, a = pj(tr.a.hx, tr.a.hy), ax = a.x, ay = a.y, a2 = pj(tr.a.tx, tr.a.ty), atx = a2.x, aty = a2.y, b = pj(tr.b.hx, tr.b.hy), bx = b.x, by = b.y, b2 = pj(tr.b.tx, tr.b.ty), btx = b2.x, bty = b2.y;
    g.globalCompositeOperation = 'lighter';
    if (tr.kind === 'thrust') { g.strokeStyle = `rgba(255,255,255,${.7 * k})`; g.lineWidth = (5 * k + 1) * b2.k; g.beginPath(); g.moveTo(atx, aty); g.lineTo(btx, bty); g.stroke(); g.strokeStyle = `rgba(255,255,255,${.35 * k})`; g.lineWidth = 10 * k * b2.k; g.beginPath(); g.moveTo(atx - (btx - atx) * 3, aty - (bty - aty) * 3); g.lineTo(btx, bty); g.stroke(); }
    const gr = g.createLinearGradient(bx, by, btx, bty); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(1, `rgba(255,${tr.heavy ? 230 : 250},${tr.heavy ? 160 : 235},${.85 * k})`);
    g.fillStyle = gr; g.beginPath(); g.moveTo(ax, ay); g.lineTo(atx, aty); g.lineTo(btx, bty); g.lineTo(bx, by); g.closePath(); g.fill(); g.globalCompositeOperation = 'source-over';
  }
  for (const p of G.parts) {
    const k = p.life / p.max, q = pj(p.x, p.y), x = q.x, y = q.y, u = q.k;
    if (p.k === 'dust') { g.fillStyle = `rgba(255,248,230,${.5 * k})`; g.beginPath(); g.arc(x, y, p.s * (1.6 - k * .6) * u, 0, TAU); g.fill(); }
    else if (p.k === 'smoke') { g.fillStyle = `rgba(255,255,255,${.28 * k})`; g.beginPath(); g.arc(x, y, p.s * (1.4 - k * .4) * u, 0, TAU); g.fill(); }
    else if (p.k === 'spark') { g.globalCompositeOperation = 'lighter'; g.strokeStyle = p.col; g.globalAlpha = k; g.lineWidth = p.s * u; g.beginPath(); g.moveTo(x, y); g.lineTo(x - p.vx * .035 * u, y - p.vy * .035 * u); g.stroke(); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; }
    else if (p.k === 'ring') { g.globalCompositeOperation = 'lighter'; g.strokeStyle = p.col; g.globalAlpha = k; g.lineWidth = (p.w * k + .5) * u; g.beginPath(); g.ellipse(x, y, p.r * (1.9 - k) * u, p.r * (1.9 - k) * u * .8, 0, 0, TAU); g.stroke(); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; }
    else if (p.k === 'star') { g.globalCompositeOperation = 'lighter'; g.save(); g.translate(x, y); g.rotate(p.rot); const s = p.s * (.4 + (1 - k) * .8) * u; g.fillStyle = p.col; g.globalAlpha = .95 * k; g.beginPath(); for (let i = 0; i < 8; i++) { const r = i % 2 ? s * .18 : s; g.lineTo(Math.cos(i * PI / 4) * r, Math.sin(i * PI / 4) * r); } g.closePath(); g.fill(); g.restore(); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; }
    else if (p.k === 'slash') { g.globalCompositeOperation = 'lighter'; g.save(); g.translate(x, y); g.rotate(p.a); const L = p.s * u * (.6 + (1 - k) * .9), w = L * .09 * k + 1; g.fillStyle = `rgba(255,255,255,${.9 * k})`; g.beginPath(); g.moveTo(-L, 0); g.quadraticCurveTo(0, -w * 3, L * 1.15, 0); g.quadraticCurveTo(0, w * 3, -L, 0); g.fill(); g.restore(); g.globalCompositeOperation = 'source-over'; }
    else if (p.k === 'koblast') {
      g.globalCompositeOperation = 'lighter'; const L = 900 * u, bx = x - p.nx * L, by = y - p.ny * L, w = 90 * k * u;
      const gr = g.createLinearGradient(x, y, bx, by); gr.addColorStop(0, `rgba(255,255,255,${k})`); gr.addColorStop(.25, p.col); gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.strokeStyle = gr; g.lineWidth = w; g.lineCap = 'butt'; g.beginPath(); g.moveTo(x, y); g.lineTo(bx, by); g.stroke(); g.lineCap = 'round';
      const R = 260 * (1.3 - k * .3) * u, rg = g.createRadialGradient(x, y, 0, x, y, R); rg.addColorStop(0, `rgba(255,255,255,${k})`); rg.addColorStop(.3, p.col); rg.addColorStop(1, 'rgba(0,0,0,0)'); g.globalAlpha = k; g.fillStyle = rg; g.fillRect(x - R, y - R, R * 2, R * 2); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    }
  }
}
function drawPops(g) {
  g.textAlign = 'center'; g.lineJoin = 'round'; const font = FONT();
  for (const p of G.pops) { const k = p.life / p.max, q = pj(p.x, p.y), s = p.size * (1 + (1 - k) * .1) * q.k; g.globalAlpha = Math.min(1, k * 2); g.font = `900 ${s}px ${font}`; g.lineWidth = Math.max(3, s * .17); g.strokeStyle = '#1a1015'; g.strokeText(p.txt, q.x, q.y); g.fillStyle = p.col; g.fillText(p.txt, q.x, q.y); } g.globalAlpha = 1;
}
function tagFor(g, f) {
  const sc = f.ch.scale, q = pj(f.x, f.y - 128 * sc), u = clamp(q.k, .6, 1.6); g.save(); g.translate(q.x, q.y); g.scale(u, u); const c = PCOL[f.slot];
  g.fillStyle = c; g.strokeStyle = '#14181d'; g.lineWidth = 3; g.beginPath(); g.moveTo(-8, -8); g.lineTo(8, -8); g.lineTo(0, 2); g.closePath(); g.stroke(); g.fill();
  g.font = '900 15px ' + FONT(); g.textAlign = 'center'; g.lineWidth = 4; g.strokeText(f.name, 0, -14); g.fillText(f.name, 0, -14); g.restore();
}
const DMGC = [[0, [255, 255, 255]], [50, [255, 232, 130]], [100, [255, 160, 60]], [150, [255, 80, 60]], [220, [214, 26, 52]]];
function dmgCol(d) { let i = 0; while (i < DMGC.length - 2 && d > DMGC[i + 1][0]) i++; const a = DMGC[i], b = DMGC[i + 1], t = clamp((d - a[0]) / (b[0] - a[0]), 0, 1); return `rgb(${a[1].map((v, k) => v + (b[1][k] - v) * t | 0).join(',')})`; }

/* ---------- main render: 3D scene (WebGL) + 2D overlay (FX, tags, HUD) ---------- */
let vigC = null;
function render(g, cw, ch, dt, dpr) {
  const st = G.stage; if (!st) return;
  updateCam(dt, cw, ch); G.bgT += dt;
  frame3D(cw, ch, dt);
  g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, cw, ch);
  if (!GL) { g.fillStyle = '#10202e'; g.fillRect(0, 0, cw, ch); g.fillStyle = '#fff'; g.font = '700 18px ' + FONT(); g.textAlign = 'center'; g.fillText('WebGL is not available in this browser.', cw / 2, ch / 2); return; }
  for (const f of G.fighters) if (f.alive && f.state === 'spawn') drawSpawnPad(g, f);
  drawFX(g);
  for (const f of G.fighters) if (f.alive && (G.mode === 'fight' || G.mode === 'intro') && G.opts && !G.opts.demo) tagFor(g, f);
  drawPops(g);
  if (!vigC || vigC.width !== cw || vigC.height !== ch) { vigC = document.createElement('canvas'); vigC.width = cw; vigC.height = ch; const q = vigC.getContext('2d'), vg = q.createRadialGradient(cw / 2, ch / 2, Math.min(cw, ch) * .45, cw / 2, ch / 2, Math.max(cw, ch) * .75); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(10,8,20,.34)'); q.fillStyle = vg; q.fillRect(0, 0, cw, ch); }
  g.drawImage(vigC, 0, 0);
  if (G.opts && !G.opts.demo && G.mode !== 'menu') { drawHUD(g, cw, ch); drawCenter(g, cw, ch); }
  const me = G.fighters.find(f => f.human === 0), sb = document.querySelector('#touch .tb.special'); if (sb) sb.classList.toggle('rdy', !!(me && me.meter >= 100 && me.alive));
}
function drawSpawnPad(g, f) {
  const q = pj(f.x, f.y + 4), u = q.k, k = .6 + .4 * Math.sin(f.sp * 8); g.globalCompositeOperation = 'lighter'; const gr = g.createRadialGradient(q.x, q.y, 0, q.x, q.y, 80 * u); gr.addColorStop(0, `rgba(255,236,170,${.7 * k})`); gr.addColorStop(1, 'rgba(255,236,170,0)'); g.fillStyle = gr; g.fillRect(q.x - 80 * u, q.y - 60 * u, 160 * u, 140 * u); g.globalCompositeOperation = 'source-over';
  g.fillStyle = '#e8d9a8'; g.strokeStyle = '#14181d'; g.lineWidth = 3; g.beginPath(); g.ellipse(q.x, q.y + 4 * u, 44 * u, 8 * u, 0, 0, TAU); g.fill(); g.stroke();
}
function drawHUD(g, cw, ch) {
  const fs = G.fighters, n = fs.length, cardW = 176, gap = 8, availW = cw - (COARSE ? 190 : 200), sc = clamp(availW / (n * (cardW + gap)), .55, 1), W = cardW * sc, total = n * (W + gap * sc) - gap * sc;
  let x0 = Math.max(8, (availW - total) / 2 + 8), y0 = 10; const font = FONT();
  fs.forEach((f, i) => {
    const x = x0 + i * (W + gap * sc), dead = f.stocks <= 0, rdy = f.meter >= 100 && !dead; g.save(); g.translate(x, y0); g.scale(sc, sc);
    g.fillStyle = 'rgba(10,18,26,.74)'; g.beginPath(); g.roundRect(0, 0, cardW, 68, 16); g.fill(); g.lineWidth = 3; g.strokeStyle = dead ? 'rgba(255,255,255,.18)' : PCOL[f.slot]; g.stroke();
    if (rdy) { g.strokeStyle = `rgba(255,236,150,${.55 + .45 * Math.sin(G.bgT * 9)})`; g.lineWidth = 3; g.beginPath(); g.roundRect(-3, -3, cardW + 6, 74, 18); g.stroke(); }
    g.save(); g.beginPath(); g.arc(32, 34, 24, 0, TAU); g.clip(); const bgc = g.createLinearGradient(0, 8, 0, 60); bgc.addColorStop(0, '#a9d6e8'); bgc.addColorStop(1, '#e6d6b0'); g.fillStyle = bgc; g.fillRect(0, 0, 70, 70); g.globalAlpha = dead ? .3 : 1;
    const pt = PORT[CHARS.indexOf(f.ch)]; if (pt) g.drawImage(pt, 66, 22, 110, 110, 8, 10, 48, 48); g.restore();
    g.font = `800 11px ${font}`; g.textAlign = 'left'; g.fillStyle = dead ? '#888' : '#e9e4d6'; g.fillText(f.name + ' · ' + f.ch.name, 64, 16);
    g.font = `900 28px ${font}`; g.lineWidth = 5; g.strokeStyle = '#14181d'; const txt = dead ? 'OUT' : f.dmg + '%'; g.strokeText(txt, 64, 45); g.fillStyle = dead ? '#777' : dmgCol(f.dmg); g.fillText(txt, 64, 45);
    if (!dead) { g.fillStyle = 'rgba(255,255,255,.14)'; g.beginPath(); g.roundRect(64, 54, 100, 7, 3.5); g.fill(); g.fillStyle = rdy ? '#ffe36a' : '#7fd6ff'; g.beginPath(); g.roundRect(64, 54, Math.max(7, 100 * Math.min(1, f.meter / 100)), 7, 3.5); g.fill(); if (rdy) { g.font = `900 9px ${font}`; g.fillStyle = '#2a1700'; g.textAlign = 'center'; g.fillText('SPECIAL', 114, 60.5); } }
    for (let k = 0; k < G.opts.stocks; k++) { g.fillStyle = k < f.stocks ? PCOL[f.slot] : 'rgba(255,255,255,.15)'; g.beginPath(); g.arc(cardW - 14 - k * 14, 14, 5, 0, TAU); g.fill(); if (k < f.stocks) { g.strokeStyle = '#14181d'; g.lineWidth = 1.5; g.stroke(); } }
    g.restore();
  });
}
function drawCenter(g, cw, ch) {
  const font = FONT(); g.textAlign = 'center'; g.lineJoin = 'round';
  const big = (txt, y, size, col, a = 1) => { g.globalAlpha = a; g.font = `900 italic ${size}px ${font}`; g.lineWidth = size * .08; g.strokeStyle = '#14181d'; g.strokeText(txt, cw / 2, y); g.fillStyle = col; g.fillText(txt, cw / 2, y); g.globalAlpha = 1; };
  const sz = Math.min(cw, ch * 1.7) * .13;
  if (G.mode === 'intro') { const c = Math.ceil(G.count - .6); if (G.count > .6) { const k = (G.count - .6) % 1; big(String(Math.min(3, c)), ch * .46, sz * (1 + (k) * .35), '#ffd23f', clamp(k * 3, 0, 1)); } else big('FIGHT!', ch * .46, sz * (1.1 + (.6 - G.count) * .4), '#fff', clamp(G.count * 3, 0, 1)); }
  if (G.endT > 0 && G.mode === 'fight') big('GAME!', ch * .46, sz * 1.1, '#fff');
}
