// Carrom rules: whose turn, queen, fouls, points, end of the game. No page and no graphics code.
import { P, layout, piece, placeFree } from './physics.js?v=303';
export const KIND = ['w', 'b'], PTS = { w: 10, b: 5, q: 25, s: -10 };
export const DRY_HINT = 8, DRY_END = 24;   // shots in a row in which nothing falls: a hint, then the end by coins
// Seats clockwise: 0 bottom, 1 left, 2 top, 3 right. rot(x, y, SEAT_A[seat]) turns "as seen from that seat" into board positions.
export const SEAT_A = [0, -Math.PI / 2, Math.PI, Math.PI / 2];
export const rot = (x, y, a) => ({ x: x * Math.cos(a) - y * Math.sin(a), y: x * Math.sin(a) + y * Math.cos(a) });

/** mode: 'cpu' (you against the computer), 'two' (two people), 'team' (2 v 2). points: any coin scores. */
export function newState({ mode = 'cpu', points = false } = {}) {
  const ps = layout(), striker = piece(19, 's', 0, -P.BASE_Y); ps.push(striker);
  const st = { mode, points, ps, striker, seat: 0, turn: 0, score: [0, 0], queenPending: [false, false], queenCovered: [false, false], dry: 0, streak: 0, fouls: [0, 0], shots: [0, 0], over: false };
  homeStriker(st); return st;
}
export const coinsLeft = (st, team) => st.ps.reduce((n, p) => n + (p.kind === KIND[team] && p.inPlay ? 1 : 0), 0);
export const strikerFree = st => { const s = st.striker; return st.ps.every(p => p === s || !p.inPlay || Math.hypot(p.x - s.x, p.y - s.y) > p.r + s.r + 0.02); };
/** fx = place on the player's own line, -25.6 (left) to 25.6 (right) */
export function placeStriker(st, fx) { const w = rot(Math.max(-P.REACH, Math.min(P.REACH, fx)), -P.BASE_Y, SEAT_A[st.seat]); st.striker.x = w.x; st.striker.y = w.y; }
export const strikerX = st => rot(st.striker.x, st.striker.y, -SEAT_A[st.seat]).x;
export function homeStriker(st) {
  const s = st.striker; s.inPlay = true; s.vx = s.vy = s.spin = 0; delete s.fall; placeStriker(st, 0);
  for (let i = 1; i < 36 && !strikerFree(st); i++) placeStriker(st, (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 1.5);
}
function bring(st, kind) { const c = st.ps.find(p => p.kind === kind && !p.inPlay); if (!c) return false; placeFree(st.ps, c, 0, 0); c.inPlay = true; c.vx = c.vy = c.spin = 0; delete c.fall; return true; }
function next(st) { if (st.mode === 'team') { st.seat = (st.seat + 1) % 4; st.turn = st.seat % 2; } else { st.turn = 1 - st.turn; st.seat = st.turn * 2; } st.streak = 0; }
const lead = st => st.score[0] > st.score[1] ? 0 : st.score[1] > st.score[0] ? 1 : 2;   // 2 = draw

/** Call when everything has stopped. Changes the state (turn, queen, coins that come back) and says what happened. */
export function settle(st, pocketed) {
  const t = st.turn, o = 1 - t, had = k => pocketed.filter(p => p.kind === k).length, foul = had('s') > 0, msgs = [];
  const res = { msgs, again: false, foul, over: false, winner: null, stale: false };
  const end = (w, stale = false) => { st.over = res.over = true; res.winner = w; res.stale = stale; return res; };
  st.shots[t]++; if (foul) st.fouls[t]++;
  st.dry = pocketed.some(p => p.kind !== 's') ? 0 : st.dry + 1;
  if (st.points) {
    const gain = pocketed.reduce((n, p) => n + PTS[p.kind], 0); st.score[t] += gain;
    if (foul) msgs.push('Foul: the striker fell in'); if (gain) msgs.push((gain > 0 ? '+' : '') + gain);
    if (!st.ps.some(p => p.kind !== 's' && p.inPlay)) return end(lead(st));
    if (st.dry >= DRY_END) return end(lead(st), true);
    res.again = !foul && pocketed.length > 0; if (res.again) st.streak++; else next(st); return res;
  }
  const own = had(KIND[t]), other = had(KIND[o]), queen = had('q') > 0;
  const queenBack = () => { bring(st, 'q'); st.queenPending[t] = false; };
  if (own) { res.again = true; msgs.push(own > 1 ? `${own} coins!` : 'Nice shot!'); }
  if (other) msgs.push('That was the other colour');
  if (foul) {
    res.again = false; if (queen || st.queenPending[t]) queenBack();
    msgs.length = 0; msgs.push(bring(st, KIND[t]) ? 'Foul: the striker fell in. One coin comes back' : 'Foul: the striker fell in');
  } else if (queen || st.queenPending[t]) {
    if (own) { st.queenCovered[t] = true; st.queenPending[t] = false; msgs.push('The queen is yours!'); }
    else if (queen) { st.queenPending[t] = true; res.again = true; msgs.push('Queen! Now pocket one of your coins'); }
    else { queenBack(); msgs.push('The queen goes back to the middle'); }
  }
  // the queen must be covered (by anyone) before either colour is finished
  const gone = st.queenCovered[0] || st.queenCovered[1];
  if (!gone) for (const k of [t, o]) if (coinsLeft(st, k) === 0 && bring(st, KIND[k])) { res.again = false; msgs.push('Queen first: the last coin comes back'); }
  st.score = [9 - coinsLeft(st, 0), 9 - coinsLeft(st, 1)];
  if (gone) for (const k of [t, o]) if (coinsLeft(st, k) === 0) return end(k);
  if (st.dry >= DRY_END) return end(lead(st), true);
  if (st.dry === DRY_HINT) msgs.push(gone ? 'Nobody is scoring: go for your coins' : 'Nobody is scoring: try the queen');
  if (res.again) st.streak++; else next(st);
  return res;
}
