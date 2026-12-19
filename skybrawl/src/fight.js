/* ===== Sky Brawl · fighters, combat, bots, match state ===== */
const PCOL = ['#ff5a4f', '#27c5f2', '#ffd23f', '#5bdc6e'];
const GRAV = 2500, MAXFALL = 980, FASTFALL = 1450, BW = 20, BH = 96;
const approach = (v, t, d) => v < t ? Math.min(t, v + d) : Math.max(t, v - d);

const WEAPONS = {
  sword: { len: 66, reach: 1, spd: 1, pow: 1, light: { N: 'slash', S: 'slash', U: 'upper', D: 'low' }, heavy: { N: 'slash', S: 'slash', U: 'upper', D: 'smash' } },
  hammer: { len: 64, reach: 1.06, spd: .8, pow: 1.32, light: { N: 'slash', S: 'smash', U: 'upper', D: 'low' }, heavy: { N: 'smash', S: 'smash', U: 'upper', D: 'smash' } },
  spear: { len: 124, reach: 1.4, spd: 1, pow: .92, light: { N: 'thrust', S: 'thrust', U: 'upper', D: 'low' }, heavy: { N: 'thrust', S: 'thrust', U: 'upper', D: 'smash' } },
  blades: { len: 30, reach: .84, spd: 1.38, pow: .8, light: { N: 'slash', S: 'slash', U: 'upper', D: 'low' }, heavy: { N: 'slash', S: 'thrust', U: 'upper', D: 'smash' } }
};
const BASE = {
  lightN: { su: .06, ac: .07, re: .15, dmg: 6, kb: 150, kbs: 560, ang: 52, hb: [12, -98, 74, 60], lunge: 90 },
  lightS: { su: .08, ac: .08, re: .19, dmg: 8, kb: 170, kbs: 640, ang: 36, hb: [14, -94, 96, 52], lunge: 250 },
  lightU: { su: .08, ac: .10, re: .20, dmg: 7, kb: 200, kbs: 700, ang: 84, hb: [-34, -176, 78, 96], lunge: 0 },
  lightD: { su: .09, ac: .09, re: .22, dmg: 7, kb: 170, kbs: 600, ang: 62, hb: [4, -50, 92, 52], lunge: 60 },
  heavyN: { su: .20, ac: .10, re: .30, dmg: 13, kb: 300, kbs: 820, ang: 44, hb: [8, -104, 96, 74], lunge: 110 },
  heavyS: { su: .24, ac: .11, re: .34, dmg: 16, kb: 340, kbs: 880, ang: 32, hb: [16, -98, 120, 64], lunge: 330 },
  heavyU: { su: .20, ac: .12, re: .32, dmg: 14, kb: 320, kbs: 1000, ang: 82, hb: [-38, -196, 88, 118], lunge: 0 },
  heavyD: { su: .22, ac: .12, re: .34, dmg: 14, kb: 300, kbs: 840, ang: 66, hb: [-64, -66, 128, 70], lunge: 0, away: true }
};
function buildMoves(ch) {
  const w = WEAPONS[ch.weapon], M = {};
  for (const k in BASE) {
    const b = BASE[k], heavy = k.startsWith('heavy'), dir = k.slice(-1), m = Object.assign({}, b);
    m.key = k; m.heavy = heavy; m.su /= w.spd; m.ac /= Math.sqrt(w.spd); m.re /= w.spd; m.dmg *= w.pow; m.kb *= lerp(1, w.pow, .5); m.kbs *= lerp(1, w.pow, .6);
    m.hb = b.hb.slice(); if (!b.away && dir !== 'U') { m.hb[2] *= w.reach; } else if (dir === 'U') { m.hb[3] *= lerp(1, w.reach, .6); m.hb[1] -= (m.hb[3] - b.hb[3]); }
    m.anim = (heavy ? w.heavy : w.light)[dir]; m.dir = dir; M[k] = m;
  }
  return M;
}
const CHARS = [
  { id: 'kael', name: 'Kael', title: 'Blade Dancer', weapon: 'sword', run: 410, jump: 1010, dj: 940, weight: 1.0, scale: 1.0, stats: [3, 3, 3, 3], col: { skin: '#f1c9a1', main: '#2e8c9a', dark: '#1b5461', acc: '#ff6f4a', hair: '#2b2430', metal: '#e6eef2', hairStyle: 'spike' } },
  { id: 'brug', name: 'Brug', title: 'Hammer Lord', weapon: 'hammer', run: 345, jump: 950, dj: 880, weight: 1.28, scale: 1.1, stats: [5, 2, 3, 5], col: { skin: '#d9a07a', main: '#c9692f', dark: '#7b3a19', acc: '#ffd23f', hair: '#5a2f1a', metal: '#b8bec6', hairStyle: 'beard' } },
  { id: 'lira', name: 'Lira', title: 'Wind Lancer', weapon: 'spear', run: 425, jump: 1030, dj: 960, weight: .95, scale: .98, stats: [2, 4, 5, 2], col: { skin: '#f4d2b0', main: '#4aa86a', dark: '#26683f', acc: '#f4f0dc', hair: '#e7e2d0', metal: '#dfe9e0', hairStyle: 'pony' } },
  { id: 'zed', name: 'Zed', title: 'Shadow Fang', weapon: 'blades', run: 465, jump: 1050, dj: 990, weight: .84, scale: .95, stats: [2, 5, 1, 1], col: { skin: '#e8bf98', main: '#34404a', dark: '#1b232b', acc: '#b6f23a', hair: '#1a1a1f', metal: '#8ff1ff', hairStyle: 'hood' } }
];
CHARS.forEach(c => c.moves = buildMoves(c));
const LV = [{ n: 'EASY', react: .3, dodge: .05, heavy: .2, aggr: .55, miss: .3, tm: .2 }, { n: 'NORMAL', react: .16, dodge: .2, heavy: .38, aggr: .8, miss: .12, tm: .13 }, { n: 'HARD', react: .07, dodge: .42, heavy: .55, aggr: 1, miss: .03, tm: .08 }];

/* ---------- global game state ---------- */
const G = { mode: 'menu', stage: null, fighters: [], t: 0, parts: [], trails: [], pops: [], shake: 0, punch: 0, slow: 1, slowT: 0, count: 0, endT: 0, opts: null, hitFlash: 0, atkId: 0, bgT: 0 };

function newFighter(ci, slot, human, level, stage, name) {
  const ch = CHARS[ci];
  return {
    slot, ch, human, level, name, x: 0, y: 0, vx: 0, vy: 0, face: 1, grounded: true, plat: null, coyote: 0, jumpsLeft: 1, state: 'intro', at: 0, dt: 0, sp: 0, stun: 0,
    hitlag: 0, inv: 0, dodgeCd: 0, airDodged: false, dropT: 0, dtime: 0, dmg: 0, stocks: stage.stocks, kos: 0, dealt: 0, falls: 0, alive: true, respawnT: 0, lastHit: null, lastHitT: 0,
    buf: { jump: 0, atk: 0, heavy: 0, dodge: 0 }, inp: { x: 0, y: 0, jump: false }, mv: null, hitSet: null, lunged: false, runPh: 0, squash: 0, rot: 0, anim: Math.random() * 10, jumpRise: false,
    hurtT: 0, landT: 0, atkId: 0, flash: 0, ai: { t: Math.random() * .2, tg: null, seen: 0, hold: 0 }, wasG: true, kbSpeed: 0, hitImm: 0, wall: false, impact: 0
  };
}
function placeFighter(f, x, y) { f.x = x; f.y = y; f.vx = f.vy = 0; f.grounded = y >= 0 && true; f.plat = null; }

function startMatch(o) {
  const st = setupStage(STAGES[o.stage]); st.stocks = o.stocks; G.stage = st; G.opts = o; G.t = 0; G.parts.length = 0; G.trails.length = 0; G.pops.length = 0; G.shake = 0; G.punch = 0; G.slow = 1; G.slowT = 0; G.endT = 0; G.winner = null;
  for (const p of st.softs) { p.cx = p.cx0; p.dx = 0; p.x1 = p.cx - p.w / 2; p.x2 = p.cx + p.w / 2; }
  const fs = [], humans = (o.demo || o.allbots) ? 0 : o.mode === '2p' ? 2 : 1, used = [o.char]; if (humans === 2) used.push(o.char2 == null ? (o.char + 1) % 4 : o.char2);
  for (let i = 0; i < o.n; i++) {
    let ci;
    if (i === 0) ci = o.char; else if (i === 1 && humans === 2) ci = used[1]; else { const pool = [0, 1, 2, 3].filter(c => !used.includes(c)); ci = pool.length ? pool[Math.floor(rng() * pool.length)] : Math.floor(rng() * 4); used.push(ci); }
    const human = i < humans ? i : -1, f = newFighter(ci, i, human, o.lvl, st, human >= 0 ? 'P' + (i + 1) : 'CPU');
    const sx = st.spawn[i % st.spawn.length]; placeFighter(f, sx, 0); f.face = sx < 0 ? 1 : -1; f.grounded = true; fs.push(f);
  }
  G.fighters = fs; if (o.demo) { G.mode = 'demo'; fs.forEach(f => f.state = 'free'); } else { G.mode = 'intro'; G.count = 3.6; G.lastCount = 4; }
}
function aliveCount() { return G.fighters.filter(f => f.stocks > 0).length; }

/* ---------- effects ---------- */
function pDust(x, y, n, spd = 120, up = 60) { for (let i = 0; i < n; i++) G.parts.push({ k: 'dust', x: x + vr(-14, 14), y, vx: vr(-spd, spd), vy: -vr(5, up), life: vr(.3, .55), max: .55, s: vr(5, 11) }); }
function pSpark(x, y, n, ang, spread, spd, col) { for (let i = 0; i < n; i++) { const a = ang + vr(-spread, spread), s = vr(spd * .4, spd); G.parts.push({ k: 'spark', x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: vr(.18, .42), max: .42, s: vr(1.5, 3.2), col }); } }
function pRing(x, y, r, col, life = .35, w = 5) { G.parts.push({ k: 'ring', x, y, r, life, max: life, col, w }); }
function pStar(x, y, s, col) { G.parts.push({ k: 'star', x, y, s, life: .2, max: .2, col, rot: vr(0, PI) }); }
function pPop(x, y, txt, col, size = 30) { G.pops.push({ x, y, txt, col, size, life: .9, max: .9, vx: vr(-30, 30) }); }

/* ---------- movement ---------- */
function moveF(f, dt) {
  const st = G.stage, wasG = f.grounded; f.wall = false; f.impact = 0;
  if (wasG && f.plat && f.plat.dx) f.x += f.plat.dx;
  const px = f.x; f.x += f.vx * dt;
  for (const s of st.solids) if (f.x + BW > s.x1 && f.x - BW < s.x2 && f.y > s.y1 + 2 && f.y - BH < s.y2) {
    if (px <= (s.x1 + s.x2) / 2) f.x = s.x1 - BW; else f.x = s.x2 + BW; if (f.vx * (f.x < (s.x1 + s.x2) / 2 ? 1 : -1) > 0) { f.wall = true; f.wallV = f.vx; } f.vx = 0;
  }
  const py = f.y, pvy = f.vy; f.y += f.vy * dt; f.grounded = false;
  for (const s of st.solids) if (f.x + BW > s.x1 && f.x - BW < s.x2 && f.y > s.y1 && f.y - BH < s.y2) {
    if (py <= s.y1 + 1 && f.vy >= 0) { f.y = s.y1; f.vy = 0; f.grounded = true; f.plat = s; }
    else if (py - BH >= s.y2 - 1 && f.vy < 0) { f.y = s.y2 + BH; f.vy = 0; }
  }
  if (!f.grounded && f.vy >= 0 && f.dropT <= 0) for (const p of st.softs) if (f.x + 14 > p.x1 && f.x - 14 < p.x2 && py <= p.y + 1 && f.y >= p.y) { f.y = p.y; f.vy = 0; f.grounded = true; f.plat = p; }
  if (!f.grounded) f.plat = null;
  if (f.grounded && !wasG) { f.impact = pvy; f.jumpsLeft = 1; f.airDodged = false; f.coyote = 0; }
  if (!f.grounded && wasG && f.state !== 'hurt') f.coyote = .09;
  f.wasG = f.grounded;
}
function doJump(f, v, dbl) {
  f.vy = -v; f.grounded = false; f.plat = null; f.coyote = 0; f.buf.jump = 0; f.jumpRise = true; f.squash = 0;
  if (dbl) { f.jumpsLeft--; pRing(f.x, f.y - 30, 12, 'rgba(255,255,255,.8)', .3, 3); pDust(f.x, f.y - 10, 6, 140, 20); A.djump(); } else { pDust(f.x, f.y, 5, 100, 20); A.jump(); }
  f.sx = 0;
}

/* ---------- fighter states ---------- */
function pickMove(f, heavy) {
  const iy = f.inp.y, ix = f.inp.x; let d = 'N';
  if (iy < -.5) d = 'U'; else if (iy > .5) d = 'D'; else if (Math.abs(ix) > .35) { d = 'S'; f.face = sgn(ix); }
  return f.ch.moves[(heavy ? 'heavy' : 'light') + d];
}
function startAttack(f, heavy) {
  const mv = pickMove(f, heavy); f.state = 'atk'; f.mv = mv; f.at = 0; f.hitSet = new Set(); f.lunged = false; f.air = !f.grounded; f.buf.atk = f.buf.heavy = 0; f.atkId = ++G.atkId; f.lastTip = null;
}
function startDodge(f) {
  const air = !f.grounded, dir = Math.abs(f.inp.x) > .3 ? sgn(f.inp.x) : 0;
  f.state = 'dodge'; f.dt = 0; f.buf.dodge = 0; f.mv = null;
  if (air) { f.airDodged = true; f.vx = dir * 560; f.vy = f.inp.y * 520 + (f.inp.y === 0 ? -40 : 0); } else { f.vx = dir * 640; if (dir) f.face = dir; }
  f.dodgeAir = air; A.dodge(); pDust(f.x, f.y, air ? 0 : 4, 120, 20);
}
function sFree(f, dt) {
  const ch = f.ch, inp = f.inp, air = !f.grounded;
  if (f.state === 'intro') { f.vx = approach(f.vx, 0, 3000 * dt); f.vy += GRAV * dt; moveF(f, dt); return; }
  const tx = inp.x * (air ? ch.run * .9 : ch.run);
  if (Math.abs(inp.x) < .12) f.vx = approach(f.vx, 0, (air ? 500 : 3800) * dt); else f.vx = approach(f.vx, tx, (air ? 2300 : 4600) * dt);
  if (Math.abs(inp.x) > .2) f.face = sgn(inp.x);
  if (inp.y > .6) f.dtime += dt; else f.dtime = 0;
  if (f.grounded && f.plat && f.plat.cx !== undefined && f.dtime > .14) { f.dropT = .3; f.grounded = false; f.plat = null; f.vy = 120; f.dtime = 0; }
  f.dropT = Math.max(0, f.dropT - dt); f.coyote -= dt;
  if (f.buf.jump > 0) { if (f.grounded || f.coyote > 0) doJump(f, ch.jump, false); else if (f.jumpsLeft > 0) doJump(f, ch.dj, true); }
  if (f.jumpRise && !inp.jump && f.vy < -430) { f.vy = -430; f.jumpRise = false; } if (f.vy >= 0) f.jumpRise = false;
  if (f.buf.dodge > 0 && f.dodgeCd <= 0 && (f.grounded || !f.airDodged)) { startDodge(f); return; }
  if (f.buf.heavy > 0 || f.buf.atk > 0) { startAttack(f, f.buf.heavy > 0); return; }
  const ff = !f.grounded && inp.y > .6 && f.vy > -50 && f.dtime > .06;
  f.vy = Math.min(f.vy + GRAV * dt * (ff ? 1.5 : 1), ff ? FASTFALL : MAXFALL);
  moveF(f, dt);
  if (f.impact > 250) { f.squash = clamp(f.impact / 1000, .3, 1); if (f.impact > 420) { pDust(f.x, f.y, 6, 150, 25); A.land(); } }
  if (f.grounded) { f.runPh += Math.abs(f.vx) * dt * .045; if (Math.abs(f.vx) > f.ch.run * .6 && (G.t * 60 | 0) % 9 === 0 && Math.random() < .5) pDust(f.x - f.face * 10, f.y, 1, 30, 10); }
}
function sAtk(f, dt) {
  const mv = f.mv, ch = f.ch, tot = mv.su + mv.ac + mv.re; f.at += dt;
  const act = f.at >= mv.su && f.at < mv.su + mv.ac;
  if (!f.lunged && f.at >= mv.su) { f.lunged = true; f.vx += f.face * mv.lunge * (f.grounded ? 1 : .55); A.swing(mv.heavy); if (mv.key === 'heavyD' && !f.grounded) f.vy = Math.max(f.vy, 500); }
  if (f.grounded) f.vx = approach(f.vx, 0, (f.at < mv.su ? 5200 : 2600) * dt); else f.vx = approach(f.vx, f.inp.x * ch.run * .45, 900 * dt);
  let g = GRAV; if (mv.key === 'heavyD' && !f.grounded && act) { f.vy = Math.max(f.vy, 900); g = 0; } else if (!f.grounded && f.at < mv.su && mv.heavy) g *= .55;
  f.vy = Math.min(f.vy + g * dt, MAXFALL + 200); f.dropT = Math.max(0, f.dropT - dt);
  moveF(f, dt);
  if (f.impact > 300) { f.squash = .6; pDust(f.x, f.y, 5, 140, 20); A.land(); if (mv.key === 'heavyD' && act) { pRing(f.x, f.y - 6, 50, 'rgba(255,230,170,.9)', .4, 6); G.shake = Math.max(G.shake, 7); } }
  if (act) { doHits(f); trailAdd(f); } else f.lastTip = null;
  if (f.at > mv.su + mv.ac * .5 && !f.canceled) { /* late cancel window handled below */ }
  const lateRec = f.at > mv.su + mv.ac + mv.re * .5;
  if (f.at >= mv.su + mv.ac && f.buf.dodge > 0 && f.dodgeCd <= 0 && (f.grounded || !f.airDodged)) { startDodge(f); return; }
  if (lateRec && f.buf.jump > 0 && (f.grounded || f.jumpsLeft > 0)) { f.state = 'free'; f.mv = null; return; }
  if (f.at >= tot) { f.state = 'free'; f.mv = null; }
}
function sDodge(f, dt) {
  f.dt += dt; if (f.dt < .25) f.inv = Math.max(f.inv, .04);
  if (f.dodgeAir) { f.vx = approach(f.vx, 0, 700 * dt); f.vy = approach(f.vy, 0, 1200 * dt); } else { f.vx = approach(f.vx, 0, 1500 * dt); f.vy = Math.min(f.vy + GRAV * dt, MAXFALL); }
  moveF(f, dt);
  if (f.dt >= .34) { f.state = 'free'; f.dodgeCd = .6; if (f.dodgeAir) f.vy = Math.min(f.vy, 120); }
}
function sHurt(f, dt) {
  f.stun -= dt; f.hurtT += dt;
  f.vx *= Math.exp(-1.0 * dt); f.vy *= Math.exp(-.15 * dt);
  if (!f.grounded || f.stun > 0) f.vx += f.inp.x * 420 * dt;
  f.vy = Math.min(f.vy + GRAV * dt, MAXFALL + 700); f.dropT = 0;
  moveF(f, dt);
  if (f.wall && Math.abs(f.wallV) > 500) { f.vx = -f.wallV * .45; pSpark(f.x, f.y - 50, 6, f.vx > 0 ? 0 : PI, .8, 300, '#fff'); A.hit(.3); G.shake = Math.max(G.shake, 5); }
  if (f.impact > 600) { f.vy = -f.impact * .38; f.vx *= .75; f.grounded = false; f.plat = null; pDust(f.x, f.y, 8, 200, 30); pRing(f.x, f.y - 4, 34, 'rgba(255,255,255,.7)', .3, 4); A.hit(.3); G.shake = Math.max(G.shake, 4); f.impact = 0; }
  if (f.grounded) f.vx = approach(f.vx, 0, 2800 * dt);
  const sp = Math.hypot(f.vx, f.vy); if (sp > 850) f.rot += sgn(f.vx) * dt * (sp / 90); else f.rot = approach(f.rot, 0, 14 * dt);
  if (sp > 900 && Math.random() < .6) G.parts.push({ k: 'smoke', x: f.x, y: f.y - 46, vx: 0, vy: 0, life: .35, max: .35, s: 14 });
  if (f.stun <= 0) { f.state = 'free'; f.rot = 0; f.hitImm = .15; }
}
function sSpawn(f, dt) {
  f.sp += dt; f.inv = Math.max(f.inv, .1); f.vx = f.vy = 0; f.y = G.stage.respawn.y + Math.sin(f.sp * 4) * 4; f.grounded = false; f.plat = null;
  const any = Math.abs(f.inp.x) > .3 || f.inp.y > .5 || f.buf.jump > 0 || f.buf.atk > 0 || f.buf.heavy > 0 || f.buf.dodge > 0;
  if ((f.sp > .55 && any && f.human >= 0) || f.sp > (f.human >= 0 ? 2.4 : 1.1)) { f.state = 'free'; f.inv = 1.4; f.vy = 80; f.jumpsLeft = 1; f.airDodged = false; f.buf.jump = 0; }
}
function stepFighter(f, dt) {
  f.anim += dt; f.squash = Math.max(0, f.squash - dt * 4.5); f.flash = Math.max(0, f.flash - dt * 6);
  for (const k in f.buf) f.buf[k] = Math.max(0, f.buf[k] - dt);
  f.inv = Math.max(0, f.inv - dt); f.dodgeCd = Math.max(0, f.dodgeCd - dt); f.hitImm = Math.max(0, f.hitImm - dt);
  if (!f.alive) { f.respawnT -= dt; if (f.respawnT <= 0 && f.stocks > 0 && (G.mode === 'fight' || G.mode === 'demo')) respawnF(f); return; }
  if (f.hitlag > 0) { f.hitlag -= dt; return; }
  switch (f.state) { case 'intro': case 'free': sFree(f, dt); break; case 'atk': sAtk(f, dt); break; case 'dodge': sDodge(f, dt); break; case 'hurt': sHurt(f, dt); break; case 'spawn': sSpawn(f, dt); break; }
  const b = G.stage.blast;
  if (f.alive && (f.x < b.l || f.x > b.r || f.y < b.t || f.y > b.b)) killF(f);
}
function respawnF(f) {
  const r = G.stage.respawn; f.alive = true; f.state = 'spawn'; f.sp = 0; f.x = r.x; f.y = r.y; f.vx = f.vy = 0; f.dmg = 0; f.face = 1; f.rot = 0; f.inv = 3; f.jumpsLeft = 1; f.airDodged = false; f.mv = null; f.lastHit = null; f.hurtT = 0;
  pRing(f.x, f.y - 40, 70, 'rgba(255,240,200,.9)', .5, 6); pSpark(f.x, f.y - 40, 16, 0, PI, 260, '#ffe9a8');
}
function killF(f) {
  f.alive = false; f.state = 'ko'; f.respawnT = 1.5; f.stocks--; f.falls++; f.kbSpeed = 0;
  const hw = cam.w / 2 / cam.s, hh = cam.h / 2 / cam.s, mg = 36, l = cam.x - hw + mg, r = cam.x + hw - mg, tp = cam.y - hh + mg, bt = cam.y + hh - mg;
  const ex = clamp(f.x, l, r), ey = clamp(f.y, tp, bt), nx = f.x < l ? 1 : f.x > r ? -1 : 0, ny = f.y < tp ? 1 : f.y > bt ? -1 : 0;
  G.parts.push({ k: 'koblast', x: ex, y: ey, nx, ny, life: .9, max: .9, col: PCOL[f.slot] });
  pSpark(ex, ey, 40, Math.atan2(ny, nx), .9, 900, PCOL[f.slot]); pRing(ex, ey, 160, PCOL[f.slot], .6, 10);
  G.shake = 22; G.punch = .1; A.ko();
  if (f.lastHit && G.t - f.lastHitT < 4) f.lastHit.kos++;
  if (aliveCount() <= 1) { G.endT = .001; G.slow = .3; G.slowT = 1.3; } else { G.slow = .5; G.slowT = .35; }
}

/* ---------- hits ---------- */
function bodyRect(f) { return [f.x - BW - 2, f.y - BH, f.x + BW + 2, f.y]; }
function doHits(a) {
  const mv = a.mv; const hb = mv.hb; let x0 = a.face > 0 ? a.x + hb[0] : a.x - hb[0] - hb[2]; const y0 = a.y + hb[1] * a.ch.scale, x1 = x0 + hb[2], y1 = y0 + hb[3];
  for (const v of G.fighters) {
    if (v === a || !v.alive || a.hitSet.has(v) || v.state === 'spawn' || v.state === 'intro') continue;
    const r = bodyRect(v); if (r[0] > x1 || r[2] < x0 || r[1] > y1 || r[3] < y0) continue;
    if (v.inv > 0 || v.hitImm > 0) { if (v.state === 'dodge') { a.hitSet.add(v); pPop(v.x, v.y - 110, 'DODGED', '#bfe8ff', 24); pRing(v.x, v.y - 48, 40, 'rgba(180,230,255,.8)', .3, 3); } continue; }
    a.hitSet.add(v); applyHit(a, v, mv, (Math.max(x0, r[0]) + Math.min(x1, r[2])) / 2, (Math.max(y0, r[1]) + Math.min(y1, r[3])) / 2);
  }
}
function applyHit(a, v, mv, cx, cy) {
  const dmg = Math.round(mv.dmg * (1 + .05 * Math.random())); v.dmg += dmg; a.dealt += dmg; v.lastHit = a; v.lastHitT = G.t;
  const total = (mv.kb + Math.pow(v.dmg / 100, 1.3) * mv.kbs) / v.ch.weight, ang = mv.ang * PI / 180, dirx = mv.away ? sgn(v.x - a.x || a.face) : a.face;
  let ax = Math.cos(ang) * dirx, ay = -Math.sin(ang); if (!a.grounded && mv.dir === 'D' && mv.heavy) { ax = .35 * dirx; ay = .94; }
  else if (!a.grounded && mv.dir === 'D') { ax = .55 * dirx; ay = .6; }
  v.vx = ax * total; v.vy = ay * total; if (v.grounded && v.vy > 0) v.vy = -v.vy * .5;
  v.grounded = false; v.plat = null; v.state = 'hurt'; v.stun = clamp(.2 + total * .0002, .24, .95); v.hurtT = 0; v.mv = null; v.airDodged = false; v.jumpRise = false; v.buf.atk = v.buf.heavy = v.buf.dodge = 0; v.flash = 1; v.kbSpeed = total;
  if (v.face === a.face && !mv.away) v.face = -a.face; else if (!mv.away) v.face = -a.face;
  const hs = clamp(.04 + dmg * .0045, .05, .17); a.hitlag = hs; v.hitlag = hs + .02;
  const p = clamp(dmg / 16, .2, 1), col = PCOL[a.slot], sa = Math.atan2(ay, ax);
  pStar(cx, cy, 40 + p * 70, '#fff3c4'); pRing(cx, cy, 24 + p * 40, 'rgba(255,255,255,.95)', .3 + p * .15, 5 + p * 5); pSpark(cx, cy, 8 + (p * 14 | 0), sa, .9, 700 + p * 600, '#ffe08a'); pSpark(cx, cy, 5, sa + PI, .9, 320, col);
  pPop(v.x + vr(-10, 10), v.y - 120, '' + dmg, '#fff', 24 + p * 16);
  G.shake = Math.max(G.shake, 3 + p * 9); G.punch = Math.max(G.punch, .02 + p * .05); A.hit(p);
  if (total > 1700) { pRing(cx, cy, 90, col, .5, 8); G.shake = Math.max(G.shake, 14); G.punch = Math.max(G.punch, .07); }
}
function trailAdd(f) {
  const tip = weaponTip(f); if (!tip) return;
  if (f.lastTip) G.trails.push({ a: f.lastTip, b: tip, life: .2, max: .2, col: f.ch.col.metal, heavy: f.mv.heavy, kind: f.mv.anim });
  f.lastTip = tip;
}

/* ---------- bots ---------- */
function aiThink(f, dt) {
  const a = f.ai, L = LV[f.level], inp = f.inp, st = G.stage; a.t -= dt; a.hold -= dt; if (a.hold < 0 && a.hold > -1) { inp.jump = false; a.hold = -2; }
  if (a.t > 0) return; a.t = L.tm * (.7 + Math.random() * .6);
  inp.y = 0;
  if (!f.alive || f.state === 'spawn' || f.state === 'intro') { inp.x = 0; return; }
  let tg = null, bd = 1e9; for (const o of G.fighters) if (o !== f && o.alive && o.stocks > 0 && o.state !== 'spawn') { const d = Math.hypot(o.x - f.x, (o.y - f.y) * 1.4); if (d < bd) { bd = d; tg = o; } }
  a.tg = tg;
  const so = st.solids.reduce((b, s) => Math.abs(f.x - (s.x1 + s.x2) / 2) < Math.abs(f.x - (b.x1 + b.x2) / 2) ? s : b, st.solids[0]);
  const press = (k, hold) => { f.buf[k] = .1; if (k === 'jump') { inp.jump = true; a.hold = hold || .3; } };
  const below = f.y > so.y1 + 20 || (f.x < so.x1 - 25 || f.x > so.x2 + 25) && f.y > -140;
  // recovery
  if (below && !f.grounded && f.state !== 'dodge') {
    const tx = clamp(f.x, so.x1 + 70, so.x2 - 70); inp.x = Math.abs(tx - f.x) > 30 ? sgn(tx - f.x) : 0;
    if (f.state === 'hurt') return;
    if (f.jumpsLeft > 0 && (f.vy > 120 || f.y > so.y1 + 160)) press('jump', .5);
    else if (f.jumpsLeft <= 0 && !f.airDodged && f.y > so.y1 + 90 && f.vy > 200 && Math.abs(tx - f.x) > 60) { press('dodge'); }
    else if (f.jumpsLeft <= 0 && f.state === 'free' && (f.y > so.y1 + 60) && Math.random() < .3) press('atk');
    return;
  }
  if (f.state === 'hurt') { inp.x = so ? sgn((so.x1 + so.x2) / 2 - f.x) : 0; return; }
  if (!tg) { inp.x = 0; return; }
  const dx = tg.x - f.x, dy = tg.y - f.y, adx = Math.abs(dx), dir = sgn(dx), mv = f.ch.moves.lightS, reach = mv.hb[0] + mv.hb[2] + 14;
  // dodge incoming
  for (const o of G.fighters) if (o !== f && o.alive && o.state === 'atk' && o.atkId !== a.seen) { const odx = f.x - o.x; if (Math.abs(odx) < 180 && Math.abs(f.y - o.y) < 120 && sgn(odx) === o.face && o.at < o.mv.su + o.mv.ac) { a.seen = o.atkId; if (Math.random() < L.dodge && f.dodgeCd <= 0 && f.state !== 'atk') { inp.x = Math.random() < .5 ? 0 : -o.face; press('dodge'); return; } } }
  if (f.state === 'atk' || f.state === 'dodge') { inp.x = 0; return; }
  const tgOff = tg.y > so.y1 + 30 || tg.x < so.x1 - 40 || tg.x > so.x2 + 40, myPlat = f.plat;
  // movement
  let want = 0;
  if (tgOff && tg.y > -60 && L.aggr > .9 && tg.state !== 'spawn') { const ex = tg.x < (so.x1 + so.x2) / 2 ? so.x1 + 36 : so.x2 - 36; want = Math.abs(ex - f.x) > 20 ? sgn(ex - f.x) : 0; if (Math.abs(ex - f.x) < 30) f.face = sgn(tg.x - f.x); }
  else if (adx > reach * .72) want = dir; else if (adx < reach * .35 && Math.random() < .4) want = -dir;
  if (Math.random() > L.aggr + .2) want = 0;
  // stay on ledge unless crossing
  if (f.grounded && myPlat && want) {
    const edge = want > 0 ? myPlat.x2 - f.x : f.x - myPlat.x1;
    if (edge < 34) { if (tg.grounded && tg.plat !== myPlat && Math.abs(dy) < 220 && !tgOff) { press('jump', .6); } else if (!(dy > 90 && myPlat.cx !== undefined)) want = 0; }
  }
  inp.x = want;
  if (!f.grounded && f.jumpsLeft > 0 && f.vy > 150 && f.y > -10 && !below && (f.x < so.x1 - 4 || f.x > so.x2 + 4)) press('jump', .4);
  // vertical positioning
  if (dy < -120 && adx < 220 && f.grounded) { if (myPlat && myPlat.cx === undefined && f.plat === so && Math.random() < .5) press('jump', .5); else press('jump', .5); }
  if (dy < -120 && adx < 120 && !f.grounded && f.jumpsLeft > 0 && f.vy > -100) press('jump', .4);
  if (dy > 100 && f.grounded && myPlat && myPlat.cx !== undefined && adx < 200) inp.y = 1;
  if (Math.random() < .03 && f.grounded) press('jump', .3);
  // attack
  if (adx < reach && Math.abs(dy) < 100 || (adx < 90 && dy < -30 && dy > -190) || (adx < 100 && dy > 30 && dy < 120 && !f.grounded)) {
    if (Math.random() < L.miss) return;
    if (adx > 8) f.face = dir;
    const heavy = tg.dmg > 60 ? Math.random() < L.heavy : Math.random() < L.heavy * .4;
    inp.y = dy < -70 ? -1 : (dy > 70 && !f.grounded ? 1 : 0); if (inp.y === 0 && adx > 40) inp.x = dir * .6;
    if (inp.y !== 0) inp.x = 0;
    press(heavy ? 'heavy' : 'atk');
  }
}

/* ---------- human input polling ---------- */
function pollInputs() {
  for (const f of G.fighters) {
    if (f.human < 0) continue;
    const solo = G.opts.mode !== '2p', pi = f.human, maps = solo && pi === 0 ? KEYMAPS : [KEYMAPS[pi]];
    let x = 0, y = 0, j = false;
    for (const m of maps) {
      if (keys[m.l]) x -= 1; if (keys[m.r]) x += 1; if (keys[m.u]) y -= 1; if (keys[m.d]) y += 1; if (keys[m.jump]) j = true;
      if (pressed[m.jump]) f.buf.jump = .13; if (pressed[m.atk]) f.buf.atk = .13; if (pressed[m.heavy]) f.buf.heavy = .13; if (pressed[m.dodge]) f.buf.dodge = .13;
    }
    if (pi === 0 && COARSE) {
      x = touchIn.x || x; y = touchIn.y || y; if (touchIn.jump) j = true;
      for (const k of ['jump', 'atk', 'heavy', 'dodge']) if (touchIn.q[k]) { f.buf[k] = .13; touchIn.q[k] = false; }
    }
    const pd = pollPad(pi); if (pd) { if (pd.x) x = pd.x; if (pd.y) y = pd.y; if (pd.jump) j = true; for (const k in pd.e) if (pd.e[k]) f.buf[k] = .13; }
    f.inp.x = clamp(x, -1, 1); f.inp.y = clamp(y, -1, 1); f.inp.jump = j;
  }
  for (const k in pressed) delete pressed[k];
}

/* ---------- world step ---------- */
function worldStep(dt) {
  G.t += dt; stageStep(G.stage, G.t);
  const fighting = G.mode === 'fight' || G.mode === 'demo';
  for (const f of G.fighters) { if (f.human < 0 && fighting) aiThink(f, dt); if (!fighting && f.state === 'free') { f.inp.x = 0; f.inp.y = 0; } stepFighter(f, dt); }
  for (let i = G.parts.length - 1; i >= 0; i--) {
    const p = G.parts[i]; p.life -= dt; if (p.life <= 0) { G.parts.splice(i, 1); continue; }
    if (p.vx !== undefined) { p.x += p.vx * dt; p.y += p.vy * dt; }
    if (p.k === 'dust') { p.vx *= Math.exp(-3 * dt); p.vy -= 20 * dt; } else if (p.k === 'spark') { p.vy += 900 * dt; p.vx *= Math.exp(-1.2 * dt); }
  }
  for (let i = G.trails.length - 1; i >= 0; i--) if ((G.trails[i].life -= dt) <= 0) G.trails.splice(i, 1);
  for (let i = G.pops.length - 1; i >= 0; i--) { const p = G.pops[i]; p.life -= dt; p.y -= 60 * dt; p.x += p.vx * dt; if (p.life <= 0) G.pops.splice(i, 1); }
  G.shake = Math.max(0, G.shake - dt * 40); G.punch = Math.max(0, G.punch - dt * .4);
  if (G.endT > 0 && G.mode === 'fight') { G.endT += dt / Math.max(.3, G.slow); if (G.endT > 2.2) endMatch(); }
}
function endMatch() {
  G.mode = 'over'; const w = G.fighters.find(f => f.stocks > 0) || G.fighters.slice().sort((a, b) => b.stocks - a.stocks)[0]; G.winner = w; A.win(); UI.showResult();
}
