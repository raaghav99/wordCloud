// The computer players. Several times a second a bot picks what it wants (a gem, a fight, a place to heal), then tries nine small steps and takes the best one.
import { TILE, W, H, cx, cz, col, row } from './maps.js?v=404';
import { DT, HX, HZ, R, stopsFeet, clear, seen, teamGems, inGrass, GEMS } from './sim.js?v=404';
import { sin, cos, atan2, hypot } from './exact.js?v=404';
const hyp = hypot, near = (a, b) => hyp(a.x - b.x, a.z - b.z), DIRS = Array.from({ length: 8 }, (_, i) => [sin(i * Math.PI / 4), cos(i * Math.PI / 4)]);
/** Walking distance in tiles from every tile to the goal. */
export function field(m, x, z) {
  const f = new Float32Array(W * H).fill(999), c0 = Math.max(0, Math.min(W - 1, col(x))), r0 = Math.max(0, Math.min(H - 1, row(z))), q = [r0 * W + c0]; f[q[0]] = 0;
  for (let h = 0; h < q.length; h++) { const i = q[h], c = i % W, r = i / W | 0; for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) { const C = c + dc, S = r + dr; if (C < 0 || S < 0 || C >= W || S >= H) continue; const j = S * W + C; if (stopsFeet(m.g[j]) || (dc && dr && (stopsFeet(m.g[r * W + C]) || stopsFeet(m.g[S * W + c])))) continue; const d = f[i] + (dc && dr ? 1.41 : 1); if (d < f[j] - 1e-4) { f[j] = d; q.push(j); } } } return f;
}
function along(m, f, x, z) { const c = col(x), r = row(z); let best = 1e9; for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) { const C = c + dc, S = r + dr; if (C < 0 || S < 0 || C >= W || S >= H) continue; const j = S * W + C; if (f[j] > 900 || (dc && dr && (stopsFeet(m.g[r * W + C]) || stopsFeet(m.g[S * W + c])))) continue; best = Math.min(best, f[j] * TILE + hyp(cx(C) - x, cz(S) - z)); } return best; }
const blocked = (m, x, z) => { if (Math.abs(x) > HX - R || Math.abs(z) > HZ - R) return true; for (const [a, b] of [[0, 0], [0.55, 0], [-0.55, 0], [0, 0.55], [0, -0.55]]) { const c = col(x + a), r = row(z + b); if (c < 0 || r < 0 || c >= W || r >= H || stopsFeet(m.g[r * W + c])) return true; } return false; };
function decide(m, u, b) {
  const sk = u.bot, foes = m.units.filter(v => v.alive && v.team !== u.team), vis = foes.filter(v => near(u, v) < 17 && seen(m, u.team, v)), hp = u.hp / u.max; let tgt = null, bs = 1e9;
  for (const v of vis) { const s = near(u, v) + v.hp / v.max * 4 - v.gems * 0.7 + (v.owner ? 4 : 0) + (clear(m, u.x, u.z, v.x, v.z) ? 0 : 3) - (v === b.tgt ? 1.5 : 0); if (s < bs) { bs = s; tgt = v; } } if (tgt !== b.tgt) b.since = m.t; b.tgt = tgt; b.fight = 0.5; b.err = (m.rnd() - m.rnd()) * (1 - sk) * 0.34; b.lead = 0.55 + sk * 0.45;
  let goal = null; const d = tgt ? near(u, tgt) : 99; b.run = b.run ? hp < 0.75 : hp < 0.2 + sk * 0.14; const away = () => { const from = tgt || foes.sort((p, q) => near(u, p) - near(u, q))[0]; if (m.mode === 'gems') return u.home; if (!from) return { x: 0, z: 0 }; const l = near(u, from) || 1; return { x: Math.max(-m.hx + 2, Math.min(m.hx - 2, u.x + (u.x - from.x) / l * 8)), z: Math.max(-m.hz + 2, Math.min(m.hz - 2, u.z + (u.z - from.z) / l * 8)) }; };
  if (u.owner) { goal = tgt || foes.filter(v => near(u, v) < 22).sort((p, q) => near(u, p) - near(u, q))[0] || u.owner; b.run = false; b.fight = 1.2; }
  else if (m.mode === 'gems') {
    const mine = teamGems(m, u.team), hold = m.hold; if (hold && hold.team !== u.team) { goal = foes.slice().sort((p, q) => q.gems - p.gems)[0]; b.fight = 1; b.run = b.run && hp < 0.2; }
    else if (hold && u.gems >= 3) { goal = { x: u.home.x * 0.6, z: u.home.z * 0.8 }; b.fight = 0.25; } else if (b.run) goal = away();
    else { let gd = 1e9; for (const g of m.gems) { const s = near(u, g) + (m.units.some(v => v !== u && v.alive && v.team === u.team && near(v, g) < near(u, g)) ? 6 : 0); if (s < gd) { gd = s; goal = g; } } if (goal && gd < 5) b.fight = 0.2; if (!goal) { const side = (u.id % 3 - 1) * 5; goal = { x: m.mine.x + side, z: m.mine.z + (u.home.z > 0 ? 1 : -1) * (mine >= GEMS.need ? 7 : u.k.near > 7 ? 5.5 : 2.5) }; } }
  } else {
    if (b.run) goal = away(); else { let gd = 26; for (const c of m.cubes) if (Math.abs(c.x) < m.hx && Math.abs(c.z) < m.hz && near(u, c) < gd) { gd = near(u, c); goal = c; } b.crate = null; if (!goal && !(tgt && d < (u.cubes < 3 ? 8 : 12))) { gd = 30; for (const [i, h] of m.crates) { const c = { x: cx(i % W), z: cz(i / W | 0) }; if (h > 0 && Math.abs(c.x) < m.hx - 1 && Math.abs(c.z) < m.hz - 1 && near(u, c) < gd) { gd = near(u, c); goal = c; b.crate = c; } } } if (!goal) goal = tgt || { x: Math.sign(u.x) * m.hx * 0.5, z: Math.sign(u.z) * m.hz * 0.5 }; if (tgt && d > 8 && m.t < 45 && u.cubes < 3) b.fight = 0.15; }
    if (Math.abs(u.x) > m.hx - 3 || Math.abs(u.z) > m.hz - 3) { goal = { x: 0, z: 0 }; b.fight = 0.15; b.crate = null; }
  }
  if (m.mode === 'last' && !u.owner && tgt && !b.run && m.t < 70 && d > 3.5 && tgt.hp * (1 + tgt.cubes * 0.1) > u.hp * (1 + u.cubes * 0.1) * 1.1) { goal = away(); b.fight = 0.1; b.crate = null; }   // too strong for now: leave
  if (b.run) b.fight = 0.15; let g = goal; if (blocked(m, g.x, g.z)) for (let r = 1; r < 5 && g === goal; r++) for (const [sx, sz] of DIRS) if (!blocked(m, goal.x + sx * r, goal.z + sz * r)) { g = { x: goal.x + sx * r, z: goal.z + sz * r }; break; } b.goal = g; b.f = field(m, g.x, g.z);
}
function choose(m, u, b) {
  const sk = u.bot, t = b.tgt?.alive ? b.tgt : null, danger = []; for (const s of m.shots) if (s.team !== u.team && near(s, u) < 13) danger.push(s); const zones = m.areas.filter(a => a.by.team !== u.team && near(a, u) < a.r + 4), pals = m.units.filter(v => v !== u && v.alive && v.team === u.team); let best = -1e9, dir = [0, 0];
  const here = along(m, b.f, u.x, u.z), far = here > 1.2; for (const D of [...DIRS, [0, 0]]) {
    const x = u.x + D[0] * 1.3, z = u.z + D[1] * 1.3; if ((D[0] || D[1]) && blocked(m, x, z)) continue; let s = (far ? here - along(m, b.f, x, z) : -hyp(x - b.goal.x, z - b.goal.z) * 0.5) * (1.15 - (t ? b.fight : 0)); if (D[0] === b.dir?.[0] && D[1] === b.dir?.[1]) s += 0.25;
    if (t && !b.run) { const d = hyp(t.x - x, t.z - z), want = u.k.near * (u.ammo < 1 && u.k.near > 3 ? 1.35 : 1); s -= Math.abs(d - want) * 0.75 * b.fight; if (u.k.attack.type !== 'lob' && u.k.near > 3 && !clear(m, x, z, t.x, t.z)) s -= 0.8 * b.fight; if (D[0] || D[1]) s += Math.abs((t.z - u.z) * D[0] - (t.x - u.x) * D[1]) / (near(u, t) || 1) * 0.35 * b.fight; } else if (t && b.run) s += (hyp(t.x - x, t.z - z) - near(u, t)) * 0.8 + (inGrass(m, { x, z }) ? 0.3 : 0);
    for (const q of danger) { const v = hyp(q.vx, q.vz), nx = q.vx / v, nz = q.vz / v, ax = x - q.x, az = z - q.z, on = ax * nx + az * nz; if (on > 0 && on < q.left + 1) { const off = Math.abs(ax * nz - az * nx); if (off < 1.3) s -= (1.3 - off) * 3.2 * sk * sk; } } for (const a of zones) { const d = hyp(a.x - x, a.z - z); if (d < a.r + 0.8) s -= (a.r + 0.8 - d) * 0.8 * sk; }
    for (const p of pals) { const d = hyp(p.x - x, p.z - z); if (d < 2.2) s -= (2.2 - d) * 0.5; } if (m.mode === 'last' && (Math.abs(x) > m.hx - 1 || Math.abs(z) > m.hz - 1)) s -= 4; if (s > best) { best = s; dir = D; } } b.dir = dir;
}
/** What this bot presses right now. */
export function think(m, u) {
  const b = u.ai ||= { t: m.rnd() * 0.3, c: 0, goal: u.home, f: null, dir: [0, 0], since: 0 }, sk = u.bot; if (!u.alive || m.t < 0) return { mx: 0, mz: 0 }; b.t -= DT; b.c -= DT;
  if (b.t <= 0 || !b.f) { b.t = 0.22 + m.rnd() * (0.45 - sk * 0.3); decide(m, u, b); } if (b.c <= 0) { b.c = 0.09 + (1 - sk) * 0.1; choose(m, u, b); }
  if (!(b.dir[0] || b.dir[1]) || hyp(u.x - (b.sx ?? 1e9), u.z - b.sz) > 0.8) { b.sx = u.x; b.sz = u.z; b.st = m.t; } else if (m.t - b.st > 1.6) { b.st = m.t; b.dir = DIRS[m.rnd() * 8 | 0]; b.c = 0.5; }   // stuck: one step in any direction
  const i = { mx: b.dir[0], mz: b.dir[1], fire: false, sup: false }, t = b.tgt; if (!t?.alive || !seen(m, u.team, t)) { if (b.crate && u.ammo >= 2 && near(u, b.crate) < Math.min(6, u.k.attack.range)) { i.fire = true; i.aim = atan2(b.crate.x - u.x, b.crate.z - u.z); i.dist = near(u, b.crate); } else if (u.k.sup.type === 'vanish' && u.charge >= 1 && b.run) i.sup = true; return i; }
  if (m.t - b.since < 0.5 - sk * 0.35) return i; const d = near(u, t), a = u.k.attack, S = u.k.sup, at = s => { const T = s.type === 'lob' ? s.time * (0.55 + 0.45 * d / s.range) : s.speed ? d / s.speed : 0.12, x = t.x + t.vx * T * b.lead - u.x, z = t.z + t.vz * T * b.lead - u.z; i.aim = atan2(x, z) + b.err * (s.type === 'swing' ? 0.3 : 1); i.dist = hyp(x, z); }, free = clear(m, u.x, u.z, t.x, t.z, false, 0.3);
  if (u.charge >= 1 && m.rnd() < DT * (1.5 + sk * 5)) { const ok = { dash: d > 2 && d < S.range - 1 && free && !b.run, leap: d < S.range && (d > 3 || t.hp < 1500) && !b.run, shot: free && d < S.range - 2, storm: d < S.range + 1, vanish: b.run || (d > 5 && d < 14), summon: d < 11 }[S.type]; if (ok) { at(S); i.sup = true; return i; } }
  const reach = a.type === 'swing' ? a.range + 0.2 : a.range - (a.n > 1 ? a.range * 0.22 : 0.8), good = a.type === 'lob' ? d < a.range + 0.5 : d < reach && free; if (good && u.ammo >= 1 && (u.ammo >= Math.min(2, u.k.ammo) || d < reach * 0.6 || t.hp < a.dmg * 1.3) && m.rnd() < DT * (3 + sk * 9)) { at(a); i.fire = true; } return i;
}
