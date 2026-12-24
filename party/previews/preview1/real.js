// Who's Real? Everybody looks the same and walks the same. Some are people (or computer players), the others only a crowd. Find the real ones, stay unseen.
export const HALF = [15, 9], SPEED = 2.3, REACH = 1.75, CROWD = 34, THIN = 20, EVERY = 2.3, TRIES = 3, LONG = 175;
/** what stands in the way: [x, z, radius, kind] */
export const BLOCKS = [[0, 0, 1.9, 'well'], [-9, -4.6, 1.45, 'stall'], [-3.2, -5.4, 1.45, 'stall'], [4.6, -5.2, 1.45, 'stall'], [10, -3.6, 1.45, 'stall'], [-10.2, 3.6, 1.45, 'stall'], [-4.6, 5.2, 1.45, 'stall'], [5.4, 4.8, 1.45, 'stall'], [10.8, 4.4, 1.1, 'tree'], [-13, -0.6, 1, 'tree'], [13.2, 0.6, 1, 'tree']];
const { hypot, abs, min, max, PI, sin, cos, atan2, round, exp } = Math, D8 = PI / 4, turn = (a, b) => abs(atan2(sin(a - b), cos(a - b)));
/** everybody walks in one of eight directions and at one speed, so that keys, finger and crowd look alike. -1 = stand */
export const eight = (x, z) => hypot(x, z) < 0.35 ? -1 : (round(atan2(x, z) / D8) + 8) % 8;
const free = (x, z, r = 0.7) => abs(x) < HALF[0] - 0.4 && abs(z) < HALF[1] - 0.4 && BLOCKS.every(b => hypot(b[0] - x, b[1] - z) > b[2] + r), spot = rnd => { for (;;) { const x = (rnd() * 2 - 1) * (HALF[0] - 0.6), z = (rnd() * 2 - 1) * (HALF[1] - 0.6); if (free(x, z)) return [x, z]; } };
export function create(list, rnd) {
  const w = { game: 'real', t: -3.5, ev: [], over: null, chars: [], seats: [], thin: 0, last: false }; for (let i = 0; i < CROWD + list.length; i++) { const [x, z] = spot(rnd); w.chars.push({ id: i, x, z, face: (rnd() * 8 | 0) * D8, d: -1, seat: -1, gone: 0, down: 0, swing: 0, odd: 0, still: 0, since: 9, stuck: 0, legs: [], wait: rnd() * 3 }); }
  list.forEach((s, i) => { w.chars[i].seat = i; w.seats.push({ ...s, alive: true, c: i, tries: TRIES, finds: 0, cd: 0, place: 0 }); }); return w;
}
/** one more person than computer players: somebody of the crowd becomes real */
export function extra(w, name) { const c = w.chars.find(c => c.seat < 0 && !c.gone && !c.down); if (!c || w.last) return -1; c.seat = w.seats.length; w.seats.push({ name, who: null, alive: true, c: c.id, tries: TRIES, finds: 0, cd: 0, place: 0 }); return c.seat; }
/** how the crowd walks: some straight pieces, a rest, sometimes a change of mind */
function stroll(w, c, dt, rnd) {
  if (c.wait > 0) { c.wait -= dt; return -1; } if (!c.legs.length) { const [x, z] = spot(rnd), dx = x - c.x, dz = z - c.z, q = min(abs(dx), abs(dz)), L = [[eight(Math.sign(dx), Math.sign(dz)), q * 1.414], abs(dx) > abs(dz) ? [dx > 0 ? 2 : 6, abs(dx) - q] : [dz > 0 ? 0 : 4, abs(dz) - q]]; if (rnd() < 0.5) L.reverse(); if (rnd() < 0.3) L[1][1] *= rnd(); c.legs = L.filter(l => l[1] > 0.5); if (!c.legs.length) { c.wait = 0.5; return -1; } }
  if (rnd() < dt * 0.09) { c.legs = []; if (rnd() < 0.4) c.wait = rnd(); return c.d; }   // changes the mind in the middle of the way, as people do
  const l = c.legs[0]; l[1] -= SPEED * dt; if (l[1] <= 0 || c.stuck > 0.35) { c.legs.shift(); c.stuck = 0; if (!c.legs.length && rnd() < 0.8) c.wait = 0.4 + rnd() * rnd() * 4; else if (rnd() < 0.18) c.wait = 0.3 + rnd(); } return l[0];
}
/** whom a hit would meet now */
export function target(w, c) { let b = null, bd = REACH; for (const o of w.chars) { if (o === c || o.gone || o.down > 0) continue; const dx = o.x - c.x, dz = o.z - c.z, d = hypot(dx, dz) + (d2(dx, dz) ? turn(atan2(dx, dz), c.face) * 0.35 : 0); if (d < bd) { bd = d; b = o; } } return b; } const d2 = (x, z) => x || z;
export function step(w, inp, dt, rnd) {
  w.t += dt; const go = w.t >= 0; let crowd = 0; if (go && w.t - dt < 0) w.ev.push({ k: 'go' });
  for (const c of w.chars) {
    if (c.gone) { c.gone += dt; continue; } if (c.seat < 0) crowd++; if (c.swing > 0) c.swing -= dt; c.odd *= exp(-dt / 6); if (c.down > 0) { c.down -= dt; c.d = -1; continue; } const s = w.seats[c.seat], i = s && inp[c.seat]; let d = -1; if (s && s.who !== null) d = i ? eight(i.mx || 0, i.mz || 0) : -1; else if (s && i && i.d !== undefined) d = i.d; else d = stroll(w, c, dt, rnd); if (!go && s && s.who !== null) d = stroll(w, c, dt, rnd);
    // what anybody could notice: sharp turns, stopping at once, standing for long, walking against a wall
    if (d !== c.d) { if (d >= 0 && c.d >= 0) c.odd += turn(d * D8, c.d * D8) > 1.2 ? 0.2 : 0.08; else if (c.since < 0.45) c.odd += 0.12; c.since = 0; } c.since += dt; c.still = d < 0 ? c.still + dt : 0; if (c.still > 7) c.odd += 0.15 * dt; c.d = d;
    if (d >= 0) { const v = SPEED * (w.last ? 2 : 1), ox = c.x, oz = c.z; c.face = d * D8; c.x += sin(c.face) * v * dt; c.z += cos(c.face) * v * dt; for (const b of BLOCKS) { const dx = c.x - b[0], dz = c.z - b[1], r = hypot(dx, dz), R = b[2] + 0.4; if (r < R) { c.x = b[0] + dx / (r || 1) * R; c.z = b[1] + dz / (r || 1) * R; } } c.x = max(-HALF[0], min(HALF[0], c.x)); c.z = max(-HALF[1], min(HALF[1], c.z)); if (hypot(c.x - ox, c.z - oz) < v * dt * 0.55) { c.stuck += dt; if (c.stuck > 0.9) c.odd += 0.4 * dt; } else c.stuck = max(0, c.stuck - dt * 2); }
    if (s) { s.cd = max(0, s.cd - dt); if (go && i?.act && s.cd <= 0 && (s.tries > 0 || w.last)) hit(w, s, c, rnd); }
  }
  if (!go) return; if (!w.last && w.t > THIN && (w.thin -= dt) <= 0) { w.thin = EVERY; const L = w.chars.filter(c => c.seat < 0 && !c.gone && c.down <= 0); if (L.length) { const c = L[rnd() * L.length | 0]; c.gone = 0.01; w.ev.push({ k: 'home', c: c.id, x: c.x, z: c.z }); } } if (!w.last && !crowd) { w.last = true; w.ev.push({ k: 'last' }); }
  const A = w.seats.filter(s => s.alive); if (A.length < 2) end(w, A[0] ? w.seats.indexOf(A[0]) : -1); else if (w.t > LONG) { A.sort((a, b) => b.finds - a.finds); A.forEach((s, i) => { s.place = i + 1; }); end(w, w.seats.indexOf(A[0])); }
}
function end(w, i) { w.over = { win: i }; if (w.seats[i]) w.seats[i].place = 1; }
function hit(w, s, c, rnd) {
  const o = target(w, c); s.cd = 0.9; c.swing = 0.45; c.odd += 2.6; if (o) c.face = atan2(o.x - c.x, o.z - c.z); const at = { x: c.x, z: c.z, by: c.seat, c: c.id }; if (!o) { w.ev.push({ k: 'miss', ...at }); return; } const q = w.seats[o.seat];
  if (!q) { if (!w.last) s.tries--; o.down = 2.6; o.legs = []; o.wait = 0.5; w.ev.push({ k: 'wrong', ...at, o: o.id }); return; } q.place = w.seats.reduce((a, x) => a + x.alive, 0); q.alive = false; o.gone = 0.01; s.finds++; s.tries = min(TRIES, s.tries + 1); w.ev.push({ k: 'found', ...at, o: o.id, s: o.seat, ox: o.x, oz: o.z });
}
/** a computer player: strolls like the crowd, watches, and goes after whoever behaves oddly. It sees only what a person could see */
export function think(w, i, rnd, level) {
  const s = w.seats[i], c = w.chars[s.c], a = s.ai ||= { look: 5 + rnd() * 6, t: null, hunt: 0, pause: 0 }; if (w.t < 0 || c.down > 0) return {}; const toward = (o, away) => eight((o.x - c.x) * (away ? -1 : 1), (o.z - c.z) * (away ? -1 : 1));
  if (w.last) { let b = null, bd = 99; for (const o of w.chars) if (o !== c && !o.gone) { const d = hypot(o.x - c.x, o.z - c.z); if (d < bd) { bd = d; b = o; } } if (!b) return {}; if (s.cd > 0.2) return { d: toward(b, true) }; return { d: toward(b), act: bd < 1.35 && rnd() < 0.12 + 0.1 * level }; }
  if (a.t) { const o = w.chars[a.t.id]; a.hunt -= 1 / 30; if (o.gone || o.down > 0 || a.hunt < 0) { a.t = null; a.look = 2 + rnd() * 3; } else { const d = hypot(o.x - c.x, o.z - c.z); if (d < 1.3) { if ((a.pause -= 1 / 30) < 0 && target(w, c) === o) { a.t = null; a.look = 7 + rnd() * 8; return { d: -1, act: true }; } return { d: d > 0.8 ? toward(o) : -1 }; } if ((a.keep = (a.keep || 0) - 1 / 30) < 0) { a.keep = 0.45 + rnd() * 0.5; a.d = toward(o); } return { d: a.d }; } }
  if ((a.look -= 1 / 30) < 0 && s.tries > 0) { a.look = 0.8 + rnd() * 1.4; let b = null, bs = 1.27 - level * 0.4 - min(0.6, w.t * 0.007); for (const o of w.chars) { if (o === c || o.gone || o.down > 0) continue; const d = hypot(o.x - c.x, o.z - c.z); if (d > 9) continue; const v = o.odd * (0.5 + rnd() * 0.6) + rnd() * rnd() * 0.75 - d * 0.03; if (v > bs) { bs = v; b = o; } } if (b && (s.tries > 1 || rnd() < 0.4)) { a.t = { id: b.id }; a.hunt = 5 + rnd() * 4; a.pause = 0.15 + rnd() * (0.7 - level * 0.4); a.keep = 0; } } return {};
}
