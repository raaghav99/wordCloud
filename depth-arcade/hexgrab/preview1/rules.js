// Hexgrab rules: a PURE, deterministic step function (no DOM, no three.js, no Math.random, no Date).
// Everyone secretly picks one tile next to their land; all picks resolve at the same instant.
// State is plain JSON so it can later be relayed over mp.js (server runs step(), clients render).
export const RADIUS = 4;                 // 61 tiles
export const MAX_ROUNDS = 18;
const DIRS = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]];

// ---- static board (same for every game)
export const TILES = [];
const idx = new Map();
for (let q = -RADIUS; q <= RADIUS; q++) for (let r = Math.max(-RADIUS, -q - RADIUS); r <= Math.min(RADIUS, -q + RADIUS); r++) {
  idx.set(q + ',' + r, TILES.length);
  TILES.push({ q, r, dist: Math.max(Math.abs(q), Math.abs(r), Math.abs(q + r)) });
}
export const NEIGH = TILES.map(t => DIRS.map(([dq, dr]) => idx.get((t.q + dq) + ',' + (t.r + dr))).filter(i => i !== undefined));
export const VALUE = TILES.map(t => (t.dist === 0 ? 3 : t.dist === 1 ? 2 : 1));
const RING = TILES.map((t, i) => i).filter(i => TILES[i].dist === RADIUS)
  .sort((a, b) => ang(TILES[a]) - ang(TILES[b]));   // outer ring in angular order (24 tiles)
function ang(t) { return Math.atan2(1.5 * t.r, Math.sqrt(3) * (t.q + t.r / 2)); }

// deterministic hash -> [0,1)
export function hash01(a, b, c) {
  let h = (a * 374761393 + b * 668265263 + c * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16;
  h = Math.imul(h ^ (h >>> 15), 2246822519); h ^= h >>> 13;
  return ((h >>> 0) % 100000) / 100000;
}

export function createGame(seed = 1, n = 8) {
  if (n < 2 || n > 8) throw new Error('2-8 players');
  const owner = new Array(TILES.length).fill(-1), homes = [];
  const off = Math.floor(hash01(seed, 7, 7) * RING.length);   // seed rotates the start spots
  for (let p = 0; p < n; p++) { const t = RING[(off + Math.floor(p * RING.length / n)) % RING.length]; homes.push(t); owner[t] = p; }
  const g = { seed, n, round: 0, maxRounds: MAX_ROUNDS, owner, homes, over: false, winners: [], score: [], count: [] };
  return tally(g);
}

function tally(g) {
  g.score = new Array(g.n).fill(0); g.count = new Array(g.n).fill(0);
  g.owner.forEach((o, t) => { if (o >= 0) { g.score[o] += VALUE[t]; g.count[o]++; } });
  return g;
}
const strength = (g, p, t) => NEIGH[t].reduce((s, u) => s + (g.owner[u] === p ? 1 : 0), 0);
export function defence(g, t) {
  const o = g.owner[t]; if (o < 0) return 0;
  return strength(g, o, t) + (g.homes[o] === t ? 99 : 0);   // homes cannot fall
}
export function validTargets(g, p) {
  const out = [];
  for (let t = 0; t < TILES.length; t++) {
    if (g.owner[t] === p || g.homes.includes(t) && g.owner[t] !== -1) continue;
    if (NEIGH[t].some(u => g.owner[u] === p)) out.push(t);
  }
  return out;
}

// picks: array length n of tile index or -1. Returns { state, events }.
export function step(g0, picks) {
  const g = { ...g0, owner: g0.owner.slice(), homes: g0.homes.slice(), winners: [] };
  if (g.over) return { state: g, events: [] };
  const events = [], byTile = new Map();
  for (let p = 0; p < g.n; p++) {
    const t = picks[p];
    if (t === undefined || t === null || t < 0 || !validTargets(g0, p).includes(t)) { events.push({ p, t: -1, result: 'skip' }); continue; }
    if (!byTile.has(t)) byTile.set(t, []);
    byTile.get(t).push(p);
  }
  const captures = [];
  for (const [t, ps] of byTile) {
    const st = ps.map(p => ({ p, s: strength(g0, p, t) }));
    const best = Math.max(...st.map(x => x.s)), top = st.filter(x => x.s === best);
    const def = defence(g0, t);
    const win = top.length === 1 && best > def ? top[0].p : -1;
    for (const x of st) events.push({ p: x.p, t, s: x.s, def, result: x.p === win ? 'win' : 'bounce', rivals: ps.length - 1, prev: g0.owner[t] });
    if (win >= 0) captures.push([t, win]);
  }
  for (const [t, w] of captures) g.owner[t] = w;
  g.round = g0.round + 1;
  tally(g);
  if (g.round >= g.maxRounds || g.owner.every(o => o >= 0) && g.round >= 6 && !canAnyoneFlip(g)) {
    g.over = true;
    const best = Math.max(...g.score);
    let w = g.score.map((s, p) => (s === best ? p : -1)).filter(p => p >= 0);
    const bc = Math.max(...w.map(p => g.count[p])); g.winners = w.filter(p => g.count[p] === bc);
  }
  events.sort((a, b) => a.p - b.p);
  return { state: g, events };
}
function canAnyoneFlip(g) { for (let p = 0; p < g.n; p++) for (const t of validTargets(g, p)) if (strength(g, p, t) > defence(g, t)) return true; return false; }

// Deterministic AI (pure function of state): each bot has a personality from its seat number.
export function aiPick(g, p, level = 0) {   // level: -1 Easy (noisier), 0 Normal, 1 Hard (steadier)
  const c = validTargets(g, p); if (!c.length) return -1;
  const greed = 0.8 + hash01(g.seed, p, 1) * 0.8, aggr = 0.5 + hash01(g.seed, p, 2) * 1.0, noise = (0.4 + hash01(g.seed, p, 3) * 0.8) * (1 - 0.8 * level);
  let bestT = -1, bestS = -1e9;
  for (const t of c) {
    const my = strength(g, p, t), def = defence(g, t);
    let rivals = 0; for (let q = 0; q < g.n; q++) if (q !== p && strength(g, q, t) > 0 && g.owner[t] !== q) rivals++;
    let s;
    if (g.owner[t] < 0) s = VALUE[t] * greed * (1 + 0.15 * my) / (1 + 0.6 * rivals);
    else if (my > def) s = (VALUE[t] * greed + 1.2 * aggr) / (1 + 0.5 * rivals) + 0.5;
    else s = -3 + my * 0.1;     // cannot win this one
    s += (hash01(g.seed, g.round * 16 + p, t) - 0.5) * 2 * noise;
    if (s > bestS) { bestS = s; bestT = t; }
  }
  return bestS < -2 ? -1 : bestT;
}
export const aiPicks = (g, skip = -1, level = 0) => Array.from({ length: g.n }, (_, p) => (p === skip ? -1 : aiPick(g, p, level)));
export function ranking(g) { return [...Array(g.n).keys()].sort((a, b) => g.score[b] - g.score[a] || g.count[b] - g.count[a] || a - b); }
