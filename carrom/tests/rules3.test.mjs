import { test } from 'node:test'; import assert from 'node:assert/strict';
import { newState, settle, coinsLeft, homeStriker, DRY_END } from '../previews/preview3/rules.js?v=302';
const all = (st, k) => st.ps.filter(p => p.kind === k), off = (...c) => c.map(p => { p.inPlay = false; return p; });
test('you win with all coins when the opponent covered the queen', () => { const st = newState(); st.queenCovered[1] = true; off(...all(st, 'q')); const w = off(...all(st, 'w')); const r = settle(st, [w[0]]); assert.ok(r.over); assert.equal(r.winner, 0); });
test('the last coin before the queen comes back, for either colour', () => { for (const k of ['w', 'b']) { const st = newState(), c = off(...all(st, k)), r = settle(st, [c[0]]); assert.equal(coinsLeft(st, k === 'w' ? 0 : 1), 1); assert.ok(!r.over); assert.equal(st.turn, 1); } });
test('striker in a pocket: a coin comes back and the turn passes', () => { const st = newState(), w = off(...all(st, 'w').slice(0, 2)); off(st.striker); const r = settle(st, [w[1], st.striker]); assert.ok(r.foul); assert.equal(coinsLeft(st, 0), 8); assert.equal(st.turn, 1); assert.equal(st.fouls[0], 1); homeStriker(st); assert.ok(st.striker.inPlay && st.striker.y > 28); });
test('queen: covered by the next shot, by the same shot, or it returns', () => {
  let st = newState(), q = off(...all(st, 'q')); let r = settle(st, q); assert.ok(r.again && st.queenPending[0]); settle(st, off(all(st, 'w')[0])); assert.ok(st.queenCovered[0]);
  st = newState(); settle(st, off(all(st, 'q')[0], all(st, 'w')[0])); assert.ok(st.queenCovered[0]);
  st = newState(); q = off(...all(st, 'q')); settle(st, q); r = settle(st, []); assert.ok(q[0].inPlay && !r.again && !st.queenPending[0]); assert.equal(st.turn, 1);
});
test('nobody scores for 24 shots: most coins wins', () => { const st = newState(); settle(st, off(all(st, 'w')[0])); let r; for (let i = 0; i < DRY_END; i++) r = settle(st, []); assert.ok(r.over && r.stale); assert.equal(r.winner, 0); });
test('points: 10, 5, 25, -10; again after a coin; a clear board ends it', () => {
  const st = newState({ mode: 'team', points: true }); assert.ok(settle(st, off(all(st, 'w')[0], all(st, 'b')[0], all(st, 'q')[0])).again); assert.equal(st.score[0], 40); assert.equal(st.seat, 0);
  assert.ok(!settle(st, off(st.striker)).again); assert.equal(st.score[0], 30); assert.equal(st.seat, 1); st.striker.inPlay = true; const rest = off(...st.ps.filter(p => p.kind !== 's' && p.inPlay)); const r = settle(st, rest); assert.ok(r.over); assert.equal(r.winner, 1);
});
test('seats: two players swap bottom and top, teams go around', () => { const go = mode => { const st = newState({ mode }), s = []; for (let i = 0; i < 5; i++) { s.push(st.seat + ':' + st.turn); settle(st, []); } return s.join(' '); }; assert.equal(go('two'), '0:0 2:1 0:0 2:1 0:0'); assert.equal(go('cpu'), go('two')); assert.equal(go('team'), '0:0 1:1 2:0 3:1 0:0'); });
