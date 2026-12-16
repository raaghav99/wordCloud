// Crumble rules: pure, deterministic, no DOM/three. step(state, inputs) is the only thing that changes a match,
// so over mp.js only {tick, player -> heading} needs to cross the network (lockstep), plus hash(state) to detect desyncs.
export const DIRS = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]]; // E NE NW W SW SE (axial q,r)
export const CRACK = 36;        // a stepped-on tile vanishes this many ticks later
export const SHRINK_START = 55, SHRINK_EVERY = 6, SHRINK_FAST_AFTER = 24, SHRINK_FAST_EVERY = 4, SHRINK_WARN = 3, MAX_TICKS = 260;
export const DASH_CD = 8;       // ticks between dashes (input 6..11 = dash along heading input-6: a second tile, pushing whoever stands there)
export const key = (q, r) => q + ',' + r;
export const dist = (q, r) => Math.max(Math.abs(q), Math.abs(r), Math.abs(q + r));

export function createGame({ players = 8, radius = 6 } = {}) {
  if (players < 2 || players > 8) throw new Error('2-8 players');
  const tiles = new Map();                       // key -> {q,r,life}  life=-1 untouched, else ticks left
  for (let q = -radius; q <= radius; q++) for (let r = -radius; r <= radius; r++) if (dist(q, r) <= radius) tiles.set(key(q, r), { q, r, life: -1 });
  const ring = [];                               // cells of ring radius-1, clockwise from east
  const R = radius - 1; let q = R, r = 0;
  for (const d of [2, 3, 4, 5, 0, 1]) for (let i = 0; i < R; i++) { ring.push([q, r]); q += DIRS[d][0]; r += DIRS[d][1]; }
  const ps = [];
  for (let i = 0; i < players; i++) {
    const [pq, pr] = ring[Math.floor(i * ring.length / players)];
    // face the centre: pick the direction that reduces distance most
    let best = 0, bd = 1e9; DIRS.forEach((d, k) => { const dd = dist(pq + d[0], pr + d[1]); if (dd < bd) { bd = dd; best = k; } });
    ps.push({ id: i, q: pq, r: pr, dir: best, alive: true, place: 0, out: -1, pushed: 0, cd: 0 });
    tiles.get(key(pq, pr)).life = CRACK;
  }
  return { tick: 0, radius, tiles, players: ps, over: false, winner: -1, events: [] };
}

// outer ring starts to fall every SHRINK_EVERY ticks from SHRINK_START; after SHRINK_FAST_AFTER more ticks it speeds up so rounds cannot drag on
export const shrinkNow = t => { const x = t - SHRINK_START; return x >= 0 && (x < SHRINK_FAST_AFTER ? x % SHRINK_EVERY === 0 : (x - SHRINK_FAST_AFTER) % SHRINK_FAST_EVERY === 0); };
const has = (s, q, r) => s.tiles.has(key(q, r));
export function aliveCount(s) { return s.players.filter(p => p.alive).length; }

// inputs: array indexed by player id, each a heading 0..5 or null/undefined (keep heading)
export function step(s, inputs = []) {
  if (s.over) return s;
  s.events = [];
  const P = s.players, alive = P.filter(p => p.alive);
  const dashing = [];
  for (const p of alive) {
    if (p.cd > 0) p.cd--;
    let d = inputs[p.id];
    if (Number.isInteger(d) && d >= 6 && d < 12) { d -= 6; if (p.cd === 0) dashing.push(p.id); }
    if (Number.isInteger(d) && d >= 0 && d < 6) p.dir = d;
  }
  const from = new Map(alive.map(p => [p.id, [p.q, p.r]]));
  const tgt = new Map(alive.map(p => [p.id, [p.q + DIRS[p.dir][0], p.r + DIRS[p.dir][1]]]));
  const moving = new Map(alive.map(p => [p.id, true]));
  const pushedTo = new Map(), pusher = new Map();   // occupant id -> [q,r]; occupant id -> pusher id
  let changed = true, guard = 0;
  while (changed && guard++ < 20) {
    changed = false; pushedTo.clear(); pusher.clear();
    const final = new Map();                     // id -> position given current flags
    for (const p of alive) final.set(p.id, moving.get(p.id) ? tgt.get(p.id) : from.get(p.id));
    const bounce = id => { if (moving.get(id)) { moving.set(id, false); changed = true; } };
    // contested targets and swaps
    for (const a of alive) {
      if (!moving.get(a.id)) continue;
      const ta = tgt.get(a.id);
      for (const b of alive) {
        if (b.id <= a.id || !moving.get(b.id)) continue;
        const tb = tgt.get(b.id);
        if ((ta[0] === tb[0] && ta[1] === tb[1]) || (ta[0] === from.get(b.id)[0] && ta[1] === from.get(b.id)[1] && tb[0] === from.get(a.id)[0] && tb[1] === from.get(a.id)[1])) { bounce(a.id); bounce(b.id); }
      }
    }
    if (changed) continue;
    // pushing a stationary occupant
    for (const a of alive) {
      if (!moving.get(a.id)) continue;
      const ta = tgt.get(a.id);
      const occ = alive.find(o => o.id !== a.id && !moving.get(o.id) && from.get(o.id)[0] === ta[0] && from.get(o.id)[1] === ta[1]);
      if (!occ) continue;
      const bq = ta[0] + DIRS[a.dir][0], br = ta[1] + DIRS[a.dir][1];
      const blocked = alive.some(o => o.id !== occ.id && o.id !== a.id && (() => { const f = final.get(o.id); return f[0] === bq && f[1] === br; })());
      const clash = alive.some(o => o.id !== a.id && o.id !== occ.id && moving.get(o.id) && tgt.get(o.id)[0] === bq && tgt.get(o.id)[1] === br);
      if (blocked || clash || pushedTo.has(occ.id)) { bounce(a.id); continue; }
      pushedTo.set(occ.id, [bq, br]); pusher.set(occ.id, a.id);
    }
  }
  for (const p of alive) {
    if (moving.get(p.id)) { const t = tgt.get(p.id); p.q = t[0]; p.r = t[1]; }
    if (pushedTo.has(p.id)) { const t = pushedTo.get(p.id); p.q = t[0]; p.r = t[1]; p.pushed = 1; s.events.push({ t: 'push', id: p.id, by: pusher.get(p.id) }); }
    else p.pushed = 0;
  }
  // dash: after the normal move, a dasher steps one more tile along its heading; a rival there is shoved one tile further (into the void = out)
  for (const id of dashing) {
    const p = P[id]; if (!p.alive) continue;
    const q = p.q + DIRS[p.dir][0], r = p.r + DIRS[p.dir][1]; p.cd = DASH_CD;
    if (!has(s, q, r)) continue;
    const occ = alive.find(o => o.id !== id && o.q === q && o.r === r);
    if (occ) {
      const bq = q + DIRS[p.dir][0], br = r + DIRS[p.dir][1];
      if (alive.some(o => o.id !== occ.id && o.id !== id && o.q === bq && o.r === br)) continue;
      occ.q = bq; occ.r = br; occ.pushed = 1; s.events.push({ t: 'push', id: occ.id, by: id });
    }
    p.q = q; p.r = r;
  }
  s.tick++;
  // light the tiles that were stepped on
  for (const p of alive) { const t = s.tiles.get(key(p.q, p.r)); if (t && t.life < 0) t.life = CRACK; }
  // shrinking: mark the outermost ring to fall soon
  if (shrinkNow(s.tick) && s.tiles.size) {
    let m = 0; for (const t of s.tiles.values()) m = Math.max(m, dist(t.q, t.r));
    for (const t of s.tiles.values()) if (dist(t.q, t.r) === m) t.life = t.life < 0 ? SHRINK_WARN : Math.min(t.life, SHRINK_WARN);
  }
  // age all marked tiles (the ones just lit this tick start from CRACK, so they last CRACK-1 further ticks under a player who stays)
  for (const [k, t] of [...s.tiles]) if (t.life >= 0) { t.life--; if (t.life <= 0) { s.tiles.delete(k); s.events.push({ t: 'tile', q: t.q, r: t.r }); } }
  // falling
  const before = aliveCount(s);
  const fell = alive.filter(p => !has(s, p.q, p.r));
  const left = before - fell.length;
  for (const p of fell) { p.alive = false; p.out = s.tick; p.place = left + 1; s.events.push({ t: 'fall', id: p.id }); }
  if (left <= 1 || s.tick >= MAX_TICKS) {
    s.over = true;
    const w = P.filter(p => p.alive);
    for (const p of w) p.place = 1;
    s.winner = w.length === 1 ? w[0].id : -1;
    if (s.tick >= MAX_TICKS) for (const p of w) { p.place = 1; }
  }
  return s;
}

// FNV-1a over the whole state; equal hashes on all clients = still in sync
export function hash(s) {
  let h = 2166136261 >>> 0;
  const mix = n => { h ^= (n | 0) & 0xff; h = Math.imul(h, 16777619) >>> 0; h ^= ((n | 0) >> 8) & 0xff; h = Math.imul(h, 16777619) >>> 0; };
  mix(s.tick);
  for (const p of s.players) { mix(p.q); mix(p.r); mix(p.dir); mix(p.alive ? 1 : 0); mix(p.cd); }
  const ks = [...s.tiles.values()].sort((a, b) => a.q - b.q || a.r - b.r);
  for (const t of ks) { mix(t.q); mix(t.r); mix(t.life); }
  return h >>> 0;
}

export function mulberry32(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
