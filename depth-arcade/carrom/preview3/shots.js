// A shot as it travels between two games: where the striker lies, how fast it leaves, and the position after everything has stopped.
// Both sides play the same shot for the eye; the position that came with it always counts. No page and no graphics code (tests: carrom/tests/shots3.test.mjs).
import { stepSim, anyMoving } from './physics.js?v=302';
import { settle, placeStriker, rot, SEAT_A } from './rules.js?v=302';
const KEEP = ['mode', 'points', 'seat', 'turn', 'score', 'queenPending', 'queenCovered', 'dry', 'streak', 'fouls', 'shots', 'over'];
/** the game as plain data, small enough to send */
export const pack = st => ({ ...Object.fromEntries(KEEP.map(k => [k, structuredClone(st[k])])), ps: st.ps.map(p => p.inPlay ? [p.x, p.y] : 0) });
/** puts packed data into a running game; the pieces stay the same objects, so the picture follows */
export function load(st, o) { for (const k of KEEP) st[k] = structuredClone(o[k]); o.ps.forEach((q, i) => { const p = st.ps[i]; p.vx = p.vy = p.spin = 0; if (q) { p.inPlay = true; [p.x, p.y] = q; delete p.fall; } else p.inPlay = false; }); return st; }
export function launch(st, m) { const s = st.striker; [s.x, s.y, s.vx, s.vy] = m.s; }
/** everything about one shot: x = place on the player's line, a = direction as that player sees it, v = speed */
export function makeShot(st, n, x, a, v) {
  const c = structuredClone(st), log = []; placeStriker(c, x); const w = rot(Math.cos(a) * v, Math.sin(a) * v, SEAT_A[c.seat]), m = { t: 'shot', n, x, a, v, s: [c.striker.x, c.striker.y, w.x, w.y] };
  launch(c, m); for (let i = 0; i < 240 * 30 && anyMoving(c.ps); i++) log.push(...stepSim(c.ps, 1)); const r = settle(c, log); m.st = { ...pack(c), res: { msgs: r.msgs, over: r.over, winner: r.winner, stale: r.stale } }; return m;
}
