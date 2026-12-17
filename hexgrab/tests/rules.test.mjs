// Rules tests (pure node, no browser): determinism, full AI matches finish, tie/defence/home rules, regression cases.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as R from '../previews/preview1/rules.js';

const play = (seed, n) => { let g = R.createGame(seed, n); const log = []; let guard = 0;
  while (!g.over) { const picks = R.aiPicks(g); const r = R.step(g, picks); log.push(picks); g = r.state; if (++guard > 100) throw new Error('never ends'); } return { g, log }; };

test('board: 61 tiles, 8 distinct homes on the outer ring for every seed', () => {
  assert.equal(R.TILES.length, 61);
  for (let s = 1; s < 30; s++) for (const n of [2, 6, 8]) {
    const g = R.createGame(s, n); assert.equal(new Set(g.homes).size, n);
    assert.ok(g.homes.every(h => Number.isInteger(h) && R.TILES[h].dist === R.RADIUS), 'homes on outer ring (regression: ring walk produced undefined homes)');
  }
});
test('determinism: same seed + same picks => identical result, and states are JSON-safe', () => {
  const a = play(5, 8), b = play(5, 8);
  assert.deepEqual(a.g, b.g); assert.deepEqual(a.log, b.log);
  assert.deepEqual(JSON.parse(JSON.stringify(a.g)), a.g);
  assert.notDeepEqual(play(6, 8).g.owner, a.g.owner);
});
test('step does not mutate its input', () => {
  const g = R.createGame(2, 6), snap = JSON.stringify(g); R.step(g, R.aiPicks(g)); assert.equal(JSON.stringify(g), snap);
});
test('full AI matches finish for 2-8 players over many seeds; scores consistent; homes never fall', () => {
  for (const n of [2, 3, 4, 5, 6, 7, 8]) for (let s = 1; s <= 12; s++) {
    const { g } = play(s, n);
    assert.ok(g.over && g.round <= R.MAX_ROUNDS && g.winners.length >= 1);
    assert.equal(g.count.reduce((a, b) => a + b, 0), g.owner.filter(o => o >= 0).length);
    g.homes.forEach((h, p) => assert.equal(g.owner[h], p));
    for (let p = 0; p < n; p++) assert.ok(g.count[p] >= 1);
  }
});
test('every AI pick is a valid target', () => {
  let g = R.createGame(9, 8);
  while (!g.over) { const pk = R.aiPicks(g); pk.forEach((t, p) => t < 0 || assert.ok(R.validTargets(g, p).includes(t))); g = R.step(g, pk).state; }
});
test('lone pick on an empty tile captures it; invalid / non-adjacent picks are skipped', () => {
  const g = R.createGame(1, 2); const t = R.validTargets(g, 0)[0];
  const r = R.step(g, [t, -1]); assert.equal(r.state.owner[t], 0); assert.equal(r.events.find(e => e.p === 0).result, 'win');
  const far = R.TILES.findIndex((_, i) => g.owner[i] < 0 && !R.validTargets(g, 0).includes(i));
  const r2 = R.step(g, [far, 999]); assert.ok(r2.events.every(e => e.result === 'skip')); assert.equal(r2.state.round, 1);
});
test('equal strength on one tile bounces for everybody (nobody gets it)', () => {
  const g = R.createGame(1, 2), o = g.owner.map(() => -1), t = 30, nb = R.NEIGH[t]; o[nb[0]] = 0; o[nb[3]] = 1;
  const s = { ...g, owner: o, homes: [nb[0], nb[3]] };
  const r = R.step(s, [t, t]); assert.equal(r.state.owner[t], -1); assert.ok(r.events.every(e => e.result === 'bounce' && e.rivals === 1));
});
test('higher neighbour count beats a rival; attacker must out-muscle the defender; homes immune', () => {
  const g = R.createGame(1, 2), o = g.owner.map(() => -1), t = 30;
  const nb = R.NEIGH[t]; o[nb[0]] = 0; o[nb[1]] = 0; o[nb[2]] = 1;
  const s = { ...g, owner: o, homes: [nb[0], nb[2]] };
  let r = R.step(s, [t, t]); assert.equal(r.state.owner[t], 0, 'strength 2 beats 1');
  const s2 = { ...s, owner: o.slice() }; s2.owner[t] = 1;        // player 1 defends t with 1 friendly neighbour
  r = R.step(s2, [t, -1]); assert.equal(r.state.owner[t], 0, 'strength 2 steals from defence 1');
  const s3 = { ...s2, owner: s2.owner.slice() }; s3.owner[nb[1]] = -1;   // attacker now only 1 strong
  r = R.step(s3, [t, -1]); assert.equal(r.state.owner[t], 1, 'strength 1 does not beat defence 1');
  const home = s.homes[1]; r = R.step(s, [home, -1]); assert.notEqual(r.state.owner[home], 0, 'home cannot fall');
});
test('regression: tie-break winners list is non-empty and ordered by score', () => {
  const { g } = play(3, 8); const rk = R.ranking(g); assert.ok(g.score[rk[0]] >= g.score[rk[7]]); assert.ok(g.winners.includes(rk[0]) || g.score[g.winners[0]] === g.score[rk[0]]);
});
test('AI is not a pushover or a runaway: average winner share stays moderate (balance sanity)', () => {
  const wins = new Array(8).fill(0); for (let s = 1; s <= 40; s++) play(s, 8).g.winners.forEach(p => wins[p]++);
  assert.ok(Math.max(...wins) <= 20, 'one seat wins over half the time: ' + wins);
});

test('bot level: aiPick stays legal at every level through whole matches, and Easy/Hard change some picks', () => {
  let diff = 0, total = 0;
  for (let seed = 1; seed <= 8; seed++) { let g = R.createGame(seed, 6), guard = 0;
    while (!g.over && guard++ < 60) { for (let p = 0; p < g.n; p++) { const legal = new Set([-1, ...R.validTargets(g, p)]); const a = [R.aiPick(g, p, -1), R.aiPick(g, p, 0), R.aiPick(g, p, 1)]; for (const t of a) assert.ok(legal.has(t), 'legal pick ' + t); total++; if (a[0] !== a[2]) diff++; }
      g = R.step(g, R.aiPicks(g)).state; } }
  assert.ok(diff > 0, 'levels change picks: ' + diff + '/' + total);
});
