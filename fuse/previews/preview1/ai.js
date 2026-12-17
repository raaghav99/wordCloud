// AI seats. Own seeded rng so the rules state stays untouched. decide() returns taps[] for this step.
import { seatAngle, CFG } from './rules.js';
const TAU = Math.PI * 2;
export function newAI(n, seed = 7, bonus = 0) {   // bonus: bot level shift (Easy -0.2, Normal 0, Hard +0.2)
  return { rng: (seed * 2654435761) | 0, plan: Array(n).fill(null), skill: Array.from({ length: n }, (_, i) => Math.min(1, Math.max(0.3, 0.55 + ((i * 37) % 10) / 25 + bonus))) };
}
function r(ai) { ai.rng = (ai.rng + 0x6D2B79F5) | 0; let t = ai.rng; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
export function aiTaps(ai, s, humanSeat, dt) {
  const taps = Array(s.n).fill(false);
  if (s.phase !== 'play') { ai.plan.fill(null); return taps; }
  for (let i = 0; i < s.n; i++) {
    if (i === humanSeat || !s.active[i]) continue;
    if (!s.flight && s.holder === i) {
      let p = ai.plan[i];
      if (!p || p.kind !== 'throw') { // choose a victim: prefer the one with the fewest strikes (not me), human slightly more
        let best = -1, bs = -9;
        for (let k = 0; k < s.n; k++) { if (k === i || !s.active[k]) continue; const sc = -s.strikes[k] + r(ai) * 1.6 + (k === humanSeat ? 0.4 : 0); if (sc > bs) { bs = sc; best = k; } }
        p = ai.plan[i] = { kind: 'throw', target: best, wait: 0.35 + r(ai) * 0.9 / ai.skill[i] };
      }
      p.wait -= dt;
      let d = Math.abs(((s.aim - seatAngle(p.target, s.n)) % TAU + TAU + Math.PI) % TAU - Math.PI);
      if (p.wait <= 0 && d < 0.2 + (1 - ai.skill[i]) * 0.5) taps[i] = true;
    } else if (s.flight && s.flight.to === i && !s.flight.reflected) {
      let p = ai.plan[i];
      if (!p || p.kind !== 'block' || p.id !== s.flight.id) p = ai.plan[i] = { kind: 'block', id: s.flight.id, wait: 0.12 + r(ai) * 0.25, will: s.shields[i] && r(ai) < 0.35 + 0.6 * (s.fuse < 3 ? 1 : 0.5) * ai.skill[i] };
      p.wait -= dt;
      if (p.will && p.wait <= 0) taps[i] = true;
    } else if (ai.plan[i] && !(s.flight && s.flight.to === i)) ai.plan[i] = null;
  }
  return taps;
}
