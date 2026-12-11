// One multiplayer race room (Durable Object, WebSocket Hibernation API).
// Lobby: players join with a name + paint; the first player is the host. The host picks a track and starts the race.
// Race: every client simulates its own car and sends its state ~10x/s; the room batches all states and broadcasts them
// 10x/s. Clients report their finish; the room orders the results (server-timed, so a client cannot fake a fast time).
import { DurableObject } from 'cloudflare:workers';

export const MAX_PLAYERS = 8;
const PAINT_COUNT = 8;   // colours in game.js PAINTS: every player in a room gets a different one
const TICK_MS = 100, COUNTDOWN_MS = 3000, MAX_RACE_MS = 15 * 60 * 1000, TRACKS = 3;

const clean = (s, n) => String(s ?? '').replace(/[^\p{L}\p{N} _.\-]/gu, '').trim().slice(0, n);
const num = v => (typeof v === 'number' && Number.isFinite(v) ? v : null);

export class RaceRoom extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.meta = null; this.states = new Map(); this.timer = null;
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
  }
  async load() {
    if (!this.meta) this.meta = (await this.ctx.storage.get('meta')) || { phase: 'lobby', track: 0, host: null, racers: [], results: [], raceId: 0, startAt: 0 };
    return this.meta;
  }
  save() { return this.ctx.storage.put('meta', this.meta); }
  people() { return this.ctx.getWebSockets().map(ws => ({ ws, p: ws.deserializeAttachment() })).filter(x => x.p && x.p.id); }
  send(ws, m) { try { ws.send(JSON.stringify(m)); } catch { /* closed */ } }
  broadcast(m) { const s = JSON.stringify(m); for (const ws of this.ctx.getWebSockets()) { try { ws.send(s); } catch { /* closed */ } } }
  lobby() {
    const M = this.meta;
    return { t: 'lobby', phase: M.phase, track: M.track, host: M.host, raceId: M.raceId, results: M.results,
      players: this.people().map(({ p }) => ({ id: p.id, name: p.name, paint: p.paint, slot: p.slot, racing: M.racers.includes(p.id) })) };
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
    const M = await this.load();
    let m; try { m = JSON.parse(raw); } catch { return; }
    if (!m || typeof m !== 'object') return;
    const me = ws.deserializeAttachment() || {};
    if (m.t === 'join') {
      if (me.id) return;
      const ppl = this.people();
      if (ppl.length >= MAX_PLAYERS) { this.send(ws, { t: 'error', code: 'full', msg: `Room is full (${MAX_PLAYERS} players)` }); ws.close(4000, 'full'); return; }
      const used = new Set(ppl.map(x => x.p.slot)); let slot = 0; while (used.has(slot)) slot++;
      const p = { id: crypto.randomUUID().slice(0, 8), name: clean(m.name, 16) || `Driver ${slot + 1}`, paint: this.freePaint(m.paint), slot };
      ws.serializeAttachment(p);
      if (!M.host || !ppl.some(x => x.p.id === M.host)) M.host = p.id;
      await this.save();
      this.send(ws, { t: 'welcome', id: p.id, slot, max: MAX_PLAYERS });
      this.broadcast(this.lobby());
      return;
    }
    if (!me.id) return;
    if (m.t === 'state') {
      if (M.phase !== 'racing' || !M.racers.includes(me.id)) return;
      const s = [m.x, m.z, m.h, m.vf, m.st, m.pg, m.lap].map(num);
      if (s.some(v => v === null)) return;
      this.states.set(me.id, [me.id, ...s.map(v => Math.round(v * 100) / 100), m.n ? 1 : 0]);
      this.ensureTimer();
      return;
    }
    if (m.t === 'paint') {   // change colour in the lobby (not while you are racing); a colour someone else has is refused
      if (M.phase === 'racing' && M.racers.includes(me.id)) return;
      const want = Math.max(0, Math.min(PAINT_COUNT - 1, m.paint | 0));
      if (want === me.paint) return;
      if (this.freePaint(want, me.id) !== want) { this.send(ws, { t: 'error', code: 'paint', msg: 'That colour is taken — pick another one' }); this.send(ws, this.lobby()); return; }
      me.paint = want; ws.serializeAttachment(me);
      this.broadcast(this.lobby());
      return;
    }
    if (m.t === 'start') {
      if (me.id !== M.host || M.phase === 'racing') return;
      M.track = Math.max(0, Math.min(TRACKS - 1, m.track | 0));
      M.phase = 'racing'; M.raceId++; M.results = []; M.startAt = Date.now() + COUNTDOWN_MS;
      M.racers = this.people().map(x => x.p.id);
      this.states.clear(); await this.save();
      this.broadcast({ t: 'start', track: M.track, raceId: M.raceId, in: COUNTDOWN_MS,
        racers: this.people().map(({ p }) => ({ id: p.id, name: p.name, paint: p.paint, slot: p.slot })) });
      this.ensureTimer();
      return;
    }
    if (m.t === 'finish') {
      if (M.phase !== 'racing' || !M.racers.includes(me.id) || M.results.some(r => r.id === me.id)) return;
      if (num(m.lap) === null || m.lap < 3) return;
      // server-measured race time (from the GO signal), so nobody can claim a faster time than they really drove
      const time = Math.max(0, (Date.now() - M.startAt) / 1000);
      M.results.push({ id: me.id, name: me.name, paint: me.paint, time: Math.round(time * 1000) / 1000 });
      await this.save();
      this.broadcast({ t: 'finish', id: me.id, pos: M.results.length, time: M.results[M.results.length - 1].time });
      await this.maybeEnd();
      return;
    }
    if (m.t === 'abort' && me.id === M.host && M.phase === 'racing') { await this.endRace(); return; }
  }

  // racers still connected and not yet finished
  pending() { const M = this.meta, live = new Set(this.people().map(x => x.p.id)); return M.racers.filter(id => live.has(id) && !M.results.some(r => r.id === id)); }
  async maybeEnd() { if (this.meta.phase === 'racing' && this.pending().length === 0) await this.endRace(); }
  async endRace() {
    const M = this.meta; M.phase = 'lobby'; this.stopTimer(); this.states.clear();
    const live = new Set(this.people().map(x => x.p.id)), names = new Map(this.people().map(x => [x.p.id, x.p]));
    for (const id of M.racers) if (!M.results.some(r => r.id === id)) M.results.push({ id, name: names.get(id)?.name || '—', paint: names.get(id)?.paint || 0, time: null, dnf: true, left: !live.has(id) });
    M.racers = []; await this.save();
    this.broadcast({ t: 'results', results: M.results, raceId: M.raceId });
    this.broadcast(this.lobby());
  }
  ensureTimer() { if (!this.timer) this.timer = setInterval(() => this.tick(), TICK_MS); }
  stopTimer() { if (this.timer) { clearInterval(this.timer); this.timer = null; } }
  async tick() {
    const M = await this.load();
    if (M.phase !== 'racing') { this.stopTimer(); return; }
    if (Date.now() - M.startAt > MAX_RACE_MS) { await this.endRace(); return; }
    if (this.states.size) this.broadcast({ t: 's', s: [...this.states.values()] });
  }

  async webSocketClose(ws) { await this.left(ws); }
  async webSocketError(ws) { await this.left(ws); }
  async left(ws) {
    const M = await this.load(), me = ws.deserializeAttachment() || {};
    ws.serializeAttachment({});
    try { ws.close(1000, 'bye'); } catch { /* already closed */ }
    if (!me.id) return;
    this.states.delete(me.id);
    const rest = this.people().filter(x => x.p.id !== me.id);
    if (M.host === me.id) M.host = rest.length ? rest[0].p.id : null;
    if (!rest.length) { this.stopTimer(); M.phase = 'lobby'; M.racers = []; await this.save(); return; }
    await this.save();
    this.broadcast({ t: 'left', id: me.id });
    await this.maybeEnd();
    this.broadcast(this.lobby());
  }
}
