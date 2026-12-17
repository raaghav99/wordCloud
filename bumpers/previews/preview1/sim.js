// Bumper Rally rules + physics. Pure and deterministic: no DOM, no three.js, no Math.random, no clocks.
// Lockstep contract: every client calls step(state, inputs) with the SAME inputs at the SAME tick -> identical state.
// inputs: { [kartId]: { steer: -1..1 (+ = right), boost: bool, brake: bool } }. Bots are driven by botInput(state, kart) (also deterministic).
// Heading convention: forward = (sin a, cos a); steer right decreases a (camera looks along +z from behind a=0).
export const DT = 1 / 60;
export const CFG = {
  R: 1.15, MAXV: 27, ACCEL: 15, BRAKE: 34, TURN: 2.25, LAT_DAMP: 5.5, OFF_MULT: 0.55, OFF_DRAG: 1.6,
  WALL_PAD: 4.5, BOOST_MULT: 1.42, BOOST_ACCEL: 55, BOOST_T: 1.3, PAD_T: 0.9, MAX_CHARGES: 2, ORB_RESPAWN: 5, ORB_R: 2.2, PAD_R: 3.2,
  COUNTDOWN: 3.2, FINISH_GRACE: 25, LAPS: 3, RESTITUTION: 0.85,
};
export const mulberry32 = a => () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

export const TRACKS = [
  { name: 'Sunny Loop', hw: 9.5, pts: [[0, -80], [60, -75], [100, -30], [95, 35], [50, 70], [-10, 55], [-40, 75], [-90, 50], [-100, -10], [-70, -60]],
    pads: [0.12, 0.55, 0.86], orbs: [[0.05, -4], [0.3, 4], [0.45, -4], [0.7, 4], [0.95, 0]] },
  { name: 'Zig Zag', hw: 9.5, pts: [[0, -70], [70, -70], [108, -25], [78, 15], [108, 58], [50, 98], [-20, 70], [-60, 90], [-105, 40], [-72, 2], [-112, -36], [-70, -78]],
    oils: [[0.16, 2], [0.47, -2], [0.8, 1]],
    pads: [0.08, 0.4, 0.72], orbs: [[0.02, 4], [0.22, -4], [0.5, 4], [0.62, -4], [0.9, 0]] },
  { name: 'Hairpin Hills', hw: 9.5, pts: [[0, -92], [72, -88], [108, -42], [76, 0], [22, 20], [-30, 40], [-22, 86], [-72, 102], [-112, 60], [-108, 0], [-112, -50], [-62, -90]],
    pads: [0.06, 0.38, 0.7], orbs: [[0.03, 4], [0.2, -4], [0.46, 4], [0.6, -4], [0.85, 0]] },
];

// Closed Catmull-Rom through the control points, resampled to ~2 unit spacing. Sample i has position, unit tangent t, unit normal n (to the right, in x/z).
export function buildTrack(def) {
  const P = def.pts, n = P.length, raw = [];
  for (let i = 0; i < n; i++) {
    const p0 = P[(i + n - 1) % n], p1 = P[i], p2 = P[(i + 1) % n], p3 = P[(i + 2) % n];
    for (let k = 0; k < 24; k++) {
      const t = k / 24, t2 = t * t, t3 = t2 * t;
      raw.push([0, 1].map(c => 0.5 * (2 * p1[c] + (-p0[c] + p2[c]) * t + (2 * p0[c] - 5 * p1[c] + 4 * p2[c] - p3[c]) * t2 + (-p0[c] + 3 * p1[c] - 3 * p2[c] + p3[c]) * t3)));
    }
  }
  const cum = [0]; for (let i = 1; i <= raw.length; i++) { const a = raw[i - 1], b = raw[i % raw.length]; cum.push(cum[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1])); }
  const len = cum[raw.length], N = Math.round(len / 2), pts = [];
  let j = 0;
  for (let i = 0; i < N; i++) {
    const s = i * len / N; while (cum[j + 1] < s) j++;
    const a = raw[j], b = raw[(j + 1) % raw.length], f = (s - cum[j]) / (cum[j + 1] - cum[j]);
    pts.push({ x: a[0] + (b[0] - a[0]) * f, z: a[1] + (b[1] - a[1]) * f, s });
  }
  for (let i = 0; i < N; i++) {
    const a = pts[(i + N - 1) % N], b = pts[(i + 1) % N], dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz);
    pts[i].tx = dx / l; pts[i].tz = dz / l; pts[i].nx = -pts[i].tz; pts[i].nz = pts[i].tx;   // for tangent (tx,tz) the "right" normal in this handedness is (-tz, tx)
  }
  const at = u => pts[((Math.round(u * N) % N) + N) % N];
  return { name: def.name, hw: def.hw, N, len, pts, step: len / N,
    oils: (def.oils || []).map(([u, off]) => { const p = at(u); return { x: p.x + p.nx * off, z: p.z + p.nz * off, s: p.s }; }),
    pads: def.pads.map(u => { const p = at(u); return { x: p.x, z: p.z, s: p.s }; }),
    orbDefs: def.orbs.map(([u, off], id) => { const p = at(u); return { id, x: p.x + p.nx * off, z: p.z + p.nz * off, s: p.s }; }) };
}
const trackCache = {};
export const getTrack = i => trackCache[i] || (trackCache[i] = buildTrack(TRACKS[i]));
const wrapD = (d, len) => { d %= len; if (d > len / 2) d -= len; else if (d < -len / 2) d += len; return d; };

/** racers: [{ id, name, color, bot, skill }]. Karts start on a 2-wide grid behind the line (s = 0). */
export function createRace({ seed = 1, track = 0, laps = CFG.LAPS, racers }) {
  const T = getTrack(track), karts = [], rl = mulberry32((seed >>> 0) ^ 0x9e3779b9);   // the seed picks each bot's favourite lane
  racers.forEach((r, i) => {
    const row = Math.floor(i / 2), side = i % 2 ? 1 : -1, back = 5 + row * 4.6 + (i % 2 ? 1.6 : 0), idx = ((Math.round(-back / T.step) % T.N) + T.N) % T.N, p = T.pts[idx];
    const x = p.x + p.nx * side * 3.4, z = p.z + p.nz * side * 3.4;
    karts.push({ id: r.id, name: r.name, color: r.color, bot: !!r.bot, skill: r.skill ?? 0.7, x, z, a: Math.atan2(p.tx, p.tz), vx: 0, vz: 0, idx, total: -back, lap: 0, rank: i + 1,
      boostT: 0, charges: 0, offT: 0, finished: false, finishT: null, place: null, bumpCd: 0, slipT: 0, lane: (rl() - 0.5) * 8, steer: 0 });
  });
  return { tick: 0, phase: 'countdown', t: -CFG.COUNTDOWN, seed, rng: seed >>> 0, track, laps, karts, orbs: T.orbDefs.map(o => ({ id: o.id, t: 0 })), events: [], firstFinishT: null, over: false, order: [] };
}
const rand = st => { st.rng = (st.rng + 0x6D2B79F5) | 0; let t = Math.imul(st.rng ^ st.rng >>> 15, 1 | st.rng); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

function rankKarts(st) {
  const arr = st.karts.slice().sort((a, b) => (a.finished !== b.finished ? (a.finished ? -1 : 1) : a.finished ? a.finishT - b.finishT : b.total - a.total));
  arr.forEach((k, i) => { k.rank = i + 1; }); st.order = arr.map(k => k.id);
}

export function step(st, inputs = {}) {
  st.events.length = 0;
  const T = getTrack(st.track), dt = DT; st.tick++; st.t += dt;
  if (st.phase === 'countdown') { if (st.t >= 0) { st.phase = 'race'; st.events.push({ e: 'go' }); } else { const c = Math.ceil(-st.t); if (Math.abs(st.t + c) < dt / 2 + 1e-9 || Math.abs(st.t + c - 1) < 1e-9) st.events.push({ e: 'tick', n: c }); } }
  const racing = st.phase === 'race';
  for (const k of st.karts) {
    const inp = inputs[k.id] || {}, steer = Math.max(-1, Math.min(1, +inp.steer || 0));
    k.steer = steer;
    const fx = Math.sin(k.a), fz = Math.cos(k.a);
    let fwd = k.vx * fx + k.vz * fz, lat = k.vx * fz - k.vz * fx;   // lat: component to the kart's right (fz,-fx)
    const wasBoost = k.boostT > 0; k.boostT = Math.max(0, k.boostT - dt);
    // Rubber band: bots only; leader slightly slower, tail slightly faster (keeps an 8 kart pack together without touching the human).
    const band = k.bot ? 0.955 + k.skill * 0.05 + 0.0045 * (k.rank - 1) : 1;
    let vmax = CFG.MAXV * band * (k.boostT > 0 ? CFG.BOOST_MULT : 1);
    const off = k.offT > 0; k.offT = Math.max(0, k.offT - dt);
    if (off) vmax = Math.min(vmax, CFG.MAXV * CFG.OFF_MULT * (k.boostT > 0 ? 1.15 : 1));
    if (!racing || k.finished && st.over) vmax = racing ? vmax : 0;
    if (racing && inp.boost && k.charges > 0 && k.boostT <= 0 && !k.finished) { k.charges--; k.boostT = CFG.BOOST_T; st.events.push({ e: 'boost', id: k.id }); }
    if (k.finished) vmax *= 0.5;   // coast gently after the flag
    const acc = k.boostT > 0 ? CFG.BOOST_ACCEL : CFG.ACCEL;
    if (racing && inp.brake && !k.finished) fwd = Math.max(0, fwd - CFG.BRAKE * dt);
    else if (fwd < vmax) fwd = Math.min(vmax, fwd + acc * dt);
    else fwd = Math.max(vmax, fwd - (off ? CFG.OFF_DRAG * 14 : 10) * dt);
    k.slipT = Math.max(0, (k.slipT || 0) - dt);   // oil slick: loose grip for a moment
    lat -= lat * Math.min(1, CFG.LAT_DAMP * dt * (k.slipT > 0 ? 0.25 : 1));
    const sp = Math.abs(fwd), turnK = Math.min(1, 0.25 + sp / 9) * (1 - 0.28 * Math.min(1, sp / (CFG.MAXV * 1.2)));
    if (racing || st.phase === 'countdown') k.a -= steer * CFG.TURN * turnK * dt * (k.slipT > 0 ? 0.55 : 1) * (fwd >= 0 ? 1 : -1);
    const nfx = Math.sin(k.a), nfz = Math.cos(k.a);
    // velocity: keep the forward speed along the NEW heading, lateral slip stays (the slide makes bumps and corners feel loose)
    k.vx = nfx * fwd + nfz * lat; k.vz = nfz * fwd - nfx * lat;
    k.x += k.vx * dt; k.z += k.vz * dt;
    // track progress: nearest centerline sample around the previous one
    let best = k.idx, bd = 1e18;
    for (let d = -10; d <= 10; d++) { const i = (k.idx + d + T.N) % T.N, p = T.pts[i], dd = (p.x - k.x) ** 2 + (p.z - k.z) ** 2; if (dd < bd) { bd = dd; best = i; } }
    const dIdx = wrapD((best - k.idx) * T.step, T.len); k.total += dIdx; k.idx = best;
    const p = T.pts[best], off2 = (k.x - p.x) * p.nx + (k.z - p.z) * p.nz, ad = Math.abs(off2);   // signed lateral offset (+ right)
    k.off = off2;
    if (ad > T.hw) { k.offT = 0.12; if (!off && ad > T.hw + 0.8) st.events.push({ e: 'grass', id: k.id }); }
    const lim = T.hw + CFG.WALL_PAD;
    if (ad > lim) {   // wall: push back inside, kill the outward velocity, lose speed
      const sgn = Math.sign(off2), over = ad - lim; k.x -= p.nx * sgn * over; k.z -= p.nz * sgn * over;
      const vn = (k.vx * p.nx + k.vz * p.nz) * sgn;
      if (vn > 0) { k.vx -= p.nx * sgn * vn * 1.35; k.vz -= p.nz * sgn * vn * 1.35; k.vx *= 0.88; k.vz *= 0.88; if (vn > 5 && k.bumpCd <= 0) { st.events.push({ e: 'wall', id: k.id, s: vn }); k.bumpCd = 0.25; } }
    }
    k.bumpCd = Math.max(0, k.bumpCd - dt);
    if (wasBoost && k.boostT <= 0) st.events.push({ e: 'boostend', id: k.id });
    // pads (auto boost) and orbs (stored boost)
    if (racing && !k.finished) {
      for (const oi of T.oils) if ((oi.x - k.x) ** 2 + (oi.z - k.z) ** 2 < 3.4 ** 2) { if (k.slipT <= 0) st.events.push({ e: 'oil', id: k.id }); k.slipT = 0.9; }
      for (const pd of T.pads) if ((pd.x - k.x) ** 2 + (pd.z - k.z) ** 2 < CFG.PAD_R ** 2 && k.boostT < CFG.PAD_T * 0.6) { k.boostT = CFG.PAD_T; st.events.push({ e: 'pad', id: k.id }); }
      for (const o of T.orbDefs) { const os = st.orbs[o.id]; if (os.t <= 0 && k.charges < CFG.MAX_CHARGES && (o.x - k.x) ** 2 + (o.z - k.z) ** 2 < CFG.ORB_R ** 2) { os.t = CFG.ORB_RESPAWN; k.charges++; st.events.push({ e: 'orb', id: k.id }); } }
    }
  }
  for (const o of st.orbs) if (o.t > 0) o.t = Math.max(0, o.t - dt);
  // kart vs kart: circles, push apart, exchange the normal velocity (with a little extra pop)
  const K = st.karts, D = CFG.R * 2;
  for (let i = 0; i < K.length; i++) for (let j = i + 1; j < K.length; j++) {
    const a = K[i], b = K[j], dx = b.x - a.x, dz = b.z - a.z, d2 = dx * dx + dz * dz;
    if (d2 >= D * D || d2 < 1e-9) continue;
    const d = Math.sqrt(d2), nx = dx / d, nz = dz / d, pen = D - d;
    a.x -= nx * pen / 2; a.z -= nz * pen / 2; b.x += nx * pen / 2; b.z += nz * pen / 2;
    const rv = (b.vx - a.vx) * nx + (b.vz - a.vz) * nz;
    if (rv < 0) {
      const j2 = -(1 + CFG.RESTITUTION) * rv / 2;
      a.vx -= nx * j2; a.vz -= nz * j2; b.vx += nx * j2; b.vz += nz * j2;
      if (-rv > 3 && (a.bumpCd <= 0 || b.bumpCd <= 0)) { st.events.push({ e: 'bump', a: a.id, b: b.id, s: -rv, x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 }); a.bumpCd = b.bumpCd = 0.2; }
    }
  }
  // finish line + race end
  const need = st.laps * T.len;
  for (const k of K) {
    k.lap = Math.min(st.laps, Math.max(0, Math.floor(k.total / T.len)) + 1);
    if (racing && !k.finished && k.total >= need) { k.finished = true; k.finishT = st.t; k.place = K.filter(o => o.finished).length; st.events.push({ e: 'finish', id: k.id, place: k.place }); if (st.firstFinishT == null) st.firstFinishT = st.t; }
  }
  rankKarts(st);
  if (racing && !st.over) {
    const humansDone = K.filter(k => !k.bot).every(k => k.finished), allDone = K.every(k => k.finished), humans = K.some(k => !k.bot);
    if (allDone || (st.firstFinishT != null && st.t - st.firstFinishT > CFG.FINISH_GRACE) || (humans && humansDone && st.t - Math.max(...K.filter(k => !k.bot).map(k => k.finishT)) > 4)) {
      st.over = true; st.phase = 'done';
      for (const k of K) if (!k.finished) { k.place = k.rank; }   // DNFs ranked by distance covered
      rankKarts(st); K.forEach(k => { if (!k.finished) k.place = k.rank; });
      st.events.push({ e: 'over' });
    }
  }
}

/** Deterministic bot driver. Aims at a point ahead on the centerline with a personal lane offset, dodges karts in front, uses stored boost on straights. */
export function botInput(st, k) {
  const T = getTrack(st.track), sk = k.skill, v = Math.hypot(k.vx, k.vz);
  const look = 7 + v * (0.28 + 0.1 * (1 - sk)), ahead = Math.round(look / T.step);
  const p = T.pts[(k.idx + ahead) % T.N], q = T.pts[(k.idx + ahead * 2) % T.N];
  let lane = k.lane + Math.sin(st.tick * 0.013 + k.idx * 0.0 + k.lane) * 1.6;
  // dodge: nearest kart close in front in a similar lane -> shift away
  for (const o of st.karts) {
    if (o === k) continue;
    const dx = o.x - k.x, dz = o.z - k.z, d = Math.hypot(dx, dz); if (d > 11 || d < 0.1) continue;
    const fx = Math.sin(k.a), fz = Math.cos(k.a), front = (dx * fx + dz * fz) / d, side = (dx * fz - dz * fx);
    if (front > 0.35) lane += (side > 0 ? -1 : 1) * (11 - d) * 0.55 * (0.5 + sk * 0.5);
    else if (sk > 0.75 && d < 4.2 && front > -0.3 && o.rank < k.rank + 2 && Math.abs(side) > 1) lane += (side > 0 ? 1 : -1) * 1.2;   // good bots lean into a neighbour for a shove
  }
  lane = Math.max(-T.hw + 2.8, Math.min(T.hw - 2.8, lane));
  const tx = p.x + p.nx * lane, tz = p.z + p.nz * lane;
  const want = Math.atan2(tx - k.x, tz - k.z); let da = want - k.a; da = Math.atan2(Math.sin(da), Math.cos(da));
  const steer = Math.max(-1, Math.min(1, -da * (1.9 + sk)));
  // turn sharpness further ahead (cos of the angle between the tangents) decides brake / boost use
  const curve = 1 - (p.tx * q.tx + p.tz * q.tz);
  const brake = v > 21 && curve > 0.28 + sk * 0.2 && Math.abs(da) > 0.5;
  const boost = k.charges > 0 && curve < 0.04 && Math.abs(da) < 0.2 && (st.tick + k.idx * 7) % 40 === 0;
  return { steer, boost, brake };
}

export function botInputs(st) { const o = {}; for (const k of st.karts) if (k.bot) o[k.id] = botInput(st, k); return o; }

/** Cheap fingerprint for desync checks (lockstep): same inputs -> same hash. */
export function hashState(st) {
  let h = 2166136261 >>> 0; const mix = n => { h ^= Math.round(n * 1000) | 0; h = Math.imul(h, 16777619) >>> 0; };
  mix(st.tick); for (const k of st.karts) { mix(k.x); mix(k.z); mix(k.a); mix(k.total); mix(k.charges); mix(k.vx); mix(k.vz); }
  return h;
}
export const BOT_NAMES = ['Zippy', 'Turbo', 'Pixel', 'Nova', 'Dash', 'Mochi', 'Ziggy', 'Bolt'];
export const COLORS = ['#ff4d4d', '#2e86ff', '#ffc933', '#37d67a', '#b45cff', '#ff8a2b', '#27d3e6', '#ff5fb0'];
