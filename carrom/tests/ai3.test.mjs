import { test } from 'node:test'; import assert from 'node:assert/strict';
import { Worker, isMainThread, workerData, parentPort } from 'node:worker_threads'; import { fileURLToPath } from 'node:url';
import { P, stepSim, anyMoving } from '../previews/preview3/physics.js?v=303';
import { newState, settle, homeStriker, placeStriker, strikerFree, coinsLeft, rot, SEAT_A } from '../previews/preview3/rules.js?v=303';
import { planNow } from '../previews/preview3/ai.js?v=303';
import { seeded } from './seeded.mjs';
function play(st, a) { placeStriker(st, a.x); assert.ok(strikerFree(st)); const v = rot(Math.cos(a.aim) * a.v, Math.sin(a.aim) * a.v, SEAT_A[st.seat]); st.striker.vx = v.x; st.striker.vy = v.y; const out = []; while (anyMoving(st.ps)) out.push(...stepSim(st.ps, 240)); return out; }
// whole games of the computer against itself; one worker per level so the test stays short
if (!isMainThread) {
  let shots = 0, coins = 0, longest = 0; const { level, games, from } = workerData;
  for (let g = 0; g < games; g++) { const r = seeded(from + g), st = newState({ mode: 'team' }); let run = 0; for (let i = 0; i < 40 && !st.over; i++) { homeStriker(st); const t = st.turn, out = play(st, planNow(st, level, r)), own = out.filter(p => p.kind === 'wb'[t]).length; shots++; coins += own; const res = settle(st, out); run = res.again ? run + own : 0; longest = Math.max(longest, run); } }
  parentPort.postMessage({ level, perShot: coins / shots, longest, shots });
} else {
  test('a legal shot from all four seats', () => { const r = seeded(5), st = newState({ mode: 'team' }); for (let i = 0; i < 4; i++) { homeStriker(st); assert.equal(st.seat, i); const a = planNow(st, 'easy', r); assert.ok(Math.abs(a.x) <= P.REACH && a.v <= P.MAX_V && Math.sin(a.aim) > 0); play(st, a); st.ps.forEach(p => { if (p.kind === 's') p.inPlay = true; }); settle(st, []); } });
  test('Easy < Normal < Hard, and nobody clears the board in one turn', async () => {
    const R = await Promise.all(['easy', 'normal', 'hard'].map(async level => { const q = await Promise.all([1, 51].map(from => new Promise((ok, no) => { const w = new Worker(fileURLToPath(import.meta.url), { workerData: { level, games: 5, from } }); w.on('message', ok); w.on('error', no); }))); const shots = q[0].shots + q[1].shots; return { level, shots, perShot: (q[0].perShot * q[0].shots + q[1].perShot * q[1].shots) / shots, longest: Math.max(q[0].longest, q[1].longest) }; }));
    console.log(R.map(q => `${q.level} ${q.perShot.toFixed(2)} per shot, longest run ${q.longest}, ${q.shots} shots`).join(' | '));
    assert.ok(R[0].perShot < R[1].perShot && R[1].perShot < R[2].perShot); for (const q of R) assert.ok(q.longest < 9);
  });
}
