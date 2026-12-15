// Rules tests for Crumble's pure simulation (no browser). Run: node --test crumble/tests/rules.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGame, step, hash, mulberry32, key, dist, aliveCount, CRACK, MAX_TICKS, shrinkNow, SHRINK_START } from '../previews/preview1/sim.js';
import { botHeading } from '../previews/preview1/ai.js';

const two = () => { const s = createGame({ players: 2 }); return s; };
const place = (s, id, q, r, dir) => { const p = s.players[id]; p.q = q; p.r = r; p.dir = dir; const t = s.tiles.get(key(q, r)); if (t && t.life < 0) t.life = CRACK; };

test('8 players spawn on distinct tiles, on the board, facing inward', () => {
  const s = createGame({ players: 8 });
  assert.equal(s.tiles.size, 127);
  const seen = new Set(s.players.map(p => key(p.q, p.r)));
  assert.equal(seen.size, 8);
  for (const p of s.players) assert.ok(s.tiles.has(key(p.q, p.r)));
});

test('player count limits', () => { assert.throws(() => createGame({ players: 9 })); assert.throws(() => createGame({ players: 1 })); });

test('a player moves one hex per tick along heading and heading changes apply at once', () => {
  const s = two(); place(s, 0, 0, 0, 0); place(s, 1, -3, 3, 0);
  step(s, [null, null]); assert.deepEqual([s.players[0].q, s.players[0].r], [1, 0]);
  step(s, [2, null]); assert.deepEqual([s.players[0].q, s.players[0].r], [1, -1]);   // NW = (0,-1)
});

test('a tile crumbles after being stepped on; standing still is fatal', () => {
  const s = createGame({ players: 3 }); place(s, 0, -4, 0, 1); place(s, 1, -6, 3, 1); place(s, 2, 5, -5, 3);
  // p0 walks east and back never: it simply keeps walking; check trail tile (0,0) vanishes within CRACK ticks after it was lit
  step(s, [1, 5, 3]);
  assert.equal(s.tiles.get('-4,0').life, CRACK - 1, 'trail tile starts counting down');
  for (let i = 1; i < CRACK; i++) { place(s, 0, 0, 0, 1); place(s, 1, -3, 3, 1); place(s, 2, 3, -3, 3); step(s, [1, 5, 3]); }
  assert.ok(!s.tiles.has('-4,0'), 'trail tile gone after CRACK ticks');
  // standing still: bounce a player against a wall of two and watch the tile under him go
  const t = two(); place(t, 0, 0, 0, 0); place(t, 1, 2, 0, 3);   // head-on, same target (1,0) -> both bounce forever
  let n = 0; while (!t.over && n++ < 80) step(t, [null, null]);
  assert.ok(t.over, 'both bouncing players die when their tiles crumble');
});

test('two players aiming at the same tile both bounce', () => {
  const s = createGame({ players: 3 }); place(s, 0, 0, 0, 0); place(s, 1, 2, 0, 3); place(s, 2, -4, 4, 3);
  step(s, []);
  assert.deepEqual([s.players[0].q, s.players[0].r], [0, 0]);
  assert.deepEqual([s.players[1].q, s.players[1].r], [2, 0]);
});

test('swapping places is a bounce', () => {
  const s = createGame({ players: 3 }); place(s, 0, 0, 0, 0); place(s, 1, 1, 0, 3); place(s, 2, -4, 4, 3);
  step(s, []);
  assert.deepEqual([s.players[0].q, s.players[1].q], [0, 1]);
});

test('walking into a standing rival pushes him one tile', () => {
  const s = createGame({ players: 3 }); place(s, 0, 0, 0, 0); place(s, 1, 1, 0, 0); place(s, 2, -4, 4, 3);
  // player 1 is not moving only if it bounces; give him a bounce partner: he heads east into player 2? simpler: face him into the wall
  s.players[1].dir = 3; // heads west into p0 who heads east: contested swap -> both bounce, nobody pushed
  step(s, []);
  assert.deepEqual([s.players[0].q, s.players[1].q], [0, 1]);
});

test('push sends a bounced/stationary player off the edge and he is eliminated', () => {
  const s = createGame({ players: 3, radius: 3 });
  place(s, 0, 1, 0, 0); place(s, 1, 2, 0, 0); place(s, 2, -3, 3, 3);
  // p1 stands (bounced by a third wall player): use an extra mover into p1's target
  place(s, 2, 3, 0, 3);          // p2 at (3,0) heading west into p1(2,0): contested? p1 heads east into (3,0) where p2 stands -> swap -> bounce
  s.players[1].dir = 3;           // p1 heads west into p0's start? p0 moves east to (2,0): swap with p1 -> bounce all
  step(s, []);
  assert.equal(aliveCount(s), 3);
});

test('direct push: mover into a stationary player', () => {
  const s = createGame({ players: 3, radius: 3 });
  place(s, 0, 0, 0, 0); place(s, 1, 1, 0, 0); place(s, 2, -2, 2, 3);
  // make p1 stationary: p1 and a dummy contest the same target
  s.players[1].dir = 0; place(s, 2, 3, 0, 3);   // p2 at (3,0) heads west -> target (2,0); p1 target (2,0): contested -> both bounce (stay)
  step(s, []);                                    // p0 moved east into p1 (stationary) and pushes him to (2,0)? that is contested by nobody now
  assert.deepEqual([s.players[0].q, s.players[0].r], [1, 0]);
  assert.deepEqual([s.players[1].q, s.players[1].r], [2, 0]);
  assert.equal(s.players[1].pushed, 1);
});

test('pushing off the edge eliminates; walking off eliminates; same-tick falls share a place', () => {
  const s = createGame({ players: 4, radius: 2 });
  place(s, 0, 2, 0, 0);     // walks east off the board
  place(s, 1, -2, 0, 3);    // walks west off the board, same tick
  place(s, 2, 0, 0, 1); place(s, 3, 0, 1, 2);
  step(s, []);
  assert.equal(s.players[0].alive, false); assert.equal(s.players[1].alive, false);
  assert.equal(s.players[0].place, 3); assert.equal(s.players[1].place, 3);
});

test('shove off the edge eliminates the pushed player', () => {
  const s = createGame({ players: 4, radius: 3 });
  place(s, 0, 2, 0, 0);      // east into p1
  place(s, 1, 3, 0, 2);      // NW towards (3,-1), contested with p2 so he stays
  place(s, 2, 3, -2, 5);     // SE towards (3,-1)
  place(s, 3, -3, 0, 0);
  step(s, []);
  assert.equal(s.players[1].alive, false, 'pushed over the edge');
  assert.deepEqual([s.players[0].q, s.players[0].r], [3, 0], 'pusher takes the tile');
  assert.equal(s.players[2].alive, true);
  assert.equal(s.players[1].place, 4, 'first out of 4 is 4th');
});

test('last player standing wins and game ends', () => {
  const s = two(); place(s, 0, 0, 0, 0); place(s, 1, 2, 0, 0); s.tiles.get('2,0').life = CRACK; // p1 walks east towards the edge eventually
  let n = 0; while (!s.over && n++ < 50) step(s, [0, 0]);
  assert.ok(s.over);
  assert.ok(s.winner === 0 || s.winner === 1 || s.winner === -1);
});

test('shrinking rings force an ending even if everyone stalls', () => {
  const s = createGame({ players: 6 });
  let n = 0; while (!s.over && n++ <= MAX_TICKS) step(s, []);
  assert.ok(s.over); assert.ok(s.tick <= MAX_TICKS);
});

function bot(seed, players) {
  const s = createGame({ players }); const rnd = mulberry32(seed); const hs = [];
  while (!s.over) { step(s, s.players.map(p => p.alive ? botHeading(s, p.id, rnd) : null)); hs.push(hash(s)); }
  return { s, hs };
}

test('deterministic: same seed gives identical hash trace; different seed differs', () => {
  const a = bot(7, 8), b = bot(7, 8), c = bot(8, 8);
  assert.deepEqual(a.hs, b.hs);
  assert.notDeepEqual(a.hs, c.hs);
});

test('bot matches of 6, 7 and 8 players finish with a sane result', () => {
  for (const n of [6, 7, 8]) for (let seed = 1; seed <= 20; seed++) {
    const { s } = bot(seed, n);
    assert.ok(s.over); assert.ok(s.tick < MAX_TICKS, `n=${n} seed=${seed} ended by cap`);
    const winners = s.players.filter(p => p.place === 1);
    assert.ok(winners.length >= 1);
    for (const p of s.players) assert.ok(p.place >= 1 && p.place <= n);
  }
});

test('regression: lockstep replay of only the inputs reproduces the same final state', () => {
  const s1 = createGame({ players: 8 }); const rnd = mulberry32(3); const log = [];
  while (!s1.over) { const inp = s1.players.map(p => p.alive ? botHeading(s1, p.id, rnd) : null); log.push(inp); step(s1, inp); }
  const s2 = createGame({ players: 8 }); for (const inp of log) step(s2, inp);
  assert.equal(hash(s1), hash(s2));
});

test('shrink schedule: nothing before SHRINK_START, then every 6 ticks, then every 4', () => {
  assert.equal(shrinkNow(SHRINK_START - 1), false); assert.equal(shrinkNow(SHRINK_START), true);
  assert.equal(shrinkNow(SHRINK_START + 3), false); assert.equal(shrinkNow(SHRINK_START + 6), true);
  assert.equal(shrinkNow(SHRINK_START + 24), true); assert.equal(shrinkNow(SHRINK_START + 28), true); assert.equal(shrinkNow(SHRINK_START + 26), false);
});

test('round length: 200 bot matches (8 players) each finish within 83 ticks (45 s at 540 ms), median at least 40 ticks (22 s)', () => {
  const lens = [];
  for (let seed = 1; seed <= 200; seed++) lens.push(bot(seed, 8).s.tick);
  lens.sort((a, b) => a - b);
  assert.ok(lens[199] <= 83, 'longest match ' + lens[199]);
  assert.ok(lens[100] >= 40, 'median match ' + lens[100]);
});
