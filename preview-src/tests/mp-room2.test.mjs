// Room rules for clients that join with v: 2 (server/room.js): start that waits, leave race, missed start, silent racers, coming back.
import test, { mock, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
process.removeAllListeners('warning');
register(new URL('./fixtures/cf-loader.mjs', import.meta.url));
globalThis.WebSocketRequestResponsePair = class {};
const { RaceRoom, READY_MS, IDLE_MS } = await import('../server/room.js');
class Client { constructor() { this.out = []; this.att = {}; } send(s) { if (this.closed) throw new Error('closed'); this.out.push(JSON.parse(s)); } close() { this.closed = true; }
  serializeAttachment(v) { this.att = structuredClone(v); } deserializeAttachment() { return structuredClone(this.att); }
  last(t) { return this.out.filter(m => m.t === t).at(-1); } count(t) { return this.out.filter(m => m.t === t).length; } get seat() { const w = this.last('welcome'); return { id: w.id, key: w.key }; } }
const flush = () => new Promise(r => setImmediate(r));
function room() { mock.timers.reset(); mock.timers.enable({ apis: ['Date', 'setTimeout', 'setInterval'], now: 1e6 }); const socks = [], mem = {};
  const r = new RaceRoom({ setWebSocketAutoResponse() {}, getWebSockets: () => socks.filter(s => !s.closed), storage: { get: async k => mem[k] && structuredClone(mem[k]), put: async (k, v) => { mem[k] = structuredClone(v); } } }, {});
  return { r, async join(o = {}) { const c = new Client(); socks.push(c); await r.webSocketMessage(c, JSON.stringify({ t: 'join', v: 2, name: 'P', paint: 0, ...o })); await flush(); return c; },
    async say(c, m) { await r.webSocketMessage(c, JSON.stringify(m)); await flush(); }, async drop(c) { c.closed = true; await r.webSocketClose(c); await flush(); },
    async pass(ms, each) { for (let t = 0; t < ms; t += 500) { if (each) await each(); mock.timers.tick(500); await flush(); await flush(); } } }; }
afterEach(() => mock.timers.reset());
const at = { t: 'state', x: 0, z: 0, h: 0, vf: 0, st: 0, pg: 0, lap: 0 };
async function racing(R) { const A = await R.join({ create: true }), B = await R.join(); for (const c of [A, B]) await R.say(c, { t: 'ready', track: 0 }); await R.say(A, { t: 'start', track: 0 }); return [A, B]; }

test('the start waits until everyone has loaded the track, and at most READY_MS', async () => {
  const R = room(), A = await R.join({ create: true }), B = await R.join();
  await R.say(A, { t: 'track', track: 3 }); assert.equal(B.last('lobby').track, 3, 'guests load the track as soon as the host picks it');
  await R.say(A, { t: 'ready', track: 3 }); await R.say(A, { t: 'start', track: 3 }); assert.equal(A.count('start'), 0); assert.equal(B.last('lobby').starting, true);
  await R.say(B, { t: 'ready', track: 3 }); assert.equal(A.count('start'), 1); assert.equal(B.last('start').racers.length, 2);
  const Q = room(), C = await Q.join({ create: true }); await Q.join(); await Q.say(C, { t: 'start', track: 0 }); await Q.pass(READY_MS + 500); assert.equal(C.count('start'), 1, 'not for ever');
});
test('someone leaving while the start waits does not block it', async () => {
  const R = room(), A = await R.join({ create: true }), B = await R.join(); await R.say(A, { t: 'ready', track: 0 }); await R.say(A, { t: 'start', track: 0 }); await R.drop(B); assert.equal(A.count('start'), 1);
});
test('ON3: leave race: still in the room and host; the race goes on; all out = lobby at once', async () => {
  const R = room(), [A, B] = await racing(R); await R.say(A, { t: 'quit' });
  const L = A.last('lobby'); assert.equal(L.phase, 'racing'); assert.equal(L.players.length, 2); assert.equal(L.host, A.seat.id); assert.equal(L.players.find(p => p.id === A.seat.id).racing, false); assert.equal(B.last('left').id, A.seat.id);
  await R.say(B, { t: 'quit' }); assert.equal(A.last('lobby').phase, 'lobby'); await R.say(A, { t: 'start', track: 0 }); assert.equal(B.count('start'), 2, 'the next race starts for both');
});
test('host out of the race can end it, so nobody is locked in the lobby', async () => { const R = room(), [A, B] = await racing(R); await R.say(A, { t: 'quit' }); await R.say(A, { t: 'abort' }); assert.equal(B.last('lobby').phase, 'lobby'); assert.ok(B.last('results')); });
test('ON2: a dropped racer who comes back gets the race again, where they were', async () => {
  const R = room(), [A, B] = await racing(R); await R.pass(4000, () => R.say(A, at)); await R.say(B, { ...at, x: 10, z: 5, pg: 8 }); await R.drop(B); await R.pass(2000, () => R.say(A, at));
  const B2 = await R.join({ resume: B.seat }), s = B2.last('start'); assert.ok(s && s.again); assert.deepEqual(s.at, { pg: 8, x: 10, z: 5 }); assert.ok(s.in < 0); assert.equal(s.racers.length, 2);
});
test('a silent racer is taken out; the other one can go on or start again', async () => {
  const R = room(), [A, B] = await racing(R); await R.pass(3000 + IDLE_MS + 1500, () => R.say(A, at)); assert.ok(B.last('out')); assert.ok(!A.last('out')); assert.equal(A.last('lobby').players.find(p => p.id === B.seat.id).racing, false);
});
test('the host who switched apps to send the link is host again when back, even if the friend came first', async () => {
  const R = room(), A = await R.join({ create: true }); await R.drop(A); await R.pass(60000); const B = await R.join(); assert.equal(B.last('welcome').alone, true); assert.equal(B.last('lobby').host, B.seat.id);
  const A2 = await R.join({ resume: A.seat }); assert.equal(A2.seat.id, A.seat.id); assert.equal(B.last('lobby').host, A.seat.id); const s = B.last('lobby').players.map(p => p.slot); assert.notEqual(s[0], s[1]);
});
test('host leaves for good: the friend is host; a wrong code says nobody is there', async () => {
  const R = room(), A = await R.join({ create: true }), B = await R.join(); assert.equal(A.last('welcome').alone, false); await R.say(A, { t: 'bye' }); await R.drop(A); assert.equal(B.last('lobby').host, B.seat.id);
  assert.equal((await room().join()).last('welcome').alone, true);
});
test('every car model survives the trip (16 cars)', async () => { const R = room(), A = await R.join({ create: true, look: 15 * 64 + 63 }); assert.equal(A.last('lobby').players[0].look, 1023); });
async function seven() { const R = room(), P = [await R.join({ create: true })]; while (P.length < 7) P.push(await R.join({ paint: P.length })); for (const c of P) await R.say(c, { t: 'ready', track: 0 }); return [R, P]; }
test('7 players: one whose connection drops for a moment at the start still gets into the race', async () => {
  const [R, P] = await seven(), seat = P[6].seat; await R.drop(P[6]); await R.say(P[0], { t: 'start', track: 0 }); await R.pass(2000);
  const back = await R.join({ resume: seat }), s = back.last('start'); assert.ok(s, 'the race is handed over'); assert.equal(s.racers.length, 7); assert.equal(back.last('welcome').race, 1);
  assert.equal(P[0].last('entered').racer.id, seat.id, 'the others are told to draw the car'); assert.equal(new Set(s.racers.map(r => r.slot)).size, 7);
  await R.say(back, { ...at, x: 1, z: 2 }); assert.equal(P[0].last('s').s[0][0], seat.id, 'its reports are passed on');
});
const alive = P => async () => { for (const c of P) if (!c.closed) await R0.say(c, at); }; let R0;
async function running() { const [R, P] = await seven(); R0 = R; await R.say(P[0], { t: 'start', track: 0 }); await R.pass(4000, alive(P)); await R.say(P[6], { ...at, x: 10, z: 5, pg: 8 }); return [R, P]; }
test('ON2: left the room in the middle of the race, joins again: back in the race at the same place, even minutes later', async () => {
  const [R, P] = await running(), seat = P[6].seat; await R.say(P[6], { t: 'bye' }); await R.drop(P[6]); await R.pass(120000, alive(P));
  const b = await R.join({ resume: seat }), s = b.last('start'); assert.ok(s && s.again); assert.deepEqual(s.at, { pg: 8, x: 10, z: 5 }); assert.equal(s.racers.length, 7); assert.deepEqual(P[0].last('entered').at, s.at);
  await R.say(b, { ...at, x: 12, z: 5, pg: 9 }); assert.equal(P[0].last('s').s[0][0], seat.id);
});
test('the same from another browser without the key: the name finds the seat; a name that is in use does not', async () => {
  const [R, P] = await running(); const seat = P[6].seat; R.r.meta.seats[seat.id].name = 'Ravi'; await R.say(P[6], { t: 'bye' }); await R.drop(P[6]);
  const x = await R.join({ name: 'Other' }); assert.equal(x.count('start'), 0); const b = await R.join({ name: 'ravi' }); assert.equal(b.seat.id, seat.id); assert.ok(b.last('start').again);
  await R.drop(x); const y = await R.join({ name: 'Ravi' }); assert.notEqual(y.seat.id, seat.id); assert.equal(y.count('start'), 0);
});
test('a new player never gets into a running race, not even by reconnecting; the next race has them', async () => {
  const [R, P] = await running(); await R.drop(P[5]); const n = await R.join({ name: 'New' }); assert.equal(n.count('start'), 0); assert.equal(n.last('lobby').phase, 'racing'); const seat = n.seat; await R.drop(n); const n2 = await R.join({ name: 'New', resume: seat }); assert.equal(n2.seat.id, seat.id); assert.equal(n2.count('start'), 0);
  await R.say(P[0], { t: 'abort' }); await R.say(n2, { t: 'ready', track: 0 }); await R.say(P[0], { t: 'start', track: 0 }); assert.equal(n2.count('start'), 1);
});
test('"Leave race", then "Back into the race"; not after finishing', async () => {
  const [R, P] = await running(), c = P[6], id = c.seat.id; await R.say(c, { t: 'quit' }); assert.equal(c.last('lobby').players.find(p => p.id === id).back, true);
  await R.say(c, { t: 'rejoin' }); assert.equal(c.count('start'), 2); assert.equal(c.last('start').at.pg, 8); assert.equal(P[0].last('lobby').players.find(p => p.id === id).racing, true);
  await R.say(c, { t: 'quit' }); await R.say(c, { t: 'bye' }); await R.drop(c); const d = await R.join({ resume: c.seat }); assert.equal(d.count('start'), 1, 'joining again goes straight back into the race');
  R.r.relax = true; await R.say(d, { t: 'finish', lap: 3 }); await R.say(d, { t: 'rejoin' }); assert.equal(d.count('start'), 1);
});
test('ON3: the race goes on until everyone is done: no time limit after the first finish', async () => {
  const [R, P] = await seven(); R.r.relax = true; await R.say(P[0], { t: 'start', track: 0 }); await R.pass(4000, async () => { for (const c of P) await R.say(c, at); });
  await R.say(P[0], { t: 'finish', lap: 3 }); assert.equal(P[1].count('deadline'), 0); await R.pass(120000, async () => { for (const c of P) await R.say(c, at); }); assert.equal(P[1].last('lobby').phase, 'racing');
  for (const c of P.slice(1)) await R.say(c, { t: 'finish', lap: 3 }); const r = P[1].last('results').results; assert.equal(r.length, 7); assert.ok(r.every(q => !q.dnf));
});
test('(204) a new track needs everyone to have it: refused with a reason; an old game coming in puts the lobby back on a shared track', async () => {
  const R = room(), A = await R.join({ create: true, maps: 10 }), B = await R.join({ maps: 10 }); await R.say(A, { t: 'track', track: 6 }); assert.equal(B.last('lobby').track, 6);
  const C = await R.join(); assert.equal(C.last('lobby').track, 0); await R.say(A, { t: 'track', track: 6 }); assert.equal(A.last('error').code, 'track'); assert.equal(A.last('lobby').track, 0);
  await R.say(A, { t: 'start', track: 6 }); assert.equal(A.count('start'), 0); await R.drop(C); await R.pass(500); await R.say(A, { t: 'track', track: 9 }); assert.equal(B.last('lobby').track, 9);
});
