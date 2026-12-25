// Runs beside the game (a Web Worker), so the picture never waits for the computer player or for the look ahead at the winning shot.
import { P, stepSim, anyMoving } from './physics.js?v=303';
import { settle } from './rules.js?v=303';
import { planNow } from './ai.js?v=303';
/** Plays the shot ahead. If it wins the game: the moment of the deciding coin in seconds (for the slow motion), else Infinity. */
export function lastFall(c) { const log = []; let n = 0, at = Infinity; while (anyMoving(c.ps) && n < 240 * 15) { const o = stepSim(c.ps, 1); n++; if (o.length) { log.push(...o); if (o.some(p => p.kind !== 's')) at = n * P.DT; } } const turn = c.turn, r = settle(c, log); return r.over && !r.stale && r.winner === turn ? at : Infinity; }
export const answer = q => q.job === 'plan' ? planNow(q.st, q.level) : lastFall(q.st);
if (typeof document === 'undefined' && typeof self !== 'undefined') self.onmessage = e => self.postMessage({ id: e.data.id, r: answer(e.data) });
