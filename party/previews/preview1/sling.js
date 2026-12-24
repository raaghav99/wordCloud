// Slingshot Island: everybody aims in secret, all fly at the same moment, whoever leaves the island is out. The island gets smaller every time.
export const RAD = 0.8, FAST = 14.5, STOP = 7.5, AIM = 7;
const { hypot, sin, cos, atan2, PI, min, max } = Math;
export function create(list, rnd) { const n = list.length, R = 7 + n * 0.42, a0 = rnd() * 6.28; return { game: 'sling', t: -1.5, ev: [], over: null, R, R0: R, R1: R, phase: 'aim', left: AIM, turn: 1, seats: list.map((s, i) => { const a = a0 + i / n * PI * 2, r = n > 14 && i % 2 ? R * 0.42 : R * 0.68; return { ...s, alive: true, x: sin(a) * r, z: cos(a) * r, vx: 0, vz: 0, face: a + PI, ax: 0, az: 0, lock: false, fall: 0, place: 0, knock: -1, outs: 0 }; }) }; }
function roll(L, R, dt, hit) {
  for (let k = 0; k < 3; k++) { const h = dt / 3; for (const s of L) { if (s.fall) continue; const v = hypot(s.vx, s.vz); if (v > 0) { const q = max(0, v - STOP * h) / v; s.vx *= q; s.vz *= q; } s.x += s.vx * h; s.z += s.vz * h; }
    for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) { const a = L[i], b = L[j]; if (a.fall || b.fall) continue; const dx = b.x - a.x, dz = b.z - a.z, d = hypot(dx, dz) || 0.01, o = RAD * 2 - d; if (o <= 0) continue; const nx = dx / d, nz = dz / d; a.x -= nx * o / 2; a.z -= nz * o / 2; b.x += nx * o / 2; b.z += nz * o / 2; const v = (a.vx - b.vx) * nx + (a.vz - b.vz) * nz; if (v <= 0) continue; const f = v * 1.02; a.vx -= f * nx; a.vz -= f * nz; b.vx += f * nx; b.vz += f * nz; if (hit) hit(a, b, v); } for (const s of L) if (!s.fall && hypot(s.x, s.z) > R + 0.15) { s.fall = 0.01; } }
}
export function step(w, inp, dt) {
  w.t += dt; const go = w.t >= 0, S = w.seats, A = S.filter(s => s.alive); if (go && w.t - dt < 0) w.ev.push({ k: 'go' }); for (const s of S) if (s.fall) s.fall += dt; w.R += (w.R1 - w.R) * min(1, dt * 5);
  if (w.phase === 'aim') {
    if (!go) return; w.left -= dt; S.forEach((s, i) => { const q = inp[i]; if (!s.alive || !q || s.lock) return; if (q.ax !== undefined) { const l = hypot(q.ax, q.az), k = l > 1 ? 1 / l : 1; s.ax = q.ax * k; s.az = q.az * k; if (l > 0.08) s.face = atan2(s.ax, s.az); } if (q.act) { s.lock = true; w.ev.push({ k: 'lock', s: i }); } });
    const P = A.filter(s => s.who !== null); if (P.every(s => s.lock) && w.left > 0.7 && A.every(s => s.lock || s.who === null)) w.left = P.length ? 0.7 : min(w.left, 1.6); if (w.left > 0) return;
    for (const s of A) { s.vx = s.ax * FAST; s.vz = s.az * FAST; s.knock = -1; } w.phase = 'fly'; w.left = 4; w.ev.push({ k: 'launch' }); return;
  }
  const was = A.filter(s => !s.fall); roll(A, w.phase === 'fly' ? w.R1 : w.R, dt, (a, b, v) => { a.knock = S.indexOf(b); b.knock = S.indexOf(a); if (v > 1.5) w.ev.push({ k: 'bump', x: (a.x + b.x) / 2, z: (a.z + b.z) / 2, v }); });
  for (const s of was) if (s.fall) { s.alive = false; const by = S[s.knock]; if (by) by.outs++; w.ev.push({ k: 'splash', s: S.indexOf(s), by: s.knock, x: s.x, z: s.z }); } const now = S.filter(s => s.alive); for (const s of was) if (!s.alive) s.place = now.length + 1; w.left -= dt; const calm = now.every(s => hypot(s.vx, s.vz) < 0.2);
  if (now.length < 2 && (calm || w.left < 0 || !now.length)) { let win = now[0]; if (!win) { win = was.reduce((a, s) => hypot(s.x, s.z) < hypot(a.x, a.z) ? s : a); } win.place = 1; w.over = { win: S.indexOf(win) }; return; }
  if (w.phase === 'fly' && (calm || w.left < 0)) { for (const s of now) s.vx = s.vz = 0; w.R1 *= 0.86; w.phase = 'shrink'; w.left = 0.9; w.ev.push({ k: 'shrink' }); } else if (w.phase === 'shrink' && w.left < 0) { w.R = w.R1; w.phase = 'aim'; w.turn++; w.left = AIM; for (const s of now) { s.ax = s.az = 0; s.lock = false; s.ai = null; } w.ev.push({ k: 'aim' }); }
}
/** a computer player tries some shots in its head (as if the others stood still) and takes a good one */
export function think(w, i, rnd, level) {
  const s = w.seats[i]; if (w.phase !== 'aim' || w.t < 0) return null; if (!s.ai) { const O = w.seats.filter(o => o.alive), R = w.R1, next = R * 0.86; let b = [-1e9, 0, 0]; for (let k = 0; k < 6 + level * 12; k++) { const o = O[rnd() * O.length | 0], a = o === s || k % 4 === 3 ? atan2(-s.x, -s.z) + (rnd() - 0.5) * 2 : atan2(o.x - s.x, o.z - s.z) + (rnd() - 0.5) * 0.3, p = 0.35 + rnd() * 0.65, L = O.map(q => ({ x: q.x, z: q.z, vx: 0, vz: 0, fall: 0 })), me = L[O.indexOf(s)]; me.vx = sin(a) * p * FAST; me.vz = cos(a) * p * FAST; for (let t = 0; t < 26; t++) roll(L, R, 0.075); let v = me.fall ? -4 : hypot(me.x, me.z) > next ? -3 : 1.2 - hypot(me.x, me.z) / R; for (const q of L) if (q !== me) v += q.fall ? 1.6 : hypot(q.x, q.z) > next ? 1 : 0; if (v > b[0]) b = [v, a, p]; } s.ai = { wait: 0.8 + rnd() * 3.5, a: b[1] + (rnd() - 0.5) * (0.42 - level * 0.34), p: b[2] }; }
  if ((s.ai.wait -= 1 / 30) > 0) return null; return { ax: sin(s.ai.a) * s.ai.p, az: cos(s.ai.a) * s.ai.p, act: true };
}
