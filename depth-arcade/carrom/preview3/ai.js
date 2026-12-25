// The computer player: tries many shots in a private copy of the board and takes the best one, with a human hand's error.
import { P, POCKETS, clonePieces, stepSim, anyMoving, speedOf } from './physics.js?v=303';
import { KIND, PTS, SEAT_A, rot, DRY_HINT } from './rules.js?v=303';
// tries = shots it looks at, hand = aiming error in radians, pick = how many of the best shots it chooses from
export const LEVELS = { easy: { tries: 44, hand: 0.05, pick: 3 }, normal: { tries: 80, hand: 0.033, pick: 2 }, hard: { tries: 190, hand: 0.011, pick: 1 } };

/** Generator: yields between small pieces of work so the picture never stops; returns { x, aim, v } as seen from the seat at the bottom. */
export function* plan(st, level = 'normal', rnd = Math.random) {
  const L = LEVELS[level], t = st.turn, mine = KIND[t], other = KIND[1 - t], a = -SEAT_A[st.seat], between = (lo, hi) => lo + rnd() * (hi - lo);
  const base = clonePieces(st.ps); for (const p of base) Object.assign(p, rot(p.x, p.y, a), { vx: 0, vy: 0 });
  const si = base.findIndex(p => p.kind === 's'), covered = st.queenCovered[0] || st.queenCovered[1], pend = st.queenPending[t];
  const targets = base.filter(p => p.inPlay && (st.points ? p.kind !== 's' : p.kind === mine || (p.kind === 'q' && !covered && !pend))), shots = [];
  for (const c of targets) for (const [px, py] of POCKETS) {
    const d = Math.hypot(px - c.x, py - c.y) || 1, ux = (px - c.x) / d, uy = (py - c.y) / d, gx = c.x - ux * (c.r + P.STRIKER_R), gy = c.y - uy * (c.r + P.STRIKER_R);
    if (gy < -P.BASE_Y + 3) continue;
    for (let x = -25.6; x <= 25.7; x += 4.26) {
      const dx = gx - x, dy = gy + P.BASE_Y, l = Math.hypot(dx, dy), cut = (dx * ux + dy * uy) / l; if (cut < 0.2) continue;
      const need = Math.sqrt(2 * P.SLOW * (d * 1.25)) / cut * 0.9, v = Math.min(P.MAX_V, Math.sqrt(need * need + 2 * P.SLOW * l) * between(1, 1.35));
      shots.push({ x, aim: Math.atan2(dy, dx), v });
    }
  }
  for (let i = shots.length - 1; i > 0; i--) { const j = rnd() * (i + 1) | 0; [shots[i], shots[j]] = [shots[j], shots[i]]; }
  shots.length = Math.min(shots.length, L.tries);
  for (let i = 0; i < 12; i++) { const x = between(-25, 25); shots.push({ x, aim: Math.atan2(between(-5, 20) + P.BASE_Y, between(-30, 30) - x), v: speedOf(between(0.5, 1)) }); }
  const done = []; let k = 0;
  for (const c of shots) {
    if (++k % 6 === 0) yield;
    const ps = clonePieces(base), s = ps[si]; s.inPlay = true; s.x = c.x; s.y = -P.BASE_Y;
    if (ps.some(p => p !== s && p.inPlay && Math.hypot(p.x - s.x, p.y - s.y) < p.r + s.r + 0.02)) continue;
    s.vx = Math.cos(c.aim) * c.v; s.vy = Math.sin(c.aim) * c.v; const out = []; for (let i = 0; i < 12 && anyMoving(ps); i++) out.push(...stepSim(ps, 240));
    let score = 0, own = 0;
    for (const p of out) if (st.points) score += p.kind === 's' ? -30 : PTS[p.kind]; else if (p.kind === 's') score -= 40; else if (p.kind === mine) { score += 10; own++; } else if (p.kind === other) score -= 7; else score += st.dry >= DRY_HINT ? 16 : 6;
    if (pend && !own) score -= 8;
    done.push({ ...c, score: score + rnd() * 0.5 });
  }
  done.sort((p, q) => q.score - p.score);
  const best = done[Math.min(done.length - 1, rnd() * L.pick | 0)] || { x: 0, aim: Math.PI / 2 + 0.2, v: 200 };
  const err = L.hand * (1 + st.streak * 0.6), hand = () => (rnd() + rnd() + rnd() - 1.5) / 1.5;   // every extra turn in a row makes the hand less steady
  return { x: best.x, aim: best.aim + hand() * err, v: Math.min(P.MAX_V, best.v * (1 + hand() * err * 2.5)) };
}
export function planNow(st, level, rnd) { const g = plan(st, level, rnd); let r; do r = g.next(); while (!r.done); return r.value; }
