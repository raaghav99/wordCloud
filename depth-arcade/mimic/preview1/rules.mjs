// Mimic rules: a pure deterministic step function. No DOM, no three.js, no Math.random, no Date.
// state = JSON-serialisable; step(state, inputs) returns a NEW state. inputs[playerId] = { mx, mz, shoot:{x,z}|null }.
export const C = {
  dt: 1 / 30, half: 12, npcSpeed: 2.0, hiderSpeed: 2.0, hunterSpeed: 3.1, bodyR: 0.4,
  beaconR: 1.4, beaconNeed: 10, beaconsToWin: 3, shotCd: 0.9, hitR: 0.9, scanCd: 9, scanTime: 2.2, scanStill: 0.5, stun: 3, time: 100, ping: 3,
};
export const BEACONS = [[-7, -7], [7, -7], [-7, 7], [7, 7]];

function rngNext(s) { // mulberry32 on s.rng
  s.rng = (s.rng + 0x6D2B79F5) | 0; let t = s.rng;
  t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
export const rand = rngNext;

export function createState(seed = 1, { players = 8, hunter = 0, npcs = 20 } = {}) {
  const s = { rng: seed | 0, t: 0, phase: 'play', winner: null, hunter, players: [], npcs: [], beacons: [], pings: [], scan: { cd: 3, ttl: 0 }, events: [], nextEid: 0 };
  // entity ids are shuffled so that an eid never reveals whether it is a player or an NPC
  const total = players + npcs, eids = Array.from({ length: total }, (_, i) => i);
  for (let i = total - 1; i > 0; i--) { const j = Math.floor(rngNext(s) * (i + 1)); [eids[i], eids[j]] = [eids[j], eids[i]]; }
  let k = 0;
  const spot = () => { const a = rngNext(s) * 6.283, r = 2 + rngNext(s) * 8; return [Math.cos(a) * r, Math.sin(a) * r]; };
  for (let i = 0; i < players; i++) {
    const [x, z] = i === hunter ? [0, 0] : spot();
    s.players.push({ id: i, eid: eids[k++], x, z, alive: true, stun: 0, cd: 1.2, still: 0, hunter: i === hunter });
  }
  for (let i = 0; i < npcs; i++) { const [x, z] = spot(); s.npcs.push({ eid: eids[k++], x, z, tx: x, tz: z, pause: rngNext(s) * 2, still: 0, alive: true }); }
  s.beacons = BEACONS.map(([x, z]) => ({ x, z, prog: 0, done: false }));
  return s;
}

const clampA = v => Math.max(-C.half + 0.5, Math.min(C.half - 0.5, v));
export const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
export const hiders = s => s.players.filter(p => !p.hunter);
export const doneCount = s => s.beacons.filter(b => b.done).length;
// what any player (or the hunter AI) is allowed to see: everyone alive, no roles
export const publicEntities = s => [
  ...s.players.filter(p => !p.hunter && p.alive).map(p => ({ eid: p.eid, x: p.x, z: p.z })),
  ...s.npcs.filter(n => n.alive).map(n => ({ eid: n.eid, x: n.x, z: n.z })),
].sort((a, b) => a.eid - b.eid);

export function step(prev, inputs = []) {
  const s = JSON.parse(JSON.stringify(prev)); s.events = [];
  if (s.phase !== 'play') return s;
  const dt = C.dt; s.t += dt;
  // NPCs wander, pause, and sometimes loiter on beacons (the decoys)
  for (const n of s.npcs) {
    if (!n.alive) continue;
    if (n.pause > 0) { n.pause -= dt; n.still += dt; continue; }
    n.still = 0;
    const dx = n.tx - n.x, dz = n.tz - n.z, d = Math.hypot(dx, dz);
    if (d < 0.3) {
      n.pause = rngNext(s) < 0.25 ? 0 : 0.4 + rngNext(s) * 2.6;
      if (rngNext(s) < 0.3) { const b = s.beacons[Math.floor(rngNext(s) * 4)]; n.tx = b.x + (rngNext(s) - 0.5) * 2; n.tz = b.z + (rngNext(s) - 0.5) * 2; }
      else { n.tx = (rngNext(s) * 2 - 1) * (C.half - 1.5); n.tz = (rngNext(s) * 2 - 1) * (C.half - 1.5); }
    } else { n.x += dx / d * C.npcSpeed * dt; n.z += dz / d * C.npcSpeed * dt; }
  }
  // players
  for (const p of s.players) {
    const inp = inputs[p.id] || {}; let mx = inp.mx || 0, mz = inp.mz || 0; const m = Math.hypot(mx, mz);
    if (m > 1) { mx /= m; mz /= m; }
    p.cd = Math.max(0, p.cd - dt); p.stun = Math.max(0, p.stun - dt);
    if (!p.alive) continue;
    const moving = m > 0.05 && p.stun <= 0;
    if (moving) { const sp = p.hunter ? C.hunterSpeed : C.hiderSpeed; p.x = clampA(p.x + mx * sp * dt); p.z = clampA(p.z + mz * sp * dt); p.still = 0; } else p.still += dt;
  }
  // soft separation so figures do not stack
  const ents = [...s.players.filter(p => p.alive), ...s.npcs.filter(n => n.alive)];
  for (let i = 0; i < ents.length; i++) for (let j = i + 1; j < ents.length; j++) {
    const a = ents[i], b = ents[j], dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz);
    if (d > 0.0001 && d < C.bodyR * 1.6) { const push = (C.bodyR * 1.6 - d) / 2 / d * 0.5; a.x -= dx * push; a.z -= dz * push; b.x += dx * push; b.z += dz * push; }
  }
  for (const e of ents) { e.x = clampA(e.x); e.z = clampA(e.z); }
  // hunter scan: for a moment every figure standing still is highlighted (to the hunter's screen)
  s.scan.cd = Math.max(0, s.scan.cd - dt); s.scan.ttl = Math.max(0, s.scan.ttl - dt);
  const hh = s.players[s.hunter], hin = inputs[s.hunter];
  if (hh.alive && hin && hin.scan && s.scan.cd <= 0 && hh.stun <= 0) { s.scan.cd = C.scanCd; s.scan.ttl = C.scanTime; s.events.push({ t: 'scan' }); }
  // hunter shot
  const h = s.players[s.hunter], hi = inputs[s.hunter];
  if (h.alive && hi && hi.shoot && h.cd <= 0 && h.stun <= 0) {
    h.cd = C.shotCd;
    let best = null, bd = C.hitR;
    for (const p of s.players) if (!p.hunter && p.alive) { const d = Math.hypot(p.x - hi.shoot.x, p.z - hi.shoot.z); if (d < bd) { bd = d; best = { kind: 'p', e: p }; } }
    for (const n of s.npcs) if (n.alive) { const d = Math.hypot(n.x - hi.shoot.x, n.z - hi.shoot.z); if (d < bd) { bd = d; best = { kind: 'n', e: n }; } }
    if (!best) s.events.push({ t: 'whiff', x: hi.shoot.x, z: hi.shoot.z });
    else if (best.kind === 'p') { best.e.alive = false; s.events.push({ t: 'hit', id: best.e.id, eid: best.e.eid, x: best.e.x, z: best.e.z }); }
    else { best.e.alive = false; h.stun = C.stun; s.events.push({ t: 'innocent', eid: best.e.eid, x: best.e.x, z: best.e.z }); }
  }
  // beacons: still, living hiders inside the radius of the nearest unfinished beacon charge it; a 2nd/3rd helper adds +50% each (max x2)
  const cnt = s.beacons.map(() => 0);
  for (const p of s.players) {
    if (p.hunter || !p.alive || p.still < 0.15) continue;
    let bi = -1, bd = C.beaconR;
    s.beacons.forEach((c, i) => { if (c.done) return; const d = Math.hypot(c.x - p.x, c.z - p.z); if (d < bd) { bd = d; bi = i; } });
    if (bi >= 0) cnt[bi]++;
  }
  s.beacons.forEach((b, i) => {
    if (!cnt[i]) return; b.prog += dt * Math.min(2, 1 + 0.5 * (cnt[i] - 1));
    if (b.prog >= C.beaconNeed) { b.done = true; b.prog = C.beaconNeed; s.pings.push({ x: b.x, z: b.z, ttl: C.ping }); s.events.push({ t: 'beacon', x: b.x, z: b.z, n: doneCount(s) }); }
  });
  s.pings = s.pings.map(p => ({ ...p, ttl: p.ttl - dt })).filter(p => p.ttl > 0);
  // end of round
  if (doneCount(s) >= C.beaconsToWin) { s.phase = 'over'; s.winner = 'hiders'; }
  else if (!hiders(s).some(p => p.alive)) { s.phase = 'over'; s.winner = 'hunter'; }
  else if (s.t >= C.time) { s.phase = 'over'; s.winner = 'hunter'; }
  return s;
}

// eids of figures that have stood still long enough to be flagged by a scan (public info: players and NPCs alike)
export const stillEids = s => s.scan.ttl > 0 ? [
  ...s.players.filter(p => !p.hunter && p.alive && p.still >= C.scanStill).map(p => p.eid),
  ...s.npcs.filter(n => n.alive && n.still >= C.scanStill).map(n => n.eid)] : [];

// points for one player after a finished round: hunter 1 per hider shot + 3 for a win; hider 2 for surviving + 3 for a team win
export function roundPoints(s, playerId) {
  const p = s.players[playerId], dead = hiders(s).filter(q => !q.alive).length;
  return p.hunter ? dead + (s.winner === 'hunter' ? 3 : 0) : (p.alive ? 2 : 0) + (s.winner === 'hiders' ? 3 : 0);
}
