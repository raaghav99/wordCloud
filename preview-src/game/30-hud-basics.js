
// ---------- HUD ----------
const $info = document.getElementById('info'), $speed = document.getElementById('speed'), $msg = document.getElementById('msg');
const $spdtxt = document.getElementById('spdtxt'), $gauge = document.getElementById('gauge');
const $nlbl = document.getElementById('nitrolbl'), $heat = document.getElementById('heat'), $warn = document.getElementById('warn');
let warnUntil = 0, warnBad = false, warnTxt = '';
// (preview 29, idea 2) BACK ON TRACK (T key / the ↺ button): the car is put on the middle of the road, facing the way of the track, rolling slowly;
// the same place along the track (no progress is gained or lost, so it is fine online too). Not within 2 s of the last use.
let lastBack = -1e9;
let lastCorner = -1e9;
// angle between the track direction here and about 1.3 s ahead; a bend sharper than ~40 degrees at speed gets one alert per 3 s
function cornerAlert(i, sp) {
  if (sp < 36 || performance.now() - lastCorner < 3000) return false;
  const brake = held('brake') || touch.brake || (pad && pad.brake); if (brake) return false;
  const { tans } = track, N2 = tans.length, j = (i + Math.max(4, Math.round(sp * 1.3 / track.spacing))) % N2;
  const dot = tans[i].x * tans[j].x + tans[i].z * tans[j].z;
  if (Math.acos(Math.max(-1, Math.min(1, dot))) < 0.7) return false;
  lastCorner = performance.now(); beep(520, 0.07); flashWarn('⚠ Corner ahead', 900, false); return true;
}
function backOnTrack() {
  if (state.mode !== 'racing' || !player.started || player.out || state.paused || performance.now() - lastBack < 2000) return false;
  lastBack = performance.now(); resetNeedUntil = 0; offRun = 0; noProgT = 0; progMark = player.prog;   // (preview 115 review) the phone's ↺ Reset button goes away at once
  const { pts, tans } = track, i = player.idx, t = tans[i];
  Object.assign(player, { x: pts[i].x, z: pts[i].z, h: Math.atan2(-t.z, t.x), vx: t.x * 7, vz: t.z * 7, vf: 7, steer: 0, slip: 0, driftScore: 0, drifting: false, driftCombo: 1, wrongT: 0, off: false, lockT: 0, keyV: 0, phys: PH.newState(), loose: 0, flip: null, tip: null, wobble: 0, air: 0, light: 0, nitroOn: false });
  VTX.pts = [[], []]; skidLast.clear(); camInit = false; camYaw = null;
  beep(660, 0.08); flashWarn('↺ Back on track', 900, false);
  return true;
}
function flashWarn(t, ms, bad) { warnTxt = t; warnUntil = performance.now() + ms; warnBad = bad; }
const $fx = document.getElementById('fx'), $nitro = document.getElementById('nitro'), $drift = document.getElementById('drift');
const $hp = document.getElementById('carhp'), $hpbar = $hp.querySelector('i i'); let hpWas = 100;   // the car's health: a car and a bar
const mini = document.getElementById('mini'), mctx = mini.getContext('2d');
function msg(big, small = '', card = false) {   // card: the finish card, on a panel (the touch controls hide meanwhile)
  const inner = `<div class="big">${big}</div><div class="small">${small}</div>`;
  $msg.innerHTML = big || small ? (card ? `<div class="card">${inner}</div>` : inner) : '';
  document.body.classList.toggle('results', card);
  $msg.classList.remove('win');   // the trophy art is put back by the results only
}
// (preview 42, idea 30) km/h or mph for the speedometer and the results
const VOLS = { full: 1, mid: 0.55, low: 0.3 };
const STEER_K = { soft: 0.6, normal: 1, sharp: 1.45 };
// DRIVING: 'normal' = easy and fun, with help in corners, no flying and no spins; 'real' = no help, and the car can lift off and roll over
const realDrive = () => settings.drive === 'real';
// KEYS in Normal: one simple rule, so the hands can learn it. The same key at the same speed always turns the car the same way: nothing looks at the track,
// nothing helps, nothing has stages. A spring rounds off the start (full turn after about 0.2 s, so a tap stays small) and ends it faster (0.12 s).
function keySteer(target, dt) {
  const w = target ? 18 * Math.sqrt(STEER_K[settings.steer || "normal"]) : 42, n = Math.ceil(dt * 240) || 1, h = dt / n; let s = player.steer, u = player.keyV || 0;
  if (target * s < 0) { s *= Math.exp(-14 * dt); u = Math.min(0, u * Math.sign(s)) * Math.sign(s); }   // straight to the other side: do not wait for the old turn to die out
  for (let i = 0; i < n; i++) { u += (w * w * (target - s) - 2 * w * u) * h; s += u * h; }
  if (!target && (Math.abs(s) < 0.006 || s * player.steer <= 0)) s = u = 0;   // let go: straight, exactly
  player.keyV = u; return Math.max(-1, Math.min(1, s));
}
const UNIT_K = () => settings.unit === 'mph' ? 0.621371 : 1, UNIT_NAME = () => settings.unit === 'mph' ? 'mph' : 'km/h';
const fmt = t => { if (t == null) return '--:--.---'; const m = Math.floor(t / 60); return `${m}:${(t - m * 60).toFixed(3).padStart(6, '0')}`; };
const ord = n => n + (['th', 'st', 'nd', 'rd'][(n % 100 > 10 && n % 100 < 14) ? 0 : Math.min(n % 10, 4) % 4] || 'th');
let miniKey = '', miniStatic = null;
let miniAt = -1e9, miniCache = true;   // (preview 40, idea 37, performance) the dots move at 30 Hz: more is invisible on a 150 px map
function drawMini() {
  const nowM = performance.now(); if (miniCache && nowM - miniAt < 30 && miniKey) return; miniAt = nowM;
  const { pts } = track, W = mini.width, pad = 24, sc = Math.min((W - pad * 2) / (bounds.b - bounds.a), (W - pad * 2) / (bounds.d - bounds.c));
  const X = x => pad + (x - bounds.a) * sc, Y = z => pad + (z - bounds.c) * sc;
  // (preview 13) the track outline (700 points) is drawn ONCE into an off-screen canvas; each frame only copies it and draws the dots
  const mkey = W + '|' + bounds.a + '|' + bounds.b + '|' + bounds.c + '|' + bounds.d + '|' + pts.length + '|' + pts[0].x + '|' + pts[0].z;
  if (miniKey !== mkey) {
    miniKey = mkey; miniStatic = miniStatic || document.createElement('canvas'); miniStatic.width = miniStatic.height = W;
    const o = miniStatic.getContext('2d'); o.clearRect(0, 0, W, W);
    o.lineWidth = 8; o.strokeStyle = '#ddd'; o.lineJoin = 'round'; o.beginPath();
    pts.forEach((p, i) => i ? o.lineTo(X(p.x), Y(p.z)) : o.moveTo(X(p.x), Y(p.z))); o.closePath(); o.stroke();
  }
  mctx.clearRect(0, 0, W, W); mctx.drawImage(miniStatic, 0, 0);
  // (preview 53, idea 39) colour-blind friendly: every rival has its own SHAPE on the map (circle / square / triangle / diamond); you are the big round red dot
  const dot = (x, z, c, r, shape = 0) => {
    mctx.fillStyle = c; mctx.beginPath(); const px = X(x), py = Y(z);
    if (shape === 1) mctx.rect(px - r * 0.9, py - r * 0.9, r * 1.8, r * 1.8);
    else if (shape === 2) { mctx.moveTo(px, py - r * 1.15); mctx.lineTo(px + r * 1.05, py + r * 0.85); mctx.lineTo(px - r * 1.05, py + r * 0.85); mctx.closePath(); }
    else if (shape === 3) { mctx.moveTo(px, py - r * 1.2); mctx.lineTo(px + r * 1.2, py); mctx.lineTo(px, py + r * 1.2); mctx.lineTo(px - r * 1.2, py); mctx.closePath(); }
    else mctx.arc(px, py, r, 0, 7);
    mctx.fill();
  };
  if (mp.on) { for (const r of remotes.values()) if (r.mesh.visible) dot(r.mesh.position.x, r.mesh.position.z, '#' + (PAINTS[r.paint] ?? PAINTS[1]).toString(16).padStart(6, '0'), 7, 1 + (r.paint % 3)); }
  else ais.forEach((a, k) => { if (a.out) return; dot(a.x, a.z, '#' + AI_COLORS[k].toString(16).padStart(6, '0'), 7, 1 + (k % 3)); if (a.finished) { mctx.lineWidth = 2; mctx.strokeStyle = '#fff'; mctx.beginPath(); mctx.arc(X(a.x), Y(a.z), 9, 0, 7); mctx.stroke(); } });
  if (!player.out) dot(player.x, player.z, '#ff3030', 9);
}

// ---------- gameplay ----------
function rank() {
  if (mp.on) return 1 + [...remotes.values()].filter(r => r.racing && (r.finished ? (!player.finished || r.pos < myPos) : (!player.finished && r.prog > player.prog))).length;
  return standings().findIndex(a => a.me) + 1;
}
function rankHud() { return mp.on ? rank() : standingsHud().findIndex(a => a.me) + 1; }
const angDiff = (a, b) => { let d = a - b; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; };
