// Carrom 3D (Depth Arcade): you (white, bottom) vs the computer (black, top). 2D circle physics, 3D look.
// The AI tries many candidate shots in a private copy of the physics and plays the best one.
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
const G = { queenPending: [false, false], queenCovered: [false, false], mode: 'menu', ps: [], striker: null, turn: 0, phase: 'idle', skill: 0.75, score: [0, 0], queen: { owner: -1, state: 'board' }, msg: '', msgT: 0, drag: null, shotLog: null, over: false, aiBusy: false };
const meshes = new Map();
const names = ['You', 'Computer'], kinds = ['w', 'b'];
function syncMeshes() {
  for (const p of G.ps) { let m = meshes.get(p.id); if (!m) { m = makeMesh(p); meshes.set(p.id, m); } }
}
function newGame() {
  for (const m of meshes.values()) scene.remove(m); meshes.clear(); nextId = 1;
  G.ps = layout(); G.striker = piece('s', 0, -P.BASE_Y); G.ps.push(G.striker); G.striker.inPlay = true;
  G.turn = 0; G.phase = 'place'; G.over = false; G.queen = { owner: -1, state: 'board' }; G.queenPending = [false, false]; G.queenCovered = [false, false]; G.skill = +$('skill').value;
  syncMeshes(); G.mode = 'play'; $('menu').style.display = 'none'; $('score').style.display = 'block'; startTurn();
}
const own = (k, t) => kinds[t] === k;
const coinsLeft = t => G.ps.filter(p => p.kind === kinds[t] && p.inPlay).length;
function startTurn() {
  const s = G.striker; s.vx = s.vy = 0; s.inPlay = true; s.sink = 0; s.y = (G.turn === 0 ? -1 : 1) * P.BASE_Y; s.x = 0;
  // never start overlapping a coin on the baseline: nudge sideways
  for (let tries = 0; tries < 60 && G.ps.some(p => p !== s && p.inPlay && Math.hypot(p.x - s.x, p.y - s.y) < p.r + s.r + 0.05); tries++) s.x = (tries % 2 ? 1 : -1) * Math.ceil(tries / 2) * 1.5;
  G.phase = G.turn === 0 ? 'place' : 'ai'; $('slider').style.display = G.turn === 0 && TOUCH !== null ? 'block' : 'none'; $('pos').value = clamp(s.x / 27 * 1000, -1000, 1000);
  if (G.turn === 1) { say('Computer is thinking…', 1.2); G.aiBusy = true; setTimeout(aiPlan, 400); } else say(G.queenPending[0] ? 'Cover the queen: pocket one of your coins' : 'Your turn', 1.4);
}
function say(t, s = 2) { G.msg = t; G.msgT = s; }
function shoot(vx, vy) { const s = G.striker; s.vx = vx; s.vy = vy; G.phase = 'moving'; G.shotLog = { pocketed: [], striker: false, own: 0 }; $('slider').style.display = 'none'; if (A.ctx) blip(260, 0.08, 0.14, 'lp'); }
function movingDone() {
  const t = G.turn, log = G.shotLog, k = kinds[t], opp = 1 - t; let foul = false, again = false, msgs = [];
  const returnCoin = (kind) => { const c = G.ps.find(p => p.kind === kind && !p.inPlay); if (!c) return false; placeFree(c, 0, 0); c.inPlay = true; c.sink = 0; c.vx = c.vy = 0; return true; };
  const qNow = log.pocketed.some(p => p.kind === 'q'), ownNow = log.pocketed.filter(p => p.kind === k).length;
  for (const p of log.pocketed) { if (p.kind === 's') foul = true; else if (p.kind === k) again = true; else if (p.kind !== 'q') msgs.push('Opponent coin'); }
  const queenBack = () => { const q = G.ps.find(p => p.kind === 'q'); placeFree(q, 0, 0); q.inPlay = true; q.sink = 0; q.vx = q.vy = 0; G.queenPending[t] = false; };
  if (qNow && !foul) { if (ownNow > 0) { G.queenCovered[t] = true; G.queenPending[t] = false; msgs.push('Queen covered!'); } else { G.queenPending[t] = true; again = true; msgs.push('Queen! Now cover it'); } }
  else if (G.queenPending[t] && !foul) { if (ownNow > 0) { G.queenCovered[t] = true; G.queenPending[t] = false; msgs.push('Queen covered!'); } else { queenBack(); msgs.push('Queen not covered — back to the centre'); } }
  if (foul) { again = false; if (qNow || G.queenPending[t]) queenBack(); msgs.push(returnCoin(k) ? 'Foul! A coin returns' : 'Foul!'); }
  if (coinsLeft(t) === 0 && !G.queenCovered[t] && !foul) { if (returnCoin(k)) msgs.push('Pocket the queen first! A coin returns'); again = false; }
  G.score = [9 - coinsLeft(0), 9 - coinsLeft(1)];
  if (coinsLeft(t) === 0 && G.queenCovered[t]) { G.over = true; endGame(t); return; }
  if (coinsLeft(opp) === 0 && G.queenCovered[opp]) { G.over = true; endGame(opp); return; }
  if (msgs.length) say(msgs.join(' · '), 2.2);
  if (!again) G.turn = opp;
  setTimeout(startTurn, 700);
}
function placeFree(p, x, y) { const free = (px, py) => G.ps.every(o => o === p || !o.inPlay || Math.hypot(o.x - px, o.y - py) > o.r + p.r + 0.05); if (free(x, y)) { p.x = x; p.y = y; return; } for (let r = 0.4; r < 30; r += 0.4) for (let a = 0; a < 6.283; a += 0.35) { const px = x + Math.cos(a) * r, py = y + Math.sin(a) * r; if (free(px, py)) { p.x = px; p.y = py; return; } } p.x = x; p.y = y; }
function endGame(w) { G.phase = 'over'; const m = $('msg'); m.style.display = 'block'; m.innerHTML = (w === 0 ? 'YOU WIN! 🎉' : 'Computer wins') + '<br><button id="again" style="margin-top:10px">PLAY AGAIN</button>'; $('again').onclick = () => { m.style.display = 'none'; $('menu').style.display = 'flex'; $('score').style.display = 'none'; G.mode = 'menu'; }; G.msgT = 0; }

// ───────────────────────── AI: simulate candidate shots and play the best
function aiPlan() {
  const sk = G.skill, base = clonePieces(G.ps), sIdx = base.findIndex(p => p.kind === 's'), mine = base.filter(p => p.kind === 'b' && p.inPlay), cands = [];
  const targets = [...mine]; if (G.queenCovered[1] === false && !G.queenPending[1]) targets.push(...base.filter(p => p.kind === 'q' && p.inPlay));
  if (G.queenPending[1]) { /* must cover: only own coins */ }
  for (const c of targets) for (const [px, py] of POCKETS) {
    const dx = px - c.x, dy = py - c.y, d = Math.hypot(dx, dy) || 1, gx = c.x - dx / d * (c.r + P.STRIKER_R), gy = c.y - dy / d * (c.r + P.STRIKER_R);
    for (let sx = -26; sx <= 26; sx += 4.3) { const a = Math.atan2(gy - P.BASE_Y, gx - sx); if (gy < P.BASE_Y - 3 && Math.abs(Math.cos(a)) < 0.9) cands.push({ sx, a, c, pw: rnd(0.55, 1) }); }
  }
  for (let i = 0; i < 14; i++) cands.push({ sx: rnd(-26, 26), a: Math.atan2(rnd(-20, 5) - P.BASE_Y, rnd(-30, 30)), c: null, pw: rnd(0.6, 1) });   // random fallback shots
  cands.sort(() => Math.random() - 0.5); const take = Math.min(cands.length, Math.round(70 + 90 * sk)), res = []; let i = 0;
  const work = () => {
    const end = Math.min(take, i + 8);
    for (; i < end; i++) {
      const cd = cands[i], ps = clonePieces(base), s = ps[sIdx]; s.x = cd.sx; s.y = P.BASE_Y; if (ps.some(p => p !== s && p.inPlay && Math.hypot(p.x - s.x, p.y - s.y) < p.r + s.r)) continue;
      const aim = cd.a + rnd(-1, 1) * (1 - sk) * 0.05, v = 60 + cd.pw * 80; s.vx = Math.cos(aim) * v; s.vy = Math.sin(aim) * v;
      const out = []; for (let k = 0; k < 14; k++) { out.push(...stepSim(ps, 240)); if (!anyMoving(ps)) break; }
      let score = 0, ownP = 0; for (const p of out) { if (p.kind === 's') score -= 40; else if (p.kind === 'b') { score += 10; ownP++; } else if (p.kind === 'w') score -= 7; else if (p.kind === 'q') score += G.queenPending[1] ? -2 : 6; }
      if (G.queenPending[1] && ownP === 0) score -= 8; score += rnd(0, 1.5) * (1 - sk) * 6; res.push({ score, sx: cd.sx, aim, v });
    }
    if (i < take) { setTimeout(work, 0); return; }
    res.sort((a, b) => b.score - a.score); const pick = res[Math.min(res.length - 1, Math.floor(Math.random() * (1 - sk) * 5))] || { sx: 0, aim: Math.PI / 2 * -1 - 0.3, v: 100 };
    const s = G.striker; s.x = pick.sx; s.y = P.BASE_Y; G.aiBusy = false; setTimeout(() => shoot(Math.cos(pick.aim) * pick.v, Math.sin(pick.aim) * pick.v), 500);
  };
  work();
}

// ───────────────────────── input (slider places the striker; drag back to aim, release to shoot)
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -1), hit = new THREE.Vector3();
function boardPoint(e) { ndc.set(e.clientX / innerWidth * 2 - 1, -(e.clientY / innerHeight) * 2 + 1); ray.setFromCamera(ndc, cam); return ray.ray.intersectPlane(plane, hit) ? { x: hit.x, y: -hit.z } : null; }
$('pos').addEventListener('input', e => { if (G.phase !== 'place') return; const s = G.striker; let x = +e.target.value / 1000 * 27; s.x = x; });
canvas.addEventListener('pointerdown', e => { if (G.phase !== 'place' || G.mode !== 'play') return; audioInit(); const b = boardPoint(e); if (!b) return; G.drag = { sx: e.clientX, sy: e.clientY, b0: b, cur: b, id: e.pointerId }; canvas.setPointerCapture(e.pointerId); });
canvas.addEventListener('pointermove', e => { if (!G.drag || e.pointerId !== G.drag.id) return; G.drag.cx = e.clientX; G.drag.cy = e.clientY; });
const release = e => {
  if (!G.drag || e.pointerId !== G.drag.id) return; const d = G.drag; G.drag = null; if (G.phase !== 'place') return;
  const dx = (e.clientX - d.sx), dy = (e.clientY - d.sy), len = Math.hypot(dx, dy), scale = Math.min(innerWidth, innerHeight) * 0.35, pw = clamp(len / scale, 0, 1);
  if (pw < 0.07) return; const b1 = boardPoint(e), s = G.striker; if (!b1) return;
  const ax = d.b0.x - b1.x, ay = d.b0.y - b1.y, al = Math.hypot(ax, ay) || 1; shoot(ax / al * (30 + pw * 120), ay / al * (30 + pw * 120));
};
canvas.addEventListener('pointerup', release); canvas.addEventListener('pointercancel', () => { G.drag = null; });
addEventListener('keydown', e => { if (G.phase === 'place') { if (e.code === 'ArrowLeft') { G.striker.x = clamp(G.striker.x - 1.2, -27, 27); $('pos').value = G.striker.x / 27 * 1000; } if (e.code === 'ArrowRight') { G.striker.x = clamp(G.striker.x + 1.2, -27, 27); $('pos').value = G.striker.x / 27 * 1000; } } });
const A = { ctx: null, noise: null };
function audioInit() { if (A.ctx) { A.ctx.resume(); return; } try { A.ctx = new (window.AudioContext || window.webkitAudioContext)(); const b = A.ctx.createBuffer(1, A.ctx.sampleRate, A.ctx.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; A.noise = b; } catch { /* */ } }
function blip(f, dur, vol, type = 'bp') { if (!A.ctx) return; const c = A.ctx, s = c.createBufferSource(), fl = c.createBiquadFilter(), g = c.createGain(); s.buffer = A.noise; fl.type = type === 'bp' ? 'bandpass' : 'lowpass'; fl.frequency.value = f; g.gain.setValueAtTime(vol, c.currentTime); g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + dur); s.connect(fl); fl.connect(g); g.connect(c.destination); s.start(); s.stop(c.currentTime + dur); }
let lastClack = 0; blipHook = (k) => { const n = performance.now(); if (n - lastClack > 40 && k > 0.05) { lastClack = n; blip(2200 + Math.random() * 600, 0.04, 0.05 + k * 0.12); } };
$('play').onclick = () => { audioInit(); newGame(); };

// ───────────────────────── update / render
let acc = 0, wasMoving = false;
function update(dt) {
  if (G.mode !== 'play') return;
  if (G.phase === 'moving') {
    acc += dt; let steps = Math.min(Math.round(acc / P.DT), 40); acc -= steps * P.DT;
    const out = stepSim(G.ps, steps); for (const p of out) { G.shotLog.pocketed.push(p); blip(500, 0.25, 0.12, 'lp'); }
    if (!anyMoving(G.ps)) { G.phase = 'settle'; setTimeout(movingDone, 350); }
  } else acc = 0;
  for (const p of G.ps) { const m = meshes.get(p.id); if (!m) continue; if (p.inPlay) { m.visible = true; m.position.set(p.x, 0, -p.y); m.scale.setScalar(1); } else if (p.sink > 0) { p.sink = Math.max(0, p.sink - dt * 2.2); m.visible = p.sink > 0.02 || true; m.position.y = -1.6 * (1 - p.sink); m.scale.setScalar(Math.max(0.01, p.sink)); if (p.sink <= 0.02) m.visible = false; } else m.visible = false; }
  const s = G.striker; if (s && !s.inPlay && G.phase !== 'moving' && G.phase !== 'settle') { /* placed again in startTurn */ }
  G.msgT -= dt;
}
function layoutCam() { const a = innerWidth / innerHeight; const need = 52 / Math.min(1, a * 1.12); const dist = need / Math.tan(cam.fov * Math.PI / 360) * 0.5 + 40; cam.position.set(0, dist * 0.82, dist * 0.55 + 6); cam.lookAt(0, 0, 2); }
function resize() { renderer.setSize(innerWidth, innerHeight, false); cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix(); layoutCam(); }
addEventListener('resize', resize); resize();
// aim guide (line + dots) drawn with a THREE.Line
const guide = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]), new THREE.LineDashedMaterial({ color: 0xfff2c0, dashSize: 1.4, gapSize: 1, transparent: true, opacity: 0.9 })); guide.visible = false; guide.frustumCulled = false; scene.add(guide);
function drawGuide() {
  guide.visible = false; if (!G.drag || G.phase !== 'place' || G.drag.cx === undefined) return;
  const d = G.drag, dx = d.cx - d.sx, dy = d.cy - d.sy, len = Math.hypot(dx, dy); if (len < 6) return; const cur = boardPoint({ clientX: d.cx, clientY: d.cy }); if (!cur) return;
  const ax = d.b0.x - cur.x, ay = d.b0.y - cur.y, al = Math.hypot(ax, ay) || 1, s = G.striker, L = 30 + Math.min(1, len / (Math.min(innerWidth, innerHeight) * 0.35)) * 28;
  guide.geometry.setFromPoints([new THREE.Vector3(s.x, 1.4, -s.y), new THREE.Vector3(s.x + ax / al * L, 1.4, -(s.y + ay / al * L))]); guide.computeLineDistances(); guide.visible = true;
}
function hud() {
  const sc = G.score; $('score').innerHTML = `⚪ You ${sc[0]}/9${G.queenCovered[0] ? ' 👑' : G.queenPending[0] ? ' (queen: cover!)' : ''} &nbsp;|&nbsp; ⚫ Computer ${sc[1]}/9${G.queenCovered[1] ? ' 👑' : ''} &nbsp;·&nbsp; ${G.over ? 'game over' : G.turn === 0 ? 'your turn' : 'computer'}`;
  if (G.phase !== 'over') { const m = $('msg'); m.style.display = G.msgT > 0 ? 'block' : 'none'; if (G.msgT > 0) m.textContent = G.msg; }
}
let last = performance.now();
function frame(now) { const dt = Math.min(0.05, (now - last) / 1000); last = now; update(dt); if (G.mode === 'menu') { cam.position.set(Math.sin(now / 6000) * 30, 95, 62); cam.lookAt(0, 0, 0); } else layoutCam(); drawGuide(); hud(); renderer.render(scene, cam); requestAnimationFrame(frame); }
// show a tidy board behind the menu
G.ps = layout(); G.striker = piece('s', 0, -P.BASE_Y); G.ps.push(G.striker); syncMeshes(); for (const p of G.ps) { const m = meshes.get(p.id); m.position.set(p.x, 0, -p.y); }
requestAnimationFrame(frame);
window.__cr = { G, P, stepSim, layout, clonePieces, anyMoving, newGame, shoot, startTurn, sim: (n) => { for (let i = 0; i < n; i++) update(1 / 60); } };
