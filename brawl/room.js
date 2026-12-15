// One Brawl Arena online room (Durable Object, WebSocket Hibernation API). Modelled on Sculta Racer's RaceRoom:
// lobby -> the first player is the host -> the host starts the match -> the room relays and checks -> back to the lobby.
// Every brawler has ONE owner client: a player owns their own brawler, the host also owns the bots. The owner moves it,
// checks the bullets that hit it (its HP is the truth), and says when it dies. The room only accepts a report about a
// brawler from its owner, drops impossible moves, decides who gets a power cube first, and ends the match.
import { DurableObject } from 'cloudflare:workers';

export const MAX_PLAYERS = 8, MAX_UNITS = 10;
const COUNTDOWN_MS = 3000, MAX_MATCH_MS = 6 * 60 * 1000, RESUME_MS = 25_000;   // a dropped player's brawler waits this long for them to come back
const MAX_MSG = 4096, RATE_BURST = 120, RATE_PER_S = 70;
const MAX_DMG = 26 * 2 * 1.1 + 1, SPEED = 7.4 * 1.25, ARENA = 40;   // fastest brawler (10 cubes = +20%) and a bit; arena radius plus margin

const clean = (s, n) => String(s ?? '').replace(/[^\p{L}\p{N} _.\-]/gu, '').trim().slice(0, n);
const num = v => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const r2 = v => Math.round(v * 100) / 100;
const newKey = () => crypto.randomUUID().replace(/-/g, '');

export class BrawlRoom extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.meta = null; this.pos = new Map(); this.buckets = new WeakMap();
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
  }
  async load() {
    if (!this.meta) this.meta = (await this.ctx.storage.get('meta')) || {};
    this.meta = Object.assign({ phase: 'lobby', host: null, matchId: 0, startAt: 0, seed: 0, roster: [], alive: [], taken: [], boxes: {}, deaths: [], dropped: {}, seats: {}, last: null }, this.meta);
    if (this.meta.phase === 'playing' && Date.now() - this.meta.startAt > MAX_MATCH_MS) this.endMatch(null);
    return this.meta;
  }
  save() { return this.ctx.storage.put('meta', this.meta); }
  people() { return this.ctx.getWebSockets().map(ws => ({ ws, p: ws.deserializeAttachment() })).filter(x => x.p && x.p.id); }
  send(ws, m) { try { ws.send(JSON.stringify(m)); } catch { /* closed */ } }
  broadcast(m, except = null) { const s = JSON.stringify(m); for (const ws of this.ctx.getWebSockets()) { if (ws === except) continue; try { ws.send(s); } catch { /* closed */ } } }
  lobby() {
    const M = this.meta;
    return { t: 'lobby', phase: M.phase, host: M.host, matchId: M.matchId, last: M.last, players: this.people().map(({ p }) => ({ id: p.id, name: p.name, color: p.color })) };
  }
  freeColor(exceptId) { const used = new Set(this.people().filter(x => x.p.id !== exceptId).map(x => x.p.color)); for (let c = 0; c < MAX_PLAYERS; c++) if (!used.has(c)) return c; return 0; }
  // who may report about brawler `uid`: its player, or the host for the bots
  owns(me, uid) { const u = this.meta.roster.find(r => r.id === uid); return !!u && (u.bot ? this.meta.host === me.id : uid === me.id); }

  async fetch(request) {
    if (request.headers.get('Upgrade') !== 'websocket') return new Response('Expected WebSocket upgrade', { status: 426 });
    const pair = new WebSocketPair(), [client, server] = Object.values(pair);
    this.ctx.acceptWebSocket(server); server.serializeAttachment({});
    return new Response(null, { status: 101, webSocket: client });
  }
  allow(ws) {   // token bucket per socket: a burst, then a steady rate (state reports are ~15/s, shots a few)
    const now = Date.now(); let b = this.buckets.get(ws);
    if (!b) { b = { n: RATE_BURST, t: now }; this.buckets.set(ws, b); }
    b.n = Math.min(RATE_BURST, b.n + (now - b.t) / 1000 * RATE_PER_S); b.t = now;
    if (b.n < 1) return false; b.n -= 1; return true;
  }

  async webSocketMessage(ws, raw) {
    if (typeof raw !== 'string' || raw.length > MAX_MSG) return;
    if (!this.allow(ws)) return;
    const M = await this.load();
    let m; try { m = JSON.parse(raw); } catch { return; }
    if (!m || typeof m !== 'object') return;
    const me = ws.deserializeAttachment() || {};
    if (m.t === 'join') return this.join(ws, me, m);
    if (!me.id) return;
    const playing = M.phase === 'playing';
    if (m.t === 'start') {
      if (me.id !== M.host || playing) return;
      const ppl = this.people(), bots = Math.max(0, Math.min(MAX_UNITS - ppl.length, m.bots | 0)), skill = Math.max(0.3, Math.min(1, num(m.skill) ?? 0.75));
      if (ppl.length + bots < 2) { this.send(ws, { t: 'error', msg: 'Need at least 2 brawlers: wait for a friend or add bots' }); return; }
      const NAMES = ['Rico', 'Shelly', 'Colt', 'Poco', 'Bull', 'Nita', 'Jessie', 'Brock', 'Dyna'];
      M.roster = ppl.map(({ p }) => ({ id: p.id, name: p.name, color: p.color }));
      const free = [...Array(MAX_UNITS).keys()].filter(c => !M.roster.some(r => r.color === c));   // bots get the colours no player has
      for (let i = 0; i < bots; i++) M.roster.push({ id: 'b' + (i + 1), name: NAMES[i % NAMES.length], color: free[i % free.length], bot: true, skill });
      M.alive = M.roster.map(r => r.id); M.taken = []; M.boxes = {}; M.deaths = []; M.dropped = {}; M.seed = (Math.random() * 2 ** 31) | 0; M.phase = 'playing'; M.matchId++; M.startAt = Date.now() + COUNTDOWN_MS; M.last = null;
      this.pos.clear();
      await this.save();
      this.broadcast({ t: 'start', matchId: M.matchId, seed: M.seed, in: COUNTDOWN_MS, roster: M.roster, host: M.host });
      this.broadcast(this.lobby());
      return;
    }
    if (!playing) return;
    if (m.t === 's' && Array.isArray(m.u) && m.u.length <= MAX_UNITS) {   // brawler states: [id, x, z, face, hp, cubes]
      const out = [], now = Date.now();
      for (const r of m.u) {
        if (!Array.isArray(r) || r.length < 6 || !this.owns(me, r[0]) || !M.alive.includes(r[0])) continue;
        const v = r.slice(1, 6).map(num); if (v.some(x => x === null)) continue;
        const [x, z, face, hp, cubes] = v; if (Math.hypot(x, z) > ARENA || hp < 0 || hp > 500 || cubes < 0 || cubes > 20) continue;
        const p = this.pos.get(r[0]);
        if (p && now > M.startAt && Math.hypot(x - p.x, z - p.z) > SPEED * (now - p.t) / 1000 * 1.6 + 2.5) continue;   // teleport: dropped
        this.pos.set(r[0], { x, z, t: now, hp, cubes });
        out.push([r[0], r2(x), r2(z), r2(face), Math.round(hp), cubes | 0]);
      }
      if (out.length) this.broadcast({ t: 's', u: out }, ws);
      return;
    }
    if (m.t === 'f' && this.owns(me, m.id) && M.alive.includes(m.id) && Array.isArray(m.a) && m.a.length >= 1 && m.a.length <= 7) {   // a shot: origin + 1 angle, or 7 for a super
      const x = num(m.x), z = num(m.z), a = m.a.map(num); if (x === null || z === null || a.some(v => v === null)) return;
      this.broadcast({ t: 'f', id: m.id, x: r2(x), z: r2(z), a: a.map(v => Math.round(v * 1000) / 1000) }, ws);
      return;
    }
    if (m.t === 'hit' && this.owns(me, m.by) && M.alive.includes(m.by) && M.alive.includes(m.v) && num(m.d) !== null && m.d > 0 && m.d <= MAX_DMG) {   // the shooter's screen saw a hit: the victim's owner applies it
      this.broadcast({ t: 'hit', v: m.v, by: m.by, d: m.d }, ws); return;
    }
    if (m.t === 'box' && Number.isInteger(m.i) && m.i >= 0 && m.i < 200) { M.boxes[m.i] = (M.boxes[m.i] || 0) + 1; this.broadcast({ t: 'box', i: m.i }, ws); return; }   // remembered for a player who re-joins   // a crate hit by one of the sender's bullets
    if (m.t === 'cube' && typeof m.c === 'string' && m.c.length < 24 && this.owns(me, m.id) && M.alive.includes(m.id)) {   // first claim wins
      if (M.taken.includes(m.c)) return; M.taken.push(m.c); if (M.taken.length > 400) M.taken.shift();
      this.broadcast({ t: 'cube', c: m.c, id: m.id }); await this.save(); return;
    }
    if (m.t === 'dead' && this.owns(me, m.id) && M.alive.includes(m.id)) { await this.kill(m.id, typeof m.by === 'string' ? m.by : null, num(m.x), num(m.z), m.n | 0); return; }
    if (m.t === 'bye') { me.bye = true; ws.serializeAttachment(me); }
  }

  async kill(id, by, x, z, n) {
    const M = this.meta; M.alive = M.alive.filter(a => a !== id); delete M.dropped[id];
    const d = { t: 'dead', id, by: M.roster.some(r => r.id === by) ? by : null, x: x === null ? (this.pos.get(id)?.x ?? 0) : r2(x), z: z === null ? (this.pos.get(id)?.z ?? 0) : r2(z), n: Math.max(0, Math.min(11, n)), rank: M.alive.length + 1 };
    M.deaths.push(d); this.broadcast(d);
    if (M.alive.length <= 1) this.endMatch(M.alive[0] || null); else await this.save();
  }
  endMatch(winner) {
    const M = this.meta, w = M.roster.find(r => r.id === winner);
    M.phase = 'lobby'; M.last = w ? { id: w.id, name: w.name } : null; M.alive = []; M.dropped = {}; this.pos.clear();
    this.broadcast({ t: 'over', winner: w ? w.id : null, name: w ? w.name : null });
    this.broadcast(this.lobby()); this.save();
  }

  async join(ws, me, m) {
    const M = this.meta;
    if (me.id) return;
    const rs = m.resume && typeof m.resume === 'object' ? m.resume : null, seat = rs && M.seats[rs.id];
    let p = null;
    if (seat && typeof rs.key === 'string' && rs.key === seat.key) {   // came back after a drop: same seat
      for (const x of this.people()) if (x.p.id === rs.id) { x.ws.serializeAttachment({}); try { x.ws.close(4001, 'replaced'); } catch { /* closed */ } }
      p = { id: rs.id, key: seat.key, name: seat.name, color: seat.color };
    }
    const ppl = this.people();
    if (!p) {
      if (ppl.length >= MAX_PLAYERS) { this.send(ws, { t: 'error', code: 'full', msg: `Room is full (${MAX_PLAYERS} players)` }); ws.close(4000, 'full'); return; }
      p = { id: 'p' + crypto.randomUUID().slice(0, 7), key: newKey(), name: clean(m.name, 12) || 'Brawler', color: this.freeColor() };
    }
    ws.serializeAttachment(p);
    M.seats[p.id] = { key: p.key, name: p.name, color: p.color, t: Date.now() };
    for (const [id, s] of Object.entries(M.seats)) if (Date.now() - (s.t || 0) > 6 * 3600e3) delete M.seats[id];
    if (!M.host || !this.people().some(x => x.p.id === M.host)) M.host = p.id;
    await this.save();
    const inMatch = M.phase === 'playing' && M.alive.includes(p.id); delete M.dropped[p.id];
    // back in a running match (dropped connection, phone slept, page reloaded): everything needed to rebuild it
    this.send(ws, { t: 'welcome', id: p.id, key: p.key, host: M.host, max: MAX_PLAYERS,
      match: M.phase === 'playing' ? { inMatch, matchId: M.matchId, seed: M.seed, roster: M.roster, alive: M.alive, host: M.host, since: Date.now() - M.startAt, boxes: M.boxes, deaths: M.deaths, taken: M.taken, pos: Object.fromEntries(this.pos) } : null });
    this.broadcast(this.lobby());
  }

  async webSocketClose(ws) {
    const me = ws.deserializeAttachment(); ws.serializeAttachment({});
    if (!me || !me.id) return;
    const M = await this.load(), wasHost = M.host === me.id;
    if (wasHost) { const next = this.people().find(x => x.p.id !== me.id); M.host = next ? next.p.id : null; }
    if (M.phase === 'playing' && M.alive.includes(me.id)) {   // left on purpose: knocked out now; a dropped connection gets RESUME_MS to come back
      if (me.bye) await this.kill(me.id, null, null, null, 0);
      else { M.dropped[me.id] = Date.now(); await this.ctx.storage.setAlarm(Date.now() + RESUME_MS + 500); }
    }
    if (wasHost && this.meta.phase === 'playing') { if (M.host) this.broadcast({ t: 'host', host: M.host }); else this.endMatch(null); }   // the new host runs the bots from now on
    await this.save();
    this.broadcast(this.lobby());
  }
  async webSocketError(ws) { await this.webSocketClose(ws); }
  async alarm() {   // knock out the players who did not come back in time
    const M = await this.load(); if (M.phase !== 'playing') return;
    const live = new Set(this.people().map(x => x.p.id));
    for (const [id, t] of Object.entries(M.dropped)) {
      if (live.has(id)) { delete M.dropped[id]; continue; }
      if (Date.now() - t >= RESUME_MS && M.alive.includes(id)) { await this.kill(id, null, null, null, 1 + (this.pos.get(id)?.cubes | 0)); if (this.meta.phase !== 'playing') return; }
    }
    if (Object.keys(M.dropped).length) await this.ctx.storage.setAlarm(Date.now() + 2000);
    await this.save();
  }
}
