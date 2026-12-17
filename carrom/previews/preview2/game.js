// Carrom 3D (Depth Arcade): you (white, bottom) vs the computer (black, top). 2D circle physics, 3D look.
// The AI tries many candidate shots in a private copy of the physics and plays the best one.
// Controls: drag the striker sideways to place it; pull back anywhere on the board to aim, release to shoot. Esc = pause.
import * as THREE from 'three';

const $ = id => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rnd = (a, b) => a + Math.random() * (b - a);
const TOUCH = matchMedia('(pointer:coarse)').matches || 'ontouchstart' in window;

// ───────────────────────── physics (units: cm; x right, y towards the computer)
const P = {
  HALF: 37, COIN_R: 1.55, STRIKER_R: 2.06, POCKET_R: 2.75, POCKET_C: 35.6, COIN_M: 1, STRIKER_M: 2.4,
  REST_PIECE: 0.9, REST_WALL: 0.72, DRAG: 0.9, SLOW: 4.5, STOP: 0.6, MAX_V: 150, BASE_Y: 29, DT: 1 / 240,
};
const POCKETS = [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => [a * P.POCKET_C, b * P.POCKET_C]);
let nextId = 1;
const piece = (kind, x, y) => ({ id: nextId++, kind, x, y, vx: 0, vy: 0, r: kind === 's' ? P.STRIKER_R : P.COIN_R, m: kind === 's' ? P.STRIKER_M : P.COIN_M, inPlay: true, sink: 0 });
const clonePieces = ps => ps.map(p => ({ ...p }));
function layout() {
  const ps = [piece('q', 0, 0)], r = P.COIN_R, eps = 0.02;
  for (let k = 0; k < 6; k++) { const a = Math.PI / 2 + k * Math.PI / 3; ps.push(piece(k % 2 ? 'b' : 'w', Math.cos(a) * (2 * r + eps), Math.sin(a) * (2 * r + eps))); }
  const ring = []; for (let k = 0; k < 6; k++) { const a = Math.PI / 2 + k * Math.PI / 3; ring.push([a, 4 * r + eps * 2], [a + Math.PI / 6, 2 * Math.sqrt(3) * r + eps * 2]); }
  ring.forEach(([a, d], i) => ps.push(piece(i % 2 ? 'b' : 'w', Math.cos(a) * d, Math.sin(a) * d)));
  return ps;
}
// advance the simulation by `steps` fixed steps; returns the list of pieces pocketed during it
function stepSim(ps, steps) {
  const out = [], dt = P.DT;
  for (let s = 0; s < steps; s++) {
    let moving = false;
    for (const p of ps) {
      if (!p.inPlay) continue;
      p.x += p.vx * dt; p.y += p.vy * dt;
      const sp = Math.hypot(p.vx, p.vy);
      if (sp > 0) {
        moving = true; const nsp = Math.max(0, sp * Math.exp(-P.DRAG * dt) - P.SLOW * dt); if (nsp < P.STOP) { p.vx = p.vy = 0; } else { p.vx *= nsp / sp; p.vy *= nsp / sp; }
      }
      const lim = P.HALF - p.r;   // frame
      if (p.x > lim) { p.x = lim; p.vx = -Math.abs(p.vx) * P.REST_WALL; } else if (p.x < -lim) { p.x = -lim; p.vx = Math.abs(p.vx) * P.REST_WALL; }
      if (p.y > lim) { p.y = lim; p.vy = -Math.abs(p.vy) * P.REST_WALL; } else if (p.y < -lim) { p.y = -lim; p.vy = Math.abs(p.vy) * P.REST_WALL; }
      for (const [px, py] of POCKETS) if (Math.hypot(p.x - px, p.y - py) < P.POCKET_R) { p.inPlay = false; p.vx = p.vy = 0; p.sink = 1; out.push(p); break; }
    }
    for (let i = 0; i < ps.length; i++) {
      const a = ps[i]; if (!a.inPlay) continue;
      for (let j = i + 1; j < ps.length; j++) {
        const b = ps[j]; if (!b.inPlay) continue;
        const dx = b.x - a.x, dy = b.y - a.y, rr = a.r + b.r; if (dx > rr || dx < -rr || dy > rr || dy < -rr) continue;
        const d2 = dx * dx + dy * dy; if (d2 >= rr * rr || d2 < 1e-9) continue;
        const d = Math.sqrt(d2), nx = dx / d, ny = dy / d, over = rr - d, ma = 1 / a.m, mb = 1 / b.m;
        a.x -= nx * over * ma / (ma + mb); a.y -= ny * over * ma / (ma + mb); b.x += nx * over * mb / (ma + mb); b.y += ny * over * mb / (ma + mb);
        const rv = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny; if (rv > 0) continue;
        const j2 = -(1 + P.REST_PIECE) * rv / (ma + mb); a.vx -= j2 * nx * ma; a.vy -= j2 * ny * ma; b.vx += j2 * nx * mb; b.vy += j2 * ny * mb;
        if (blipHook) blipHook(Math.min(1, Math.abs(rv) / 80));
      }
    }
    if (!moving) break;
  }
  return out;
}
// floating feedback where a piece went in (+ pulse on the player card, buzz on phones)
function popAt(x, y, html, col) { const v = new THREE.Vector3(x, 1, -y).project(cam), el = document.createElement('div'); el.className = 'pop'; el.style.left = (v.x * 0.5 + 0.5) * innerWidth + 'px'; el.style.top = (-v.y * 0.5 + 0.5) * innerHeight + 'px'; el.style.color = col; el.innerHTML = html; document.body.appendChild(el); setTimeout(() => el.remove(), 1200); }
function cardFx(i, cls) { const c = $('pc' + i); c.classList.remove('hit', 'bad'); void c.offsetWidth; c.classList.add(cls); }
function pocketFx(p) {
  const t = G.turn, mine = p.kind === kinds[t], opp = p.kind === kinds[1 - t];
  if (p.kind === 's') { popAt(p.x * 0.85, p.y * 0.85, 'FOUL', '#ff6b5e'); cardFx(t, 'bad'); }
  else if (p.kind === 'q') { popAt(p.x * 0.85, p.y * 0.85, '👑 QUEEN', '#ffd23f'); }
  else if (mine) { popAt(p.x * 0.85, p.y * 0.85, '+1', '#4ade80'); cardFx(t, 'hit'); }
  else if (opp) { popAt(p.x * 0.85, p.y * 0.85, 'to opponent', '#ffb3a8'); cardFx(1 - t, 'hit'); }
  if (G.touch && t === 0 && navigator.vibrate) navigator.vibrate(p.kind === 's' ? [60, 40, 60] : 25);
}
// ── 2v2 prototype (AI-only): 4 seats clockwise bottom, left, top, right. Seat s shoots for team s%2 (white, black, white, black).
// The AI always plans as if it sat at the top: world -> that "frame" is a rotation by SEAT_A[seat].
const SEAT_A = [Math.PI, -Math.PI / 2, 0, Math.PI / 2], SEAT_N = ['bottom', 'left', 'top', 'right'];
const rot = (x, y, a) => ({ x: x * Math.cos(a) - y * Math.sin(a), y: x * Math.sin(a) + y * Math.cos(a) });
const seatA = () => G.four ? SEAT_A[G.seat] : 0;
const anyMoving = ps => ps.some(p => p.inPlay && (p.vx || p.vy));
let blipHook = null;

// ───────────────────────── scene
const canvas = $('gl'), renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2)); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
const scene = new THREE.Scene(); scene.background = new THREE.Color(0xc9b8a2); { const tb = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.MeshBasicMaterial({ color: 0xb98a5c })); tb.rotation.x = -Math.PI / 2; tb.position.y = -9; tb.receiveShadow = true; scene.add(tb); } // day room: warm table top
const cam = new THREE.PerspectiveCamera(36, 1, 1, 600);
// soft studio reflections for the glossy coins
{ const pm = new THREE.PMREMGenerator(renderer), es = new THREE.Scene(); es.background = new THREE.Color(0x6a5040);
  for (const [x, y, z, s, c] of [[0, 40, 0, 40, 0xffffff], [-40, 20, 10, 25, 0xffe0b0], [40, 20, -10, 25, 0xfff2e0]]) { const m = new THREE.Mesh(new THREE.BoxGeometry(s, 2, s), new THREE.MeshBasicMaterial({ color: c })); m.position.set(x, y, z); m.lookAt(0, 0, 0); es.add(m); }
  scene.environment = pm.fromScene(es, 0.04).texture; scene.environmentIntensity = 0.9; }
scene.add(new THREE.HemisphereLight(0xfff0dc, 0x3a2412, 0.9));
const lamp = new THREE.SpotLight(0xfff1dc, 9000, 0, 0.7, 0.5, 1.6); lamp.position.set(0, 120, 30); lamp.castShadow = true; lamp.shadow.mapSize.set(2048, 2048); lamp.shadow.bias = -0.0003; lamp.shadow.normalBias = 0.05; lamp.target.position.set(0, 0, 0); scene.add(lamp, lamp.target);

function canvasTex(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }
const S = 2048, K = S / 80;   // board texture: 80 cm square, K px per cm; (0,0) in the middle
const cx = x => S / 2 + x * K, cy = y => S / 2 - y * K;
const boardTex = canvasTex(S, S, (g) => {
  g.fillStyle = '#e4b676'; g.fillRect(0, 0, S, S);
  for (let i = 0; i < 520; i++) { g.strokeStyle = `rgba(${130 + Math.random() * 40 | 0},${80 + Math.random() * 30 | 0},40,${0.05 + Math.random() * 0.08})`; g.lineWidth = 1 + Math.random() * 3; g.beginPath(); const y = Math.random() * S; g.moveTo(0, y); g.bezierCurveTo(S * .3, y + rnd(-30, 30), S * .7, y + rnd(-30, 30), S, y + rnd(-20, 20)); g.stroke(); }
  const ln = '#3a2412'; g.strokeStyle = ln; g.fillStyle = ln;
  g.lineWidth = 3; g.strokeRect(cx(-37), cy(37), 74 * K, 74 * K);
  g.beginPath(); g.arc(cx(0), cy(0), 12.5 * K, 0, 7); g.stroke(); g.beginPath(); g.arc(cx(0), cy(0), 3.2 * K, 0, 7); g.stroke(); g.fillStyle = '#c0392b'; g.beginPath(); g.arc(cx(0), cy(0), 2.4 * K, 0, 7); g.fill();
  for (const sgn of [-1, 1]) {   // baselines (double line) with red end circles
    const y1 = sgn * 29, y2 = sgn * 26.4, xe = 27; g.strokeStyle = ln; g.lineWidth = 3;
    for (const y of [y1, y2]) { g.beginPath(); g.moveTo(cx(-xe), cy(y)); g.lineTo(cx(xe), cy(y)); g.stroke(); }
    for (const sx of [-1, 1]) { const x = sx * xe, y = sgn * 27.7; g.strokeStyle = ln; g.beginPath(); g.arc(cx(x), cy(y), 2.2 * K, 0, 7); g.stroke(); g.fillStyle = '#c0392b'; g.beginPath(); g.arc(cx(x), cy(y), 1.8 * K, 0, 7); g.fill(); }
  }
  for (const sy of [-1, 1]) {    // side baselines
    const x1 = sy * 29, x2 = sy * 26.4; g.strokeStyle = ln; g.lineWidth = 3; for (const x of [x1, x2]) { g.beginPath(); g.moveTo(cx(x), cy(-27)); g.lineTo(cx(x), cy(27)); g.stroke(); }
  }
  for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {   // corner arrows + arcs
    g.strokeStyle = ln; g.lineWidth = 4; g.beginPath(); g.moveTo(cx(a * 33), cy(b * 33)); g.lineTo(cx(a * 20), cy(b * 20)); g.stroke();
    g.beginPath(); g.arc(cx(a * 36), cy(b * 36), 8 * K, 0, 7); g.lineWidth = 2; g.stroke();
  }
  for (const [px, py] of POCKETS) { const R = P.POCKET_R * K, gr = g.createRadialGradient(cx(px), cy(py), R * 0.1, cx(px), cy(py), R); gr.addColorStop(0, '#000'); gr.addColorStop(0.7, '#1a0e07'); gr.addColorStop(1, '#3a2312'); g.fillStyle = gr; g.beginPath(); g.arc(cx(px), cy(py), R, 0, 7); g.fill();
    g.save(); g.beginPath(); g.arc(cx(px), cy(py), R, 0, 7); g.clip(); g.strokeStyle = '#6b4a2a88'; g.lineWidth = 1.5; for (let k = -R; k < R; k += R / 4) { g.beginPath(); g.moveTo(cx(px) + k - R, cy(py) - R); g.lineTo(cx(px) + k + R, cy(py) + R); g.moveTo(cx(px) + k + R, cy(py) - R); g.lineTo(cx(px) + k - R, cy(py) + R); g.stroke(); } g.restore(); // net
    g.strokeStyle = '#c99d55'; g.lineWidth = 7; g.beginPath(); g.arc(cx(px), cy(py), R, 0, 7); g.stroke(); }
});
const board = new THREE.Mesh(new THREE.BoxGeometry(80, 3, 80), [new THREE.MeshStandardMaterial({ color: 0x3c2414 }), new THREE.MeshStandardMaterial({ color: 0x3c2414 }), new THREE.MeshPhysicalMaterial({ map: boardTex, roughness: 0.32, clearcoat: 0.6, clearcoatRoughness: 0.25 }), new THREE.MeshStandardMaterial({ color: 0x2a190d }), new THREE.MeshStandardMaterial({ color: 0x3c2414 }), new THREE.MeshStandardMaterial({ color: 0x3c2414 })]);
board.position.y = -1.5; board.receiveShadow = true; scene.add(board);
{ // wooden frame
  const wood = canvasTex(256, 256, (g, w, h) => { g.fillStyle = '#5a3319'; g.fillRect(0, 0, w, h); for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(${30 + Math.random() * 40 | 0},15,5,.25)`; g.fillRect(0, Math.random() * h, w, 1 + Math.random() * 3); } });
  const fm = new THREE.MeshPhysicalMaterial({ map: wood, roughness: 0.4, clearcoat: 0.5 });
  for (const [x, z, w, d] of [[0, -41.5, 91, 9], [0, 41.5, 91, 9], [-41.5, 0, 9, 74], [41.5, 0, 9, 74]]) { const m = new THREE.Mesh(new THREE.BoxGeometry(w, 4.2, d), fm); m.position.set(x, 0.6, z); m.castShadow = m.receiveShadow = true; scene.add(m); }
  const table = new THREE.Mesh(new THREE.PlaneGeometry(600, 600).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xa97a50, roughness: 0.8 })); table.position.y = -3.1; table.receiveShadow = true; scene.add(table);
}
// pieces
const coinTop = (base, ring) => canvasTex(256, 256, (g) => { g.fillStyle = base; g.fillRect(0, 0, 256, 256); g.strokeStyle = ring; for (const [r, w] of [[112, 8], [82, 4], [52, 3]]) { g.lineWidth = w; g.beginPath(); g.arc(128, 128, r, 0, 7); g.stroke(); } });
const MATS = {
  w: [new THREE.MeshPhysicalMaterial({ color: 0xf1e7d2, roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.12 }), new THREE.MeshPhysicalMaterial({ map: coinTop('#f1e7d2', '#c9b690'), roughness: 0.25, clearcoat: 1 })],
  b: [new THREE.MeshPhysicalMaterial({ color: 0x1a1a1e, roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.12 }), new THREE.MeshPhysicalMaterial({ map: coinTop('#1d1d22', '#4a4a55'), roughness: 0.25, clearcoat: 1 })],
  q: [new THREE.MeshPhysicalMaterial({ color: 0xc0392b, roughness: 0.25, clearcoat: 1 }), new THREE.MeshPhysicalMaterial({ map: coinTop('#c0392b', '#f1b0a8'), roughness: 0.25, clearcoat: 1 })],
  s: [new THREE.MeshPhysicalMaterial({ color: 0xffc866, roughness: 0.15, clearcoat: 1, transmission: 0, metalness: 0.1 }), new THREE.MeshPhysicalMaterial({ map: coinTop('#ffc866', '#b87820'), roughness: 0.15, clearcoat: 1 })],
};
const geoCache = {};
function makeMesh(p) {
  const h = p.kind === 's' ? 1.1 : 0.95, key = p.kind + p.r; const geo = geoCache[key] || (geoCache[key] = new THREE.CylinderGeometry(p.r, p.r, h, 40, 1).translate(0, h / 2, 0));
  const g = new THREE.Group(); const side = new THREE.Mesh(geo, MATS[p.kind][0]); side.castShadow = true; g.add(side);
  const top = new THREE.Mesh(new THREE.CircleGeometry(p.r * 0.97, 40).rotateX(-Math.PI / 2), MATS[p.kind][1]); top.position.y = h + 0.01; g.add(top);
  const edge = new THREE.Mesh(new THREE.TorusGeometry(p.r * 0.97, 0.08, 8, 40).rotateX(Math.PI / 2), MATS[p.kind][0]); edge.position.y = h; g.add(edge);
  scene.add(g); return g;
}

// ───────────────────────── game
const G = { four: false, seat: 0, seatTurns: 0, camB: 0, touch: TOUCH, queenPending: [false, false], queenCovered: [false, false], mode: 'menu', ps: [], striker: null, turn: 0, phase: 'idle', skill: 0.75, assist: 2, score: [0, 0], msg: '', msgT: 0, drag: null, shotLog: null, over: false, paused: false, gen: 0, aiAnim: null, stats: null, t0: 0 };
const meshes = new Map();
const names = ['You', 'Computer'], kinds = ['w', 'b'];
function syncMeshes() { for (const p of G.ps) { let m = meshes.get(p.id); if (!m) { m = makeMesh(p); meshes.set(p.id, m); } } }
// timers die with their game (quit / new game) and wait while paused
function later(fn, ms) { const g = G.gen; const tick = () => { if (g !== G.gen) return; if (G.paused) { setTimeout(tick, 150); return; } fn(); }; setTimeout(tick, ms); }
function newGame() {
  G.gen++; for (const m of meshes.values()) scene.remove(m); meshes.clear(); nextId = 1;
  G.ps = layout(); G.striker = piece('s', 0, -P.BASE_Y); G.ps.push(G.striker); G.striker.inPlay = true;
  G.pts = $('mode').value === '2v2p'; G.human4 = $('mode').value === '2v2h' || G.pts; G.four = $('mode').value === '2v2' || G.human4; G.seat = 0; G.seatTurns = 0; G.camB = 0; names[0] = G.human4 ? 'Your team' : G.four ? 'White team' : 'You'; names[1] = G.four ? 'Black team' : 'Computer'; G.turn = 0; G.phase = G.four ? 'ai' : 'place'; G.over = false; G.paused = false; G.queenPending = [false, false]; G.queenCovered = [false, false]; G.skill = +$('skill').value; localStorage.setItem('cr-mode', $('mode').value); localStorage.setItem('cr-skill', $('skill').value); G.assist = +$('assist').value; G.ctrl = $('ctrl').value; localStorage.setItem('cr-ctrl', G.ctrl); G.score = [0, 0]; G.dry = 0; G.undo = null; G.undoUsed = false; G.aiAnim = null; G.drag = null; G.aiStreak = 0;
  G.stats = [{ shots: 0, fouls: 0 }, { shots: 0, fouls: 0 }]; G.t0 = performance.now(); localStorage.setItem('cr-assist', G.assist);
  syncMeshes(); G.mode = 'play'; $('menu').style.display = 'none'; $('back').style.display = 'none'; for (const id of ['pc0', 'pc1']) $(id).style.display = 'block'; $('pbtn').style.display = 'block'; layoutCam(); startTurn();
}
const DRY_NUDGE = 8, DRY_LIMIT = 24;   // shots in a row without any piece going in: hint, then end the game by coins
const coinsLeft = t => G.ps.filter(p => p.kind === kinds[t] && p.inPlay).length;
const strikerFree = () => { const s = G.striker; return G.ps.every(p => p === s || !p.inPlay || Math.hypot(p.x - s.x, p.y - s.y) > p.r + s.r + 0.02); };
function startTurn() {
  const s = G.striker; s.vx = s.vy = 0; s.inPlay = true; s.sink = 0; G.aim = Math.PI / 2;
  const home = fx => { if (G.four) { const w = rot(fx, P.BASE_Y, -seatA()); s.x = w.x; s.y = w.y; } else { s.y = (G.turn === 0 ? -1 : 1) * P.BASE_Y; s.x = fx; } }; home(0);
  // never start overlapping a coin on the baseline: nudge sideways
  for (let tries = 0; tries < 60 && !strikerFree(); tries++) home((tries % 2 ? 1 : -1) * Math.ceil(tries / 2) * 1.5);
  G.phase = (G.four ? G.human4 && G.seat === 0 : G.turn === 0) ? 'place' : 'ai'; if (G.phase === 'place' && G.mode === 'play' && G.stats && G.stats[0].shots + G.stats[1].shots > 0) { if (G.touch && navigator.vibrate) navigator.vibrate(18); blip(880, 0.12, 0.07); setTimeout(() => blip(1320, 0.14, 0.07), 110); }
  if (G.four && !(G.human4 && G.seat === 0)) { say(`Seat ${G.seat + 1} (${SEAT_N[G.seat]}, ${G.turn ? 'black' : 'white'}) plays`, 1.4); later(aiPlan, 450); } else if (!G.four && G.turn === 1) { say('Computer is thinking…', 1.4); later(aiPlan, 450); } else say(G.queenPending[0] ? '👑 Cover the queen: pocket one of your coins!' : 'Your turn', 1.4);
}
function say(t, s = 2) { G.msg = t; G.msgT = s; G.msgK = (G.msgK || 0) + 1; }
function shoot(vx, vy) { if (!G.four && G.turn === 0 && !G.undoUsed) G.undo = { ps: clonePieces(G.ps), score: G.score.slice(), qp: G.queenPending.slice(), qc: G.queenCovered.slice(), dry: G.dry, stats: JSON.parse(JSON.stringify(G.stats)) };   // snapshot for the one undo per game
  const s = G.striker; s.vx = vx; s.vy = vy; G.phase = 'moving'; G.shotLog = { pocketed: [] }; G.stats && G.stats[G.turn].shots++; blip(260, 0.08, 0.14, 'lp'); }
// POINTS mode (2v2p): any coin scores for whoever pockets it (white 10, black 5, queen 25, striker -10), no queen-cover rule, no coins come back.
// A shot that pockets at least one coin (and not the striker) lets the same seat play again. Ends when the board is clear (or the dry-shot limit): most points wins.
const PTS = { w: 10, b: 5, q: 25, s: -10 };
function movingDonePts() {
  const t = G.turn, log = G.shotLog; let gain = 0, coins = 0, foul = false; const msgs = [];
  for (const p of log.pocketed) { gain += PTS[p.kind] || 0; if (p.kind === 's') foul = true; else coins++; }
  G.score[t] += gain; if (foul) G.stats[t].fouls++;
  if (gain) msgs.push((gain > 0 ? '+' : '') + gain + ' points' + (log.pocketed.some(p => p.kind === 'q') ? ' (queen!)' : '') + (foul ? ' · foul: striker pocketed' : ''));
  const left = G.ps.filter(p => p.kind !== 's' && p.inPlay).length;
  if (left === 0) { G.over = true; endGame(G.score[0] > G.score[1] ? 0 : G.score[1] > G.score[0] ? 1 : 2); return; }
  G.dry = coins ? 0 : (G.dry || 0) + 1;
  if (G.dry >= DRY_LIMIT) { G.over = true; endGame(G.score[0] > G.score[1] ? 0 : G.score[1] > G.score[0] ? 1 : 2, true); return; }
  const again = coins > 0 && !foul;
  if (msgs.length) say(msgs.join(' · '), 2.0);
  if (!again) { G.seat = (G.seat + 1) % 4; G.seatTurns++; G.turn = G.seat % 2; } else if (!msgs.length) say(`Seat ${G.seat + 1} plays again`, 1.2);
  later(startTurn, msgs.length ? 900 : 600);
}
function undoShot() {   // vs the computer: take back your last shot, once per game
  if (G.mode !== 'play' || G.four || !G.undo || G.undoUsed || G.phase === 'place' || G.phase === 'over') return false;
  const u = G.undo; G.gen++; G.undoUsed = true; G.undo = null; G.aiAnim = null; G.drag = null;
  u.ps.forEach((q, i) => Object.assign(G.ps[i], q)); G.score = u.score; G.queenPending = u.qp; G.queenCovered = u.qc; G.dry = u.dry; G.stats = u.stats; G.turn = 0;
  say('Shot undone', 1.2); startTurn(); return true;
}
$('undo').onclick = undoShot;
function movingDone() {
  if (G.pts) return movingDonePts();
  const t = G.turn, log = G.shotLog, k = kinds[t], opp = 1 - t, ok = kinds[opp]; let foul = false, again = false; const msgs = [];
  const returnCoin = kind => { const c = G.ps.find(p => p.kind === kind && !p.inPlay); if (!c) return false; placeFree(c, 0, 0); c.inPlay = true; c.sink = 0; c.vx = c.vy = 0; return true; };
  const queenBack = () => { const q = G.ps.find(p => p.kind === 'q'); placeFree(q, 0, 0); q.inPlay = true; q.sink = 0; q.vx = q.vy = 0; G.queenPending[t] = false; };
  const qNow = log.pocketed.some(p => p.kind === 'q'), ownNow = log.pocketed.filter(p => p.kind === k).length, oppNow = log.pocketed.filter(p => p.kind === ok).length;
  if (log.pocketed.some(p => p.kind === 's')) foul = true;
  if (ownNow) { again = true; msgs.push(ownNow > 1 ? `${ownNow} coins!` : 'Nice shot!'); }
  if (oppNow) msgs.push(oppNow > 1 ? `${oppNow} opponent coins went in` : 'Opponent coin went in');
  if (qNow && !foul) { if (ownNow > 0) { G.queenCovered[t] = true; G.queenPending[t] = false; msgs.push('👑 Queen covered!'); } else { G.queenPending[t] = true; again = true; msgs.push('👑 Queen! Now cover it'); } }
  else if (G.queenPending[t] && !foul) { if (ownNow > 0) { G.queenCovered[t] = true; G.queenPending[t] = false; msgs.push('👑 Queen covered!'); } else { queenBack(); msgs.push('Queen not covered: back to the centre'); } }
  if (foul) { again = false; G.stats[t].fouls++; if (qNow || G.queenPending[t]) queenBack(); msgs.push(returnCoin(k) ? 'Foul! Striker pocketed: a coin comes back' : 'Foul! Striker pocketed'); }
  // the queen must be gone (covered by anyone) before a player's last coin; it is a foul to sink either player's last coin before that
  const queenGone = G.queenCovered[0] || G.queenCovered[1];
  if (coinsLeft(t) === 0 && !queenGone) { if (returnCoin(k)) msgs.push('Queen first! Your last coin comes back'); again = false; }
  if (coinsLeft(opp) === 0 && !queenGone) { if (returnCoin(ok)) msgs.push("Opponent's last coin comes back (queen first)"); again = false; }
  G.score = [9 - coinsLeft(0), 9 - coinsLeft(1)];
  if (coinsLeft(t) === 0 && queenGone) { G.over = true; endGame(t); return; }
  if (coinsLeft(opp) === 0 && queenGone) { G.over = true; endGame(opp); return; }
  // soft-lock guard: nobody scores for many shots in a row (e.g. everyone avoids the queen)
  G.dry = log.pocketed.length ? 0 : (G.dry || 0) + 1;
  if (G.dry >= DRY_LIMIT) { G.over = true; endGame(G.score[0] > G.score[1] ? 0 : G.score[1] > G.score[0] ? 1 : 2, true); return; }
  if (G.dry === DRY_NUDGE) msgs.push(queenGone ? 'Nobody is scoring: go for your coins!' : '👑 Nobody is scoring: pocket the queen!');
  if (msgs.length) say(msgs.join(' · '), 2.4);
  G.aiStreak = t === 1 && again ? (G.aiStreak || 0) + 1 : 0;
  if (!again) { if (G.four) { G.seat = (G.seat + 1) % 4; G.seatTurns++; G.turn = G.seat % 2; } else G.turn = opp; } else if (!msgs.length) say(G.four ? `Seat ${G.seat + 1} plays again` : t === 0 ? 'Play again!' : 'Computer plays again', 1.2);
  later(startTurn, msgs.length ? 900 : 600);
}
function placeFree(p, x, y) { const free = (px, py) => G.ps.every(o => o === p || !o.inPlay || Math.hypot(o.x - px, o.y - py) > o.r + p.r + 0.05); if (free(x, y)) { p.x = x; p.y = y; return; } for (let r = 0.4; r < 30; r += 0.4) for (let a = 0; a < 6.283; a += 0.35) { const px = x + Math.cos(a) * r, py = y + Math.sin(a) * r; if (free(px, py)) { p.x = px; p.y = py; return; } } p.x = x; p.y = y; }
function endGame(w, stalemate) {
  G.phase = 'over'; G.gen++; const st = G.stats, min = Math.max(1, Math.round((performance.now() - G.t0) / 60000));
  $('endt').innerHTML = G.four && w < 2 ? `${names[w]} <span>wins</span>` : w === 2 ? '🤝 <span>DRAW</span>' : w === 0 ? '🎉 <span>YOU WIN!</span>' : 'Computer <span>wins</span>';
  if (G.pts) { $('endt').innerHTML = w === 2 ? '🤝 <span>DRAW</span>' : `${names[w]} <span>wins</span>`; $('ends').textContent = stalemate ? 'Nobody scored for a long time: most points wins.' : 'Board cleared: most points wins. Points: white 10, black 5, queen 25, striker -10.'; $('endst').innerHTML = [[G.score[0], 'your team pts'], [G.score[1], 'black team pts'], [st[0].shots + st[1].shots, 'shots'], [st[0].fouls + st[1].fouls, 'fouls'], [min + 'm', 'time']].map(([v, l]) => `<div><b>${v}</b><small>${l}</small></div>`).join(''); if (w === 0 && !stalemate) localStorage.setItem('cr-wins', +(localStorage.getItem('cr-wins') || 0) + 1); $('end').classList.add('on'); G.msgT = 0; return; }
  $('ends').textContent = stalemate ? 'Nobody scored for ' + DRY_LIMIT + ' shots in a row, so the game ended: most coins wins.' : w === 0 ? 'All your coins and the queen are done.' : 'Tip: cut thin angles into the corner pockets, and keep the queen for when a coin is ready to cover it.';
  $('endst').innerHTML = [[G.score[0] + '/9', 'your coins'], [G.score[1] + '/9', 'computer'], [G.queenCovered[0] ? 'You' : G.queenCovered[1] ? 'CPU' : '—', 'queen'], [st[0].shots, 'your shots'], [st[0].fouls, 'fouls'], [min + 'm', 'time']].map(([v, l]) => `<div><b>${v}</b><small>${l}</small></div>`).join('');
  if (w === 0 && !stalemate) localStorage.setItem('cr-wins', +(localStorage.getItem('cr-wins') || 0) + 1);
  $('end').classList.add('on'); G.msgT = 0;
}
function toMenu() { G.gen++; G.mode = 'menu'; G.phase = 'idle'; G.paused = false; G.drag = null; for (const id of ['end', 'pause', 'how']) $(id).classList.remove('on'); $('menu').style.display = 'flex'; $('back').style.display = ''; for (const id of ['pc0', 'pc1', 'pbtn', 'hint', 'msg']) $(id).style.display = 'none'; menuChips(); }

// ───────────────────────── AI: simulate candidate shots and play the best
function aiPlan() {
  const sk = G.skill, gen = G.gen, T = G.turn, mk = kinds[T], ok = kinds[1 - T], al = seatA(), base = clonePieces(G.ps).map(p => { const q = rot(p.x, p.y, al), v = rot(p.vx, p.vy, al); p.x = q.x; p.y = q.y; p.vx = v.x; p.vy = v.y; return p; }), sIdx = base.findIndex(p => p.kind === 's'), mine = base.filter(p => p.kind === mk && p.inPlay), cands = [];
  const targets = G.pts ? base.filter(p => p.kind !== 's' && p.inPlay) : [...mine]; if (!G.pts && !G.queenCovered[0] && !G.queenCovered[1] && !G.queenPending[T]) targets.push(...base.filter(p => p.kind === 'q' && p.inPlay));
  for (const c of targets) for (const [px, py] of POCKETS) {
    const dx = px - c.x, dy = py - c.y, d = Math.hypot(dx, dy) || 1, gx = c.x - dx / d * (c.r + P.STRIKER_R), gy = c.y - dy / d * (c.r + P.STRIKER_R);
    for (let sx = -26; sx <= 26; sx += 4.3) { const a = Math.atan2(gy - P.BASE_Y, gx - sx); if (gy < P.BASE_Y - 3 && Math.abs(Math.cos(a)) < 0.9) cands.push({ sx, a, c, pw: rnd(0.55, 1) }); }
  }
  for (let i = 0; i < 14; i++) cands.push({ sx: rnd(-26, 26), a: Math.atan2(rnd(-20, 5) - P.BASE_Y, rnd(-30, 30)), c: null, pw: rnd(0.6, 1) });   // random fallback shots
  cands.sort(() => Math.random() - 0.5); const take = Math.min(cands.length, Math.round(30 + 110 * sk * sk)), res = []; let i = 0;
  const work = () => {
    if (gen !== G.gen) return;
    const end = Math.min(take, i + 8);
    for (; i < end; i++) {
      const cd = cands[i], ps = clonePieces(base), s = ps[sIdx]; s.x = cd.sx; s.y = P.BASE_Y; if (ps.some(p => p !== s && p.inPlay && Math.hypot(p.x - s.x, p.y - s.y) < p.r + s.r)) continue;
      const aim = cd.a + rnd(-1, 1) * (1 - sk) * 0.05, v = 60 + cd.pw * 80; s.vx = Math.cos(aim) * v; s.vy = Math.sin(aim) * v;
      const out = []; for (let k = 0; k < 14; k++) { out.push(...stepSim(ps, 240)); if (!anyMoving(ps)) break; }
      let score = 0, ownP = 0; if (G.pts) { for (const p of out) score += p.kind === 's' ? -30 : (PTS[p.kind] || 0) * 1.2; } else for (const p of out) { if (p.kind === 's') score -= 40; else if (p.kind === mk) { score += 10; ownP++; } else if (p.kind === ok) score -= 7; else if (p.kind === 'q') score += G.queenPending[T] ? -2 : (G.dry >= DRY_NUDGE ? 16 : 6); }
      if (G.queenPending[T] && ownP === 0) score -= 8; score += rnd(0, 1.5) * (1 - sk) * 6; res.push({ score, sx: cd.sx, aim, v });
    }
    if (i < take) { setTimeout(work, 0); return; }
    res.sort((a, b) => b.score - a.score); const pick = res[Math.min(res.length - 1, Math.floor(Math.random() * (1 - sk) * 5))] || { sx: 0, aim: -Math.PI / 2 - 0.3, v: 100 };
    // a human hand: execution error that grows with skill gap and with every extra turn in a row (no clearing the board in one go)
    const streak = G.aiStreak || 0, err = [0.05, 0.03, 0.016][sk < 0.6 ? 0 : sk < 0.9 ? 1 : 2] * (1 + streak * 0.6), g = () => (Math.random() + Math.random() + Math.random() - 1.5) / 1.5;
    G.aiAnim = { x: pick.sx, aim: pick.aim + g() * err, v: pick.v * (1 + g() * err * 2.5), show: 0, al };   // slide the striker over, show the aim, then shoot (see update)
  };
  work();
}

// ───────────────────────── input: drag the striker sideways to place it; pull back anywhere to aim, release to shoot
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -1), hit = new THREE.Vector3();
function boardPoint(e) { ndc.set(e.clientX / innerWidth * 2 - 1, -(e.clientY / innerHeight) * 2 + 1); ray.setFromCamera(ndc, cam); return ray.ray.intersectPlane(plane, hit) ? { x: hit.x, y: -hit.z } : null; }
const myTurn = () => G.mode === 'play' && !G.paused && G.phase === 'place' && G.turn === 0;
const powerOf = d => clamp(Math.hypot(d.cx - d.sx, d.cy - d.sy) / (Math.min(innerWidth, innerHeight) * 0.35), 0, 1);
canvas.addEventListener('pointerdown', e => {
  audioInit(); if (G.mode === 'play' && (G.phase === 'moving' || G.phase === 'ai')) { G.ff = e.pointerId; canvas.setPointerCapture(e.pointerId); return; } G.touch = e.pointerType !== 'mouse'; if (!myTurn() || G.drag) return; const b = boardPoint(e); if (!b) return; const s = G.striker;
  const nearS = Math.abs(b.y - s.y) < 5.5 && Math.abs(b.x - s.x) < 8, easy = G.ctrl === 'easy';
  G.drag = { sx: e.clientX, sy: e.clientY, cx: e.clientX, cy: e.clientY, b0: b, cur: b, id: e.pointerId, mode: nearS ? 'pending' : easy ? 'point' : 'aim', ox: s.x }; canvas.setPointerCapture(e.pointerId);
  if (G.drag.mode === 'point') pointAt(b);
});
canvas.addEventListener('pointermove', e => {
  const d = G.drag; if (!d || e.pointerId !== d.id || !myTurn()) return; d.cx = e.clientX; d.cy = e.clientY; const b = boardPoint(e); if (b) d.cur = b;
  if (d.mode === 'pending' && Math.hypot(d.cx - d.sx, d.cy - d.sy) > 8) d.mode = Math.abs(d.cx - d.sx) > Math.abs(d.cy - d.sy) ? 'place' : G.ctrl === 'easy' ? 'point' : 'aim';
  if (d.mode === 'place' && b) G.striker.x = clamp(d.ox + (b.x - d.b0.x), -27, 27);
  if (d.mode === 'point' && b) pointAt(b);
});
const release = e => {
  const d = G.drag; if (!d || e.pointerId !== d.id) return; G.drag = null; if (!myTurn() || d.mode !== 'aim') return;
  const pw = powerOf(d); if (pw < 0.07) { if (d.mode === 'aim' && Math.hypot(d.cx - d.sx, d.cy - d.sy) > 12) say('Pull back further to shoot', 1.4); return; }
  if (!strikerFree()) { say('The striker is on a coin: slide it a bit', 1.6); return; }
  const ax = d.b0.x - d.cur.x, ay = d.b0.y - d.cur.y, al = Math.hypot(ax, ay); if (al < 0.2) return; const v = 30 + pw * 125; shoot(ax / al * v, ay / al * v);
};
// EASY controls: the striker points at your finger; set power on the bar; press SHOOT
function pointAt(b) { const s = G.striker, dx = b.x - s.x, dy = b.y - s.y; if (Math.hypot(dx, dy) > 2.5) G.aim = Math.atan2(dy, dx); }
function easyShoot() { if (!myTurn()) return; if (!strikerFree()) { say('The striker is on a coin: slide it a bit', 1.6); return; } const v = 30 + G.pw * 125; shoot(Math.cos(G.aim) * v, Math.sin(G.aim) * v); }
function setPw(v) { G.pw = clamp(v, 0.05, 1); localStorage.setItem('cr-pw', G.pw.toFixed(2)); }
G.pw = +(localStorage.getItem('cr-pw') || 0.55); G.aim = Math.PI / 2;
{ const bar = $('pbar'), set = e => { const r = bar.getBoundingClientRect(); setPw(1 - (e.clientY - r.top) / r.height); }; let id = null;
  bar.addEventListener('pointerdown', e => { id = e.pointerId; bar.setPointerCapture(id); set(e); }); bar.addEventListener('pointermove', e => { if (e.pointerId === id) set(e); });
  bar.addEventListener('pointerup', () => { id = null; }); bar.addEventListener('pointercancel', () => { id = null; });
  $('shoot').addEventListener('click', () => { audioInit(); easyShoot(); });
  $('spos').addEventListener('input', e => { if (myTurn()) G.striker.x = clamp(+e.target.value, -27, 27); }); }
canvas.addEventListener('pointerup', e => { if (G.ff === e.pointerId) G.ff = null; release(e); }); canvas.addEventListener('pointercancel', e => { G.drag = null; if (G.ff === e.pointerId) G.ff = null; });
canvas.addEventListener('wheel', e => { if (myTurn() && G.ctrl === 'easy') { setPw(G.pw - Math.sign(e.deltaY) * 0.04); e.preventDefault(); } }, { passive: false });
// fine aim: Q/E or the two buttons nudge the aim by 0.4 degrees (Shift = 0.1)
function nudgeAim(dir, fine) { if (!myTurn()) return; G.aim += dir * (fine ? 0.0017 : 0.007); }
for (const [id, dir] of [['anl', 1], ['anr', -1]]) { let timer = null; const stop = () => { clearInterval(timer); timer = null; }; $(id).addEventListener('pointerdown', e => { e.preventDefault(); nudgeAim(dir); stop(); const t0 = setTimeout(() => { timer = setInterval(() => nudgeAim(dir), 40); }, 350); $(id).onpointerup = $(id).onpointerleave = $(id).onpointercancel = () => { clearTimeout(t0); stop(); }; }); }
let rAt = 0;
addEventListener('keydown', e => {
  if ((e.key === 'Enter' || e.key === ' ') && !e.repeat && $('end').classList.contains('on')) { e.preventDefault(); $('again').click(); return; }   // Enter/Space on results = play again
  if (e.key.toLowerCase() === 'r' && !e.repeat && G.mode === 'play' && G.phase !== 'over') { const t = performance.now(); if (rAt && t - rAt < 2000) { rAt = 0; newGame(); } else { rAt = t; say('Press R again to restart', 1.6); } return; }   // R twice restarts
  G.touch = false;
  if ((e.code === 'Escape' || e.code === 'KeyP') && G.mode === 'play' && G.phase !== 'over') { setPause(!G.paused); return; }
  if (!myTurn()) return; const dx = (e.code === 'ArrowLeft' || e.code === 'KeyA') ? -1 : (e.code === 'ArrowRight' || e.code === 'KeyD') ? 1 : 0;
  if (dx) { G.striker.x = clamp(G.striker.x + dx * (e.shiftKey ? 0.3 : 1.2), -27, 27); e.preventDefault(); }
  if (G.ctrl === 'easy' && (e.code === 'KeyQ' || e.code === 'KeyE')) { nudgeAim(e.code === 'KeyQ' ? 1 : -1, e.shiftKey); e.preventDefault(); }
  if (G.ctrl === 'easy') { if (e.code === 'ArrowUp' || e.code === 'KeyW') { setPw(G.pw + 0.05); e.preventDefault(); } if (e.code === 'ArrowDown' || e.code === 'KeyS') { setPw(G.pw - 0.05); e.preventDefault(); } if (e.code === 'Space' || e.code === 'Enter') { e.preventDefault(); easyShoot(); } }
});
addEventListener('blur', () => { G.drag = null; });
document.addEventListener('visibilitychange', () => { if (document.hidden && G.mode === 'play' && G.phase !== 'over') setPause(true); });
const A = { ctx: null, noise: null };
function audioInit() { if (A.ctx) { A.ctx.resume(); return; } try { A.ctx = new (window.AudioContext || window.webkitAudioContext)(); const b = A.ctx.createBuffer(1, A.ctx.sampleRate, A.ctx.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; A.noise = b; } catch { /* */ } }
function blip(f, dur, vol, type = 'bp') { if (!A.ctx || A.muted) return; const c = A.ctx, s = c.createBufferSource(), fl = c.createBiquadFilter(), g = c.createGain(); s.buffer = A.noise; fl.type = type === 'bp' ? 'bandpass' : 'lowpass'; fl.frequency.value = f; g.gain.setValueAtTime(vol, c.currentTime); g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + dur); s.connect(fl); fl.connect(g); g.connect(c.destination); s.start(); s.stop(c.currentTime + dur); }
let lastClack = 0; blipHook = (k) => { const n = performance.now(); if (n - lastClack > 40 && k > 0.05) { lastClack = n; blip(2200 + Math.random() * 600, 0.04, 0.05 + k * 0.12); } };

// ───────────────────────── screens: how to play, pause
const HOW = {
  en: [['🎯', '<b>Goal</b>: you are <b>white ⚪</b>. Pocket all <b>9 white coins</b> and the red <b>queen 👑</b> before the computer does the same with black ⚫.'],
    ['↔️', '<b>Place the striker</b> (big yellow disc): drag it <b>left/right</b> along your line, or use the <b>striker slider</b> (bottom left) / ← → keys.'],
    ['👆', '<b>Aim</b>: touch (or click) the board where you want the striker to go. The <b>black dotted line</b> shows its path; the <b>blue dots</b> show where the coin it hits will roll.'],
    ['💪', '<b>Power</b>: slide the bar on the right up/down (keyboard ↑ ↓). Then press <b>SHOOT</b> (or Space).'],
    ['🏹', 'Prefer a slingshot? Choose <b>Controls: Slingshot</b> in the menu: pull back on the board and let go.'],
    ['🔁', 'Pocket one of <b>your</b> coins = <b>you play again</b>. Otherwise the turn passes.'],
    ['👑', '<b>Queen</b>: after you pocket it, you must <b>cover</b> it: pocket one of your coins on the same or the very next shot. If not, it goes back to the centre.'],
    ['⚠️', '<b>Foul</b>: striker falls into a pocket → one of your coins comes back and your turn ends. Your last coin can\'t go in before the queen is covered.'],
    ['💡', 'The dotted line shows the striker\'s path; the short line from a coin shows where that coin will roll. Change the guide in the menu.']],
  hi: [['🎯', '<b>मक़सद</b>: आप <b>सफ़ेद ⚪</b> हो। सारी <b>9 सफ़ेद गोटियाँ</b> और लाल <b>रानी 👑</b> पॉकेट में डालो, कंप्यूटर से पहले (वो काली ⚫ खेलता है)।'],
    ['↔️', '<b>स्ट्राइकर रखो</b> (बड़ी पीली गोटी): अपनी लाइन पर <b>दाएँ-बाएँ खींचो</b>, या नीचे बाएँ वाला <b>स्ट्राइकर स्लाइडर</b> / ← → की।'],
    ['👆', '<b>निशाना</b>: बोर्ड पर वहाँ छुओ (या क्लिक करो) जहाँ स्ट्राइकर भेजना है। <b>काली बिंदु वाली लाइन</b> रास्ता दिखाती है, <b>नीले बिंदु</b> बताते हैं जिस गोटी को लगेगा वो किधर जाएगी।'],
    ['💪', '<b>ज़ोर (पावर)</b>: दाईं तरफ़ वाली पट्टी ऊपर-नीचे करो (कीबोर्ड ↑ ↓)। फिर <b>SHOOT</b> दबाओ (या Space)।'],
    ['🏹', 'गुलेल जैसा पसंद है? मेन्यू में <b>Controls: Slingshot</b> चुनो: बोर्ड पर पीछे खींचो और छोड़ दो।'],
    ['🔁', '<b>अपनी</b> गोटी पॉकेट हुई = <b>फिर से आपकी बारी</b>। वरना बारी बदल जाती है।'],
    ['👑', '<b>रानी</b>: रानी डालने के बाद उसे <b>कवर</b> करना होता है: उसी या अगले शॉट में अपनी एक गोटी डालो। नहीं डाली तो रानी बीच में वापस।'],
    ['⚠️', '<b>फ़ाउल</b>: स्ट्राइकर पॉकेट में गिरा → आपकी एक गोटी वापस आएगी और बारी ख़त्म। रानी कवर होने से पहले आख़िरी गोटी नहीं डाल सकते।'],
    ['💡', 'बिंदु वाली लाइन स्ट्राइकर का रास्ता है; गोटी से निकली छोटी लाइन बताती है गोटी किधर जाएगी। मेन्यू में गाइड बदल सकते हो।']],
};
let lang = localStorage.getItem('cr-lang') || ((navigator.language || '').startsWith('hi') ? 'hi' : 'en'), afterHow = null;
function renderHow() { $('steps').innerHTML = HOW[lang].map(([i, t]) => `<div class="step"><span class="ic">${i}</span>${t}</div>`).join(''); for (const b of document.querySelectorAll('.lang button')) b.classList.toggle('on', b.dataset.l === lang); }
function showHow(then) { afterHow = then || null; renderHow(); $('how').classList.add('on'); }
for (const b of document.querySelectorAll('.lang button')) b.onclick = () => { lang = b.dataset.l; localStorage.setItem('cr-lang', lang); renderHow(); };
$('howok').onclick = () => { $('how').classList.remove('on'); localStorage.setItem('cr-how', '1'); const f = afterHow; afterHow = null; if (f) f(); };
$('howbtn').onclick = () => showHow();
function setPause(p) { G.paused = p; G.drag = null; $('pause').classList.toggle('on', p); }
$('pbtn').onclick = () => setPause(true); $('resume').onclick = () => setPause(false);
$('phow').onclick = () => { $('pause').classList.remove('on'); showHow(() => $('pause').classList.add('on')); };
A.muted = localStorage.getItem('cr-mute') === '1'; const paintMute = () => { $('pmute').textContent = A.muted ? '🔇 SOUND OFF' : '🔊 SOUND ON'; }; paintMute();
$('pmute').onclick = () => { A.muted = !A.muted; localStorage.setItem('cr-mute', A.muted ? '1' : '0'); paintMute(); };
$('prestart').onclick = () => { setPause(false); newGame(); };
$('quit').onclick = toMenu; $('tomenu').onclick = toMenu;
$('again').onclick = () => { $('end').classList.remove('on'); newGame(); };
$('play').onclick = () => { audioInit(); if (!localStorage.getItem('cr-how')) showHow(newGame); else newGame(); };
{ const m = localStorage.getItem('cr-mode'), sk = localStorage.getItem('cr-skill'); if (m && [...$('mode').options].some(o => o.value === m)) $('mode').value = m; if (sk && [...$('skill').options].some(o => o.value === sk)) $('skill').value = sk; }   // remember the last mode and AI level
$('assist').value = localStorage.getItem('cr-assist') || '2'; $('ctrl').value = localStorage.getItem('cr-ctrl') || 'easy'; G.ctrl = $('ctrl').value;
function menuChips() { const w = localStorage.getItem('cr-wins'); $('chips').innerHTML = '<span><b>Touch</b> the board to aim</span><span><b>Power</b> bar + <b>SHOOT</b></span><span><b>Slider</b> moves the striker</span><span><b>Esc</b> pause</span>' + (w ? `<span>🏆 wins: <b>${w}</b></span>` : ''); }
menuChips();

// ───────────────────────── aim guide: striker path (one bank shot), ghost striker at the first coin, that coin's direction
const W3 = (x, y, h = 1.25) => new THREE.Vector3(x, h, -y);
function dots(color, r) { const m = new THREE.InstancedMesh(new THREE.CircleGeometry(r, 14).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.95, depthTest: false }), 160); m.count = 0; m.frustumCulled = false; m.renderOrder = 5; scene.add(m); return m; }
const guide = dots(0x111111, 0.5), coinLine = dots(0x0b3d91, 0.46), guideMat = guide.material, _m4 = new THREE.Matrix4();
function setDots(m, pts, gap) { let n = 0; for (let i = 1; i < pts.length; i++) { const [x0, y0] = pts[i - 1], [x1, y1] = pts[i], L = Math.hypot(x1 - x0, y1 - y0); for (let t = i === 1 ? gap * 0.9 : 0; t < L && n < 160; t += gap) { _m4.makeTranslation(x0 + (x1 - x0) * t / L, 1.25, -(y0 + (y1 - y0) * t / L)); m.setMatrixAt(n++, _m4); } } m.count = n; m.instanceMatrix.needsUpdate = true; m.visible = n > 0; }
const ghost = new THREE.Mesh(new THREE.RingGeometry(P.STRIKER_R - 0.32, P.STRIKER_R, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x111111, transparent: true, opacity: 0.9, depthTest: false })); ghost.visible = false; ghost.renderOrder = 5; scene.add(ghost);
const halo = new THREE.Mesh(new THREE.RingGeometry(P.STRIKER_R + 0.25, P.STRIKER_R + 0.85, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffd23f, transparent: true, opacity: 0.8, depthWrite: false })); halo.visible = false; halo.renderOrder = 4; scene.add(halo);
const lane = new THREE.Mesh(new THREE.PlaneGeometry(54, 2.6).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffd23f, transparent: true, opacity: 0.12, depthWrite: false })); lane.visible = false; scene.add(lane);
function predict(x, y, ux, uy, L) {
  const R = P.STRIKER_R, lim = P.HALF - R, pts = [[x, y]]; let rem = L;
  for (let seg = 0; seg < 3 && rem > 0.01; seg++) {
    let tc = Infinity, coin = null;
    for (const c of G.ps) { if (!c.inPlay || c.kind === 's') continue; const fx = x - c.x, fy = y - c.y, rr = R + c.r, b = fx * ux + fy * uy, cc = fx * fx + fy * fy - rr * rr, disc = b * b - cc; if (disc < 0 || cc < 0) continue; const t = -b - Math.sqrt(disc); if (t > 1e-3 && t < tc) { tc = t; coin = c; } }
    const tx = ux > 0 ? (lim - x) / ux : ux < 0 ? (-lim - x) / ux : Infinity, ty = uy > 0 ? (lim - y) / uy : uy < 0 ? (-lim - y) / uy : Infinity, tw = Math.min(tx, ty);
    if (coin && tc <= tw && tc <= rem) { x += ux * tc; y += uy * tc; pts.push([x, y]); return { pts, coin, cx: x, cy: y }; }
    const t = Math.min(tw, rem); x += ux * t; y += uy * t; pts.push([x, y]); rem -= t;
    if (t === tw) { if (tx <= ty) ux = -ux; else uy = -uy; }
  }
  return { pts, coin: null };
}
function showAim(ux, uy, pw, level) {
  const s = G.striker, L = level >= 2 ? 22 + pw * 70 : level === 1 ? 16 : 7, pr = level >= 2 ? predict(s.x, s.y, ux, uy, L) : { pts: [[s.x, s.y], [s.x + ux * L, s.y + uy * L]], coin: null };
  setDots(guide, pr.pts, 1.5);
  if (pr.coin) { const c = pr.coin, nx = c.x - pr.cx, ny = c.y - pr.cy, nl = Math.hypot(nx, ny) || 1; ghost.position.copy(W3(pr.cx, pr.cy, 1.2)); ghost.visible = true; setDots(coinLine, [[c.x, c.y], [c.x + nx / nl * 13, c.y + ny / nl * 13]], 1.2); }
}

// ───────────────────────── update / render
let acc = 0;
function update(dt) {
  if (G.mode !== 'play' || G.paused) { G.ff = null; return; }
  if (G.phase === 'moving') {
    if (G.ff != null) dt *= 2.6; acc += dt; const steps = Math.min(Math.round(acc / P.DT), G.ff != null ? 110 : 40); acc -= steps * P.DT;
    const out = stepSim(G.ps, steps); for (const p of out) { G.shotLog.pocketed.push(p); blip(500, 0.25, 0.12, 'lp'); if (p.kind !== 's') blip(1200, 0.15, 0.06); pocketFx(p); }
    if (!anyMoving(G.ps)) { G.phase = 'settle'; later(movingDone, 350); }
  } else acc = 0;
  if (G.phase === 'ai' && G.aiAnim) { // computer: slide the striker, show its aim for a moment, shoot (holding the screen speeds this up too)
    if (G.ff != null) dt *= 3;
    const a = G.aiAnim, s = G.striker, f = rot(s.x, s.y, a.al), d = a.x - f.x, w = rot(f.x + Math.sign(d) * Math.min(Math.abs(d), dt * 45), P.BASE_Y, -a.al); s.x = w.x; s.y = w.y;
    if (Math.abs(d) < 0.01) { a.show += dt; if (a.show > 0.65) { G.aiAnim = null; const v = rot(Math.cos(a.aim) * a.v, Math.sin(a.aim) * a.v, -a.al); shoot(v.x, v.y); } }
  }
  for (const p of G.ps) { const m = meshes.get(p.id); if (!m) continue; if (p.inPlay) { m.visible = true; m.position.set(p.x, 0, -p.y); m.scale.setScalar(1); } else if (p.sink > 0.02) { p.sink = Math.max(0, p.sink - dt * 2.2); m.visible = true; m.position.y = -1.6 * (1 - p.sink); m.scale.setScalar(Math.max(0.01, p.sink)); } else m.visible = false; }
  G.msgT -= dt;
}
const corners = []; for (const x of [-45.5, 45.5]) for (const z of [-45.5, 45.5]) for (const y of [-1, 2.8]) corners.push(new THREE.Vector3(x, y, z));
const _v = new THREE.Vector3();
function layoutCam() {   // fit the whole board (frame included) on screen, leave room for the HUD
  const a = innerWidth / innerHeight, portrait = a < 1, dir = new THREE.Vector3(0, portrait ? 0.95 : 0.84, portrait ? 0.3 : 0.54).normalize();
  const top = portrait ? 0.62 : innerHeight < 520 ? 0.97 : 0.9, bottom = innerHeight < 520 ? -0.9 : -0.9, side = 0.97, tgt = new THREE.Vector3(); let d = 200;
  const place = dd => { cam.position.copy(dir).multiplyScalar(dd).add(tgt); cam.lookAt(tgt); cam.updateMatrixWorld(); let y0 = 9, y1 = -9, x = 0; for (const c of corners) { _v.copy(c).project(cam); y0 = Math.min(y0, _v.y); y1 = Math.max(y1, _v.y); x = Math.max(x, Math.abs(_v.x)); } return { y0, y1, x }; };
  for (let it = 0; it < 5; it++) {
    let lo = 30, hi = 800; for (let i = 0; i < 26; i++) { const m = (lo + hi) / 2, r = place(m); if (r.x <= side && r.y1 <= top && r.y0 >= bottom) hi = m; else lo = m; } d = hi;
    const r = place(d); tgt.z += ((top + bottom) / 2 - (r.y0 + r.y1) / 2) * d * Math.tan(cam.fov * Math.PI / 360) * 0.9;
  }
  place(d); G.camBase = { p: cam.position.clone(), t: tgt.clone() };
}
function followSeat(dt) {   // 2v2: turn the camera around the board so the shooting seat is at the bottom of the screen
  if (!G.four || !G.camBase) return; const cm = document.getElementById('camMode'); if (!cm || cm.value !== 'follow') { G.camB = 0; cam.position.copy(G.camBase.p); cam.lookAt(G.camBase.t); return; }   // default FIXED: no 90-degree spin every turn (it was dizzy to watch)
  const target = -G.seatTurns * Math.PI / 2; G.camB += (target - G.camB) * Math.min(1, dt * 3.5); const c = Math.cos(G.camB), s = Math.sin(G.camB), b = G.camBase;
  const ry = v => new THREE.Vector3(v.x * c + v.z * s, v.y, -v.x * s + v.z * c); cam.position.copy(ry(b.p)); cam.lookAt(ry(b.t));
}
function resize() { renderer.setSize(innerWidth, innerHeight, false); cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix(); if (G.mode === 'play') layoutCam(); }
addEventListener('resize', resize); resize();
function drawAim(now) {
  guide.visible = coinLine.visible = ghost.visible = false; const s = G.striker, mine = myTurn();
  halo.visible = lane.visible = (mine || (G.phase === 'ai' && G.mode === 'play')) && !!s;
  if (halo.visible) { const ok = strikerFree(); halo.position.copy(W3(s.x, s.y, 0.03)); halo.material.color.setHex(ok ? (G.turn === 0 ? 0xffd23f : 0x9aa4b8) : 0xff3b3b); halo.material.opacity = 0.55 + Math.sin(now / 180) * 0.25; lane.position.copy(W3(0, s.y, 0.02)); lane.visible = mine && (!G.drag || G.drag.mode !== 'aim'); }
  if (mine && G.ctrl === 'easy') { showAim(Math.cos(G.aim), Math.sin(G.aim), G.pw, Math.max(1, G.assist)); return G.pw; }
  if (mine && G.drag && G.drag.mode === 'aim') { const d = G.drag, ax = d.b0.x - d.cur.x, ay = d.b0.y - d.cur.y, al = Math.hypot(ax, ay), pw = powerOf(d); if (al > 0.2 && pw >= 0.07) showAim(ax / al, ay / al, pw, G.assist); return pw; }
  if (G.phase === 'ai' && G.aiAnim && G.aiAnim.show > 0) showAim(rot(Math.cos(G.aiAnim.aim), Math.sin(G.aiAnim.aim), -G.aiAnim.al).x, rot(Math.cos(G.aiAnim.aim), Math.sin(G.aiAnim.aim), -G.aiAnim.al).y, clamp((G.aiAnim.v - 30) / 125, 0, 1), 1);
  return -1;
}
let hudKey = '';
function hud(pw) {
  if (G.mode !== 'play') return;
  const card = i => { if (G.pts) { const col = i ? '#1d1d22' : '#f1e7d2'; return `<div class="nm"><i style="background:${col}"></i>${names[i]} · <b>${G.score[i]} pts</b>${G.turn === i && !G.over ? ` · seat ${G.seat + 1}${G.seat === 0 ? ' (YOU)' : G.seat === 2 ? ' (partner)' : ''}` : ''}</div><div class="sub">any coin scores: ⚪10 ⚫5 👑25</div>`; } const left = coinsLeft(i), got = 9 - left, col = i ? '#1d1d22' : '#f1e7d2'; let dots = ''; for (let j = 0; j < 9; j++) dots += `<s style="background:${j < got ? col : 'transparent'}"></s>`;
    const q = G.queenCovered[i] ? '<b>👑 queen covered</b>' : G.queenPending[i] ? '<b>👑 cover the queen!</b>' : (G.queenCovered[1 - i] ? 'queen: taken' : 'queen: on board');
    return `<div class="nm"><i style="background:${col}"></i>${names[i]} · ${got}/9${G.turn === i && !G.over ? (G.four ? ` · seat ${G.seat + 1}${G.human4 && G.seat === 0 ? ' (YOU)' : G.human4 && G.seat === 2 ? ' (partner)' : ''}` : i ? ' 🤔' : ' 🎯') : ''}</div><div class="tray">${dots}</div><div class="sub">${q}</div>`; };
  const key = [G.turn, G.seat, G.over, G.score, G.queenCovered, G.queenPending, G.pts].join('|');
  if (key !== hudKey) { hudKey = key; $('pc0').innerHTML = card(0); $('pc1').innerHTML = card(1); }
  $('pc0').classList.toggle('turn', G.turn === 0 && !G.over); $('pc1').classList.toggle('turn', G.turn === 1 && !G.over);
  const m = $('msg'); if (G.phase !== 'over' && G.msgT > 0) { if (m.dataset.k !== String(G.msgK)) { m.dataset.k = G.msgK; m.textContent = G.msg; m.style.display = 'none'; void m.offsetWidth; } m.style.display = 'block'; } else m.style.display = 'none';
  if (G.ff != null && G.phase !== 'moving' && G.phase !== 'ai') G.ff = null;   // my turn is back: a finger still down from fast-forwarding must not aim by accident
  $('ff').style.display = G.ff != null ? 'block' : 'none';
  $('undo').style.display = G.mode === 'play' && !G.four && G.undo && !G.undoUsed && G.phase !== 'place' && G.phase !== 'over' && !G.paused ? 'block' : 'none';
  const h = $('hint'), easy = G.ctrl === 'easy' && myTurn() && !G.paused; $('ez').style.display = easy ? 'block' : 'none';
  if (easy) { const sp = $('spos'); if (document.activeElement !== sp || !sp.matches(':active')) sp.value = G.striker.x.toFixed(1); $('pfill').style.height = Math.round(G.pw * 100) + '%'; $('pnum').textContent = Math.round(G.pw * 100) + '%'; $('shoot').classList.toggle('bad', !strikerFree()); }
  if (easy) { h.style.display = 'block'; h.innerHTML = !strikerFree() ? '⚠ The striker is on a coin: <b>move it</b> with the slider' : G.touch === false ? '<b>Click</b> the board to aim · <b>Q/E</b> fine aim · <b>↑↓</b> or wheel = power · <b>Space</b> shoots' : '<b>Touch the board</b> where you want to hit · set <b>power</b> · press <b>SHOOT</b>'; }
  else if (myTurn() && !G.paused) { h.style.display = 'block'; h.innerHTML = pw >= 0 ? `Power <b>${Math.round(pw * 100)}%</b> · let go to shoot` : !strikerFree() ? '⚠ The striker is on a coin: <b>slide it</b> left or right' : G.touch === false ? '<b>Drag the striker</b> ↔ (or ← →) · then <b>pull back</b> on the board and release' : '<b>Drag the striker</b> ↔ to place it · then <b>pull back</b> anywhere and let go'; }
  else h.style.display = 'none';
}
let last = performance.now();
function frame(now) { const dt = Math.min(0.05, (now - last) / 1000); last = now; update(dt); if (G.mode === 'play') followSeat(dt); if (G.mode === 'menu') { cam.position.set(Math.sin(now / 6000) * 30, 95, 62); cam.lookAt(0, 0, 0); } const pw = drawAim(now); hud(pw); renderer.render(scene, cam); requestAnimationFrame(frame); }
// show a tidy board behind the menu
G.ps = layout(); G.striker = piece('s', 0, -P.BASE_Y); G.ps.push(G.striker); syncMeshes(); for (const p of G.ps) { const m = meshes.get(p.id); m.position.set(p.x, 0, -p.y); }
requestAnimationFrame(frame);
window.__cr = { undoShot, get muted() { return A.muted; }, DRY_NUDGE, DRY_LIMIT, nudgeAim, pocketFx, G, P, easyShoot, setPw, aiPlanForTest: () => aiPlan(), cam, layoutCam, stepSim, layout, clonePieces, anyMoving, newGame, shoot, startTurn, movingDone, coinsLeft, predict, setPause, toMenu, sim: (n) => { for (let i = 0; i < n; i++) update(1 / 60); } };
