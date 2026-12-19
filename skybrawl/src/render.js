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
function limb2(g, x, y, a1, l1, a2, l2, w, c1, c2, out) {
  const ex = x + Math.sin(a1) * l1, ey = y + Math.cos(a1) * l1, hx = ex + Math.sin(a2) * l2, hy = ey + Math.cos(a2) * l2;
  g.lineCap = g.lineJoin = 'round'; g.strokeStyle = out; g.lineWidth = w + 4.5; g.beginPath(); g.moveTo(x, y); g.lineTo(ex, ey); g.lineTo(hx, hy); g.stroke();
  g.strokeStyle = c1; g.lineWidth = w; g.beginPath(); g.moveTo(x, y); g.lineTo(ex, ey); g.stroke(); g.strokeStyle = c2; g.beginPath(); g.moveTo(ex, ey); g.lineTo(hx, hy); g.stroke();
  return [ex, ey, hx, hy];
}
const OUT = '#141a21';
function drawWeapon(g, ch, C, x, y, wa, len, t) {
  g.save(); g.translate(x, y); g.rotate(-wa); g.lineJoin = 'round'; g.lineCap = 'round';
  const mg = g.createLinearGradient(-6, 0, 6, 0); mg.addColorStop(0, C.metal); mg.addColorStop(.5, '#ffffff'); mg.addColorStop(1, mixc(C.metal, .45, 40));
  if (ch.weapon === 'sword') {
    g.fillStyle = '#4a3326'; g.strokeStyle = OUT; g.lineWidth = 2; g.fillRect(-2.6, -10, 5.2, 14); g.fillStyle = C.acc; g.beginPath(); g.arc(0, -11, 3.6, 0, TAU); g.fill();
    g.fillStyle = '#d9b44a'; g.beginPath(); g.roundRect(-10, 3, 20, 5, 2.5); g.fill(); g.stroke();
    g.beginPath(); g.moveTo(-4.2, 8); g.lineTo(-3.4, len - 14); g.lineTo(0, len); g.lineTo(3.4, len - 14); g.lineTo(4.2, 8); g.closePath(); g.fillStyle = mg; g.fill(); g.stroke();
    g.strokeStyle = 'rgba(80,110,130,.55)'; g.lineWidth = 1.4; g.beginPath(); g.moveTo(0, 10); g.lineTo(0, len - 12); g.stroke();
  } else if (ch.weapon === 'hammer') {
    g.fillStyle = '#6a452b'; g.strokeStyle = OUT; g.lineWidth = 2; g.beginPath(); g.roundRect(-3, -14, 6, len + 6, 2.5); g.fill(); g.stroke();
    g.fillStyle = C.acc; g.fillRect(-3.4, -4, 6.8, 3); g.fillRect(-3.4, 6, 6.8, 3);
    const hg = g.createLinearGradient(-20, 0, 20, 0); hg.addColorStop(0, '#9aa3ad'); hg.addColorStop(.45, '#e9edf1'); hg.addColorStop(1, '#69727c');
    g.fillStyle = hg; g.beginPath(); g.roundRect(-21, len - 16, 42, 30, 5); g.fill(); g.stroke();
    g.fillStyle = C.acc; g.fillRect(-21, len - 8, 42, 4); g.fillStyle = 'rgba(0,0,0,.2)'; g.fillRect(-21, len + 8, 42, 6);
  } else if (ch.weapon === 'spear') {
    g.fillStyle = '#8a5f3a'; g.strokeStyle = OUT; g.lineWidth = 2; g.beginPath(); g.roundRect(-2.2, -16, 4.4, len - 14, 2); g.fill(); g.stroke();
    g.fillStyle = C.acc; g.fillRect(-3, len - 34, 6, 3);
    g.beginPath(); g.moveTo(0, len + 6); g.quadraticCurveTo(10, len - 14, 0, len - 30); g.quadraticCurveTo(-10, len - 14, 0, len + 6); g.fillStyle = mg; g.fill(); g.stroke();
    g.strokeStyle = '#d34a3a'; g.lineWidth = 3; g.beginPath(); g.moveTo(2, len - 30); g.quadraticCurveTo(10 + Math.sin(t * 9) * 3, len - 42, 14 + Math.sin(t * 9 + 1) * 4, len - 52); g.stroke();
  } else {
    g.fillStyle = '#222'; g.strokeStyle = OUT; g.lineWidth = 1.8; g.fillRect(-2.2, -7, 4.4, 10); g.fillStyle = C.acc; g.beginPath(); g.roundRect(-6, 2, 12, 3.4, 1.5); g.fill();
    g.beginPath(); g.moveTo(-3, 5); g.quadraticCurveTo(-4.8, len * .6, 0, len + 2); g.quadraticCurveTo(3.4, len * .5, 3, 5); g.closePath(); g.fillStyle = mg; g.fill(); g.stroke();
    g.strokeStyle = `rgba(143,241,255,.9)`; g.lineWidth = 1.6; g.beginPath(); g.moveTo(.2, 6); g.lineTo(0, len - 2); g.stroke();
  }
  g.restore();
}
function drawHeadFeat(g, ch, C, hd, P, f, t, front) {
  const hx = hd[0], hy = hd[1];
  g.save(); g.translate(hx, hy); g.rotate(P.lean * .6 + P.head); g.lineJoin = 'round'; g.lineCap = 'round';
  const hs = ch.col.hairStyle;
  if (!front) {   // hair behind head
    g.fillStyle = C.hair; g.strokeStyle = OUT; g.lineWidth = 2.2;
    if (hs === 'spike') { g.beginPath(); g.moveTo(-6, -8); g.lineTo(-22, -14 + Math.sin(t * 5) * 1.5); g.lineTo(-10, -2); g.lineTo(-24, 3); g.lineTo(-8, 5); g.closePath(); g.fill(); g.stroke(); }
    if (hs === 'pony') { g.strokeStyle = OUT; g.lineWidth = 9; g.beginPath(); g.moveTo(-9, -8); g.bezierCurveTo(-24, -10 + Math.sin(t * 6) * 3, -28, 8, -22 + Math.sin(t * 5 + 1) * 4, 20); g.stroke(); g.strokeStyle = C.hair; g.lineWidth = 6; g.stroke(); }
    if (hs === 'hood') { g.fillStyle = C.dark; g.beginPath(); g.moveTo(-8, -12); g.quadraticCurveTo(-30, -8 + Math.sin(t * 6) * 3, -34, 10 + Math.sin(t * 5) * 4); g.quadraticCurveTo(-18, 4, -6, 6); g.closePath(); g.fill(); g.stroke(); }
  } else {
    // head
    const sg = g.createRadialGradient(3, -4, 2, 0, 0, 16); sg.addColorStop(0, mixc(C.skin, .25)); sg.addColorStop(1, C.skin);
    if (hs === 'hood') { g.fillStyle = C.dark; g.strokeStyle = OUT; g.lineWidth = 2.4; g.beginPath(); g.arc(0, -1, 16.5, 0, TAU); g.fill(); g.stroke(); g.fillStyle = '#10151a'; g.beginPath(); g.ellipse(4.5, 0, 10, 11.5, 0, 0, TAU); g.fill(); }
    else { g.fillStyle = sg; g.strokeStyle = OUT; g.lineWidth = 2.4; g.beginPath(); g.arc(0, 0, 15, 0, TAU); g.fill(); g.stroke(); }
    // eyes
    const blink = (Math.sin(t * .9) > .985) ? .15 : 1, ex = 6.5, ey = -1.5 + (P.brow > 0 ? .5 : 0);
    if (hs === 'hood') { g.fillStyle = `rgb(${hs === 'hood' ? '182,242,58' : '255,255,255'})`; g.beginPath(); g.ellipse(ex, ey, 2.6, 3.4 * blink, 0, 0, TAU); g.ellipse(ex - 8.5, ey, 2.3, 3.2 * blink, 0, 0, TAU); g.fill(); }
    else { g.fillStyle = '#fff'; g.beginPath(); g.ellipse(ex, ey, 3.6, 4.4 * blink, 0, 0, TAU); g.fill(); g.fillStyle = '#1b1620'; g.beginPath(); g.arc(ex + 1.2, ey + .4, 2.1, 0, TAU); g.fill(); g.beginPath(); g.ellipse(ex - 8.2, ey, 2.6, 3.8 * blink, 0, 0, TAU); g.fillStyle = '#fff'; g.fill(); g.fillStyle = '#1b1620'; g.beginPath(); g.arc(ex - 7.4, ey + .4, 1.7, 0, TAU); g.fill(); }
    g.strokeStyle = hs === 'hood' ? '#10151a' : C.hair; g.lineWidth = 2.2; g.beginPath(); g.moveTo(ex - 4, ey - 6 + P.brow * -.4); g.lineTo(ex + 5, ey - 5.5 + P.brow * 1.4); g.stroke();
    if (hs !== 'hood') { g.strokeStyle = '#6a3a30'; g.lineWidth = 1.8; g.beginPath(); if (P.mouth === 2) { g.arc(7, 8, 2.2, 0, TAU); } else if (P.mouth === 1) { g.moveTo(3.5, 7.5); g.lineTo(10, 6.5); } else { g.moveTo(4, 7.2); g.quadraticCurveTo(7, 8.4, 10, 7); } g.stroke(); }
    // hair front
    g.fillStyle = C.hair; g.strokeStyle = OUT; g.lineWidth = 2.2;
    if (hs === 'spike') { g.beginPath(); g.moveTo(-14, 0); g.lineTo(-13, -13); g.lineTo(-6, -22 + Math.sin(t * 4) * 1); g.lineTo(0, -14); g.lineTo(8, -21); g.lineTo(14, -9); g.quadraticCurveTo(6, -9, 1, -4); g.quadraticCurveTo(-6, -8, -14, 0); g.fill(); g.stroke(); g.fillStyle = C.acc; g.fillRect(-14, -5, 28, 4); }
    if (hs === 'beard') { g.beginPath(); g.moveTo(-15, -2); g.quadraticCurveTo(-15, -17, 0, -17); g.quadraticCurveTo(14, -17, 15, -5); g.quadraticCurveTo(4, -9, -15, -2); g.fill(); g.stroke(); g.beginPath(); g.moveTo(-14, 4); g.quadraticCurveTo(-8, 22, 6, 24); g.quadraticCurveTo(15, 20, 14, 7); g.quadraticCurveTo(4, 10, -14, 4); g.fill(); g.stroke(); g.fillStyle = C.acc; g.fillRect(-15, -10, 30, 3.5); }
    if (hs === 'pony') { g.beginPath(); g.moveTo(-14, 1); g.quadraticCurveTo(-16, -17, 0, -17); g.quadraticCurveTo(14, -16, 15, -4); g.quadraticCurveTo(7, -11, 1, -7); g.quadraticCurveTo(-8, -9, -14, 1); g.fill(); g.stroke(); g.fillStyle = C.acc; g.beginPath(); g.arc(-12, -8, 3, 0, TAU); g.fill(); }
  }
  g.restore();
}
function shadowY(x, y) { const st = G.stage; let best = 1e9; for (const s of st.solids) if (x > s.x1 - 6 && x < s.x2 + 6 && s.y1 >= y - 6 && s.y1 < best) best = s.y1; for (const p of st.softs) if (x > p.x1 && x < p.x2 && p.y >= y - 6 && p.y < best) best = p.y; return best; }

function drawFighter(g, f, opt) {
  const ch = f.ch, st = f.state; let C = ch.col; if (f.flash > 0) { const k = f.flash * .75; C = Object.assign({}, C, { main: mixc(C.main, k), dark: mixc(C.dark, k), skin: mixc(C.skin, k), hair: mixc(C.hair, k), acc: mixc(C.acc, k) }); }
  const P = poseOf(f), R = rig(f, P), t = f.anim, sc = ch.scale;
  g.save(); g.translate(f.x, f.y);
  if (!opt) { const sy = shadowY(f.x, f.y); if (sy < 1e8) { const d = clamp((sy - f.y) / 400, 0, 1); g.fillStyle = `rgba(0,0,0,${.28 * (1 - d * .8)})`; g.beginPath(); g.ellipse(0, sy - f.y + 3, 26 * sc * (1 - d * .5), 6 * (1 - d * .5), 0, 0, TAU); g.fill(); } }
  if (!opt && f.inv > 0 && st !== 'spawn') g.globalAlpha = .6 + .3 * Math.sin(t * 40);
  const sx = f.face * sc * (1 + f.squash * .12), sy2 = sc * (1 - f.squash * .14);
  if (f.rot) { g.translate(0, -48 * sc); g.rotate(f.rot * f.face); g.translate(0, 48 * sc); }
  if (st === 'dodge') { const p = c01(f.dt / .34); if (!f.dodgeAir) { g.translate(0, -30 * sc); g.rotate(p * TAU * f.face * (f.vx < 0 ? -1 : 1) * (Math.abs(f.vx) > 60 ? 1 : 0)); g.translate(0, 30 * sc); } else { g.translate(0, -48 * sc); g.rotate(p * TAU * f.face); g.translate(0, 48 * sc); } }
  g.scale(sx, sy2);
  const leg = ch.weight > 1.2 ? 12.5 : 10.5, armw = ch.weight > 1.2 ? 10.5 : 8.5, tw = ch.weight > 1.2 ? 1.18 : 1;
  const wlen = WEAPONS[ch.weapon].len;
  // scarf/cape (behind)
  const sh = R.sh, flow = clamp(-f.vx * f.face * .016, -1, 1) - .45 + (f.grounded ? 0 : (f.vy > 0 ? -.4 : .35));
  g.strokeStyle = OUT; g.lineWidth = 11; g.lineCap = 'round'; g.beginPath(); g.moveTo(sh[0] - 3, sh[1] - 1);
  const sw = [sh[0] - 3, sh[1] - 1]; let px = sw[0], py = sw[1]; const pts = [[px, py]];
  for (let i = 1; i <= 4; i++) { px += -10 * (1 + flow * .3) * Math.cos(flow * .9 - i * .08) - 2; py += 3 + Math.sin(t * 8 + i * 1.3) * 3 * (1 + Math.abs(f.vx) / 300) + flow * 4 - 1; g.lineTo(px, py); pts.push([px, py]); }
  g.stroke(); g.strokeStyle = C.acc; g.lineWidth = 7; g.beginPath(); pts.forEach((q, i) => i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1])); g.stroke();
  // back arm (+ weapon for dual)
  const ba = limb2(g, sh[0] - 3, sh[1] + 1, P.ab[0], A0, P.ab[0] + P.ab[1], A1, armw, C.dark, C.skin, OUT);
  if (P.two) drawWeapon(g, ch, C, ba[2], ba[3], P.ab[0] + P.ab[1] + (ch.weapon === 'hammer' ? .08 : -.1), ch.weapon === 'hammer' ? 0 : wlen, t);
  g.fillStyle = C.skin; g.beginPath(); g.arc(ba[2], ba[3], 4.6, 0, TAU); g.fill();
  // back leg
  const bl = limb2(g, R.hip[0] - 2, R.hip[1], P.lb[0], L0, P.lb[0] - P.lb[1], L1, leg, C.dark, mixc(C.dark, .0), OUT); boot(g, bl, P.lb[0] - P.lb[1], C, true);
  // torso
  const hp = R.hip, hw = 12 * tw, shw = 15.5 * tw;
  g.save(); g.fillStyle = OUT; g.beginPath(); torsoPath(g, hp, sh, hw + 2.2, shw + 2.2, P); g.fill();
  const tg = g.createLinearGradient(hp[0] - hw, 0, hp[0] + hw + 6, 0); tg.addColorStop(0, C.dark); tg.addColorStop(.55, C.main); tg.addColorStop(1, mixc(C.main, .3));
  g.fillStyle = tg; g.beginPath(); torsoPath(g, hp, sh, hw, shw, P); g.fill();
  g.fillStyle = C.dark; g.save(); g.translate(hp[0], hp[1]); g.rotate(P.lean); g.fillRect(-hw - 1, -4, hw * 2 + 2, 7); g.fillStyle = C.acc; g.fillRect(-2.5, -3.6, 5, 5.5); g.restore();
  g.save(); g.translate((hp[0] + sh[0]) / 2 + 4, (hp[1] + sh[1]) / 2 - 1); g.rotate(P.lean); g.fillStyle = C.acc; g.beginPath(); g.arc(0, 0, 4.2, 0, TAU); g.fill(); g.restore();
  g.restore();
  // head back features, head
  drawHeadFeat(g, ch, C, R.hd, P, f, t, false);
  // neck
  g.fillStyle = C.skin; g.beginPath(); g.arc(sh[0] + 1, sh[1] - 4, 6, 0, TAU); g.fill();
  drawHeadFeat(g, ch, C, R.hd, P, f, t, true);
  // front leg
  const fl = limb2(g, R.hip[0] + 2, R.hip[1], P.lf[0], L0, P.lf[0] - P.lf[1], L1, leg, C.main, C.dark, OUT); boot(g, fl, P.lf[0] - P.lf[1], C, false);
  // pauldron + front arm + weapon
  const fa = limb2(g, sh[0] + 3, sh[1] + 1, P.af[0], A0, P.af[0] + P.af[1], A1, armw, C.main, C.skin, OUT);
  g.fillStyle = C.main; g.strokeStyle = OUT; g.lineWidth = 2.4; g.beginPath(); g.arc(sh[0] + 3, sh[1] + 1, 8.2 * tw, 0, TAU); g.fill(); g.stroke(); g.fillStyle = C.acc; g.beginPath(); g.arc(sh[0] + 5, sh[1] - 1, 2.6, 0, TAU); g.fill();
  drawWeapon(g, ch, C, fa[2], fa[3], P.wa, wlen, t);
  g.fillStyle = C.skin; g.strokeStyle = OUT; g.lineWidth = 1.8; g.beginPath(); g.arc(fa[2], fa[3], 4.8, 0, TAU); g.fill(); g.stroke();
  g.restore();
}
function torsoPath(g, hp, sh, hw, shw, P) {
  const c = Math.cos(P.lean), s = Math.sin(P.lean);
  const r = [[-hw, 3], [hw, 3], [shw, -33], [-shw, -33]].map(q => [hp[0] + q[0] * c - q[1] * s, hp[1] + q[0] * s + q[1] * c]);
  g.moveTo((r[0][0] + r[1][0]) / 2, (r[0][1] + r[1][1]) / 2); g.arcTo(r[1][0], r[1][1], r[2][0], r[2][1], 8); g.arcTo(r[2][0], r[2][1], r[3][0], r[3][1], 9); g.arcTo(r[3][0], r[3][1], r[0][0], r[0][1], 9); g.arcTo(r[0][0], r[0][1], r[1][0], r[1][1], 8); g.closePath();
}
function boot(g, lg, ang, C, back) {
  const x = lg[2], y = lg[3]; g.save(); g.translate(x, y); g.rotate(-ang * .6); g.fillStyle = back ? mixc(C.dark, .0) : C.dark; g.strokeStyle = OUT; g.lineWidth = 2; g.beginPath(); g.ellipse(4, 0, 9, 5.6, 0, 0, TAU); g.fill(); g.stroke(); g.fillStyle = C.acc; g.fillRect(-4, -5, 4, 10); g.restore();
}

/* ---------- camera ---------- */
const cam = { x: 0, y: -120, s: 1, w: 1, h: 1 };
function updateCam(dt, cw, ch) {
  const live = G.fighters.filter(f => f.alive || (f.respawnT > .9 && G.mode !== 'menu')); let minX = -380, maxX = 380, minY = -300, maxY = 60;
  if (G.fighters.length) { minX = 1e9; maxX = -1e9; minY = 1e9; maxY = -1e9; for (const f of live) { minX = Math.min(minX, f.x); maxX = Math.max(maxX, f.x); minY = Math.min(minY, f.y - 120); maxY = Math.max(maxY, f.y + 20); } if (!live.length) { minX = -200; maxX = 200; minY = -250; maxY = 40; } }
  minX = Math.min(minX, -80); maxX = Math.max(maxX, 80); maxY = Math.max(maxY, -20); minY = Math.min(minY, -330);
  const padX = 330, padY = 230; let bw = maxX - minX + padX * 2, bh = maxY - minY + padY * 2;
  bw = Math.max(bw, 1180); bh = Math.max(bh, COARSE && cw / ch > 1.7 ? 610 : 700);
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

/* ---------- effects drawing ---------- */
function drawFX(g, t) {
  for (const tr of G.trails) {
    const k = tr.life / tr.max; g.globalCompositeOperation = 'lighter';
    if (tr.kind === 'thrust') { g.strokeStyle = `rgba(255,255,255,${.7 * k})`; g.lineWidth = 5 * k + 1; g.lineCap = 'round'; g.beginPath(); g.moveTo(tr.a.tx, tr.a.ty); g.lineTo(tr.b.tx, tr.b.ty); g.stroke(); g.strokeStyle = `rgba(255,255,255,${.35 * k})`; g.lineWidth = 10 * k; g.beginPath(); g.moveTo(tr.a.tx - (tr.b.tx - tr.a.tx) * 3, tr.a.ty - (tr.b.ty - tr.a.ty) * 3); g.lineTo(tr.b.tx, tr.b.ty); g.stroke(); }
    const gr = g.createLinearGradient(tr.b.hx, tr.b.hy, tr.b.tx, tr.b.ty); gr.addColorStop(0, `rgba(255,255,255,0)`); gr.addColorStop(1, `rgba(255,${tr.heavy ? 230 : 250},${tr.heavy ? 160 : 235},${.82 * k})`);
    g.fillStyle = gr; g.beginPath(); g.moveTo(tr.a.hx, tr.a.hy); g.lineTo(tr.a.tx, tr.a.ty); g.lineTo(tr.b.tx, tr.b.ty); g.lineTo(tr.b.hx, tr.b.hy); g.closePath(); g.fill(); g.globalCompositeOperation = 'source-over';
  }
  for (const p of G.parts) {
    const k = p.life / p.max;
    if (p.k === 'dust') { g.fillStyle = `rgba(255,248,230,${.5 * k})`; g.beginPath(); g.arc(p.x, p.y, p.s * (1.6 - k * .6), 0, TAU); g.fill(); }
    else if (p.k === 'smoke') { g.fillStyle = `rgba(255,255,255,${.28 * k})`; g.beginPath(); g.arc(p.x, p.y, p.s * (1.4 - k * .4), 0, TAU); g.fill(); }
    else if (p.k === 'spark') { g.globalCompositeOperation = 'lighter'; g.strokeStyle = p.col; g.globalAlpha = k; g.lineWidth = p.s; g.lineCap = 'round'; g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(p.x - p.vx * .035, p.y - p.vy * .035); g.stroke(); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; }
    else if (p.k === 'ring') { g.globalCompositeOperation = 'lighter'; g.strokeStyle = p.col; g.globalAlpha = k; g.lineWidth = p.w * k + .5; g.beginPath(); g.arc(p.x, p.y, p.r * (1.9 - k), 0, TAU); g.stroke(); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; }
    else if (p.k === 'star') { g.globalCompositeOperation = 'lighter'; g.save(); g.translate(p.x, p.y); g.rotate(p.rot); const s = p.s * (.4 + (1 - k) * .8), a = .95 * k; g.fillStyle = p.col; g.globalAlpha = a; g.beginPath(); for (let i = 0; i < 8; i++) { const r = i % 2 ? s * .18 : s; g.lineTo(Math.cos(i * PI / 4) * r, Math.sin(i * PI / 4) * r); } g.closePath(); g.fill(); g.restore(); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; }
    else if (p.k === 'koblast') {
      g.globalCompositeOperation = 'lighter'; const L = 900, bx = p.x - p.nx * L, by = p.y - p.ny * L, w = 90 * k;
      const gr = g.createLinearGradient(p.x, p.y, bx, by); gr.addColorStop(0, `rgba(255,255,255,${k})`); gr.addColorStop(.25, p.col); gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.strokeStyle = gr; g.lineWidth = w; g.lineCap = 'butt'; g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(bx, by); g.stroke();
      const rg = g.createRadialGradient(p.x, p.y, 0, p.x, p.y, 260 * (1.3 - k * .3)); rg.addColorStop(0, `rgba(255,255,255,${k})`); rg.addColorStop(.3, p.col); rg.addColorStop(1, 'rgba(0,0,0,0)'); g.globalAlpha = k; g.fillStyle = rg; g.fillRect(p.x - 300, p.y - 300, 600, 600); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    }
  }
}
function drawPops(g) {
  g.textAlign = 'center'; g.lineJoin = 'round';
  for (const p of G.pops) { const k = p.life / p.max, s = p.size * (1 + (1 - k) * .1); g.globalAlpha = Math.min(1, k * 2); g.font = `900 ${s}px ${getComputedStyle(document.body).fontFamily}`; g.lineWidth = 5; g.strokeStyle = '#1a1015'; g.strokeText(p.txt, p.x, p.y); g.fillStyle = p.col; g.fillText(p.txt, p.x, p.y); } g.globalAlpha = 1;
}
function tagFor(g, f) {
  const sc = f.ch.scale, y = f.y - 126 * sc; g.save(); g.translate(f.x, y); const c = PCOL[f.slot];
  g.fillStyle = c; g.strokeStyle = '#14181d'; g.lineWidth = 3; g.beginPath(); g.moveTo(-8, -8); g.lineTo(8, -8); g.lineTo(0, 2); g.closePath(); g.stroke(); g.fill();
  g.font = '900 15px ' + getComputedStyle(document.body).fontFamily; g.textAlign = 'center'; g.lineWidth = 4; g.strokeText(f.name, 0, -14); g.fillText(f.name, 0, -14); g.restore();
}
const DMGC = [[0, [255, 255, 255]], [50, [255, 232, 130]], [100, [255, 160, 60]], [150, [255, 80, 60]], [220, [214, 26, 52]]];
function dmgCol(d) { let i = 0; while (i < DMGC.length - 2 && d > DMGC[i + 1][0]) i++; const a = DMGC[i], b = DMGC[i + 1], t = clamp((d - a[0]) / (b[0] - a[0]), 0, 1); return `rgb(${a[1].map((v, k) => v + (b[1][k] - v) * t | 0).join(',')})`; }

/* ---------- main render ---------- */
let vigC = null;
function render(g, cw, ch, dt, dpr) {
  const st = G.stage; if (!st) return;
  g.setTransform(dpr, 0, 0, dpr, 0, 0); updateCam(dt, cw, ch); G.bgT += dt;
  drawBackground(g, cw, ch, cam, st, G.bgT);
  const sh = G.shake, ox = sh ? (Math.random() - .5) * sh : 0, oy = sh ? (Math.random() - .5) * sh : 0, s = cam.s * (1 + G.punch);
  g.save(); g.translate(cw / 2 + ox, ch / 2 + oy); g.scale(s, s); g.translate(-cam.x, -cam.y);
  drawStageBack(g, st, G.bgT); drawStage(g, st, G.bgT);
  for (const f of G.fighters) if (f.alive) { if (f.state === 'spawn') drawSpawnPad(g, f); drawFighter(g, f); }
  drawFX(g, G.bgT);
  for (const f of G.fighters) if (f.alive && (G.mode === 'fight' || G.mode === 'intro') && G.opts && !G.opts.demo) tagFor(g, f);
  drawPops(g);
  g.restore();
  if (!vigC || vigC.width !== cw || vigC.height !== ch) { vigC = document.createElement('canvas'); vigC.width = cw; vigC.height = ch; const q = vigC.getContext('2d'), vg = q.createRadialGradient(cw / 2, ch / 2, Math.min(cw, ch) * .45, cw / 2, ch / 2, Math.max(cw, ch) * .75); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(10,8,20,.38)'); q.fillStyle = vg; q.fillRect(0, 0, cw, ch); }
  g.drawImage(vigC, 0, 0);
  if (G.opts && !G.opts.demo && G.mode !== 'menu') { drawHUD(g, cw, ch); drawCenter(g, cw, ch); }
}
function drawSpawnPad(g, f) {
  const k = .6 + .4 * Math.sin(f.sp * 8); g.globalCompositeOperation = 'lighter'; const gr = g.createRadialGradient(f.x, f.y + 4, 0, f.x, f.y + 4, 80); gr.addColorStop(0, `rgba(255,236,170,${.7 * k})`); gr.addColorStop(1, 'rgba(255,236,170,0)'); g.fillStyle = gr; g.fillRect(f.x - 80, f.y - 60, 160, 140); g.globalCompositeOperation = 'source-over';
  g.fillStyle = '#e8d9a8'; g.strokeStyle = '#14181d'; g.lineWidth = 3; g.beginPath(); g.ellipse(f.x, f.y + 6, 44, 8, 0, 0, TAU); g.fill(); g.stroke();
}
function drawHUD(g, cw, ch) {
  const fs = G.fighters, n = fs.length, cardW = 176, gap = 8, availW = cw - (COARSE ? 190 : 200), sc = clamp(availW / (n * (cardW + gap)), .55, 1), W = cardW * sc, Hh = 64 * sc, total = n * (W + gap * sc) - gap * sc;
  let x0 = Math.max(8, (availW - total) / 2 + 8), y0 = 10; const font = getComputedStyle(document.body).fontFamily;
  fs.forEach((f, i) => {
    const x = x0 + i * (W + gap * sc), dead = f.stocks <= 0; g.save(); g.translate(x, y0); g.scale(sc, sc);
    g.fillStyle = 'rgba(10,18,26,.72)'; g.beginPath(); g.roundRect(0, 0, cardW, 64, 16); g.fill(); g.lineWidth = 3; g.strokeStyle = dead ? 'rgba(255,255,255,.18)' : PCOL[f.slot]; g.stroke();
    g.save(); g.beginPath(); g.arc(32, 32, 24, 0, TAU); g.clip(); g.fillStyle = mixc(f.ch.col.main, .0); const bgc = g.createLinearGradient(0, 8, 0, 56); bgc.addColorStop(0, '#a9d6e8'); bgc.addColorStop(1, '#e6d6b0'); g.fillStyle = bgc; g.fillRect(0, 0, 70, 70); g.globalAlpha = dead ? .3 : 1;
    g.translate(33, 190); g.scale(1.72, 1.72); const fk = { ch: f.ch, x: 0, y: 0, face: 1, state: 'free', anim: 1, runPh: 0, vx: 0, vy: 0, grounded: true, squash: 0, rot: 0, flash: 0, inv: 0, mv: null, slot: 0, at: 0, dt: 0 }; drawFighter(g, fk, true); g.restore();
    g.font = `800 11px ${font}`; g.textAlign = 'left'; g.fillStyle = dead ? '#888' : '#e9e4d6'; g.fillText(f.name + ' · ' + f.ch.name, 64, 16);
    g.font = `900 30px ${font}`; g.lineWidth = 5; g.strokeStyle = '#14181d'; const txt = dead ? 'OUT' : f.dmg + '%'; g.strokeText(txt, 64, 47); g.fillStyle = dead ? '#777' : dmgCol(f.dmg); g.fillText(txt, 64, 47);
    for (let k = 0; k < G.opts.stocks; k++) { g.fillStyle = k < f.stocks ? PCOL[f.slot] : 'rgba(255,255,255,.15)'; g.beginPath(); g.arc(cardW - 14 - k * 14, 14, 5, 0, TAU); g.fill(); if (k < f.stocks) { g.strokeStyle = '#14181d'; g.lineWidth = 1.5; g.stroke(); } }
    g.restore();
  });
}
function drawCenter(g, cw, ch) {
  const font = getComputedStyle(document.body).fontFamily; g.textAlign = 'center'; g.lineJoin = 'round';
  const big = (txt, y, size, col, a = 1) => { g.globalAlpha = a; g.font = `900 italic ${size}px ${font}`; g.lineWidth = size * .08; g.strokeStyle = '#14181d'; g.strokeText(txt, cw / 2, y); g.fillStyle = col; g.fillText(txt, cw / 2, y); g.globalAlpha = 1; };
  const sz = Math.min(cw, ch * 1.7) * .13;
  if (G.mode === 'intro') { const c = Math.ceil(G.count - .6); if (G.count > .6) { const k = (G.count - .6) % 1; big(String(Math.min(3, c)), ch * .46, sz * (1 + (k) * .35), '#ffd23f', clamp(k * 3, 0, 1)); } else big('FIGHT!', ch * .46, sz * (1.1 + (.6 - G.count) * .4), '#fff', clamp(G.count * 3, 0, 1)); }
  else if (G.mode === 'fight' && G.t < 1.1 && G.count < .6) { }
  if (G.endT > 0 && G.mode === 'fight') big('GAME!', ch * .46, sz * 1.1, '#fff');
}
