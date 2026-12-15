// Mimic AI. Hunter AI sees only publicEntities() (no roles). Hider AI knows its own role and the hunter's position.
import { C, publicEntities, stillEids } from './rules.mjs';
const hash = (a, b) => { let h = (a * 374761393 + b * 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
export const newMem = id => ({ id, n: 0, sus: {}, last: {}, goal: null, pauseUntil: 0, wander: null, shotAt: -9 });
const toward = (p, x, z, stop = 0.2) => { const dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz); return d < stop ? { mx: 0, mz: 0, d } : { mx: dx / d, mz: dz / d, d }; };

export function aiInput(s, id, mem, level = 1) {
  mem.n++; const p = s.players[id]; if (!p.alive) return {};
  return p.hunter ? hunterAI(s, p, mem, level) : hiderAI(s, p, mem);
}

function hunterAI(s, p, mem, level) {
  const ents = publicEntities(s);
  // suspicion: how long an entity has stood still inside a live beacon ring, plus a small bonus for never pausing
  let best = null; const flagged = new Set(stillEids(s));
  for (const e of ents) {
    const last = mem.last[e.eid]; mem.last[e.eid] = { x: e.x, z: e.z };
    const still = last && Math.hypot(e.x - last.x, e.z - last.z) < 0.004;
    const onB = s.beacons.some(b => !b.done && Math.hypot(b.x - e.x, b.z - e.z) < C.beaconR);
    const v = mem.sus[e.eid] || 0;
    mem.sus[e.eid] = still && onB ? v + C.dt : (still ? v * 0.99 : Math.max(0, v - C.dt * 2));
    if (flagged.has(e.eid) && onB) mem.sus[e.eid] += C.dt * 2;   // a scan flags still figures: those on a beacon get extra attention
    if (!best || mem.sus[e.eid] > best.v) best = { e, v: mem.sus[e.eid] };
  }
  const left = C.time - s.t, thr = (3.0 + level * 0.3) - (left < 25 ? 1.2 : 0);
  const out = { mx: 0, mz: 0, shoot: null, scan: s.scan.cd <= 0 && s.t > 6 };
  if (best && best.v > thr && p.cd <= 0 && p.stun <= 0) {
    const jitter = (hash(mem.n, 1) - 0.5) * 0.3;
    out.shoot = { x: best.e.x + jitter, z: best.e.z + jitter };
  }
  // patrol the beacon with the most progress, else the nearest unfinished one; drift towards the most suspicious entity
  let tgt = null;
  if (best && best.v > 0.6) tgt = best.e;
  else { const live = s.beacons.filter(b => !b.done).sort((a, b) => b.prog - a.prog || Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z)); if (live[0]) tgt = { x: live[0].x * 0.6, z: live[0].z * 0.6 }; }
  if (tgt) { const m = toward(p, tgt.x, tgt.z, 2.5); out.mx = m.mx; out.mz = m.mz; }
  return out;
}

function hiderAI(s, p, mem) {
  const h = s.players[s.hunter], dh = Math.hypot(h.x - p.x, h.z - p.z), t = s.t;
  // pick / refresh a beacon goal
  const live = s.beacons.map((b, i) => ({ b, i })).filter(o => !o.b.done);
  if (!live.length) return {};
  if (mem.goal == null || s.beacons[mem.goal].done) mem.goal = live[Math.floor(hash(p.id, mem.n >> 6) * live.length)].i;
  if (t < mem.pauseUntil) return { mx: 0, mz: 0 };                       // act like an NPC: stand around now and then
  const b = s.beacons[mem.goal], d = Math.hypot(b.x - p.x, b.z - p.z);
  if (dh < 7.5 && hash(p.id, mem.n >> 4) < 0.85) {                        // hunter close: wander off casually, never charge
    if (!mem.wander || mem.n % 90 === 0) mem.wander = { x: (hash(p.id, mem.n) * 2 - 1) * 9, z: (hash(mem.n, p.id) * 2 - 1) * 9 };
    if (hash(p.id, mem.n >> 5) < 0.2) { mem.pauseUntil = t + 0.4 + hash(mem.n, 7) * 1.5; }
    const m = toward(p, mem.wander.x, mem.wander.z, 0.5); return { mx: m.mx, mz: m.mz };
  }
  if (d < C.beaconR * 0.7) return { mx: 0, mz: 0 };                      // charge: stand still on the plate
  if (hash(p.id, mem.n >> 3) < 0.05) mem.pauseUntil = t + 0.3 + hash(mem.n, 3) * 1.2;
  const m = toward(p, b.x, b.z, 0.3); return { mx: m.mx, mz: m.mz };
}
