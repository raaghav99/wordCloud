// Fuse Fiasco rules: pure, deterministic. step(state, taps, dt) -> new state (input untouched). No DOM, no three.js, no Math.random.
// taps: array of booleans per seat (true = that seat pressed its single button during this step).
export const CFG = { rounds: 5, intro: 1.4, boomPause: 2.0, fuseMin: 6, fuseMax: 10, flight: 0.45, minHold: 0.3, maxHold: 3.0, aimBase: 2.2, aimGain: 2.4 };
const TAU = Math.PI * 2;

function rnd(s) { // mulberry32 on s.rng
  s.rng = (s.rng + 0x6D2B79F5) | 0; let t = s.rng;
  t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
export const seatAngle = (i, n) => (i / n) * TAU;
export function nearestSeat(angle, n, exclude) {
  let best = -1, bd = 9;
  for (let i = 0; i < n; i++) {
    if (i === exclude) continue;
    let d = Math.abs(((angle - seatAngle(i, n)) % TAU + TAU + Math.PI) % TAU - Math.PI);
    if (d < bd) { bd = d; best = i; }
  }
  return best;
}
export function newGame(n = 8, seed = 1) {
  const s = { n, seed, rng: seed | 0, round: 0, phase: 'intro', t: 0, holder: 0, hold: 0, aim: 0, aimDir: 1, fuse: 0, fuse0: 1,
    flight: null, shields: Array(n).fill(true), strikes: Array(n).fill(0), loser: -1, winners: [], events: [] };
  startRound(s);
  return s;
}
function startRound(s) {
  s.round++; s.phase = 'intro'; s.t = 0; s.loser = -1; s.flight = null; s.hold = 0;
  s.shields = Array(s.n).fill(true);
  s.fuse = s.fuse0 = CFG.fuseMin + rnd(s) * (CFG.fuseMax - CFG.fuseMin);
  s.holder = Math.floor(rnd(s) * s.n); s.aim = rnd(s) * TAU; s.aimDir = rnd(s) < 0.5 ? 1 : -1;
}
function throwTo(s, from, to, reflected) {
  s.flight = { from, to, t: 0, dur: CFG.flight, reflected: !!reflected };
  s.events.push({ type: reflected ? 'reflect' : 'throw', from, to });
}
function boom(s, at) {
  s.phase = 'boom'; s.t = 0; s.loser = at; s.flight = null; s.strikes[at]++;
  s.events.push({ type: 'boom', at });
}
export function step(prev, taps, dt) {
  const s = structuredClone(prev); s.events = [];
  s.t += dt;
  if (s.phase === 'intro') { if (s.t >= CFG.intro) { s.phase = 'play'; s.t = 0; s.events.push({ type: 'go' }); } return s; }
  if (s.phase === 'boom') {
    if (s.t >= CFG.boomPause) {
      if (s.round >= CFG.rounds) { s.phase = 'over'; s.t = 0; const m = Math.min(...s.strikes); s.winners = s.strikes.map((v, i) => v === m ? i : -1).filter(i => i >= 0); s.events.push({ type: 'over' }); }
      else startRound(s);
    }
    return s;
  }
  if (s.phase !== 'play') return s;
  s.fuse -= dt;
  const speed = CFG.aimBase + CFG.aimGain * (1 - Math.max(0, s.fuse) / s.fuse0);
  if (!s.flight) {
    s.aim = ((s.aim + s.aimDir * speed * dt) % TAU + TAU) % TAU; s.hold += dt;
    if (s.fuse <= 0) { boom(s, s.holder); return s; }
    if ((taps[s.holder] && s.hold >= CFG.minHold) || s.hold >= CFG.maxHold) throwTo(s, s.holder, nearestSeat(s.aim, s.n, s.holder), false);
  } else {
    const f = s.flight; f.t += dt;
    const tgt = f.to;
    if (taps[tgt] && s.shields[tgt] && !f.reflected && f.t < f.dur) { // block: bounce to a random third seat (not blocker, not thrower)
      s.shields[tgt] = false; s.events.push({ type: 'block', at: tgt });
      const opts = []; for (let i = 0; i < s.n; i++) if (i !== tgt && i !== f.from) opts.push(i);
      throwTo(s, tgt, opts[Math.floor(rnd(s) * opts.length)], true);
      return s;
    }
    if (f.t >= f.dur) {
      s.holder = tgt; s.hold = 0; s.flight = null; s.aimDir = rnd(s) < 0.5 ? 1 : -1; s.events.push({ type: 'catch', at: tgt });
      if (s.fuse <= 0) boom(s, tgt);
    }
  }
  return s;
}
// A tap on the targeted seat can still block when the bomb arrives in the same step (f.t>=dur) only if handled above first; documented: block window is the whole flight.
export const winnerText = s => s.winners.length === 1 ? `Seat ${s.winners[0]}` : s.winners.map(i => i).join(', ');
