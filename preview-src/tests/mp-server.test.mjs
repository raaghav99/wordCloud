// Multiplayer server (server/room.js, one Durable Object per room), tested in Node: the Durable Object runs with a fake
// context, fake sockets and mocked timers, so it is fast and deterministic. Test names start with the bug ID from BUG.md.
import test, { mock, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';

// node:test's mocked timers are still marked experimental in Node; keep that notice out of the test output
process.removeAllListeners('warning');
process.on('warning', w => { if (w.name !== 'ExperimentalWarning') console.warn(w.toString()); });

// server/room.js imports 'cloudflare:workers' (Workers runtime only): map it to a stub for these tests
register(new URL('./fixtures/cf-loader.mjs', import.meta.url));
globalThis.WebSocketRequestResponsePair = class { constructor(req, res) { this.req = req; this.res = res; } };
const { RaceRoom } = await import('../server/room.js');

class Client {   // one WebSocket, as the Durable Object sees it
  constructor() { this.out = []; this.att = {}; this.closed = false; }
  send(s) { if (this.closed) throw new Error('socket is closed'); this.out.push(JSON.parse(s)); }
  close() { this.closed = true; }
  serializeAttachment(v) { this.att = structuredClone(v); }
  deserializeAttachment() { return structuredClone(this.att); }
  get id() { return this.out.find(m => m.t === 'welcome')?.id; }
}

const flush = () => new Promise(r => setImmediate(r));
async function say(room, ws, msg) { await room.webSocketMessage(ws, JSON.stringify(msg)); await flush(); }
/** lets `ms` of mocked time pass in 100 ms steps, so the room's tick runs */
async function pass(ms) { for (let t = 0; t < ms; t += 100) { mock.timers.tick(100); await flush(); } }
/** how many broadcasts a socket received that carry the car `id` */
const relayed = (ws, id) => ws.out.filter(m => m.t === 's' && m.s.some(e => e[0] === id)).length;

/** a room with two players (Ann is the host) and a race started */
async function race() {
  mock.timers.enable({ apis: ['setInterval', 'Date'] });
  const sockets = [], store = new Map();
  const ctx = {
    storage: {
      get: async k => (store.has(k) ? structuredClone(store.get(k)) : undefined),
      put: async (k, v) => { store.set(k, structuredClone(v)); },
    },
    acceptWebSocket: ws => { sockets.push(ws); },
    getWebSockets: () => sockets.filter(ws => !ws.closed),
    setWebSocketAutoResponse: () => {},
  };
  const room = new RaceRoom(ctx, {});
  const join = async (name, paint) => {
    const ws = new Client(); ctx.acceptWebSocket(ws); ws.serializeAttachment({});
    await say(room, ws, { t: 'join', name, paint });
    return ws;
  };
  const ann = await join('Ann', 0), ben = await join('Ben', 1);
  await say(room, ann, { t: 'start', track: 0 });
  return { room, ann, ben, annId: ann.id, benId: ben.id };
}

afterEach(() => mock.timers.reset());

/** the cars of `racers` drive 3 laps side by side at 40 samples/s (about 87 u/s, a fast but real car), reporting every 0.5 s */
async function driveLaps(room, racers, laps = 3) {
  await pass(3000);   // the countdown
  for (let pg = -20; ; pg += 20) {
    for (const ws of racers) await say(room, ws, { t: 'state', x: pg * 2.17, z: 0, h: 0, vf: 87, st: 0, pg, lap: Math.max(0, Math.floor(pg / 700)), n: 0 });
    if (pg >= laps * 700 + 5) return;
    await pass(500);
  }
}

test('MP-03 server: a car that stopped reporting is not re-sent on every tick', async () => {
  const { room, ann, ben, annId } = await race();
  await say(room, ann, { t: 'state', x: 0, z: 0, h: 0, vf: 30, st: 0, pg: 10, lap: 1, n: 0 });   // one report, then silence
  await pass(2000);
  assert.ok(relayed(ben, annId) <= 1, `Ann reported once; Ben received ${relayed(ben, annId)} broadcasts repeating that state in 2 s (want 1)`);
});

test('MP-06 server: a car state is relayed when it arrives, not at the next 100 ms tick', async () => {
  const { room, ann, ben, annId } = await race();
  await say(room, ann, { t: 'state', x: 0, z: 0, h: 0, vf: 30, st: 0, pg: 10, lap: 1, n: 0 });
  assert.ok(relayed(ben, annId) >= 1, "Ben did not get Ann's state straight away: the server holds it until the next tick");
});

test('MP-09 server: a racer who never finishes does not hold the race open', async () => {
  const { room, ann, ben } = await race();
  await driveLaps(room, [ann]);
  await say(room, ann, { t: 'finish', lap: 3 });   // Ann crosses the line; Ben stays connected and never finishes
  await pass(60_000);
  assert.ok(ben.out.some(m => m.t === 'results'), 'no results 60 s after the first finish: Ben, still connected, keeps the race open until the 15-minute cap');
});

test('MP-14 server: the finish time does not include the time the message spent in transit', async () => {
  const { room, ann, ben, annId, benId } = await race();
  await driveLaps(room, [ann, ben]);
  // both cross the line at the same moment by their own clocks; Ann's message arrives at once, Ben's after 200 ms in transit
  const ct = Math.round((Date.now() - room.meta.startAt) / 1000 - 0.3);
  await say(room, ann, { t: 'finish', lap: 3, ct });
  await pass(200);
  await say(room, ben, { t: 'finish', lap: 3, ct });
  const timeOf = id => ann.out.find(m => m.t === 'finish' && m.id === id)?.time;
  const ta = timeOf(annId), tb = timeOf(benId);
  assert.ok(ta != null && tb != null, 'both finishes should be broadcast');
  assert.ok(Math.abs(tb - ta) <= 0.05, `the same crossing time was recorded ${(tb - ta).toFixed(3)} s apart: the 200 ms in transit was counted (want at most 0.05 s)`);
});

test('MP-18 server: nobody is sent their own car state back', async () => {
  const { room, ann, annId } = await race();
  await say(room, ann, { t: 'state', x: 0, z: 0, h: 0, vf: 30, st: 0, pg: 10, lap: 1, n: 0 });
  await pass(200);
  assert.equal(relayed(ann, annId), 0, `Ann was sent ${relayed(ann, annId)} copies of her own car state`);
});

// ---- cheating and reconnects (N1, N2, MP-16 on the server) ----
const finishes = ws => ws.out.filter(m => m.t === 'finish');

test('N1 server: a finish without 3 laps of driving is refused (right after GO, or before it)', async () => {
  const { room, ann, ben } = await race();
  await say(room, ann, { t: 'finish', lap: 3 });                 // before GO
  await pass(3100);
  await say(room, ann, { t: 'finish', lap: 3, ct: 0.1 });        // 0.1 s after GO
  assert.equal(finishes(ben).length, 0, 'a finish with no driving behind it was accepted: ' + JSON.stringify(finishes(ben)));
});

test('N1 server: a finish after 3 laps of real driving is accepted, timed from GO', async () => {
  const { room, ann, ben, annId } = await race();
  await driveLaps(room, [ann]);
  await say(room, ann, { t: 'finish', lap: 3 });
  const f = finishes(ben).find(m => m.id === annId);
  assert.ok(f && f.pos === 1 && f.time > 45 && f.time < 60, 'finish: ' + JSON.stringify(f));
  assert.ok(ben.out.some(m => m.t === 'deadline' && m.in === 30000), 'the others are told how long they have left');
});

test('N2 server: a teleport, or progress faster than any car, is not relayed', async () => {
  const { room, ann, ben, annId } = await race();
  await pass(4000);
  await say(room, ann, { t: 'state', x: 0, z: 0, h: 0, vf: 40, st: 0, pg: 20, lap: 0, n: 0 });
  await pass(100);
  await say(room, ann, { t: 'state', x: 1e6, z: -1e6, h: 0, vf: 40, st: 0, pg: 24, lap: 0, n: 0 });   // 1000 km away
  await say(room, ann, { t: 'state', x: 5, z: 0, h: 0, vf: 40, st: 0, pg: 2000, lap: 2, n: 0 });      // 2 laps in 0.1 s
  await say(room, ann, { t: 'state', x: 5, z: 0, h: 0, vf: 9999, st: 0, pg: 25, lap: 0, n: 0 });      // impossible speed
  assert.equal(relayed(ben, annId), 1, 'only the honest report reaches Ben');
});

test('MP-16 server: a racer whose socket drops can come back to the same seat and keep racing', async () => {
  const { room, ann, ben, annId } = await race();
  const key = ann.out.find(m => m.t === 'welcome').key;
  assert.match(key, /^[0-9a-f]{32}$/, 'welcome carries a seat key');
  ann.close(); await room.webSocketClose(ann); await flush();
  assert.ok(ben.out.some(m => m.t === 'left' && m.id === annId && m.back === true), 'Ben is told Ann dropped and may come back');
  assert.equal(room.meta.phase, 'racing', 'the race goes on');
  const ann2 = new Client(); room.ctx.acceptWebSocket(ann2); ann2.serializeAttachment({});
  await say(room, ann2, { t: 'join', name: 'Ann', paint: 0, resume: { id: annId, key } });
  const w = ann2.out.find(m => m.t === 'welcome');
  assert.equal(w.id, annId, 'same id'); assert.equal(w.race, room.meta.raceId, 'still in the race'); assert.equal(w.resumed, true);
  const thief = new Client(); room.ctx.acceptWebSocket(thief); thief.serializeAttachment({});
  await say(room, thief, { t: 'join', name: 'X', resume: { id: annId, key: 'wrong' } });
  assert.notEqual(thief.out.find(m => m.t === 'welcome').id, annId, 'a wrong key does not take the seat');
});

test('MP-16 server: a racer who left on purpose (bye) does not hold the race open', async () => {
  const { room, ann, ben, annId } = await race();
  await driveLaps(room, [ann]);
  await say(room, ann, { t: 'finish', lap: 3 });
  await say(room, ben, { t: 'bye' }); ben.close(); await room.webSocketClose(ben); await flush();
  assert.equal(room.meta.phase, 'lobby', 'the race ended at once');
  assert.ok(ann.out.some(m => m.t === 'results' && m.results.some(r => r.dnf && r.left)), 'Ben is listed as left');
});

test('MP-16b server: the LAST racer to drop (everyone dropped at once, or a solo race) can still come back to the race', async () => {
  const { room, ann, ben, annId } = await race();
  const key = ann.out.find(m => m.t === 'welcome').key;
  ben.close(); await room.webSocketClose(ben); await flush();
  ann.close(); await room.webSocketClose(ann); await flush();
  assert.equal(room.meta.phase, 'racing', 'the race is kept while nobody is connected');
  assert.ok(room.meta.seats[annId], 'and so is the seat');
  await pass(5000);
  const ann2 = new Client(); room.ctx.acceptWebSocket(ann2); ann2.serializeAttachment({});
  await say(room, ann2, { t: 'join', name: 'Ann', paint: 0, resume: { id: annId, key } });
  const w = ann2.out.find(m => m.t === 'welcome');
  assert.equal(w.id, annId); assert.equal(w.resumed, true); assert.equal(w.race, room.meta.raceId, 'back in the race');
});

test('MP-16b server: if nobody ever comes back, the race ends after the resume window instead of hanging', async () => {
  const { room, ann, ben } = await race();
  ben.close(); await room.webSocketClose(ben); await flush(); ann.close(); await room.webSocketClose(ann); await flush();
  await pass(30000);
  assert.equal(room.meta.phase, 'lobby', 'the room went back to the lobby');
});

test('N7 server: a room that was evicted mid-race arms its tick again as soon as anyone talks to it', async () => {
  const { room, ann } = await race();
  const ctx = room.ctx;
  room.stopTimer();   // what an eviction does: the in-memory timer is gone
  const again = new (room.constructor)(ctx, {});
  assert.ok(!again.timer, 'a fresh room has no timer yet');
  await again.load();
  assert.ok(again.timer, 'loading a room that is still racing arms the tick');
  again.stopTimer();
});

test('SEC-1 server: a car that stands still but reports rising progress cannot finish the race', async () => {
  const { room, ann, ben, annId } = await race();
  await pass(3000);
  const before = relayed(ben, annId);
  for (let pg = 0; pg <= 2200; pg += 20) { await say(room, ann, { t: 'state', x: 0, z: 0, h: 0, vf: 0, st: 0, pg, lap: Math.floor(pg / 700), n: 0 }); await pass(300); }
  assert.ok(relayed(ben, annId) - before < 60, 'the invented progress kept being relayed to other players');
  await say(room, ann, { t: 'finish', lap: 3 });
  assert.ok(!room.meta.results.some(r => r.id === annId), 'a car that never moved was given a finishing time');
});

test('SEC-2 server: oversized, junk and flooding messages leave the room working', async () => {
  const { room, ann, ben, annId } = await race();
  await room.webSocketMessage(ann, 'x'.repeat(100_000));
  await room.webSocketMessage(ann, new ArrayBuffer(8));
  await room.webSocketMessage(ann, '{"t":"paint","paint":' + '9'.repeat(2000) + '}');
  for (let i = 0; i < 2000; i++) await room.webSocketMessage(ann, JSON.stringify({ t: 'paint', paint: 0 }));
  await flush();
  await pass(3000);
  await driveLaps(room, [ben]);
  await say(room, ben, { t: 'finish', lap: 3 });
  assert.ok(room.meta.results.some(r => r.id === room.meta.racers[1]), 'the room stopped working after junk/flood input');
});

test('SEC-3 server: a finish sent after reconnecting counts once, and the race still ends', async () => {
  const { room, ann, ben, annId } = await race();
  await driveLaps(room, [ann, ben]);
  await say(room, ann, { t: 'finish', lap: 3 });
  await say(room, ann, { t: 'finish', lap: 3 });
  assert.equal(room.meta.results.filter(r => r.id === annId).length, 1, 'a repeated finish was counted twice');
});

test('MP-17 server: a player coming back with the key takes over a half-open old socket (keeps seat, colour and place in the race)', async () => {
  const { room, ann, ben, annId, benId } = await race();
  const key = ben.out.find(m => m.t === 'welcome').key, slot = ben.out.find(m => m.t === 'welcome').slot;
  await pass(3000);
  // Ben's phone slept: the server still thinks the old socket is connected. He reconnects on a new socket.
  const ben2 = new Client(); room.ctx.acceptWebSocket(ben2); ben2.serializeAttachment({});
  await say(room, ben2, { t: 'join', name: 'Ben', paint: 1, resume: { id: benId, key } });
  const w = ben2.out.find(m => m.t === 'welcome');
  assert.ok(w, 'no welcome for the returning player');
  assert.equal(w.id, benId, 'he got a NEW player id instead of his own seat back');
  assert.equal(w.slot, slot, 'he got another grid slot');
  assert.ok(w.resumed && w.race, 'the room did not treat it as a resume of the running race: ' + JSON.stringify(w));
  assert.ok(ben.closed, 'the old socket was not closed');
  assert.equal(room.people().filter(x => x.p.id === benId).length, 1, 'the seat exists twice');
  assert.ok(ann.out.every(m => m.t !== 'left' || m.id !== benId), 'Ann was told Ben left although he is back');
});

test('MP-18 server: a car reported faster than any car can go is kept (speed clamped), not dropped', async () => {
  const { room, ann, ben, annId } = await race();
  await pass(3000);
  const before = relayed(ben, annId);
  await say(room, ann, { t: 'state', x: 10, z: 0, h: 0, vf: 130, st: 0, pg: 4, lap: 0, n: 0 });
  assert.equal(relayed(ben, annId), before + 1, 'the report was dropped');
  const last = ben.out.filter(m => m.t === 's').at(-1).s[0];
  assert.ok(Math.abs(last[4]) <= 105, 'the speed was relayed as ' + last[4]);
});
