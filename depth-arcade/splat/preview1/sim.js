// Splat Turf sim: pure + deterministic (seeded). Paint tiles by walking, throw paint blobs (cost ink) that splash an area and stun rivals.
// Refill ink by standing STILL on your own paint. Most tiles when the clock ends wins.
export const CFG = {
  W: 20, TILE: 2, TIME: 60, SPEED: 7.2, STUN: 1.3, STUN_SPEED: 0.0, BLOB_SPEED: 24, BLOB_RANGE: 13, SPLASH: 3.3, HIT_R: 1.25, PLAYER_R: 0.9,
  INK_MAX: 100, SHOT_COST: 24, SHOT_CD: 0.32, REFILL_OWN: 34, REFILL_ELSE: 5, PILLAR_R: 2.3, RESPAWN_GRACE: 0.8,
};
export const PILLARS = [[-8, -8], [8, -8], [-8, 8], [8, 8], [0, 0]];
export const COLORS = ['#ff4d6d', '#2ec4ff', '#ffd23f', '#6bf178'];
function rng(seed) { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }
const half = () => CFG.W * CFG.TILE / 2;
export const tileOf = (x, z) => { const h = half(), i = Math.floor((x + h) / CFG.TILE), j = Math.floor((z + h) / CFG.TILE); return (i < 0 || j < 0 || i >= CFG.W || j >= CFG.W) ? -1 : j * CFG.W + i; };
export const tileCenter = t => { const h = half(); return { x: (t % CFG.W) * CFG.TILE - h + CFG.TILE / 2, z: Math.floor(t / CFG.W) * CFG.TILE - h + CFG.TILE / 2 }; };
const inPillar = (x, z, pad = 0) => PILLARS.some(([px, pz]) => (x - px) ** 2 + (z - pz) ** 2 < (CFG.PILLAR_R + pad) ** 2);

/** players: [{ bot, name }] up to 4. Seats start in the four corners. */
export function newGame({ seed = 1, players = [{ bot: false }, { bot: true }, { bot: true }, { bot: true }] } = {}) {
  const h = half() - 3, corners = [[-h, -h], [h, h], [h, -h], [-h, h]];
  return {
    t: 0, over: false, seed, rnd: rng(seed * 7919 + 13), events: [], blobs: [],
    owner: new Int8Array(CFG.W * CFG.W).fill(-1),
    ps: players.map((p, i) => ({ id: i, bot: !!p.bot, name: p.name || (p.bot ? 'Bot ' + (i + 1) : 'P' + (i + 1)), x: corners[i][0], z: corners[i][1], a: Math.atan2(-corners[i][0], -corners[i][1]), ink: CFG.INK_MAX, cd: 0, stunT: 0, grace: 0, hits: 0, splats: 0, aiT: 0, aimX: 0, aimZ: 0, goal: -1 })),
  };
}
export function scores(st) { const c = new Array(st.ps.length).fill(0); for (const o of st.owner) if (o >= 0) c[o]++; return c; }
export function ranking(st) { const c = scores(st); return st.ps.map(p => p.id).sort((a, b) => c[b] - c[a] || a - b); }
function paintCircle(st, x, z, r, id) { const h = half(); const i0 = Math.max(0, Math.floor((x - r + h) / CFG.TILE)), i1 = Math.min(CFG.W - 1, Math.floor((x + r + h) / CFG.TILE)), j0 = Math.max(0, Math.floor((z - r + h) / CFG.TILE)), j1 = Math.min(CFG.W - 1, Math.floor((z + r + h) / CFG.TILE));
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const c = tileCenter(j * CFG.W + i); if ((c.x - x) ** 2 + (c.z - z) ** 2 <= r * r) st.owner[j * CFG.W + i] = id; } }
function aimAt(p, x, z) { return Math.atan2(x - p.x, z - p.z); }

/** Deterministic bot: heads for the nearest tile it does not own, refills on its own paint when low, shoots at rivals in front of it. */
export function botInput(st, p) {
  p.aiT -= 1 / 60; const lvl = st.level ?? 0.6;
  if (p.aiT <= 0) {
    p.aiT = 0.35 + st.rnd() * 0.3; let best = -1, bd = 1e9; const low = p.ink < 26;
    const px = p.x, pz = p.z; for (let k = 0; k < 40; k++) { const t = Math.floor(st.rnd() * CFG.W * CFG.W), c = tileCenter(t); if (inPillar(c.x, c.z, 0.5)) continue; const want = low ? st.owner[t] === p.id : st.owner[t] !== p.id; if (!want) continue; const d = (c.x - px) ** 2 + (c.z - pz) ** 2 + st.rnd() * 40; if (d < bd) { bd = d; best = t; } }
    p.goal = best;
  }
  let mx = 0, mz = 0; if (p.goal >= 0) { const c = tileCenter(p.goal), d = Math.hypot(c.x - p.x, c.z - p.z) || 1; mx = (c.x - p.x) / d; mz = (c.z - p.z) / d; }
  // dodge pillars: slide sideways when one is straight ahead
  for (const [qx, qz] of PILLARS) { const dx = qx - p.x, dz = qz - p.z, d = Math.hypot(dx, dz); if (d < CFG.PILLAR_R + 2.2 && (dx * mx + dz * mz) / (d || 1) > 0.5) { mx += -dz / d * 1.2; mz += dx / d * 1.2; } }
  let fire = false;
  if (p.ink >= CFG.SHOT_COST + 6 && p.cd <= 0) for (const q of st.ps) { if (q === p || q.stunT > 0) continue; const d = Math.hypot(q.x - p.x, q.z - p.z); if (d < CFG.BLOB_RANGE - 1.5 && d > 2.5) { const a = aimAt(p, q.x, q.z); let da = Math.abs(a - p.a); da = Math.min(da, Math.PI * 2 - da); if (st.rnd() < 0.05 + lvl * 0.08) { p.a = a; p.aimX = 1; fire = true; break; } } }
  return { mx, mz, fire };
}

export function step(st, inputs = {}, dt = 1 / 60) {
  if (st.over) return st; st.events.length = 0; st.t += dt;
  const h = half() - CFG.PLAYER_R;
  for (const p of st.ps) {
    const inp = (p.bot ? botInput(st, p) : inputs[p.id]) || { mx: 0, mz: 0, fire: false };
    p.cd = Math.max(0, p.cd - dt); p.grace = Math.max(0, p.grace - dt);
    if (p.stunT > 0) { p.stunT -= dt; continue; }
    let mx = inp.mx || 0, mz = inp.mz || 0; const l = Math.hypot(mx, mz); if (l > 1) { mx /= l; mz /= l; }
    if (l > 0.05) { p.a = Math.atan2(mx, mz); p.x += mx * CFG.SPEED * dt; p.z += mz * CFG.SPEED * dt; }
    p.x = Math.max(-h, Math.min(h, p.x)); p.z = Math.max(-h, Math.min(h, p.z));
    for (const [qx, qz] of PILLARS) { const dx = p.x - qx, dz = p.z - qz, d = Math.hypot(dx, dz), m = CFG.PILLAR_R + CFG.PLAYER_R * 0.6; if (d < m) { const k = d > 1e-6 ? m / d : 1; p.x = qx + (d > 1e-6 ? dx * k : m); p.z = qz + (d > 1e-6 ? dz * k : 0); } }
    const t = tileOf(p.x, p.z); if (t >= 0) { if (st.owner[t] !== p.id) { st.owner[t] = p.id; } }
    // ink: refills fast on own paint, slowly elsewhere
    p.ink = Math.min(CFG.INK_MAX, p.ink + (l <= 0.05 && t >= 0 && st.owner[t] === p.id ? CFG.REFILL_OWN : CFG.REFILL_ELSE) * dt);   // stand still on your own paint to recharge fast
    if (inp.fire && p.cd <= 0 && p.ink >= CFG.SHOT_COST) {
      p.ink -= CFG.SHOT_COST; p.cd = CFG.SHOT_CD; st.events.push({ e: 'shot', id: p.id });
      st.blobs.push({ x: p.x + Math.sin(p.a) * 1.1, z: p.z + Math.cos(p.a) * 1.1, vx: Math.sin(p.a) * CFG.BLOB_SPEED, vz: Math.cos(p.a) * CFG.BLOB_SPEED, left: CFG.BLOB_RANGE, id: p.id });
    }
  }
  // blobs fly, hit rivals or land and splash
  for (let i = st.blobs.length - 1; i >= 0; i--) {
    const b = st.blobs[i], mv = CFG.BLOB_SPEED * dt; b.x += b.vx * dt; b.z += b.vz * dt; b.left -= mv; let land = b.left <= 0;
    const h2 = half(); if (Math.abs(b.x) > h2 || Math.abs(b.z) > h2) { land = true; b.x = Math.max(-h2, Math.min(h2, b.x)); b.z = Math.max(-h2, Math.min(h2, b.z)); }
    if (!land && inPillar(b.x, b.z)) land = true;
    if (!land) for (const q of st.ps) if (q.id !== b.id && q.grace <= 0 && (q.x - b.x) ** 2 + (q.z - b.z) ** 2 < CFG.HIT_R ** 2) { land = true; break; }
    if (land) { paintCircle(st, b.x, b.z, CFG.SPLASH, b.id); st.events.push({ e: 'splash', x: b.x, z: b.z, id: b.id });
      for (const q of st.ps) if (q.id !== b.id && q.grace <= 0 && (q.x - b.x) ** 2 + (q.z - b.z) ** 2 < (CFG.SPLASH * 0.8) ** 2) { q.stunT = CFG.STUN; q.grace = CFG.STUN + CFG.RESPAWN_GRACE; q.ink = Math.max(0, q.ink - 20); st.ps[b.id].splats++; q.hits++; st.events.push({ e: 'splat', by: b.id, id: q.id }); }
      st.blobs.splice(i, 1); }
  }
  if (st.t >= CFG.TIME) { st.over = true; st.events.push({ e: 'over' }); }
  return st;
}
