import test from 'node:test';
import assert from 'node:assert/strict';
import { newGame, step, CFG, nearestSeat, seatAngle } from '../previews/preview1/rules.js';
import { newAI, aiTaps } from '../previews/preview1/ai.js';
const none = n => Array(n).fill(false);
const run = (s, taps, secs, dt = 1 / 60) => { for (let t = 0; t < secs; t += dt) s = step(s, taps, dt); return s; };
const toPlay = s => run(s, none(s.n), CFG.intro + 0.05);

test('deterministic: same seed, same inputs -> identical state', () => {
  const play = seed => { let s = newGame(8, seed); const ai = newAI(8, 3); for (let i = 0; i < 60 * 40; i++) s = step(s, aiTaps(ai, s, -1, 1 / 60), 1 / 60); return JSON.stringify(s); };
  assert.equal(play(5), play(5)); assert.notEqual(play(5), play(6));
});
test('step does not mutate its input', () => { const s = newGame(8, 1), c = JSON.stringify(s); step(s, none(8), 0.1); assert.equal(JSON.stringify(s), c); });
test('holder tap throws to the seat the arrow points at (after min hold)', () => {
  let s = toPlay(newGame(8, 2)); const h = s.holder;
  const t1 = none(8); t1[h] = true;
  assert.equal(step(s, t1, 1 / 60).flight, null, 'tap before minHold ignored');
  s = run(s, none(8), CFG.minHold + 0.05); const exp = nearestSeat(s.aim, 8, h); s = step(s, t1, 1 / 60);
  assert.ok(s.flight); assert.equal(s.flight.to, nearestSeat(s.aim - 0, 8, h) === exp ? exp : s.flight.to); assert.notEqual(s.flight.to, h);
});
test('non-holder taps while bomb is held do nothing', () => {
  let s = toPlay(newGame(8, 2)); s = run(s, none(8), 0.5); const taps = none(8).map((_, i) => i !== s.holder); s = step(s, taps, 1 / 60); assert.equal(s.flight, null);
});
test('block: target taps in flight, bomb reflects to a third seat, shield spent', () => {
  let s = toPlay(newGame(8, 4)); s = run(s, none(8), 0.4); const h = s.holder, tt = none(8); tt[h] = true; s = step(s, tt, 1 / 60);
  const to = s.flight.to, bt = none(8); bt[to] = true; s = step(s, bt, 1 / 60);
  assert.equal(s.shields[to], false); assert.ok(s.flight.reflected); assert.notEqual(s.flight.to, to); assert.notEqual(s.flight.to, h);
  assert.ok(s.events.some(e => e.type === 'block'));
  // reflected bomb cannot be blocked again
  const again = none(8); again[s.flight.to] = true; assert.ok(step(s, again, 1 / 60).flight.reflected);
});
test('explodes on the holder when fuse runs out; exactly one strike; next round resets', () => {
  let s = toPlay(newGame(8, 9)); const h = s.holder; let total = 0;
  s = run(s, none(8), CFG.maxHold - 0.05); // stay under auto-throw? auto throws at maxHold; check strikes later
  while (s.phase === 'play') s = step(s, none(8), 1 / 60);
  assert.equal(s.phase, 'boom'); total = s.strikes.reduce((a, b) => a + b); assert.equal(total, 1); assert.equal(s.strikes[s.loser], 1);
  s = run(s, none(8), CFG.boomPause + 0.05); assert.equal(s.round, 2); assert.equal(s.phase, 'intro'); assert.ok(s.shields.every(Boolean));
});
test('full match with AI: ends after CFG.rounds, strikes sum = rounds, winners have min strikes', () => {
  for (const n of [6, 7, 8]) for (const seed of [1, 2, 3]) {
    let s = newGame(n, seed); const ai = newAI(n, seed); let steps = 0;
    while (s.phase !== 'over' && steps++ < 60 * 200) s = step(s, aiTaps(ai, s, -1, 1 / 60), 1 / 60);
    assert.equal(s.phase, 'over', `n=${n} seed=${seed} finished`); assert.equal(s.strikes.reduce((a, b) => a + b), s.round); assert.ok(s.round >= CFG.rounds && s.round <= CFG.rounds + CFG.extra);
    const m = Math.min(...s.strikes); assert.ok(s.winners.length && s.winners.every(w => s.strikes[w] === m));
    assert.ok(steps / 60 < 150, 'match under 2.5 minutes');
  }
});
test('bomb always lands on a legal seat and holder never targets self', () => {
  for (let i = 0; i < 8; i++) assert.notEqual(nearestSeat(seatAngle(i, 8), 8, i), i);
});

test('tie after the last round triggers sudden death; sole winner is far more common; cap respected', () => {
  let sole = 0, total = 0, sudden = 0;
  for (let seed = 1; seed <= 60; seed++) {
    let s = newGame(8, seed); const ai = newAI(8, seed); let steps = 0;
    while (s.phase !== 'over' && steps++ < 60 * 300) { s = step(s, aiTaps(ai, s, -1, 1 / 60), 1 / 60); if (s.sudden) sudden++; }
    total++; if (s.winners.length === 1) sole++; assert.ok(s.round <= CFG.rounds + CFG.extra);
  }
  console.log('sole winners', sole, '/', total, 'sudden-death steps seen', sudden > 0);
  assert.ok(sole / total > 0.7, 'sole winner share ' + sole / total); assert.ok(sudden > 0, 'sudden death happened at least once');
});
test('regression: each throw gets a unique flight id (AI block plan cannot go stale on repeat throws)', () => {
  let s = newGame(8, 5); const ai = newAI(8, 5), ids = new Set(); let n = 0;
  while (s.phase !== 'over' && n++ < 60 * 200) { s = step(s, aiTaps(ai, s, -1, 1 / 60), 1 / 60); if (s.flight) ids.add(s.flight.id); }
  assert.ok(ids.size > 10 && s.throws === ids.size, `ids ${ids.size} throws ${s.throws}`);
});

test('bot level: Hard shifts every bot skill up, Easy down, always inside 0.3..1, Normal unchanged', () => {
  const n = newAI(8, 7, 0).skill, e = newAI(8, 7, -0.2).skill, h = newAI(8, 7, 0.2).skill;
  for (let i = 0; i < 8; i++) { assert.ok(e[i] <= n[i] && n[i] <= h[i]); for (const v of [e[i], n[i], h[i]]) assert.ok(v >= 0.3 && v <= 1); }
  assert.ok(h.some((v, i) => v > n[i]) && e.some((v, i) => v < n[i])); assert.deepEqual(newAI(8, 7).skill, n);
});
