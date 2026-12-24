// The rules, without any picture: a round island, 2 to 8 castles, the gold in the middle. Only + - * / and roots (exact.js) and its own dice, so that the same start and the same cards
// give the same match in every browser (needed for online later).
import { sin, cos, atan2, hypot } from './exact.js?v=1'; import { CARDS, kind } from './cards.js?v=1';
export const DT = 0.05, RULE = { wGold: 1.6, time: 240, fast: 60, full: 10, start: 5, every: 2.8, castle: 3400, gold: [0, 0, 24000, 38000, 52000, 62000, 72000, 72000, 66000], tower: { dmg: 90, hit: 0.8, r: 7 }, guard: { dmg: 120, hit: 0.5, r: 7.4 } }, LAND = 7.5, NEAR = 2.3, SIDE = 2.4, SIGHT = 5.5, COUNT = 3;
export const RING = [0, 0, 14, 14, 14, 15, 17, 19.5, 22], RC = 1.7, RG = 2;
const PI2 = Math.PI * 2;
/** players: [{ name, deck, bot }] (bot = skill 0..1 or null) */
export function createMatch({ players, seed = 1 }) {
  const n = players.length, R = RING[n], m = { s: seed >>> 0 || 1, n, R, t: -COUNT, f: 0, ids: 0, castles: [], units: [], shots: [], spells: [], gold: { vault: true, own: -1, x: 0, z: 0, rad: RG, hp: RULE.gold[n], cd: 1, b: 1, tw: 1 }, ev: [], over: null, out: 0 };
  m.gold.max = m.gold.hp; m.rnd = () => { m.s = (Math.imul(m.s, 1664525) + 1013904223) >>> 0; m.s ^= m.s >>> 15; m.s >>>= 0; return m.s / 4294967296; };
  players.forEach((p, i) => { const a = i / n * PI2, d = [...p.deck]; for (let k = 7; k > 0; k--) { const j = m.rnd() * (k + 1) | 0; [d[k], d[j]] = [d[j], d[k]]; } m.castles.push({ id: i, own: i, name: p.name, bot: p.bot ?? null, a, x: R * sin(a), z: R * cos(a), sx: sin(a), sz: cos(a), rad: RC, hp: RULE.castle, max: RULE.castle, b: 1, tw: 1, alive: true, gold: 0, energy: RULE.start, hand: d.slice(0, 4), queue: d.slice(4), last: null, cd: 1, by: new Array(n).fill(0), rank: 0, played: 0, outs: 0, hurtT: -99 }); });
  return m;
}
/** the way from a castle to a place: how far to the right of the line to the gold, how far forward */
export const local = (c, x, z) => { const dx = x - c.x, dz = z - c.z; return { side: dx * c.sz - dz * c.sx, front: -(dx * c.sx + dz * c.sz) }; };
/** -1 = to the left neighbour, 1 = to the right one, 0 = to the gold */
export const wayOf = (c, x, z) => { const { side } = local(c, x, z); return side < -SIDE ? -1 : side > SIDE ? 1 : 0; };
export const spotOf = (c, side, front) => ({ x: c.x + side * c.sz - front * c.sx, z: c.z - side * c.sx - front * c.sz });
/** the castle that "left" or "right" means now */
export function neighbour(m, i, dir) { for (let k = 1; k < m.n; k++) { const c = m.castles[((i + dir * k) % m.n + m.n) % m.n]; if (c.alive && c.id !== i) return c; } return null; }
export const costOf = (c, id) => id === 'twin' ? c.last ? CARDS[c.last].c + 1 : 99 : CARDS[id].c;
const real = (c, id) => id === 'twin' ? c.last : id;
/** may this card land here? */
export function may(m, i, id, x, z) {
  const c = m.castles[i], k = CARDS[real(c, id)]; if (!k || !c.alive || hypot(x, z) > m.R + 4.5) return false;
  if (k.spell) return !(k.drops && hypot(x, z) < 6);
  const d = hypot(x - c.x, z - c.z); if (d > LAND || d < NEAR || hypot(x, z) < 5) return false; for (const o of m.castles) if (o.alive && o.id !== i && hypot(x - o.x, z - o.z) < d) return false; return true;
}
/** p plays the card in this place of the hand */
export function playCard(m, p, slot, x, z) {
  const c = m.castles[p], id = c?.hand[slot]; if (!id || m.over || m.t < 0 || !c.alive || !Number.isFinite(x + z)) return false; const cost = costOf(c, id), what = real(c, id); if (c.energy < cost || !may(m, p, id, x, z)) return false;
  c.energy -= cost; c.played++; c.hand[slot] = c.queue.shift(); c.queue.push(id); if (id !== 'twin') c.last = id; const k = CARDS[what]; m.ev.push({ k: 'card', p, id: what, x, z });
  if (k.spell) m.spells.push({ id: what, own: p, x, z, t: k.wait, T: k.wait }); else drop(m, what, p, x, z, wayOf(c, x, z), k.wind || 1); return true;
}
function drop(m, id, own, x, z, dir, born) { const k = kind(id), n = CARDS[id]?.n || 1; for (let i = 0; i < n; i++) { let px = x, pz = z; if (n > 1) { const ring = n > 6 ? i < 5 ? 0.7 : 1.6 : 0.7, a = i / (n > 6 ? i < 5 ? 5 : n - 5 : n) * PI2; px += sin(a) * ring; pz += cos(a) * ring; } add(m, id, k, own, px, pz, dir, born); } }
function add(m, id, k, own, x, z, dir, born) { const u = { id: ++m.ids, card: id, k, own, x, z, rad: k.rad || 0.45, hp: k.hp, max: k.hp, shield: k.shield || 0, dir, born, cd: 0, tgt: null, look: 0, run: 0, slow: 0, stun: 0, life: k.life || 0, next: 1.2, air: !!k.air, b: !k.sp, face: atan2(-x, -z), mv: 0, swing: 0 }; m.units.push(u); return u; }
const tough = u => u.vault ? u.hp > 0 : u.tw ? u.alive : u.hp > 0;
function hurt(m, v, dmg, by, stun = 0) {
  if (!tough(v)) return; if (v.vault) { const g = Math.min(v.hp, dmg); v.hp -= g; if (by >= 0) m.castles[by].gold += g; m.ev.push({ k: 'gold', by, g }); return; }
  if (v.shield > 0) { v.shield = Math.max(0, v.shield - dmg); m.ev.push({ k: 'hit', u: v.id, x: v.x, z: v.z, sh: 1 }); } else v.hp -= dmg;
  if (v.tw) { v.hurtT = m.t; if (by >= 0) v.by[by] += dmg; if (v.hp <= 0) lose(m, v); else m.ev.push({ k: 'castle', p: v.id }); return; }
  if (stun) { v.stun = Math.max(v.stun, stun); v.run = 0; v.cd = Math.max(v.cd, v.k.hit * 0.5); } m.ev.push({ k: 'hit', u: v.id, x: v.x, z: v.z });
}
/** a castle falls: its troops go, its gold goes to whoever hurt it most */
function lose(m, c) {
  c.alive = false; c.hp = 0; c.rank = m.castles.reduce((s, q) => s + (q.alive ? 1 : 0), 0) + 1; let b = -1; c.by.forEach((d, i) => { if (d > 0 && (b < 0 || d > c.by[b]) && m.castles[i].alive) b = i; }); if (b >= 0) { m.castles[b].gold += c.gold; m.castles[b].outs++; }
  m.ev.push({ k: 'out', p: c.id, by: b, g: Math.round(c.gold), x: c.x, z: c.z }); c.gold = 0; m.units = m.units.filter(u => u.own !== c.id); m.shots = m.shots.filter(s => s.own !== c.id); m.spells = m.spells.filter(s => s.own !== c.id); c.energy = 0;
}
/** everything of others that this one could hit */
const canHit = (k, v) => !v.air || !!k.up;
function blow(m, own, k, v, x, z, dmg) {
  if (!k.area) { hurt(m, v, dmg, own); return; } let main = false; for (const u of m.units) if (u.own !== own && u.hp > 0 && canHit(k, u) && hypot(u.x - x, u.z - z) < k.area + u.rad) { hurt(m, u, dmg, own); if (k.slow) u.slow = 2; if (u === v) main = true; }
  if (!main && v.tw && tough(v) && v.own !== own) hurt(m, v, dmg, own);
}
function findTarget(m, u) {
  const k = u.k; let b = null, bd = 1e9; const sight = Math.max(SIGHT, k.r + 0.5);
  for (const v of m.units) if (v.own !== u.own && v.hp > 0 && (k.b ? v.b : canHit(k, v))) { const d = hypot(v.x - u.x, v.z - u.z) - v.rad; if (d < (k.b ? sight + 1.5 : sight) && d < bd) { bd = d; b = v; } }
  for (const c of m.castles) if (c.alive && c.own !== u.own) { const d = hypot(c.x - u.x, c.z - u.z) - c.rad; if (d < sight && d < bd) { bd = d; b = c; } }
  if (k.sp && m.gold.hp > 0) { const d = hypot(u.x, u.z) - RG; if (d < sight && d < bd && u.dir === 0) { bd = d; b = m.gold; } } return b;
}
/** where it walks when nobody is near */
function goal(m, u) { if (u.dir === 0) return m.gold.hp > 0 ? m.gold : neighbour(m, u.own, 1); return neighbour(m, u.own, u.dir) || m.gold; }
/** with few castles the straight line would lead past the guard of the gold: walk around on the ring road */
function road(m, u, g) { const a = atan2(u.x, u.z); let left = (g.a - a) * u.dir; left -= Math.floor(left / PI2) * PI2; if (left < 0.75 || left > PI2 - 0.5) return g; const b = a + u.dir * 0.4, r = m.R * 0.93; return { x: sin(b) * r, z: cos(b) * r, rad: 0 }; }
function moveUnit(m, u) {
  const k = u.k; if (u.born > 0) { u.born -= DT; u.mv = 0; return; } if (u.life) { u.life -= DT; u.hp -= k.hp / k.life * DT; if (u.hp <= 0) return; } if (u.stun > 0) { u.stun -= DT; u.mv = 0; return; }
  const f = u.slow > 0 ? 0.65 : 1; u.slow = Math.max(0, u.slow - DT); u.cd -= DT * f; u.swing = Math.max(0, u.swing - DT); u.mv = 0;
  if (k.makes && (u.next -= DT * f) <= 0) { u.next = k.makes[2]; const a0 = atan2(-u.x, -u.z); for (let i = 0; i < k.makes[1]; i++) { const a = a0 + (i - (k.makes[1] - 1) / 2) * 0.9; add(m, k.makes[0], kind(k.makes[0]), u.own, u.x + sin(a) * 1.3, u.z + cos(a) * 1.3, u.dir, 0.4); } }
  if (!k.dmg) return; let t = u.tgt; if (t && (!tough(t) || hypot(t.x - u.x, t.z - u.z) - t.rad > Math.max(SIGHT, k.r) + 2)) t = u.tgt = null;
  if ((u.look -= DT) <= 0) { u.look = 0.3; const inReach = t && hypot(t.x - u.x, t.z - u.z) - t.rad <= k.r + 0.1; if (!inReach || t.tw) t = u.tgt = findTarget(m, u); } let g = t || (k.sp ? goal(m, u) : null); if (!g) return; if (!t && u.dir && m.n < 5) g = road(m, u, g);
  const dx = g.x - u.x, dz = g.z - u.z, d = hypot(dx, dz) || 1; u.face = atan2(dx, dz);
  if (t && d - t.rad <= k.r + 0.05) { if (u.cd <= 0) { u.cd = k.hit; u.swing = 0.35; const dmg = k.dmg * (k.charge && u.run > 2.6 ? k.charge : 1); u.run = 0; m.ev.push({ k: 'blow', u: u.id, card: u.card, x: u.x, z: u.z }); if (k.shot) m.shots.push({ own: u.own, k, v: t, x: u.x, z: u.z, tx: t.x, tz: t.z, dmg, look: k.shot, up: u.air ? 1.8 : 1, d0: d }); else blow(m, u.own, k, t, k.area > 1.5 ? u.x : t.x, k.area > 1.5 ? u.z : t.z, dmg); } return; }
  if (k.sp) { const s = k.sp * f * DT * (k.charge && u.run > 2.6 ? 1.8 : 1); u.x += dx / d * s; u.z += dz / d * s; u.run += s; u.mv = s / DT; if (u.cd < k.hit * 0.35) u.cd = k.hit * 0.35; }
}
/** nobody stands inside another one, a castle or the sea */
function apart(m) {
  const L = m.units, cell = 2, grid = new Map(), key = (x, z) => (Math.floor(x / cell) + 50) * 101 + Math.floor(z / cell) + 50; for (const u of L) { const q = key(u.x, u.z); let a = grid.get(q); if (!a) grid.set(q, a = []); a.push(u); }
  for (const u of L) { if (!u.k.sp) continue; for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) { const a = grid.get(key(u.x + i * cell, u.z + j * cell)); if (a) for (const v of a) { if (v.id <= u.id && v.k.sp || v === u || v.air !== u.air) continue; const dx = v.x - u.x, dz = v.z - u.z, w = u.rad + v.rad, d2 = dx * dx + dz * dz; if (d2 >= w * w) continue; const d = Math.sqrt(d2) || 0.01, p = (w - d) * 0.5, nx = d2 ? dx / d : sin(u.id), nz = d2 ? dz / d : cos(u.id); if (v.k.sp) { const s = v.k.hp / (v.k.hp + u.k.hp); u.x -= nx * p * s; u.z -= nz * p * s; v.x += nx * p * (1 - s); v.z += nz * p * (1 - s); } else { u.x -= nx * p * 2; u.z -= nz * p * 2; /* and slide along it */ u.x += nz * 0.03; u.z -= nx * 0.03; } } } }
  for (const u of L) { if (!u.k.sp) continue; if (!u.air) { for (const c of [...m.castles, m.gold]) { if (!tough(c)) continue; const dx = u.x - c.x, dz = u.z - c.z, d = hypot(dx, dz) || 0.01, w = c.rad + u.rad * 0.6; if (d < w) { u.x = c.x + dx / d * w + dz / d * 0.05; u.z = c.z + dz / d * w - dx / d * 0.05; } } } const d = hypot(u.x, u.z), e = m.R + 4.5; if (d > e) { u.x *= e / d; u.z *= e / d; } }
}
const SPEED = { arrow: 13, spear: 11, ball: 16, fire: 10, ice: 11, bomb: 7, volley: 10, orb: 9 };
function tower(m, c, T, own) { if ((c.cd -= DT) > 0) return; let b = null, bd = T.r; for (const u of m.units) if (u.own !== own && u.hp > 0 && u.born <= 0) { const d = hypot(u.x - c.x, u.z - c.z) - c.rad; if (d < bd) { bd = d; b = u; } } if (!b) { c.cd = 0.1; return; } c.cd = T.hit; m.shots.push({ own, k: T, v: b, x: c.x, z: c.z, tx: b.x, tz: b.z, dmg: T.dmg, look: 'ball', up: 3, d0: hypot(b.x - c.x, b.z - c.z), tw: 1 }); m.ev.push({ k: 'tower', x: c.x, z: c.z }); }
/** cmds: [{ p, slot, x, z }] in the same order on every side. Returns what happened, for picture and sound */
export function step(m, cmds = []) {
  m.ev = []; if (m.over) return m.ev; const was = m.t; m.t += DT; m.f++; if (m.t < 0) { if (Math.ceil(-m.t) !== Math.ceil(-was)) m.ev.push({ k: 'count', n: Math.ceil(-m.t) }); return m.ev; } if (was < 0) m.ev.push({ k: 'go' });
  const left = RULE.time - m.t, e = DT / RULE.every * (left < RULE.fast ? 2 : 1); if (left < RULE.fast && left + DT >= RULE.fast) m.ev.push({ k: 'fast' }); for (const c of m.castles) if (c.alive) c.energy = Math.min(RULE.full, c.energy + e * (c.bot === null ? 1 : 0.6 + 0.4 * c.bot)); /* a weak computer player gets less energy, the best one as much as a person */ for (const q of cmds) playCard(m, q.p, q.slot, q.x, q.z);
  for (const s of m.spells) if ((s.t -= DT) <= 0) { const k = CARDS[s.id]; m.ev.push({ k: 'spell', id: s.id, own: s.own, x: s.x, z: s.z }); if (k.drops) { let dir = 1, bd = 1e9; const c = m.castles[s.own]; for (const o of m.castles) if (o.alive && o.id !== s.own) { const d = hypot(o.x - s.x, o.z - s.z); if (d < bd) { bd = d; const step = ((o.id - c.id) % m.n + m.n) % m.n; dir = step <= m.n / 2 ? 1 : -1; } } drop(m, k.drops[0], s.own, s.x, s.z, dir, 0.25); } else { for (const u of m.units) if (u.own !== s.own && u.hp > 0 && hypot(u.x - s.x, u.z - s.z) < k.area + u.rad * 0.5) hurt(m, u, k.dmg, s.own, k.stun); for (const c of m.castles) if (c.alive && c.own !== s.own && hypot(c.x - s.x, c.z - s.z) < k.area + c.rad * 0.6) hurt(m, c, k.dmg * 0.35, s.own); } } m.spells = m.spells.filter(s => s.t > 0);
  for (const u of m.units.slice()) if (u.hp > 0) moveUnit(m, u); apart(m);
  for (const s of m.shots) { if (tough(s.v)) { s.tx = s.v.x; s.tz = s.v.z; } const dx = s.tx - s.x, dz = s.tz - s.z, d = hypot(dx, dz), v = (s.tw ? 15 : SPEED[s.look]) * DT; if (d <= v + 0.2) { s.done = true; if (tough(s.v) || s.k.area) blow(m, s.own, s.k, s.v, s.tx, s.tz, s.dmg); if (s.k.area) m.ev.push({ k: 'burst', x: s.tx, z: s.tz, look: s.look, r: s.k.area }); } else { s.x += dx / d * v; s.z += dz / d * v; } } m.shots = m.shots.filter(s => !s.done);
  for (const c of m.castles) if (c.alive) tower(m, c, RULE.tower, c.own); if (m.gold.hp > 0) tower(m, m.gold, RULE.guard, -1);
  let dead = false; for (const u of m.units) if (u.hp <= 0) { dead = true; m.ev.push({ k: 'fall', u: u.id, own: u.own, card: u.card, x: u.x, z: u.z }); if (u.k.last) for (let i = 0; i < u.k.last[1]; i++) { const a = i / u.k.last[1] * PI2; add(m, u.k.last[0], kind(u.k.last[0]), u.own, u.x + sin(a) * 0.6, u.z + cos(a) * 0.6, u.dir, 0.3); } } if (dead) m.units = m.units.filter(u => u.hp > 0);
  const L = m.castles.filter(c => c.alive); if (L.length <= 1 || m.gold.hp <= 0 || m.t >= RULE.time) finish(m, L.length <= 1 ? 'last' : m.gold.hp <= 0 ? 'gold' : 'time'); return m.ev;
}
/** the living by gold (then by castle), after them the fallen, last fallen first */
export const order = m => m.castles.slice().sort((a, b) => (b.alive - a.alive) || (a.alive ? b.gold - a.gold || b.hp - a.hp : a.rank - b.rank) || a.id - b.id);
function finish(m, why) { const o = order(m); o.forEach((c, i) => { c.rank = i + 1; }); m.over = { win: o[0].id, why, t: m.t }; m.ev.push({ k: 'over', win: o[0].id, why }); }
