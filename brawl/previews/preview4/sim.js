// The rules of Brawl Arena and nothing else: no screen, no sound, no clock. The same start and the same inputs always give the same match.
import { TILE, W, H, readMap, cx, cz, col, row } from './maps.js?v=405';
import { KITS, MINION } from './kits.js?v=405'; import { sin, cos, atan2, hypot, exp } from './exact.js?v=405';
export const DT = 1 / 60, R = 0.72, GEMS = { need: 10, hold: 15, every: 6, max: 8, time: 210, respawn: 4 }, LAST = { calm: 18, end: 105, rest: 3.5 };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), hyp = hypot, turn = a => atan2(sin(a), cos(a)), COUNTDOWN = 3;
export const HX = W * TILE / 2, HZ = H * TILE / 2;
/** players: [{ kit, team, name, bot: skill 0..1 or null }]. In mode 'last' everybody is their own team. */
export function createMatch({ mode = 'gems', map = 'garden', seed = 1, players }) {
  const m = { s: seed >>> 0 || 1, pool: new Map(), mode, map, ...readMap(map), t: -COUNTDOWN, ids: 0, units: [], shots: [], areas: [], gems: [], cubes: [], ev: [], over: null, hold: null, mineT: 1, crates: new Map(), hx: HX, hz: HZ,
    rnd: () => { const s = m.s = (m.s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; } };
  m.g.forEach((ch, i) => { if (ch === 'b') m.crates.set(i, 2600); }); const n = [0, 0], ring = [...m.ring]; for (let i = ring.length - 1; i > 0; i--) { const j = m.rnd() * (i + 1) | 0; [ring[i], ring[j]] = [ring[j], ring[i]]; }
  players.forEach((p, i) => { const team = mode === 'last' ? i : p.team; addUnit(m, mode === 'last' ? { ...KITS[p.kit], hp: KITS[p.kit].hp + KITS[p.kit].solo } : KITS[p.kit], { ...p, team, home: mode === 'last' ? ring[i % ring.length] : m.starts[team][n[team]++ % 3] }); }); m.heroes = [...m.units]; return m;
}
function addUnit(m, k, o) {
  const u = { id: ++m.ids, k, kit: o.kit || 'minion', team: o.team, name: o.name || k.name, bot: o.bot ?? null, home: o.home, x: o.home.x, z: o.home.z, vx: 0, vz: 0, kx: 0, kz: 0, face: o.home.z > 0 ? Math.PI : 0, hp: k.hp, max: k.hp, ammo: k.ammo, cd: 0, charge: 0, gems: 0, cubes: 0, alive: true, back: 0, shield: 0, hurtT: -9, shotT: -9, slow: 0, hide: 0, act: null, swing: null, owner: o.owner || null, life: o.life || 0, kills: 0, deaths: 0, dealt: 0, got: 0, rank: 0 };
  if (m.mode === 'last') u.face = atan2(-u.x, -u.z); m.units.push(u); if (u.owner) m.pool.set(u.id, u); return u;
}
/** what never changes about a helper (session.js brings helpers back from packed data) */
export const minion = (u, owner, home) => Object.assign(u, { k: MINION, kit: 'minion', name: MINION.name, owner, home });
// ───────────── the ground
const tile = (m, x, z) => { const c = col(x), r = row(z); return c < 0 || r < 0 || c >= W || r >= H ? '#' : m.g[r * W + c]; };
export const inGrass = (m, u) => tile(m, u.x, u.z) === 'g', stopsShot = ch => ch === '#' || ch === 'b', stopsFeet = ch => ch === '#' || ch === 'b' || ch === '~';
/** Is the straight way free? feet: water counts as well. */
export function clear(m, x0, z0, x1, z1, feet = false, wide = 0) { const d = hyp(x1 - x0, z1 - z0), n = Math.ceil(d / 0.45), nx = d ? -(z1 - z0) / d * wide : 0, nz = d ? (x1 - x0) / d * wide : 0; for (let i = 1; i < n; i++) { const x = x0 + (x1 - x0) * i / n, z = z0 + (z1 - z0) * i / n; for (const k of wide ? [-1, 1] : [0]) { const ch = tile(m, x + nx * k, z + nz * k); if (feet ? stopsFeet(ch) : stopsShot(ch)) return false; } } return true; }
function collide(m, u) {
  const c0 = col(u.x), r0 = row(u.z); for (let pass = 0; pass < 2; pass++) for (let r = r0 - 1; r <= r0 + 1; r++) for (let c = c0 - 1; c <= c0 + 1; c++) {
    if (c < 0 || r < 0 || c >= W || r >= H || !stopsFeet(m.g[r * W + c])) continue; const X = cx(c), Z = cz(r), px = clamp(u.x, X - 1, X + 1), pz = clamp(u.z, Z - 1, Z + 1), dx = u.x - px, dz = u.z - pz, d = hyp(dx, dz);
    if (d === 0) { const ox = u.x - X, oz = u.z - Z; if (Math.abs(ox) > Math.abs(oz)) u.x = X + Math.sign(ox || 1) * (1 + R); else u.z = Z + Math.sign(oz || 1) * (1 + R); } else if (d < R) { u.x = px + dx / d * R; u.z = pz + dz / d * R; } }
  u.x = clamp(u.x, -HX + R, HX - R); u.z = clamp(u.z, -HZ + R, HZ - R);
}
/** Can this team see the unit? Grass and Nyx's super hide, except from very close, just after shooting or when hit. */
export function seen(m, team, u) { if (u.team === team) return true; const grass = inGrass(m, u); if (!grass && u.hide <= 0) return true; if (m.t - u.shotT < 0.9 || m.t - u.hurtT < 0.5) return true; const near = u.hide > 0 ? 2.4 : 3.4; return m.units.some(v => v.alive && v.team === team && hyp(v.x - u.x, v.z - u.z) < near); }
export const power = u => 1 + u.cubes * 0.1, reach = (u, s) => s.range;
export const teamGems = (m, team) => m.units.reduce((n, u) => n + (u.team === team ? u.gems : 0), 0);
// ───────────── hurting
function hurt(m, v, dmg, by, sup = false) {
  if (!v.alive || v.shield > 0 || v.act?.type === 'leap' || m.over) return; dmg = Math.round(dmg); v.hp -= dmg; v.hurtT = m.t; const a = by?.owner || by;
  if (a && a !== v) { a.dealt += dmg; if (by === a) a.charge = Math.min(1, a.charge + dmg / a.k.need * (sup ? 0.5 : 1)); } m.ev.push({ k: 'hit', u: v.id, by: by?.id, dmg, x: v.x, z: v.z }); if (v.hp <= 0) fall(m, v, a);
}
const push = (v, dx, dz, f) => { const d = hyp(dx, dz) || 1; v.kx += dx / d * f; v.kz += dz / d * f; };
function fall(m, v, by) {
  v.alive = false; v.hp = 0; v.act = v.swing = null; v.hide = 0; v.deaths++; if (by && by !== v && !v.owner) by.kills++; m.ev.push({ k: 'fall', u: v.id, by: by?.id, x: v.x, z: v.z }); if (v.owner) return;
  for (let i = 0; i < v.gems; i++) drop(m, m.gems, v.x, v.z, 2.2); v.gems = 0;
  if (m.mode === 'gems') { v.back = GEMS.respawn; return; } for (let i = 0; i < Math.min(5, 1 + (v.cubes >> 1)); i++) drop(m, m.cubes, v.x, v.z, 1.6); const left = m.units.filter(u => u.alive && !u.owner); v.rank = left.length + 1; for (const u of m.units) if (u.owner === v && u.alive) { u.alive = false; m.ev.push({ k: 'fall', u: u.id, x: u.x, z: u.z }); }
  if (left.length <= 1) { if (left[0]) left[0].rank = 1; m.over = { win: left[0]?.team ?? -1, t: m.t }; m.ev.push({ k: 'over' }); }
  else if (m.quick && !left.some(u => u.bot === null)) { m.over = { win: -2, t: m.t }; m.ev.push({ k: 'over' }); }   // online: only computers are left, nobody wants to wait for them
}
function drop(m, list, x, z, far) { for (let i = 0; i < 12; i++) { const a = m.rnd() * 6.283, d = (0.5 + m.rnd() * 0.5) * far, X = x + sin(a) * d, Z = z + cos(a) * d; if (i < 11 && (stopsFeet(tile(m, X, Z)) || !clear(m, x, z, X, Z, true))) continue; const o = { id: ++m.ids, x: i < 11 ? X : x, z: i < 11 ? Z : z, x0: x, z0: z, t: 0 }; list.push(o); return; } }
function hitCrate(m, x, z, dmg) { const c = col(x), r = row(z), i = r * W + c; if (c < 0 || r < 0 || c >= W || r >= H || m.g[i] !== 'b') return; const hp = m.crates.get(i) - dmg; m.crates = new Map(m.crates).set(i, hp); m.ev.push({ k: 'crate', i, hp, x: cx(c), z: cz(r) }); if (hp <= 0) { m.g = m.g.slice(); m.g[i] = '.'; if (m.mode === 'last') drop(m, m.cubes, cx(c), cz(r), 0.6); } }
const foes = (m, u) => m.units.filter(v => v.alive && v.team !== u.team);
function blast(m, u, x, z, r, dmg, sup, knock) { for (const v of foes(m, u)) { const d = hyp(v.x - x, v.z - z); if (d < r + R * 0.6) { hurt(m, v, dmg * power(u), u, sup); if (knock) push(v, v.x - x, v.z - z, knock); } } for (let c = -2; c <= 2; c++) for (let q = -2; q <= 2; q++) if (hyp(c, q) * TILE < r) hitCrate(m, x + c * TILE, z + q * TILE, dmg); }
// ───────────── attacks
function use(m, u, s, aim, dist, sup) {
  const si = sin(aim), co = cos(aim), far = clamp(dist ?? s.range ?? 0, 1, s.range ?? 1), tx = clamp(u.x + si * far, -HX + 1, HX - 1), tz = clamp(u.z + co * far, -HZ + 1, HZ - 1); u.face = aim; if (s.type !== 'vanish') { u.shotT = m.t; u.hide = 0; }
  m.ev.push({ k: sup ? 'super' : 'attack', u: u.id, type: s.type, look: s.look, x: u.x, z: u.z, aim, tx, tz });
  if (s.type === 'swing') u.swing = { t: 0.12, aim, s };
  else if (s.type === 'shot') for (let i = 0; i < s.n; i++) { const a = aim + (s.n > 1 ? (i / (s.n - 1) - 0.5) * s.spread : 0), x = u.x + sin(a) * 0.5, z = u.z + cos(a) * 0.5; m.shots.push({ id: ++m.ids, by: u, team: u.team, x, z, vx: sin(a) * s.speed, vz: cos(a) * s.speed, left: s.range, r: s.r, dmg: s.dmg * power(u), pierce: !!s.pierce, bounce: s.bounce || 0, look: s.look, sup, done: [] }); }
  else if (s.type === 'lob') m.areas.push({ id: ++m.ids, k: 'lob', by: u, x0: u.x, z0: u.z, x: tx, z: tz, t: 0, T: s.time * (0.55 + 0.45 * far / s.range), r: s.r, dmg: s.dmg, look: s.look });
  else if (s.type === 'storm') m.areas.push({ id: ++m.ids, k: 'storm', by: u, x: tx, z: tz, t: 0, T: s.time, r: s.r, dmg: s.dmg, tick: 0.35 });
  else if (s.type === 'dash') u.act = { type: 'dash', sin: si, cos: co, left: s.range, s, done: [] };
  else if (s.type === 'leap') { let x = tx, z = tz; for (let d = far; d > 0 && stopsFeet(tile(m, x, z)); d -= 0.5) { x = u.x + si * d; z = u.z + co * d; } u.act = { type: 'leap', x0: u.x, z0: u.z, x, z, t: 0, s }; }
  else if (s.type === 'vanish') { u.hide = s.time; u.hp = Math.min(u.max, u.hp + s.heal); }
  else if (s.type === 'summon') { const p = { x: u.x + si * 1.8, z: u.z + co * 1.8 }, ok = !stopsFeet(tile(m, p.x, p.z)); addUnit(m, MINION, { team: u.team, home: ok ? p : { x: u.x, z: u.z }, owner: u, bot: 0.7, life: MINION.life }); }
}
function resolveSwing(m, u) { const { aim, s } = u.swing; u.swing = null; for (const v of foes(m, u)) { const dx = v.x - u.x, dz = v.z - u.z, d = hyp(dx, dz); if (d < s.range + R * 0.5 && (d < 1.1 || Math.abs(turn(atan2(dx, dz) - aim)) < s.arc / 2) && clear(m, u.x, u.z, v.x, v.z)) { hurt(m, v, s.dmg * power(u), u); push(v, dx, dz, 5); } } for (const a of [-0.6, 0, 0.6]) hitCrate(m, u.x + sin(aim + a) * 2, u.z + cos(aim + a) * 2, s.dmg / (a ? 3 : 1)); }
function moveShot(m, s) {
  const n = Math.ceil(hyp(s.vx, s.vz) * DT / 0.4), dt = DT / n; for (let i = 0; i < n; i++) {
    const x = s.x + s.vx * dt, z = s.z + s.vz * dt; s.left -= hyp(s.vx, s.vz) * dt; const out = Math.abs(x) > HX || Math.abs(z) > HZ, ch = out ? '#' : tile(m, x, z);
    if (stopsShot(ch)) { hitCrate(m, x, z, s.dmg); if (s.bounce > 0) { s.bounce--; const bx = stopsShot(tile(m, x, s.z)) || Math.abs(x) > HX, bz = stopsShot(tile(m, s.x, z)) || Math.abs(z) > HZ; if (bx || !bz) s.vx = -s.vx; if (bz || !bx) s.vz = -s.vz; s.done = []; s.left = Math.max(s.left, 5); m.ev.push({ k: 'bounce', x: s.x, z: s.z }); continue; } if (s.pierce && ch === 'b') { s.x = x; s.z = z; continue; } m.ev.push({ k: 'wall', x: s.x, z: s.z, look: s.look }); return false; }
    s.x = x; s.z = z; for (const v of m.units) if (v.alive && v.team !== s.team && !s.done.includes(v.id) && v.act?.type !== 'leap' && hyp(v.x - x, v.z - z) < R + s.r) { hurt(m, v, s.dmg, s.by, s.sup); push(v, s.vx, s.vz, s.pierce ? 9 : 2.5); if (!s.pierce) return false; s.done.push(v.id); }
    if (s.left <= 0) { m.ev.push({ k: 'fade', x, z, look: s.look }); return false; } } return true;
}
// ───────────── one step. inputs: Map(unit id -> { mx, mz, aim, dist, fire, sup })
const NONE = { mx: 0, mz: 0 };
export function step(m, inputs) {
  m.ev = []; const was = m.t; m.t += DT; if (was < 0) { if (Math.ceil(-was) !== Math.ceil(-m.t)) m.ev.push({ k: 'count', n: Math.max(0, Math.ceil(-m.t)) }); return m.ev; } const last = m.mode === 'last';
  if (last) { const p = clamp((m.t - LAST.calm) / (LAST.end - LAST.calm), 0, 1); m.hx = HX + (LAST.rest - HX) * p; m.hz = HZ + (LAST.rest - HZ) * p; if (m.t > LAST.end + 20) m.hx = m.hz = Math.max(0, LAST.rest - (m.t - LAST.end - 20) * 0.4); }
  for (const u of m.units) {
    if (!u.alive) { if (!u.owner && !last && !m.over && (u.back -= DT) <= 0) { Object.assign(u, { alive: true, x: u.home.x, z: u.home.z, vx: 0, vz: 0, kx: 0, kz: 0, hp: u.max, ammo: u.k.ammo, shield: 2.5, face: u.home.z > 0 ? Math.PI : 0, hurtT: -9, shotT: -9 }); m.ev.push({ k: 'back', u: u.id, x: u.x, z: u.z }); } continue; }
    const i = m.over ? NONE : inputs.get(u.id) || NONE; for (const k of ['cd', 'shield', 'slow', 'hide']) u[k] = Math.max(0, u[k] - DT); if (u.ammo < u.k.ammo) u.ammo = Math.min(u.k.ammo, u.ammo + DT / u.k.reload);
    if (u.owner && (u.life -= DT) <= 0) { fall(m, u, null); continue; } if (u.swing && (u.swing.t -= DT) <= 0) resolveSwing(m, u);
    const l = hyp(i.mx || 0, i.mz || 0), k = l > 1 ? 1 / l : 1, sp = u.k.speed * (u.slow > 0 ? 0.55 : 1) * (u.hide > 0 ? u.k.sup.boost || 1 : 1), e = 1 - exp(-DT * 16); u.vx += ((i.mx || 0) * k * sp - u.vx) * e; u.vz += ((i.mz || 0) * k * sp - u.vz) * e;
    if (u.act?.type === 'dash') { const a = u.act, d = a.s.speed * DT; u.x += a.sin * d; u.z += a.cos * d; a.left -= d; const px = u.x, pz = u.z; collide(m, u); for (const v of foes(m, u)) if (!a.done.includes(v.id) && hyp(v.x - u.x, v.z - u.z) < 2) { a.done.push(v.id); hurt(m, v, a.s.dmg * power(u), u, true); push(v, v.x - u.x + a.sin, v.z - u.z + a.cos, 17); } if (hyp(px - u.x, pz - u.z) > d * 0.6) { hitCrate(m, u.x + a.sin * 1.6, u.z + a.cos * 1.6, 1500); a.left = 0; } if (a.left <= 0) u.act = null; }
    else if (u.act?.type === 'leap') { const a = u.act; a.t += DT / a.s.time; const t = Math.min(1, a.t); u.x = a.x0 + (a.x - a.x0) * t; u.z = a.z0 + (a.z - a.z0) * t; if (t >= 1) { u.act = null; collide(m, u); m.ev.push({ k: 'slam', x: u.x, z: u.z, r: a.s.r }); blast(m, u, u.x, u.z, a.s.r, a.s.dmg, true, 13); } }
    else {
      if (l > 0.1 && m.t - u.shotT > 0.35) u.face += turn(atan2(i.mx, i.mz) - u.face) * (1 - exp(-DT * 14)); u.x += (u.vx + u.kx) * DT; u.z += (u.vz + u.kz) * DT; const q = exp(-DT * 7); u.kx *= q; u.kz *= q; collide(m, u);
      if (i.sup && u.charge >= 1 && u.k.sup.type !== 'none') { u.charge = 0; use(m, u, u.k.sup, i.aim ?? u.face, i.dist, true); u.cd = 0.3; } else if (i.fire && u.ammo >= 1 && u.cd <= 0) { u.ammo -= 1; u.cd = u.k.cd; use(m, u, u.k.attack, i.aim ?? u.face, i.dist, false); }
    }
    if (m.t - u.hurtT > 3 && m.t - u.shotT > 3 && u.hp < u.max) u.hp = Math.min(u.max, u.hp + u.max * 0.13 * DT);
    if (last && !m.over && (Math.abs(u.x) > m.hx || Math.abs(u.z) > m.hz)) { u.burn = (u.burn || 0) + DT; if (u.burn > 0.5) { u.burn = 0; hurt(m, u, 350 + m.t * 6, null); } }
  }
  for (let i = 0; i < m.units.length; i++) for (let j = i + 1; j < m.units.length; j++) { const a = m.units[i], b = m.units[j]; if (!a.alive || !b.alive || a.act || b.act) continue; const dx = b.x - a.x, dz = b.z - a.z, d = hyp(dx, dz), w = R * 1.7 - d; if (w > 0) { const f = w * 0.25, nx = d ? dx / d : 1, nz = d ? dz / d : 0; a.x -= nx * f; a.z -= nz * f; b.x += nx * f; b.z += nz * f; collide(m, a); collide(m, b); } }
  m.shots = m.shots.filter(s => moveShot(m, s));
  m.areas = m.areas.filter(a => { a.t += DT; if (a.k === 'lob') { if (a.t < a.T) return true; m.ev.push({ k: 'burst', x: a.x, z: a.z, r: a.r }); blast(m, a.by, a.x, a.z, a.r, a.dmg, false, 3); return false; } if ((a.tick -= DT) <= 0) { a.tick = 0.5; for (const v of foes(m, a.by)) if (hyp(v.x - a.x, v.z - a.z) < a.r + 0.3) { v.slow = 0.6; hurt(m, v, a.dmg * power(a.by), a.by, true); } } return a.t < a.T; });
  m.units = m.units.filter(u => u.alive || !u.owner); if (m.over) return m.ev;
  for (const [list, what] of [[m.gems, 'gem'], [m.cubes, 'cube']]) for (let i = list.length - 1; i >= 0; i--) { const g = list[i]; g.t += DT; if (g.t < 0.45) continue; const u = m.units.find(v => v.alive && !v.owner && v.act?.type !== 'leap' && hyp(v.x - g.x, v.z - g.z) < 1.35); if (!u) continue; list.splice(i, 1); if (what === 'gem') { u.gems++; u.got++; } else { u.cubes++; u.max += 400; u.hp += 400; } m.ev.push({ k: what, u: u.id, x: g.x, z: g.z }); }
  if (!last) {
    if ((m.mineT -= DT) <= 0) { m.mineT = GEMS.every; if (m.gems.length < GEMS.max) { drop(m, m.gems, m.mine.x, m.mine.z, 2.6); m.ev.push({ k: 'mine', x: m.mine.x, z: m.mine.z }); } }
    const a = teamGems(m, 0), b = teamGems(m, 1), lead = a >= GEMS.need && a > b ? 0 : b >= GEMS.need && b > a ? 1 : -1;
    if (lead < 0) { if (m.hold) m.ev.push({ k: 'lost' }); m.hold = null; } else if (m.hold?.team !== lead) { m.hold = { team: lead, left: GEMS.hold }; m.ev.push({ k: 'hold', team: lead }); } else { const s = Math.ceil(m.hold.left); m.hold.left -= DT; if (Math.ceil(m.hold.left) !== s) m.ev.push({ k: 'tick', n: s - 1, team: lead }); }
    if (m.hold?.left <= 0 || m.t >= GEMS.time) { const ka = m.units.reduce((n, u) => n + (u.team ? -u.kills : u.kills), 0); m.over = { win: m.hold?.left <= 0 ? m.hold.team : a > b ? 0 : b > a ? 1 : ka > 0 ? 0 : ka < 0 ? 1 : -1, t: m.t }; m.ev.push({ k: 'over' }); }
  } return m.ev;
}
