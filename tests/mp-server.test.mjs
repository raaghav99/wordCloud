// Multiplayer server (server/room.js, one Durable Object per room), tested in Node: the Durable Object runs with a fake
// context, fake sockets and mocked timers, so it is fast and deterministic. Each KNOWN BUG test asserts the correct
// behaviour and is marked todo until the bug is fixed (see README "Known multiplayer bugs").
import test, { mock, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { bug } from './mp-helpers.mjs';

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

test('MP-03 server: a car that stopped reporting is not re-sent on every tick', bug('MP-03', "the tick re-sends every car's last state, stale or not"), async () => {
  const { room, ann, ben, annId } = await race();
  await say(room, ann, { t: 'state', x: 0, z: 0, h: 0, vf: 30, st: 0, pg: 10, lap: 1, n: 0 });   // one report, then silence
  await pass(2000);
  assert.ok(relayed(ben, annId) <= 1, `Ann reported once; Ben received ${relayed(ben, annId)} broadcasts repeating that state in 2 s (want 1)`);
});

test('MP-06 server: a car state is relayed when it arrives, not at the next 100 ms tick', bug('MP-06', 'relay waits for the tick, adding up to 100 ms'), async () => {
  const { room, ann, ben, annId } = await race();
  await say(room, ann, { t: 'state', x: 0, z: 0, h: 0, vf: 30, st: 0, pg: 10, lap: 1, n: 0 });
  assert.ok(relayed(ben, annId) >= 1, "Ben did not get Ann's state straight away: the server holds it until the next tick");
});

test('MP-09 server: a racer who never finishes does not hold the race open', bug('MP-09', 'the race ends only when every connected racer finishes, or at the 15-minute cap'), async () => {
  const { room, ann, ben } = await race();
  await pass(10_000);
  await say(room, ann, { t: 'finish', lap: 3 });   // Ann crosses the line; Ben stays connected and never finishes
  await pass(60_000);
  assert.ok(ben.out.some(m => m.t === 'results'), 'no results 60 s after the first finish: Ben, still connected, keeps the race open until the 15-minute cap');
});

test('MP-14 server: the finish time does not include the time the message spent in transit', bug('MP-14', 'the time is taken on arrival, so the uplink delay counts; results are ordered by arrival'), async () => {
  const { room, ann, ben, annId, benId } = await race();
  await pass(10_000);
  // both cross the line 10.0 s into the race by their own clocks; Ann's message arrives at once, Ben's after 200 ms in transit
  await say(room, ann, { t: 'finish', lap: 3, ct: 10.0 });
  await pass(200);
  await say(room, ben, { t: 'finish', lap: 3, ct: 10.0 });
  const timeOf = id => ann.out.find(m => m.t === 'finish' && m.id === id)?.time;
  const ta = timeOf(annId), tb = timeOf(benId);
  assert.ok(ta != null && tb != null, 'both finishes should be broadcast');
  assert.ok(Math.abs(tb - ta) <= 0.05, `the same crossing time was recorded ${(tb - ta).toFixed(3)} s apart: the 200 ms in transit was counted (want at most 0.05 s)`);
});

test('MP-18 server: nobody is sent their own car state back', bug('MP-18', 'the broadcast goes to every socket, the sender included'), async () => {
  const { room, ann, annId } = await race();
  await say(room, ann, { t: 'state', x: 0, z: 0, h: 0, vf: 30, st: 0, pg: 10, lap: 1, n: 0 });
  await pass(200);
  assert.equal(relayed(ann, annId), 0, `Ann was sent ${relayed(ann, annId)} copies of her own car state`);
});
