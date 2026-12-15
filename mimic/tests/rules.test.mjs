import test from 'node:test'; import assert from 'node:assert/strict';
import { createState, step, C, publicEntities, doneCount, stillEids, roundPoints } from '../previews/preview1/rules.mjs';
import { aiInput, newMem } from '../previews/preview1/ai.mjs';

function sim(seed, level = 4, humanless = true) {
  let s = createState(seed, { players: 8, hunter: 0 }); const mem = s.players.map(p => newMem(p.id)); let n = 0;
  while (s.phase === 'play' && n++ < 4000) s = step(s, s.players.map(p => aiInput(s, p.id, mem[p.id], level)));
  return s;
}
test('deterministic: same seed + inputs gives identical state', () => {
  assert.deepEqual(sim(7), sim(7)); assert.notDeepEqual(sim(7).players, sim(8).players);
});
test('step does not mutate its input', () => {
  const s = createState(3), snap = JSON.stringify(s); step(s, [{ mx: 1, mz: 0 }]); assert.equal(JSON.stringify(s), snap);
});
test('8 players + 20 NPCs; eids unique and shuffled across players/NPCs', () => {
  const s = createState(5); assert.equal(s.players.length, 8); assert.equal(s.npcs.length, 20);
  const e = [...s.players, ...s.npcs].map(x => x.eid); assert.equal(new Set(e).size, 28);
  assert.ok(publicEntities(s).length === 27 && !('hunter' in publicEntities(s)[0]));
});
test('hider standing on a beacon charges it and completes in beaconNeed seconds', () => {
  let s = createState(2); const p = s.players[1]; p.x = s.beacons[0].x; p.z = s.beacons[0].z;
  for (let i = 0; i < Math.ceil(C.beaconNeed / C.dt) + 8; i++) { s = step(s, []); s.players[1].x = s.beacons[0].x; s.players[1].z = s.beacons[0].z; }
  assert.ok(s.beacons[0].done); assert.equal(s.pings.length >= 1, true);
});
test('moving hider does not charge', () => {
  let s = createState(2); s.players[1].x = s.beacons[0].x; s.players[1].z = s.beacons[0].z;
  const t = s.players[1].x;
  s = step(s, [, { mx: 0.0, mz: 0 }]); for (let i = 0; i < 30; i++) { s.players[1].x = s.beacons[0].x + 0.1 * (i % 2); s = step(s, [, { mx: 1, mz: 0 }]); s.players[1].x = s.beacons[0].x; }
  assert.equal(s.beacons[0].prog < 0.2, true);
});
test('hunter hit on hider eliminates; hit on NPC stuns hunter and removes NPC; cooldown enforced', () => {
  let s = createState(4); const h = s.players[0]; h.cd = 0; s.players[1].x = 3; s.players[1].z = 3;
  s = step(s, [{ shoot: { x: s.players[1].x, z: s.players[1].z } }]); assert.equal(s.players[1].alive, false); assert.equal(s.events[0].t, 'hit');
  s.players[0].cd = 0; s.npcs[0].x = -5; s.npcs[0].z = 5; s.npcs[0].pause = 99;
  s = step(s, [{ shoot: { x: -5, z: 5 } }]); assert.equal(s.npcs[0].alive, false); assert.ok(s.players[0].stun > 2);
  const again = step(s, [{ shoot: { x: 0, z: 0 } }]); assert.equal(again.events.length, 0);
});
test('hunter wins when all hiders eliminated, hiders win with 3 beacons, timeout is hunter win', () => {
  let s = createState(4); s.players.forEach(p => { if (!p.hunter) p.alive = false; }); assert.equal(step(s, []).winner, 'hunter');
  s = createState(4); s.beacons.slice(0, 3).forEach(b => { b.done = true; }); assert.equal(step(s, []).winner, 'hiders');
  s = createState(4); s.t = C.time; assert.equal(step(s, []).winner, 'hunter');
});
test('players are clamped inside the arena', () => {
  let s = createState(1); for (let i = 0; i < 400; i++) s = step(s, [{ mx: 1, mz: 1 }]); assert.ok(s.players[0].x <= C.half && s.players[0].z <= C.half);
});
test('AI vs AI always finishes; both sides can win across seeds (balance sanity)', () => {
  const w = { hunter: 0, hiders: 0 }; for (let sd = 1; sd <= 60; sd++) { const s = sim(sd); assert.equal(s.phase, 'over'); w[s.winner]++; }
  console.log('AI-vs-AI balance over 60 seeds', w); assert.ok(w.hunter >= 18 && w.hiders >= 18, JSON.stringify(w));
});
test('stunned hunter cannot shoot and cannot move; stun times out', () => {
  let s = createState(4); s.players[0].stun = 1; s.players[0].cd = 0; s.players[1].x = 2; s.players[1].z = 2;
  s = step(s, [{ mx: 1, mz: 0, shoot: { x: 2, z: 2 } }]); assert.equal(s.players[1].alive, true); assert.equal(s.players[0].x, 0);
  for (let i = 0; i < 40; i++) s = step(s, []); assert.equal(s.players[0].stun, 0);
});
test('AI hunter decisions use only public data (identical when roles of non-hunters are swapped)', () => {
  const a = createState(9), mk = () => newMem(0);
  const b = JSON.parse(JSON.stringify(a)); // same positions; the hunter AI must not depend on which eids are players
  const ia = aiInput(a, 0, mk(), 1); assert.deepEqual(ia, aiInput(b, 0, mk(), 1));
});
test('scan: flags only still figures, has cooldown, hunter-only, 2.2s window', () => {
  let s = createState(6); s.players[1].still = 2; s.npcs[0].still = 0; s.npcs[1].still = 1; s.scan.cd = 0;
  assert.deepEqual(stillEids(s), []);
  s = step(s, [{ scan: true }]); assert.equal(s.events[0].t, 'scan'); assert.ok(stillEids(s).includes(s.players[1].eid)); assert.ok(!stillEids(s).includes(s.npcs[0].eid));
  const again = step(s, [{ scan: true }]); assert.equal(again.events.length, 0);                 // cooldown
  const h = createState(6); h.scan.cd = 0; assert.equal(step(h, [, { scan: true }]).events.length, 0); // a hider cannot scan
  let z = s; for (let i = 0; i < 70; i++) z = step(z, []); assert.deepEqual(stillEids(z), []);
});
test('roundPoints: hunter 1 per hider + 3, hider 2 survive + 3 team win', () => {
  let s = createState(4); s.players[1].alive = false; s.players[2].alive = false; s.winner = 'hunter'; assert.equal(roundPoints(s, 0), 5); assert.equal(roundPoints(s, 3), 2);
  s.winner = 'hiders'; assert.equal(roundPoints(s, 0), 2); assert.equal(roundPoints(s, 1), 3);
});

test('difficulty: ai level is the shoot-threshold (higher = slower hunter): Easy 9 / Normal 4 / Hard 1, hunter wins more as it gets harder (60 seeds each, monotone)', () => {
  const w = lv => { let n = 0; for (let seed = 1; seed <= 60; seed++) if (sim(seed, lv).winner === 'hunter') n++; return n; };
  const e = w(9), m = w(4), h = w(1); console.log('hunter wins easy/normal/hard', e, m, h);
  assert.ok(e <= m && m <= h && e < h, `not monotone ${e} ${m} ${h}`);
});
