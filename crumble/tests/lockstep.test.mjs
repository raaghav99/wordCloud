// Unit tests for the pure lockstep layer (the groundwork for online Crumble). Run: node --test crumble/tests/lockstep.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createLockstep, replay, HASH_EVERY } from '../previews/preview1/lockstep.js';
import { hash } from '../previews/preview1/sim.js';

const START = { players: 8, humans: [0, 1, 2], seed: 42, delay: 1 };
// two "clients" wired through an in-memory relay; each human steers with a deterministic pattern
function run(latency = 0, drop = () => false) {
  const A = createLockstep(START), B = createLockstep(START), pend = [];
  const send = (to, m) => pend.push({ at: Math.max(A.tick, B.tick) + latency, to, m });
  const pump = () => { for (let i = pend.length - 1; i >= 0; i--) if (pend[i].at <= Math.max(A.tick, B.tick) + 100 && pend[i].at <= Math.max(A.tick, B.tick)) { pend[i].to.receive(pend[i].m); pend.splice(i, 1); } };
  for (const [c, other, ids] of [[A, B, [0]], [B, A, [1, 2]]]) c.ids = ids, c.other = other;
  let guard = 0;
  while ((!A.state.over || !B.state.over) && guard++ < 2000) {
    for (const c of [A, B]) {
      if (c.state.over) continue;
      for (const id of c.ids) if (c.state.players[id].alive && !c.sent?.has(c.tick + 1 + ':' + id)) { (c.sent ||= new Set()).add(c.tick + 1 + ':' + id); const m = c.localInput(id, (c.tick * 7 + id * 3) % 6); if (!drop(m)) send(c.other, m); }
    }
    pump();
    for (const c of [A, B]) { if (c.state.over) continue; const h = c.advance(); if (h && !drop(h)) send(c.other, h); }
    // let a late message arrive
    pump();
    if (!A.canAdvance() && !B.canAdvance()) { A.advance(true); B.advance(true); }
  }
  return { A, B };
}

test('two clients with only human inputs exchanged end in identical states, no desync', () => {
  const { A, B } = run(0);
  assert.ok(A.state.over && B.state.over);
  assert.equal(hash(A.state), hash(B.state));
  assert.equal(A.desync, null); assert.equal(B.desync, null);
});

test('bots are never sent: both clients compute the same bot moves from the shared seed', () => {
  const a = createLockstep(START), b = createLockstep({ ...START });
  for (let i = 0; i < 25; i++) { for (const c of [a, b]) for (const id of START.humans) c.receive({ t: 'inp', tick: c.tick, id, h: null }); a.advance(); b.advance(); }
  assert.equal(hash(a.state), hash(b.state));
  assert.notEqual(a.state.players[5].q, createLockstep(START).state.players[5].q + 99);
});

test('different seed gives a different match', () => {
  const a = createLockstep(START), b = createLockstep({ ...START, seed: 43 });
  for (let i = 0; i < 20; i++) { for (const c of [a, b]) for (const id of START.humans) c.receive({ t: 'inp', tick: c.tick, id, h: null }); a.advance(); b.advance(); }
  assert.notEqual(hash(a.state), hash(b.state));
});

test('canAdvance waits for every living human; force uses "keep heading"', () => {
  const c = createLockstep(START);
  assert.equal(c.canAdvance(), false); assert.deepEqual(c.missing(), [0, 1, 2]);
  c.receive({ t: 'inp', tick: 0, id: 0, h: 1 }); c.receive({ t: 'inp', tick: 0, id: 1, h: null });
  assert.equal(c.canAdvance(), false); assert.deepEqual(c.missing(), [2]);
  assert.equal(c.advance(), null); assert.equal(c.tick, 0);
  c.advance(true); assert.equal(c.tick, 1);
});

test('first input for a tick wins; inputs for past ticks and non-humans are ignored', () => {
  const c = createLockstep(START);
  c.receive({ t: 'inp', tick: 0, id: 0, h: 2 }); c.receive({ t: 'inp', tick: 0, id: 0, h: 4 });
  c.receive({ t: 'inp', tick: 0, id: 5, h: 4 });    // bot seat: a client may not steer it
  assert.equal(c.log.get(0).get(0), 2); assert.equal(c.log.get(0).has(5), false);
  c.advance(true); c.receive({ t: 'inp', tick: 0, id: 1, h: 1 }); assert.equal(c.log.get(0), undefined);
});

test('localInput is scheduled `delay` ticks ahead', () => {
  const c = createLockstep({ ...START, delay: 2 }); const m = c.localInput(0, 3);
  assert.deepEqual(m, { t: 'inp', tick: 2, id: 0, h: 3 });
});

test('hash message every HASH_EVERY ticks and a tampered peer hash is reported as a desync', () => {
  const c = createLockstep({ players: 4, humans: [0], seed: 1 }); const out = [];
  for (let i = 0; i < HASH_EVERY; i++) { c.receive({ t: 'inp', tick: c.tick, id: 0, h: null }); const m = c.advance(); if (m) out.push(m); }
  assert.equal(out.length, 1); assert.equal(out[0].tick, HASH_EVERY);
  assert.equal(c.desync, null);
  c.receive({ t: 'hash', tick: HASH_EVERY, h: out[0].h ^ 1 });
  assert.equal(c.desync.tick, HASH_EVERY);
});

test('a peer hash that arrives before we reach the tick is checked when we get there', () => {
  const c = createLockstep({ players: 4, humans: [0], seed: 1 });
  c.receive({ t: 'hash', tick: HASH_EVERY, h: 123 });
  for (let i = 0; i < HASH_EVERY; i++) { c.receive({ t: 'inp', tick: c.tick, id: 0, h: null }); c.advance(); }
  assert.ok(c.desync && c.desync.remote === 123);
});

test('late join / reconnect: replaying start + input history reproduces the live match', () => {
  const live = createLockstep(START); const hist = {};
  for (let i = 0; i < 40 && !live.state.over; i++) {
    hist[live.tick] = {}; for (const id of START.humans) if (live.state.players[id].alive) { const h = (i * 5 + id) % 6; hist[live.tick][id] = h; live.receive({ t: 'inp', tick: live.tick, id, h }); }
    live.advance();
  }
  const re = replay(START, hist, live.tick);
  assert.equal(hash(re.state), hash(live.state));
});
