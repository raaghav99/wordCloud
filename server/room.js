// One multiplayer race room (Durable Object, WebSocket Hibernation API).
// Lobby: players join with a name + paint; the first player is the host. The host picks a track and starts the race.
// Race: every client simulates its own car and sends its state 10x/s. The room checks each report (no teleports, no
// progress faster than the fastest car can drive) and relays it to the OTHER players at once (no tick delay).
// Finishes are checked against the progress the room has seen. The finish time is the racer's own crossing time when it
// agrees with the room's clock (so network delay does not count), otherwise the room's clock.
// A dropped racer can reconnect within RESUME_MS with the key it got in `welcome` and keep racing.
import { DurableObject } from 'cloudflare:workers';

export const MAX_PLAYERS = 8;
const PAINT_COUNT = 8;   // colours in game.js PAINTS: every player in a room gets a different one
const TICK_MS = 100, COUNTDOWN_MS = 3000, MAX_RACE_MS = 15 * 60 * 1000, LAPS = 3;
export const TRACKS_ON = [0, 3];   // tracks that can be raced (game.js TRACKS_ON): Green Valley and the Eifel Ring
export const FINISH_GRACE_MS = 30_000;   // after the first car finishes, the others have this long
export const RESUME_MS = 20_000;         // a dropped racer still counts as racing for this long
export const MAX_LAG_S = 2;              // a crossing time may be at most this much older than its arrival
// track model (world.js): N samples per lap; metres per sample on each track; nothing drives faster than MAX_U (u/s)
export const N = 700, SPACING = [2.17, 2.25, 3.3, 4.9], MAX_U = 105;
const SLACK_PG = 25, SLACK_U = 25;
const MAX_MSG = 4096, RATE_BURST = 120, RATE_PER_S = 60;

const clean = (s, n) => String(s ?? '').replace(/[^\p{L}\p{N} _.\-]/gu, '').trim().slice(0, n);
const num = v => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const r2 = v => Math.round(v * 100) / 100;
const newKey = () => crypto.randomUUID().replace(/-/g, '');

export class RaceRoom extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.meta = null; this.timer = null;
    // only for the end-to-end tests (wrangler dev --var SR_TEST_RELAX:1), which teleport cars to save time; never set when deployed
    this.relax = !!env && env.SR_TEST_RELAX === '1';
    this.runs = new Map();      // id -> { pg, t, x, z }: last accepted report of each racer (anti-cheat)
    this.dropped = new Map();   // id -> time the racer's socket dropped (they may come back)
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
  }
  async load() {
    if (!this.meta) this.meta = (await this.ctx.storage.get('meta')) || {};
    this.meta = Object.assign({ phase: 'lobby', track: 0, host: null, racers: [], results: [], raceId: 0, startAt: 0, endAt: 0, seats: {} }, this.meta);
    if (this.meta.phase === 'racing') this.ensureTimer();   // the room was evicted / redeployed mid-race: its tick must run again, or the race limits are never enforced
    return this.meta;
  }
  save() { return this.ctx.storage.put('meta', this.meta); }
  people() { return this.ctx.getWebSockets().map(ws => ({ ws, p: ws.deserializeAttachment() })).filter(x => x.p && x.p.id); }
  send(ws, m) { try { ws.send(JSON.stringify(m)); } catch { /* closed */ } }
  broadcast(m, except = null) { const s = JSON.stringify(m); for (const ws of this.ctx.getWebSockets()) { if (ws === except) continue; try { ws.send(s); } catch { /* closed */ } } }
  lobby() {
    const M = this.meta;
    return { t: 'lobby', phase: M.phase, track: M.track, host: M.host, raceId: M.raceId, results: M.results,
      players: this.people().map(({ p }) => ({ id: p.id, name: p.name, paint: p.paint, look: p.look | 0, slot: p.slot, racing: M.racers.includes(p.id) })) };
  }

  // the wanted colour if nobody else has it, otherwise the next free one
  freePaint(want, exceptId) {
    want = Math.max(0, Math.min(PAINT_COUNT - 1, want | 0));
    const used = new Set(this.people().filter(x => x.p.id !== exceptId).map(x => x.p.paint));
    for (let k = 0; k < PAINT_COUNT; k++) { const c = (want + k) % PAINT_COUNT; if (!used.has(c)) return c; }
    return want;
  }

  async fetch(request) {
    if (request.headers.get('Upgrade') !== 'websocket') return new Response('Expected WebSocket upgrade', { status: 426 });
    const pair = new WebSocketPair(), [client, server] = Object.values(pair);
    this.ctx.acceptWebSocket(server); server.serializeAttachment({});
    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws, raw) {
    if (typeof raw !== 'string' || raw.length > MAX_MSG) return;   // nothing the game sends is this big
    if (!this.allow(ws)) return;                                   // flooding: drop the excess
    const M = await this.load();
    let m; try { m = JSON.parse(raw); } catch { return; }
    if (!m || typeof m !== 'object') return;
    const me = ws.deserializeAttachment() || {};
    if (m.t === 'join') return this.join(ws, me, m);
    if (!me.id) return;
    if (m.t === 'state') return this.state(ws, me, m);
    if (m.t === 'paint') {   // change colour in the lobby (not while you are racing); a colour someone else has is refused
      if (M.phase === 'racing' && M.racers.includes(me.id)) return;
      const want = Math.max(0, Math.min(PAINT_COUNT - 1, m.paint | 0)), look = m.look == null ? me.look | 0 : (m.look | 0) & 255;
      if (want === me.paint && look === (me.look | 0)) return;
      if (want === me.paint) { me.look = look; ws.serializeAttachment(me); if (M.seats[me.id]) M.seats[me.id].look = look; await this.save(); this.broadcast(this.lobby()); return; }
      if (this.freePaint(want, me.id) !== want) { this.send(ws, { t: 'error', code: 'paint', msg: 'That colour is taken — pick another one' }); this.send(ws, this.lobby()); return; }
      me.paint = want; me.look = look; ws.serializeAttachment(me);
      if (M.seats[me.id]) Object.assign(M.seats[me.id], { paint: want, look });
      await this.save();
      this.broadcast(this.lobby());
      return;
    }
    if (m.t === 'start') {
      if (me.id !== M.host || M.phase === 'racing') return;
      M.track = TRACKS_ON.includes(m.track | 0) ? m.track | 0 : TRACKS_ON[0];
      M.phase = 'racing'; M.raceId++; M.results = []; M.startAt = Date.now() + COUNTDOWN_MS; M.endAt = 0;
      M.racers = this.people().map(x => x.p.id);
      this.runs.clear(); this.dropped.clear();
      for (const id of M.racers) this.runs.set(id, { pg: 0, pg0: 0, moved: 0, t: M.startAt, x: null, z: null });
      await this.save();
      this.broadcast({ t: 'start', track: M.track, raceId: M.raceId, in: COUNTDOWN_MS,
        racers: this.people().map(({ p }) => ({ id: p.id, name: p.name, paint: p.paint, look: p.look | 0, slot: p.slot })) });
      this.ensureTimer();
      return;
    }
    if (m.t === 'finish') return this.finish(ws, me, m);
    if (m.t === 'abort' && me.id === M.host && M.phase === 'racing') { await this.endRace(); return; }
    if (m.t === 'bye') { me.bye = true; ws.serializeAttachment(me); return; }   // leaving on purpose: no reconnect grace
  }

  async join(ws, me, m) {
    const M = this.meta;
    if (me.id) return;
    // reconnect: the same seat (id, slot, colour) if the key matches. The old socket may still look connected (a half-open
    // connection after the phone slept): the player coming back with the key takes the seat over and the old socket is closed.
    const rs = m.resume && typeof m.resume === 'object' ? m.resume : null, seat = rs && M.seats[rs.id];
    if (seat && typeof rs.key === 'string' && rs.key === seat.key) {
      for (const x of this.people()) if (x.p.id === rs.id && x.ws !== ws) { x.ws.serializeAttachment({}); try { x.ws.close(4001, 'replaced'); } catch { /* already closed */ } }
    }
    const ppl = this.people(), live = new Set(ppl.map(x => x.p.id));
    let p = null;
    if (seat && typeof rs.key === 'string' && rs.key === seat.key && !live.has(rs.id)) {
      p = { id: rs.id, key: seat.key, name: seat.name, paint: this.freePaint(seat.paint, rs.id), look: seat.look | 0, slot: seat.slot };
      this.dropped.delete(p.id);
    }
    if (!p) {
      if (ppl.length >= MAX_PLAYERS) { this.send(ws, { t: 'error', code: 'full', msg: `Room is full (${MAX_PLAYERS} players)` }); ws.close(4000, 'full'); return; }
      // a slot nobody connected has, nor a racer who dropped and may come back
      const used = new Set(ppl.map(x => x.p.slot)); for (const id of M.racers) if (M.seats[id]) used.add(M.seats[id].slot);
      let slot = 0; while (used.has(slot)) slot++;
      p = { id: crypto.randomUUID().slice(0, 8), key: newKey(), name: clean(m.name, 16) || `Driver ${slot + 1}`, paint: this.freePaint(m.paint), look: (m.look | 0) & 255, slot };
    }
    ws.serializeAttachment(p);
    M.seats[p.id] = { key: p.key, name: p.name, paint: p.paint, look: p.look, slot: p.slot };
    if (!M.host || !ppl.some(x => x.p.id === M.host)) M.host = p.id;
    await this.save();
    const racing = M.phase === 'racing' && M.racers.includes(p.id) && !M.results.some(r => r.id === p.id) ? M.raceId : 0;
    this.send(ws, { t: 'welcome', id: p.id, key: p.key, slot: p.slot, max: MAX_PLAYERS, resumed: !!(seat && p.id === rs.id), race: racing });
    this.broadcast(this.lobby());
  }

  // token bucket per socket: a burst, then a steady rate (car reports are ~10/s)
  allow(ws) {
    this.buckets ||= new WeakMap();
    const now = Date.now(); let b = this.buckets.get(ws);
    if (!b) { b = { n: RATE_BURST, t: now }; this.buckets.set(ws, b); }
    b.n = Math.min(RATE_BURST, b.n + (now - b.t) / 1000 * RATE_PER_S); b.t = now;
    if (b.n < 1) return false;
    b.n -= 1; return true;
  }

  // a racer's car report: checked, then relayed straight away to everyone else
  async state(ws, me, m) {
    const M = this.meta;
    if (M.phase !== 'racing' || !M.racers.includes(me.id)) return;
    const s = [m.x, m.z, m.h, m.vf, m.st, m.pg, m.lap].map(num);
    if (s.some(v => v === null)) return;
    const [x, z, , vf, , pg, lap] = s, now = Date.now();
    if (Math.abs(x) > 1e4 || Math.abs(z) > 1e4 || Math.abs(vf) > MAX_U * 2 || lap < 0 || lap > LAPS + 1) return;   // absurd
    s[3] = Math.max(-MAX_U, Math.min(MAX_U, vf));   // a slightly too fast speed (lag, a boost peak) is clamped, not dropped: a dropped report makes the car stutter for the others
    let run = this.runs.get(me.id);
    if (!run) { run = { pg, pg0: pg, moved: 0, t: now, x: null, z: null }; this.runs.set(me.id, run); }   // the room restarted mid-race: start from here
    const dt = Math.max(0, now - Math.max(run.t, M.startAt)) / 1000;
    if (!this.relax && pg > run.pg + (MAX_U / SPACING[M.track]) * dt + SLACK_PG) return;                    // progress faster than any car
    if (!this.relax && run.x !== null && Math.hypot(x - run.x, z - run.z) > MAX_U * dt + SLACK_U) return;   // teleport
    // progress has to match the distance the car really covered (stops "stand still, report laps")
    const step = run.x === null ? 0 : Math.hypot(x - run.x, z - run.z);
    if (!this.relax && (Math.max(run.pg, pg) - run.pg0) * SPACING[M.track] > (run.moved + step) * 1.3 + 60) return;
    run.moved += step;
    Object.assign(run, { pg: Math.max(run.pg, pg), t: now, x, z });
    const vl = num(m.vl), ts = num(m.ts);
    this.broadcast({ t: 's', s: [[me.id, ...s.map(r2), m.n ? 1 : 0, (m.f | 0) & 15, vl === null ? 0 : r2(Math.max(-MAX_U, Math.min(MAX_U, vl))), ts === null ? null : Math.round(ts)]] }, ws);
  }

  async finish(ws, me, m) {
    const M = this.meta;
    if (M.phase !== 'racing' || !M.racers.includes(me.id) || M.results.some(r => r.id === me.id)) return;
    if (num(m.lap) === null || m.lap < LAPS) return;
    const run = this.runs.get(me.id), now = Date.now(), elapsed = (now - M.startAt) / 1000;
    if (!this.relax && (elapsed <= 0 || !run || run.pg < LAPS * N - SLACK_PG)) return;   // the room never saw this car drive 3 laps
    // the racer's own crossing time, if it agrees with the room's clock; otherwise the room's clock
    const ct = num(m.ct), time = elapsed <= 0 ? 0 : ct !== null && ct <= elapsed + 0.25 && ct >= elapsed - MAX_LAG_S ? Math.min(ct, elapsed) : elapsed;
    M.results.push({ id: me.id, name: me.name, paint: me.paint, time: Math.round(time * 1000) / 1000 });
    M.results.sort((a, b) => a.time - b.time);
    const first = !M.endAt;
    if (first) M.endAt = now + FINISH_GRACE_MS;
    await this.save();
    this.broadcast({ t: 'finish', id: me.id, pos: M.results.findIndex(r => r.id === me.id) + 1, time: Math.round(time * 1000) / 1000 });
    if (first) this.broadcast({ t: 'deadline', in: FINISH_GRACE_MS });
    await this.maybeEnd();
  }

  // racers not yet finished who are connected, or dropped a short while ago and may come back
  pending() {
    const M = this.meta, live = new Set(this.people().map(x => x.p.id)), now = Date.now();
    return M.racers.filter(id => !M.results.some(r => r.id === id) && (live.has(id) || (this.dropped.has(id) && now - this.dropped.get(id) < RESUME_MS)));
  }
  async maybeEnd() { if (this.meta.phase === 'racing' && this.pending().length === 0) await this.endRace(); }
  async endRace() {
    const M = this.meta; M.phase = 'lobby'; M.endAt = 0; this.stopTimer(); this.runs.clear(); this.dropped.clear();
    const live = new Set(this.people().map(x => x.p.id));
    M.results.sort((a, b) => a.time - b.time);
    for (const id of M.racers) if (!M.results.some(r => r.id === id)) {
      const s = M.seats[id] || {};
      M.results.push({ id, name: s.name || '—', paint: s.paint || 0, time: null, dnf: true, left: !live.has(id) });
    }
    M.racers = [];
    for (const id of Object.keys(M.seats)) if (!live.has(id)) delete M.seats[id];   // seats of people who are gone
    await this.save();
    this.broadcast({ t: 'results', results: M.results, raceId: M.raceId });
    this.broadcast(this.lobby());
  }
  ensureTimer() { if (!this.timer) this.timer = setInterval(() => this.tick(), TICK_MS); }
  stopTimer() { if (this.timer) { clearInterval(this.timer); this.timer = null; } }
  async tick() {
    const M = await this.load();
    if (M.phase !== 'racing') { this.stopTimer(); return; }
    const now = Date.now();
    if (now - M.startAt > MAX_RACE_MS || (M.endAt && now >= M.endAt)) { await this.endRace(); return; }
    await this.maybeEnd();
  }

  async webSocketClose(ws) { await this.left(ws); }
  async webSocketError(ws) { await this.left(ws); }
  async left(ws) {
    const M = await this.load(), me = ws.deserializeAttachment() || {};
    ws.serializeAttachment({});
    try { ws.close(1000, 'bye'); } catch { /* already closed */ }
    if (!me.id) return;
    const racing = M.phase === 'racing' && M.racers.includes(me.id);
    if (racing && !me.bye) this.dropped.set(me.id, Date.now()); else if (!racing) delete M.seats[me.id];
    const rest = this.people().filter(x => x.p.id !== me.id);
    if (M.host === me.id) M.host = rest.length ? rest[0].p.id : (racing && !me.bye ? me.id : null);
    if (!rest.length && racing && !me.bye) { await this.save(); this.ensureTimer(); return; }   // the last racer dropped: the room keeps their seat for the resume window (the tick ends the race if they never return)
    if (!rest.length) { this.stopTimer(); M.phase = 'lobby'; M.racers = []; M.endAt = 0; M.seats = {}; await this.save(); return; }
    await this.save();
    this.broadcast({ t: 'left', id: me.id, back: racing && !me.bye });   // back: dropped mid-race, may reconnect
    await this.maybeEnd();
    this.broadcast(this.lobby());
  }
}
