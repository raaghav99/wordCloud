// One multiplayer race room (Durable Object, WebSocket Hibernation API).
// Lobby: players join with a name + paint; the first player is the host. The host picks a track and starts the race.
// Race: every client simulates its own car and sends its state 10x/s. The room checks each report (no teleports, no
// progress faster than the fastest car can drive) and relays it to the OTHER players at once (no tick delay).
// Finishes are checked against the progress the room has seen. The finish time is the racer's own crossing time when it
// agrees with the room's clock (so network delay does not count), otherwise the room's clock.
// Clients that join with v: 2 (rooms of their own, see worker.js) also get: a start that waits until everyone has the track loaded,
// "leave race" back to the room, the race handed over again after a missed start or a page reload, and racers who send nothing taken out.
// Clients that join with v: 3 (again rooms of their own) also get: a Ready button (the race starts only when everybody has pressed it; who has not gets a
// friendly note, at most once in NUDGE_MS), and the fast line: the room hands out short-lived access to Cloudflare's relay and carries the notes with which
// two players find each other there. The room itself stays the judge of everything: the fast line only carries car reports a little earlier.
// A dropped racer can reconnect within RESUME_MS with the key it got in `welcome` and keep racing.
import { DurableObject } from 'cloudflare:workers';

export const MAX_PLAYERS = 8;
const PAINT_COUNT = 8;   // colours in game.js PAINTS: every player in a room gets a different one
const TICK_MS = 100, COUNTDOWN_MS = 3000, MAX_RACE_MS = 15 * 60 * 1000, LAPS = 3;
export const TRACKS_ON = [0, 3, 4, 5, 6, 7, 8, 9];   // tracks that can be raced (game.js TRACKS_ON): Green Valley, the Eifel Ring and (preview 204) six more
const BASE_MAPS = 4;   // a game that does not say how many tracks it knows (join: maps) knows 0 - 3
export const FINISH_GRACE_MS = 30_000;   // live build only: after the first car finishes, the others have this long
export const RESUME_MS = 20_000;         // a dropped racer still counts as racing for this long
export const MAX_LAG_S = 2;              // a crossing time may be at most this much older than its arrival
// track model (world.js): N samples per lap; metres per sample on each track; nothing drives faster than MAX_U (u/s)
export const N = 700, SPACING = [2.17, 2.25, 3.3, 4.9, 3.55, 5.27, 4.0, 4.55, 5.26, 4.41], MAX_U = 105;
export const READY_MS = 15_000;          // v2: the start waits at most this long for slow phones to load the track
export const IDLE_MS = 20_000;           // v2: a racer who sends no report for this long is out (closed phone, crashed page)
const REMOVED = 'The host removed you from this room';
export const SEAT_MS = 10 * 60_000;      // v2: a lobby seat (and being the host) is kept this long for someone who switched apps
export const FORGET_MS = 24 * 3600_000;  // nobody has been here for this long: the room forgets its players
export const NUDGE_MS = 60_000;          // v3: a player who is not ready is asked at most this often
export const LOAD_MS = 60_000;           // v3: everybody is ready, but a slow phone still loads the track: wait this long
const ICE_TTL_S = 2 * 3600, ICE_FRESH_MS = 45 * 60_000;   // v3: access to the relay: valid this long, and asked for again after this
const SLACK_PG = 25, SLACK_U = 25;
const MAX_MSG = 4096, RATE_BURST = 120, RATE_PER_S = 60;

const clean = (s, n) => String(s ?? '').replace(/[^\p{L}\p{N} _.\-]/gu, '').trim().slice(0, n);
const num = v => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const r2 = v => Math.round(v * 100) / 100;
const newKey = () => crypto.randomUUID().replace(/-/g, '');

export class RaceRoom extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.vars = env || {}; this.iceGot = null;
    this.meta = null; this.timer = null; this.logs = !!env && env.LOG_EVENTS === '1'; this.refused = {};
    // only for the end-to-end tests (wrangler dev --var SR_TEST_RELAX:1), which teleport cars to save time; never set when deployed
    this.relax = !!env && env.SR_TEST_RELAX === '1';
    this.runs = new Map();      // id -> { pg, t, x, z }: last accepted report of each racer (anti-cheat)
    this.seen = new Map();      // id -> time of its last report, accepted or not
    this.bootAt = Date.now(); this.startT = null;   // startT: the start is waiting for players who still load the track
    this.dropped = new Map();   // id -> time the racer's socket dropped (they may come back)
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
  }
  async load() {
    if (!this.meta) this.meta = (await this.ctx.storage.get('meta')) || {};
    this.meta = Object.assign({ phase: 'lobby', track: 0, host: null, racers: [], results: [], raceId: 0, startAt: 0, endAt: 0, seats: {}, out: [], owner: null, v2: false, v3: false }, this.meta);
    if (this.meta.phase === 'racing') this.ensureTimer();   // the room was evicted / redeployed mid-race: its tick must run again, or the race limits are never enforced
    return this.meta;
  }
  // one line in Workers Logs per thing that happens in a room (never per car report). No player names.
  log(ev, o = {}, level = 'log') { if (this.logs) console[level]({ src: 'room', ev, room: this.ctx.id && this.ctx.id.name ? this.ctx.id.name : undefined, build: this.meta && this.meta.v2 ? 'preview' : 'live', race: this.meta && this.meta.raceId, players: this.people().length, ...o }); }
  refuse(why) { this.refused[why] = (this.refused[why] || 0) + 1; }
  async save() {
    await this.ctx.storage.put('meta', this.meta);
    if (!this.people().length) await this.ctx.storage.setAlarm?.(Date.now() + FORGET_MS);   // (each time anew, so it counts from the last one who left)
  }
  async alarm() {   // names, results and keys of the last players are not kept
    if (this.people().length) return;   // in use again: the next one who leaves last sets it anew
    this.stopTimer(); await this.ctx.storage.deleteAll(); this.meta = null; this.runs.clear(); this.seen.clear(); this.dropped.clear(); this.log('forgotten');
  }
  people() { return this.ctx.getWebSockets().map(ws => ({ ws, p: ws.deserializeAttachment() })).filter(x => x.p && x.p.id); }
  send(ws, m) { try { ws.send(JSON.stringify(m)); } catch { /* closed */ } }
  broadcast(m, except = null) { const s = JSON.stringify(m); for (const ws of this.ctx.getWebSockets()) { if (ws === except) continue; try { ws.send(s); } catch { /* closed */ } } }
  lobby() {
    const M = this.meta;
    return { t: 'lobby', kick: true, phase: M.phase, starting: !!this.startT, track: M.track, host: M.host, raceId: M.raceId, results: M.results,
      players: this.people().map(({ p }) => ({ id: p.id, name: p.name, paint: p.paint, look: p.look | 0, slot: p.slot, racing: this.isRacing(p.id), ...(M.v2 ? { ready: p.ready === M.track, back: this.canReturn(p.id) } : {}), ...(M.v3 ? { ok: !!p.ok || p.id === M.host, garage: !!p.garage } : {}) })) };
  }

  canReturn(id) { const M = this.meta; return M.racers.includes(id) && M.out.includes(id) && !M.results.some(r => r.id === id); }
  isRacing(id) { return this.meta.racers.includes(id) && !this.meta.out.includes(id); }

  // can everybody in the room load this track? (an older version of the game does not have the new ones)
  canRace(track) { return TRACKS_ON.includes(track) && this.people().every(({ p }) => track < (p.maps || BASE_MAPS)); }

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
    try { return await this.message(ws, raw); } catch (e) { this.log('server_error', { msg: String(e && e.stack || e).slice(0, 1500), len: raw && raw.length }, 'error'); throw e; }
  }
  async message(ws, raw) {
    if (typeof raw !== 'string' || raw.length > MAX_MSG) return;   // nothing the game sends is this big
    if (!this.allow(ws)) { this.refuse('flood'); return; }                                   // flooding: drop the excess
    const M = await this.load();
    let m; try { m = JSON.parse(raw); } catch { return; }
    if (!m || typeof m !== 'object') return;
    const me = ws.deserializeAttachment() || {};
    if (m.t === 'join') return this.join(ws, me, m);
    if (!me.id) return;
    if (m.t === 'state') return this.state(ws, me, m);
    if (m.t === 'paint') {   // change colour in the lobby (not while you are racing); a colour someone else has is refused
      if (M.phase === 'racing' && this.isRacing(me.id)) return;
      const want = Math.max(0, Math.min(PAINT_COUNT - 1, m.paint | 0)), look = m.look == null ? me.look | 0 : (m.look | 0) & 1023;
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
      if (TRACKS_ON.includes(m.track | 0) && !this.canRace(m.track | 0)) return this.oldGame(ws);
      M.track = TRACKS_ON.includes(m.track | 0) ? m.track | 0 : TRACKS_ON[0];
      if (!M.v2) return this.begin();
      if (this.startT) return;
      if (M.v3) { const late = this.notReady(); if (late.length) return this.nudge(ws, late); }
      this.startT = setTimeout(() => this.begin(), M.v3 ? LOAD_MS : READY_MS);
      this.broadcast(this.lobby());
      return this.startIfReady();
    }
    if (m.t === 'track') {   // v2: the host picks a track: everyone loads it now, not when the race starts
      if (me.id !== M.host || M.phase === 'racing' || this.startT || !TRACKS_ON.includes(m.track | 0)) return;
      if (!this.canRace(m.track | 0)) return this.oldGame(ws);
      M.track = m.track | 0; await this.save(); this.broadcast(this.lobby()); return;
    }
    if (m.t === 'ready') {
      if (me.ready === (m.track | 0)) return;
      me.ready = m.track | 0; ws.serializeAttachment(me); this.broadcast(this.lobby()); return this.startIfReady();
    }
    if (M.v3 && m.t === 'rdy') {   // the player pressed Ready (or took it back, or went into the garage)
      const ok = m.on === true, garage = m.garage === true; if (!!me.ok === ok && !!me.garage === garage) return;
      me.ok = ok; me.garage = garage; ws.serializeAttachment(me);
      if (this.startT && !ok && me.id !== M.host) { this.cancelStart(); const h = this.people().find(x => x.p.id === M.host); if (h) await this.nudge(h.ws, this.notReady()); }   // into the garage in the same moment the host pressed Start
      this.broadcast(this.lobby()); return;
    }
    if (M.v3 && m.t === 'ice') return this.ice(ws);
    if (M.v3 && m.t === 'sig') {   // a note for one other player: how to reach me on the fast line. Passed on unread, the sender is who the connection belongs to
      if (typeof m.to !== 'string' || typeof m.d !== 'string' || m.d.length > 3500 || m.to === me.id) return;
      const x = this.people().find(q => q.p.id === m.to); if (x) this.send(x.ws, { t: 'sig', from: me.id, d: m.d }); return;
    }
    if (m.t === 'kick') {   // the host removes a player (a rude name, a stranger)
      if (me.id !== M.host || typeof m.id !== 'string' || m.id === me.id) return;
      const x = this.people().find(q => q.p.id === m.id), dev = x ? x.p.dev : M.seats[m.id] && M.seats[m.id].dev; if (!x && !M.seats[m.id]) return;
      if (dev) M.shut = [...(M.shut || []).filter(d => d !== dev), dev].slice(-50);
      M.racers = M.racers.filter(id => id !== m.id); M.out = M.out.filter(id => id !== m.id); M.results = M.results.filter(r => r.id !== m.id); this.runs.delete(m.id); this.dropped.delete(m.id);   // (first: the name must not come up in the results)
      if (x) { x.p.bye = true; x.ws.serializeAttachment(x.p); this.send(x.ws, { t: 'error', code: 'removed', msg: REMOVED }); await this.left(x.ws, 4003); }
      delete M.seats[m.id]; if (M.owner === m.id) M.owner = M.host; await this.save(); await this.maybeEnd(); this.broadcast(this.lobby()); this.log('removed'); return;
    }
    if (m.t === 'quit') { await this.takeOut(me.id); return; }   // v2: out of the race, still in the room
    if (m.t === 'rejoin') {   // v2: left the race (or was taken out), wants back in
      if (M.phase !== 'racing' || !this.canReturn(me.id)) return;
      M.out = M.out.filter(id => id !== me.id); await this.save(); this.log('rejoin'); this.handOver(ws, me.id); this.broadcast(this.lobby()); return;
    }
    if (m.t === 'finish') return this.finish(ws, me, m);
    if (m.t === 'abort' && me.id === M.host && M.phase === 'racing') { await this.endRace(); return; }
    if (m.t === 'bye') { me.bye = true; ws.serializeAttachment(me); return; }   // leaving on purpose: no reconnect grace
  }

  async startIfReady() { if (this.startT && this.people().every(x => x.p.ready === this.meta.track)) await this.begin(); }
  // v3: who has not pressed Ready (the host says it with Start)
  notReady() { return this.people().filter(x => !x.p.ok && x.p.id !== this.meta.host); }
  cancelStart() { clearTimeout(this.startT); this.startT = null; }
  // v3: ask them, but nobody twice within NUDGE_MS; the host hears who was asked now and who knows already
  async nudge(hostWs, late) {
    const M = this.meta, now = Date.now(), set = this.people().length - late.length;
    const who = late.map(({ ws, p }) => {
      const s = M.seats[p.id] ||= {}, left = s.nudged ? NUDGE_MS - (now - s.nudged) : 0, told = left <= 0;
      if (told) { s.nudged = now; s.nudges = (s.nudges | 0) + 1; this.send(ws, { t: 'nudge', n: s.nudges, ready: set }); }
      return { id: p.id, name: p.name, garage: !!p.garage, told, n: s.nudges, in: Math.ceil((told ? NUDGE_MS : left) / 1000) };
    });
    await this.save(); this.send(hostWs, { t: 'wait', who });
  }
  // v3: access to Cloudflare's relay (TURN) for the people in this room. The key is a secret of the server; players only get names and passwords that run out.
  async ice(ws) {
    const V = this.vars, no = why => this.send(ws, { t: 'ice', off: why });
    if (V.FAST !== '1') return no('switched off');
    if (V.FAST_LOCAL === '1') return this.send(ws, { t: 'ice', servers: [], direct: true });   // only for tests on one computer
    if (!V.TURN_KEY_ID || !V.TURN_KEY_TOKEN) return no('no key');
    if (this.iceGot && Date.now() - this.iceGot.at > ICE_FRESH_MS) this.iceGot = null;
    this.iceGot ||= { at: Date.now(), servers: this.iceAsk() };   // one request for the whole room, also when all ask at once
    const servers = await this.iceGot.servers; if (!servers) { this.iceGot = null; return no('no answer'); }
    this.send(ws, { t: 'ice', servers });
  }
  async iceAsk() {
    const V = this.vars;
    try {
      const r = await fetch(`https://rtc.live.cloudflare.com/v1/turn/keys/${V.TURN_KEY_ID}/credentials/generate-ice-servers`, { method: 'POST', signal: AbortSignal.timeout(5000),
        headers: { Authorization: `Bearer ${V.TURN_KEY_TOKEN}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ ttl: ICE_TTL_S }) });
      if (!r.ok) { this.log('ice_refused', { status: r.status }, 'warn'); return null; }
      const list = [].concat((await r.json()).iceServers || []);
      return list.map(s => ({ ...s, urls: [].concat(s.urls || []).filter(u => /^turns?:/.test(u) && !/:53(\?|$)/.test(u)) })).filter(s => s.urls.length);   // (browsers refuse port 53 and wait for it)
    } catch (e) { this.log('ice_failed', { msg: String(e && e.message).slice(0, 200) }, 'warn'); return null; }
  }
  async takeOut(id) {
    const M = this.meta;
    if (M.phase !== 'racing' || !this.isRacing(id) || M.results.some(r => r.id === id)) return;
    M.out.push(id); this.dropped.delete(id); await this.save();
    this.broadcast({ t: 'left', id, back: false });
    this.broadcast(this.lobby());
    await this.maybeEnd();
  }
  oldGame(ws) { this.send(ws, { t: 'error', code: 'track', msg: 'Someone in this room has an older version of the game without this track. Ask them to reload the page.' }); this.send(ws, this.lobby()); }
  async begin() {
      const M = await this.load();
      clearTimeout(this.startT); this.startT = null;
      if (M.phase === 'racing' || !this.people().length) return;
      if (M.v3) {
        if (this.notReady().length) { this.broadcast(this.lobby()); return; }   // (somebody came in while the last phone was loading)
        for (const { ws, p } of this.people()) { p.ok = false; ws.serializeAttachment(p); if (M.seats[p.id]) M.seats[p.id].nudges = 0; }   // the next race asks again
      }
      M.out = []; this.seen.clear();
      M.phase = 'racing'; M.raceId++; M.results = []; M.startAt = Date.now() + COUNTDOWN_MS; M.endAt = 0;
      M.racers = this.people().map(x => x.p.id);
      this.runs.clear(); this.dropped.clear();
      for (const id of M.racers) this.runs.set(id, { pg: 0, pg0: 0, moved: 0, t: M.startAt, x: null, z: null });
      await this.save();
      this.broadcast({ t: 'start', track: M.track, raceId: M.raceId, in: COUNTDOWN_MS,
        racers: this.people().map(({ p }) => ({ id: p.id, name: p.name, paint: p.paint, look: p.look | 0, slot: p.slot })) });
      if (M.v2) this.broadcast(this.lobby());
      this.refused = {}; this.log('race_start', { track: M.track, notReady: M.v2 ? this.people().filter(x => x.p.ready !== M.track).length : undefined });
      this.ensureTimer();
  }

  async join(ws, me, m) {
    const M = this.meta;
    if (me.id) return;
    const dev = typeof m.dev === 'string' && /^[a-z0-9]{8,24}$/.test(m.dev) ? m.dev : null;
    if (dev && (M.shut || []).includes(dev)) { this.send(ws, { t: 'error', code: 'removed', msg: REMOVED }); ws.close(4003, 'removed'); return; }
    if (m.v >= 2) M.v2 = true; if (m.v >= 3) M.v3 = true;
    for (const [id, s] of Object.entries(M.seats)) if (s.gone && Date.now() - s.gone > SEAT_MS) { delete M.seats[id]; if (M.owner === id) M.owner = null; }
    // reconnect: the same seat (id, slot, colour) if the key matches. The old socket may still look connected (a half-open
    // connection after the phone slept): the player coming back with the key takes the seat over and the old socket is closed.
    let rs = m.resume && typeof m.resume === 'object' ? m.resume : null, byName = false;
    if (M.v2 && M.phase === 'racing' && !(rs && M.seats[rs.id] && M.seats[rs.id].key === rs.key)) {   // no key (the link opened in another browser, private window): the same name as exactly one absent player of this race
      const name = clean(m.name, 16).toLowerCase(), here = new Set(this.people().map(x => x.p.id));
      const c = Object.entries(M.seats).filter(([id, s]) => !here.has(id) && s.late !== M.raceId && s.name.toLowerCase() === name);
      if (name && c.length === 1) { rs = { id: c[0][0], key: c[0][1].key }; byName = true; }
    }
    const seat = rs && M.seats[rs.id];
    if (seat && typeof rs.key === 'string' && rs.key === seat.key) {
      for (const x of this.people()) if (x.p.id === rs.id && x.ws !== ws) { x.ws.serializeAttachment({}); try { x.ws.close(4001, 'replaced'); } catch { /* already closed */ } }
    }
    const ppl = this.people(), live = new Set(ppl.map(x => x.p.id));
    let p = null;
    if (seat && typeof rs.key === 'string' && rs.key === seat.key && !live.has(rs.id)) {
      p = { id: rs.id, key: seat.key, name: seat.name, paint: this.freePaint(seat.paint, rs.id), look: M.v3 && Number.isInteger(m.look) ? m.look & 1023 : seat.look | 0, slot: seat.slot };   // (v3: another car was chosen while the connection was gone)
      if (ppl.some(x => x.p.slot === p.slot)) { p.slot = 0; while (ppl.some(x => x.p.slot === p.slot)) p.slot++; }   // someone took the place in the meantime
      if (ppl.length >= MAX_PLAYERS) p = null;
      else this.dropped.delete(p.id);
    }
    if (!p) {
      if (ppl.length >= MAX_PLAYERS) { this.send(ws, { t: 'error', code: 'full', msg: `Room is full (${MAX_PLAYERS} players)` }); this.log('room_full'); ws.close(4000, 'full'); return; }
      // a slot nobody connected has, nor a racer who dropped and may come back
      const used = new Set(ppl.map(x => x.p.slot)); for (const id of M.racers) if (M.seats[id]) used.add(M.seats[id].slot);
      let slot = 0; while (used.has(slot)) slot++;
      p = { id: crypto.randomUUID().slice(0, 8), key: newKey(), name: clean(m.name, 16) || `Driver ${slot + 1}`, paint: this.freePaint(m.paint), look: (m.look | 0) & 1023, slot };
    }
    const resumed = !!(seat && p.id === rs.id), alone = M.v2 && !m.create && !ppl.length && !resumed;   // joined by code, but nobody is there: say so
    if (m.maps > BASE_MAPS) p.maps = Math.min(99, m.maps | 0);
    if (dev) p.dev = dev;
    ws.serializeAttachment(p);
    if (M.phase !== 'racing' && !this.startT && !this.canRace(M.track)) M.track = TRACKS_ON[0];   // someone with an older game came in: a track they have too
    M.seats[p.id] = { key: p.key, name: p.name, paint: p.paint, look: p.look, slot: p.slot, ...(dev ? { dev } : {}), ...(resumed && seat.late ? { late: seat.late } : {}), ...(resumed && seat.nudged ? { nudged: seat.nudged, nudges: seat.nudges } : {}) };
    if (!M.host || !ppl.some(x => x.p.id === M.host)) M.host = p.id;
    if (M.v2) { if (!M.owner || !M.seats[M.owner]) M.owner = M.host; if (p.id === M.owner) M.host = p.id; }   // whoever made the room is its host again when they come back
    if (M.v3 && this.startT && p.id !== M.host) this.cancelStart();   // everybody means everybody: the new one has not pressed Ready
    await this.save();
    // back in a running race: whoever was in the room when it started (left, dropped, or was offline at that moment). New people wait for the next one.
    if (M.phase === 'racing' && !resumed) M.seats[p.id].late = M.raceId;
    const entered = M.v2 && M.phase === 'racing' && resumed && M.seats[p.id].late !== M.raceId && !M.racers.includes(p.id);
    if (entered) { M.racers.push(p.id); this.runs.set(p.id, { pg: 0, pg0: 0, moved: 0, t: M.startAt, x: null, z: null }); }
    if (entered || M.phase === 'racing' && !resumed) await this.save();
    const racing = M.phase === 'racing' && this.isRacing(p.id) && !M.results.some(r => r.id === p.id) ? M.raceId : 0;
    this.send(ws, { t: 'welcome', id: p.id, key: p.key, slot: p.slot, max: MAX_PLAYERS, resumed, race: racing, alone });
    this.broadcast(this.lobby());
    this.log('join', { entered, resumed, byName, alone, intoRace: !!racing, waitsForRace: M.phase === 'racing' && !racing });
    if (racing && m.v >= 2) this.handOver(ws, p.id);   // they missed the start, reloaded the page or left and came back
  }

  // the running race once more for one player, at the place they had reached; the others draw the car again
  handOver(ws, id) {
    const M = this.meta, run = this.runs.get(id), at = run && run.x !== null ? { pg: run.pg, x: run.x, z: run.z } : null;
    const racer = i => { const s = M.seats[i]; return { id: i, name: s.name, paint: s.paint, look: s.look | 0, slot: s.slot }; };
    this.seen.set(id, Date.now());
    this.send(ws, { t: 'start', track: M.track, raceId: M.raceId, in: M.startAt - Date.now(), again: true, at, racers: M.racers.filter(i => M.seats[i] && this.isRacing(i)).map(racer) });
    if (M.endAt) this.send(ws, { t: 'deadline', in: Math.max(0, M.endAt - Date.now()) });
    this.broadcast({ t: 'entered', racer: racer(id), at }, ws);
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
    if (M.phase !== 'racing' || !this.isRacing(me.id)) return;
    this.seen.set(me.id, Date.now());
    const s = [m.x, m.z, m.h, m.vf, m.st, m.pg, m.lap].map(num);
    if (s.some(v => v === null)) return;
    const [x, z, , vf, , pg, lap] = s, now = Date.now();
    if (Math.abs(x) > 1e4 || Math.abs(z) > 1e4 || Math.abs(vf) > MAX_U * 2 || lap < 0 || lap > LAPS + 1) return;   // absurd
    s[3] = Math.max(-MAX_U, Math.min(MAX_U, vf));   // a slightly too fast speed (lag, a boost peak) is clamped, not dropped: a dropped report makes the car stutter for the others
    let run = this.runs.get(me.id);
    if (!run) { run = { pg, pg0: pg, moved: 0, t: now, x: null, z: null }; this.runs.set(me.id, run); }   // the room restarted mid-race: start from here
    // how long nothing was heard from this car, by its own clock (the reports of a hanging connection arrive all at once)
    const sent = num(m.ts), quiet = (sent !== null && run.sent != null && sent >= run.sent ? sent - run.sent : now - (run.heard ?? Math.max(run.t, M.startAt))) / 1000; run.sent = sent; run.heard = now; if (quiet > 1.5) run.quiet = (run.quiet || 0) + quiet;
    const dt = Math.max(0, now - Math.max(run.t, M.startAt), (run.quiet || 0) * 1000) / 1000;
    if (!this.relax && pg > run.pg + (MAX_U / SPACING[M.track]) * dt + SLACK_PG) return this.refuse('progress');   // progress faster than any car
    if (!this.relax && run.x !== null && Math.hypot(x - run.x, z - run.z) > MAX_U * dt + SLACK_U) return this.refuse('teleport');   // teleport
    // progress has to match the distance the car really covered (stops "stand still, report laps")
    let step = run.x === null ? 0 : Math.hypot(x - run.x, z - run.z);
    if (run.quiet) step = Math.max(step, (pg - run.pg) * SPACING[M.track]);   // nobody saw the way it took: its progress counts (never faster than any car, see above)
    if (!this.relax && (Math.max(run.pg, pg) - run.pg0) * SPACING[M.track] > (run.moved + step) * 1.3 + 60) return this.refuse('distance');
    run.moved += step;
    Object.assign(run, { pg: Math.max(run.pg, pg), t: now, x, z, quiet: 0 });
    const vl = num(m.vl), ts = num(m.ts);
    this.broadcast({ t: 's', s: [[me.id, ...s.map(r2), m.n ? 1 : 0, (m.f | 0) & 15, vl === null ? 0 : r2(Math.max(-MAX_U, Math.min(MAX_U, vl))), ts === null ? null : Math.round(ts)]] }, ws);
  }

  async finish(ws, me, m) {
    const M = this.meta;
    if (M.phase !== 'racing' || !this.isRacing(me.id) || M.results.some(r => r.id === me.id)) return;
    if (num(m.lap) === null || m.lap < LAPS) return;
    const run = this.runs.get(me.id), now = Date.now(), elapsed = (now - M.startAt) / 1000;
    if (!this.relax && (elapsed <= 0 || !run || run.pg < LAPS * N - SLACK_PG)) return this.log('finish_refused', { elapsed: Math.round(elapsed), pg: run && run.pg, refused: JSON.stringify(this.refused) }, 'warn');   // the room never saw this car drive 3 laps
    // the racer's own crossing time, if it agrees with the room's clock; otherwise the room's clock
    const ct = num(m.ct), time = elapsed <= 0 ? 0 : ct !== null && ct <= elapsed + 0.25 && ct >= elapsed - MAX_LAG_S ? Math.min(ct, elapsed) : elapsed;
    M.results.push({ id: me.id, name: me.name, paint: me.paint, time: Math.round(time * 1000) / 1000 });
    M.results.sort((a, b) => a.time - b.time);
    const first = !M.v2 && !M.endAt;   // v2: no time limit after the first finish, the race goes on until everyone is done (or the host ends it)
    if (first) M.endAt = now + FINISH_GRACE_MS;
    await this.save();
    this.broadcast({ t: 'finish', id: me.id, pos: M.results.findIndex(r => r.id === me.id) + 1, time: Math.round(time * 1000) / 1000 });
    if (first) this.broadcast({ t: 'deadline', in: FINISH_GRACE_MS });
    await this.maybeEnd();
  }

  // racers not yet finished who are connected, or dropped a short while ago and may come back
  pending() {
    const M = this.meta, live = new Set(this.people().map(x => x.p.id)), now = Date.now();
    return M.racers.filter(id => this.isRacing(id) && !M.results.some(r => r.id === id) && (live.has(id) || (this.dropped.has(id) && now - this.dropped.get(id) < RESUME_MS)));
  }
  async maybeEnd() { if (this.meta.phase === 'racing' && this.pending().length === 0) await this.endRace(); }
  async endRace() {
    const M = this.meta, now = Date.now(); M.phase = 'lobby'; M.endAt = 0; this.stopTimer();
    this.log('race_end', { secs: Math.round((now - M.startAt) / 1000), racers: M.racers.length, finished: M.results.length, left: M.out.length, refused: JSON.stringify(this.refused) }); this.runs.clear(); this.dropped.clear();
    const live = new Set(this.people().map(x => x.p.id));
    M.results.sort((a, b) => a.time - b.time);
    for (const id of M.racers) if (!M.results.some(r => r.id === id)) {
      const s = M.seats[id] || {};
      M.results.push({ id, name: s.name || '—', paint: s.paint || 0, time: null, dnf: true, left: !live.has(id) || M.out.includes(id) });
    }
    M.racers = []; M.out = [];
    for (const id of Object.keys(M.seats)) if (!live.has(id)) { if (M.v2) M.seats[id].gone ||= now; else delete M.seats[id]; }   // seats of people who are gone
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
    if (M.v2) for (const id of this.pending()) if (!this.dropped.has(id) && now - Math.max(this.seen.get(id) || 0, M.startAt, this.bootAt) > IDLE_MS) {
      const x = this.people().find(q => q.p.id === id);
      if (x) this.send(x.ws, { t: 'out', msg: 'You were taken out of the race: nothing was heard from your device for a while' });
      this.log('silent_racer_out', {}, 'warn'); await this.takeOut(id);
    }
    await this.maybeEnd();
  }

  async webSocketClose(ws) { await this.left(ws); }
  async webSocketError(ws) { await this.left(ws); }
  async left(ws, code = 1000) {
    const M = await this.load(), me = ws.deserializeAttachment() || {};
    ws.serializeAttachment({});
    try { ws.close(code, 'bye'); } catch { /* already closed */ }
    if (!me.id) return;
    const racing = M.phase === 'racing' && this.isRacing(me.id);
    this.log(me.bye ? 'leave' : 'dropped', { racing });
    if (racing && !me.bye) this.dropped.set(me.id, Date.now());
    else if (M.v2 && !me.bye && M.seats[me.id]) M.seats[me.id].gone = Date.now();   // switched apps (to send the link): the seat waits
    else if (!racing && !(M.v2 && M.phase === 'racing' && M.racers.includes(me.id))) delete M.seats[me.id];   // (a racer's seat waits for them until the race is over)
    if (me.bye && this.canReturn(me.id)) M.out = M.out.filter(id => id !== me.id);   // "Leave race", then "Leave room": joining again means going back into the race
    if (me.bye && M.owner === me.id) M.owner = null;
    const rest = this.people().filter(x => x.p.id !== me.id);
    if (M.host === me.id) M.host = rest.length ? rest[0].p.id : (racing && !me.bye ? me.id : null);
    if (!rest.length && racing && !me.bye) { await this.save(); this.ensureTimer(); return; }   // the last racer dropped: the room keeps their seat for the resume window (the tick ends the race if they never return)
    if (!rest.length) { this.stopTimer(); clearTimeout(this.startT); this.startT = null; M.phase = 'lobby'; M.racers = []; M.out = []; M.endAt = 0; if (!M.v2) M.seats = {}; else for (const s of Object.values(M.seats)) s.gone ||= Date.now(); await this.save(); return; }
    await this.save();
    this.broadcast({ t: 'left', id: me.id, back: racing && !me.bye });   // back: dropped mid-race, may reconnect
    await this.maybeEnd();
    this.broadcast(this.lobby());
    await this.startIfReady();
  }
}
