// Rooms for clients that join with v: 3 (server/room.js): Ready button, the friendly note, the garage, the fast line's notes. ON6 to ON9.
import test, { mock, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
process.removeAllListeners('warning');
register(new URL('./fixtures/cf-loader.mjs', import.meta.url));
globalThis.WebSocketRequestResponsePair = class {};
const { RaceRoom, NUDGE_MS, LOAD_MS } = await import('../server/room.js');
class Client { constructor() { this.out = []; this.att = {}; } send(s) { if (this.closed) throw new Error('closed'); this.out.push(JSON.parse(s)); } close() { this.closed = true; }
  serializeAttachment(v) { this.att = structuredClone(v); } deserializeAttachment() { return structuredClone(this.att); }
  last(t) { return this.out.filter(m => m.t === t).at(-1); } count(t) { return this.out.filter(m => m.t === t).length; } get seat() { const w = this.last('welcome'); return { id: w.id, key: w.key }; } get id() { return this.last('welcome').id; } }
const flush = () => new Promise(r => setImmediate(r));
function room(env = {}) { mock.timers.reset(); mock.timers.enable({ apis: ['Date', 'setTimeout', 'setInterval'], now: 1e6 }); const socks = [], mem = {};
  const r = new RaceRoom({ setWebSocketAutoResponse() {}, getWebSockets: () => socks.filter(s => !s.closed), storage: { get: async k => mem[k] && structuredClone(mem[k]), put: async (k, v) => { mem[k] = structuredClone(v); } } }, env);
  return { r, async join(o = {}) { const c = new Client(); socks.push(c); await r.webSocketMessage(c, JSON.stringify({ t: 'join', v: 3, name: 'P', paint: 0, ...o })); await flush(); if (c.last('welcome')) await this.say(c, { t: 'ready', track: 0 }); return c; },
    async say(c, m) { await r.webSocketMessage(c, JSON.stringify(m)); await flush(); await flush(); }, async drop(c) { c.closed = true; await r.webSocketClose(c); await flush(); },
    async pass(ms) { for (let t = 0; t < ms; t += 500) { mock.timers.tick(500); await flush(); await flush(); } } }; }
afterEach(() => mock.timers.reset());
const start = { t: 'start', track: 0 }, yes = { t: 'rdy', on: true }, who = (c, id) => c.last('lobby').players.find(p => p.id === id);
const three = async env => { const R = room(env), A = await R.join({ create: true, name: 'Asha' }), B = await R.join({ name: 'Ben' }), C = await R.join({ name: 'Cem' }); return [R, A, B, C]; };

test('ON6: the race starts only when everybody pressed Ready and then the host', async () => {
  const [R, A, B, C] = await three();
  await R.say(A, start); assert.equal(A.count('start'), 0); await R.say(B, yes); await R.say(A, start); assert.equal(A.count('start'), 0, 'one is still missing');
  await R.say(C, yes); assert.equal(A.count('start'), 0, 'all ready: still the host who starts'); await R.pass(20000); assert.equal(A.count('start'), 0, 'never by itself');
  await R.say(A, start); for (const c of [A, B, C]) assert.equal(c.count('start'), 1);
});
test('ON6: everybody sees who is ready; taking it back counts; alone the host just starts', async () => {
  const [R, A, B] = await three(); await R.say(B, yes); assert.equal(who(A, B.id).ok, true); assert.equal(who(B, A.id).ok, true, 'the host says it with Start');
  await R.say(B, { t: 'rdy', on: false }); assert.equal(who(A, B.id).ok, false);
  const Q = room(), X = await Q.join({ create: true }); await Q.say(X, start); assert.equal(X.count('start'), 1);
});
test('ON6: somebody who leaves does not hold up the others; somebody who comes in while the start waits is asked too', async () => {
  const [R, A, B, C] = await three(); await R.say(B, yes); await R.drop(C); await R.say(A, start); assert.equal(A.count('start'), 1);
  const S = room(), H = await S.join({ create: true }), G = await S.join(); await S.say(G, yes); await S.say(H, { t: 'track', track: 3 }); await S.say(H, { t: 'start', track: 3 }); assert.equal(H.last('lobby').starting, true);
  const N = await S.join({ name: 'New' }); assert.equal(H.last('lobby').starting, false); for (const c of [H, G, N]) await S.say(c, { t: 'ready', track: 3 }); await S.pass(LOAD_MS + 1000); assert.equal(H.count('start'), 0);
  await S.say(N, yes); await S.say(H, { t: 'start', track: 3 }); assert.equal(N.count('start'), 1);
});
test('ON6: all ready, one phone still loads the track: the start waits for it, but not for ever', async () => {
  const R = room(), A = await R.join({ create: true }), B = await R.join(); await R.say(B, yes); await R.say(A, { t: 'track', track: 3 }); await R.say(A, { t: 'start', track: 3 }); await R.say(A, { t: 'ready', track: 3 });
  await R.pass(20000); assert.equal(A.count('start'), 0); await R.say(B, { t: 'ready', track: 3 }); assert.equal(A.count('start'), 1);
  const Q = room(), X = await Q.join({ create: true }), Y = await Q.join(); await Q.say(Y, yes); await Q.say(X, { t: 'track', track: 3 }); await Q.say(X, { t: 'start', track: 3 }); await Q.pass(LOAD_MS + 1000); assert.equal(X.count('start'), 1);
});
test('ON6: after a race everybody presses Ready again', async () => {
  const R = room(), A = await R.join({ create: true }), B = await R.join(); await R.say(B, yes); await R.say(A, start); await R.say(A, { t: 'abort' }); assert.equal(who(A, B.id).ok, false); await R.say(A, start); assert.equal(A.count('start'), 1);
});
test('ON7: the note goes to whoever is not ready, at most once a minute; the host is told; the second one counts on', async () => {
  const [R, A, B, C] = await three(); await R.say(B, yes); await R.say(A, start);
  assert.equal(C.count('nudge'), 1); assert.equal(C.last('nudge').n, 1); assert.equal(C.last('nudge').ready, 2); assert.equal(B.count('nudge'), 0); assert.equal(A.count('nudge'), 0);
  let w = A.last('wait').who; assert.equal(w.length, 1); assert.equal(w[0].name, 'Cem'); assert.equal(w[0].told, true);
  for (let k = 0; k < 5; k++) { await R.pass(5000); await R.say(A, start); } w = A.last('wait').who; assert.equal(C.count('nudge'), 1, 'pressing again and again does not bother them'); assert.equal(w[0].told, false); assert.ok(w[0].in > 25 && w[0].in <= 36, 'in ' + w[0].in);
  await R.pass(36000); assert.equal(C.count('nudge'), 1, 'nothing comes by itself'); await R.say(A, start); assert.equal(C.count('nudge'), 2); assert.equal(C.last('nudge').n, 2);
});
test('ON7: a reconnect does not bring the note earlier', async () => {
  const R = room(), A = await R.join({ create: true }), B = await R.join({ name: 'Ben' }), seat = B.seat; await R.say(A, start); assert.equal(B.count('nudge'), 1); await R.drop(B); await R.pass(3000);
  const B2 = await R.join({ name: 'Ben', resume: seat }); await R.say(A, start); assert.equal(B2.count('nudge'), 0); assert.equal(A.last('wait').who[0].told, false); await R.pass(NUDGE_MS); await R.say(A, start); assert.equal(B2.count('nudge'), 1);
});
test('ON8: in the garage: no start, the others see where the player is; going in at the moment of the start stops it', async () => {
  const R = room(), A = await R.join({ create: true }), B = await R.join({ name: 'Ben' }); await R.say(B, yes); await R.say(B, { t: 'rdy', on: false, garage: true });
  assert.equal(who(A, B.id).garage, true); await R.say(A, start); assert.equal(A.count('start'), 0); assert.equal(B.count('nudge'), 1); assert.equal(A.last('wait').who[0].garage, true);
  await R.say(B, yes); assert.equal(who(A, B.id).garage, false); await R.say(A, { t: 'track', track: 3 }); await R.say(A, { t: 'start', track: 3 }); assert.equal(A.last('lobby').starting, true);
  await R.say(B, { t: 'rdy', on: false, garage: true }); assert.equal(A.last('lobby').starting, false); assert.equal(A.last('wait').who.length, 1); for (const c of [A, B]) await R.say(c, { t: 'ready', track: 3 }); await R.pass(LOAD_MS + 1000); assert.equal(A.count('start'), 0);
});
test('ON9: notes for the fast line go to one player only, with the real sender; odd ones are dropped', async () => {
  const [R, A, B, C] = await three(); await R.say(A, { t: 'sig', to: B.id, d: 'hello', from: C.id }); assert.deepEqual(B.last('sig'), { t: 'sig', from: A.id, d: 'hello' }); assert.equal(C.count('sig') + A.count('sig'), 0);
  for (const bad of [{ to: A.id, d: 'x' }, { to: 'nobody', d: 'x' }, { to: B.id, d: 5 }, { to: B.id, d: 'x'.repeat(3600) }, { to: { a: 1 }, d: 'x' }]) await R.say(A, { t: 'sig', ...bad }); assert.equal(B.count('sig'), 1); assert.equal(A.count('sig'), 0);
});
test('ON9: access to the relay: one request for the room, no key in the answer, silent when it is off or down', async () => {
  const real = globalThis.fetch; let n = 0, ok = true; const ask = globalThis.fetch = async (u, o) => { n++; assert.match(o.headers.Authorization, /^Bearer SECRET$/); return { ok, status: 500, json: async () => ({ iceServers: [{ urls: ['stun:s:3478', 'stun:s:53'] }, { urls: ['turn:t:3478?transport=udp', 'turn:t:53?transport=udp', 'turns:t:443?transport=tcp'], username: 'u', credential: 'c' }] }) }; };
  try {
    const V = { FAST: '1', TURN_KEY_ID: 'KEYID', TURN_KEY_TOKEN: 'SECRET' }, [R, A, B] = await three(V); await Promise.all([R.say(A, { t: 'ice' }), R.say(B, { t: 'ice' })]); await flush();
    assert.equal(n, 1); assert.deepEqual(A.last('ice').servers, [{ urls: ['turn:t:3478?transport=udp', 'turns:t:443?transport=tcp'], username: 'u', credential: 'c' }]); assert.ok(B.last('ice').servers); assert.ok(!JSON.stringify(A.out).includes('SECRET'));
    ok = false; const [Q, X] = await three(V); await Q.say(X, { t: 'ice' }); assert.ok(X.last('ice').off); globalThis.fetch = async () => { throw new Error('down'); }; await Q.say(X, { t: 'ice' }); assert.ok(X.last('ice').off);
    globalThis.fetch = ask; const [Z, Y] = await three({ ...V, FAST: '0' }), before = n; await Z.say(Y, { t: 'ice' }); assert.ok(Y.last('ice').off); assert.equal(n, before);
  } finally { globalThis.fetch = real; }
});
test('rooms of the live game (v: 2) know nothing of all this', async () => {
  const R = room({ FAST: '1' }), A = await R.join({ create: true, v: 2 }), B = await R.join({ v: 2 }); for (const m of [yes, { t: 'ice' }, { t: 'sig', to: A.id, d: 'x' }]) await R.say(B, m);
  assert.equal(A.count('sig') + B.count('ice'), 0); assert.ok(!('ok' in who(A, B.id))); await R.say(A, start); assert.equal(A.count('start'), 1, 'no Ready button there'); assert.equal(B.count('nudge'), 0);
});
