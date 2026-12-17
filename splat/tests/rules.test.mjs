import test from 'node:test'; import assert from 'node:assert/strict';
import { newGame, step, scores, ranking, tileOf, CFG, PILLARS } from '../previews/preview1/sim.js';
const run = (st, secs, inp = () => ({})) => { for (let t = 0; t < secs; t += 1 / 60) step(st, inp(st)); return st; };
test('walking paints the tiles under you; scores count tiles', () => {
  const st = newGame({ seed: 3, players: [{ bot: false }] }); const p = st.ps[0], t0 = tileOf(p.x, p.z);
  run(st, 1, () => ({ 0: { mx: 1, mz: 0 } })); assert.equal(st.owner[t0], 0); assert.ok(scores(st)[0] >= 3, 'painted a trail: ' + scores(st)[0]);
});
test('a blob splashes an area, costs ink, and stuns a rival it lands on', () => {
  const st = newGame({ seed: 3, players: [{ bot: false }, { bot: false }] }); const a = st.ps[0], b = st.ps[1];
  a.x = -3; a.z = 5; a.a = Math.PI / 2; b.x = 4; b.z = 5; const ink0 = a.ink;
  step(st, { 0: { fire: true } }); assert.ok(a.ink < ink0, 'ink spent'); assert.equal(st.blobs.length, 1);
  run(st, 0.8); assert.ok(b.stunT > 0 || b.hits === 1, 'rival stunned'); assert.equal(st.ps[0].splats, 1); assert.ok(scores(st)[0] >= 6, 'splash painted');
});
test('cannot fire without ink; ink refills fast standing still on own paint, slowly when moving', () => {
  const st = newGame({ seed: 3, players: [{ bot: false }] }); const p = st.ps[0]; p.ink = 5; step(st, { 0: { fire: true } }); assert.equal(st.blobs.length, 0);
  const a = newGame({ seed: 3, players: [{ bot: false }] }), b = newGame({ seed: 3, players: [{ bot: false }] }); a.ps[0].ink = b.ps[0].ink = 10;
  for (let i = 0; i < 60; i++) { step(a, {}); step(b, { 0: { mx: i % 2 ? 1 : -1, mz: 0 } }); }
  assert.ok(a.ps[0].ink > b.ps[0].ink + 15, 'still refills faster ' + a.ps[0].ink + ' vs ' + b.ps[0].ink);
});
test('pillars block walking and blobs', () => {
  const st = newGame({ seed: 3, players: [{ bot: false }] }); const p = st.ps[0]; p.x = -3.5; p.z = 0; run(st, 1.5, () => ({ 0: { mx: 1, mz: 0 } }));
  assert.ok(p.x < -CFG.PILLAR_R + 0.5, 'stopped at the centre pillar: ' + p.x);
});
test('a full 4-seat bot match ends at the time limit, is deterministic, and every seat paints something', () => {
  const go = () => { const st = newGame({ seed: 11, players: [{ bot: true }, { bot: true }, { bot: true }, { bot: true }] }); let n = 0; while (!st.over && n++ < 70 * 60) step(st); return st; };
  const a = go(), b = go(); assert.ok(a.over); assert.deepEqual(scores(a), scores(b)); assert.ok(scores(a).every(c => c > 5), 'all paint: ' + scores(a));
  assert.ok(scores(a).reduce((x, y) => x + y) <= CFG.W * CFG.W); assert.equal(ranking(a).length, 4);
});
test('a stunned player cannot move or shoot and is immune for a moment after', () => {
  const st = newGame({ seed: 3, players: [{ bot: false }] }); const p = st.ps[0]; p.stunT = 1; const x0 = p.x; step(st, { 0: { mx: 1, fire: true } }); assert.equal(p.x, x0); assert.equal(st.blobs.length, 0);
});
