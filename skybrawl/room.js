// One Sky Brawl room (Durable Object, WebSocket Hibernation API): lobby -> the host starts -> the room passes button presses on -> back to the lobby.
// Every player's game computes the whole match (previews/preview3/session.js). The room knows nothing about the fight; it checks who may say what, how much and how often.
import { DurableObject } from 'cloudflare:workers'; import { relay, sum, BIG } from '../rooms/relay.js';
export const MAX = 8, GRACE = 30_000, LONGEST = 15 * 60_000, READY_MS = 15_000, QUIET = 1800, KEPT = 3600e3;
const KITS = /^[a-z]{2,10}$/, STAGE = /^[a-z]{3,10}$/, SMALL = 2048, SNAP = 96_000, BURST = 160, RATE = 75;
const clean = s => String(s ?? '').replace(/[^\p{L}\p{N} _.\-]/gu, '').trim().slice(0, 12), int = (v, a, b) => Number.isInteger(v) && v >= a && v <= b;
export class SkyRoom extends DurableObject {
  constructor(ctx, env) { super(ctx, env); this.M = null; this.rate = new WeakMap(); this.heard = new Map(); ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong')); }
  async load() { if (!this.M) this.M = Object.assign({ phase: 'lobby', host: null, match: 0, seats: {}, set: { stage: 'meadow', bots: 0, level: 0.6, bombs: true }, roster: [], ready: [], at: 0 }, (await this.ctx.storage.get('m')) || {}); if (this.M.phase !== 'lobby' && Date.now() - this.M.at > LONGEST) this.M.phase = 'lobby'; return this.M; }
  save() { return this.ctx.storage.put('m', this.M); }
  people() { return this.ctx.getWebSockets().map(ws => ({ ws, p: ws.deserializeAttachment() })).filter(x => x.p?.id).sort((a, b) => a.p.n - b.p.n); }   // in the order they came: Cloudflare lists sockets in any order
  send(ws, m) { try { ws.send(typeof m === 'string' ? m : JSON.stringify(m)); } catch { /* closed */ } }
  all(m, but) { const s = JSON.stringify(m); for (const { ws } of this.people()) if (ws !== but) this.send(ws, s); }
  lobby() { const M = this.M; return { t: 'lobby', phase: M.phase, host: M.host, set: M.set, players: this.people().map(({ p }) => ({ id: p.id, name: p.name, kit: p.kit })) }; }
  allow(ws) { const n = Date.now(); let b = this.rate.get(ws); if (!b) this.rate.set(ws, b = { n: BURST, t: n }); b.n = Math.min(BURST, b.n + (n - b.t) / 1000 * RATE); b.t = n; return b.n >= 1 && (b.n--, true); }
  async fetch(q) { if (q.headers.get('Upgrade') !== 'websocket') return new Response('Expected WebSocket upgrade', { status: 426 }); const [client, server] = Object.values(new WebSocketPair()); this.ctx.acceptWebSocket(server); server.serializeAttachment({}); return new Response(null, { status: 101, webSocket: client }); }
  async webSocketMessage(ws, raw) {
    if (typeof raw !== 'string' || raw.length > SNAP || !this.allow(ws)) return; let m; try { m = JSON.parse(raw); } catch { return; } if (!m || typeof m !== 'object' || raw.length > (m.t === 'snap' ? SNAP : m.t === 'rtc' ? BIG : SMALL)) return;
    const M = await this.load(), me = ws.deserializeAttachment() || {}; this.heard.set(ws, Date.now()); if (m.t === 'join') return this.join(ws, me, m); if (!me.id) return; const host = me.id === M.host, seat = M.roster.findIndex(r => r.id === me.id);
    if (m.t === 'bye') { me.bye = true; ws.serializeAttachment(me); return; }
    if (relay(this, ws, me, m)) return; if (m.t === 'sum') { if (me.sum !== M.match) { me.sum = M.match; ws.serializeAttachment(me); sum('skybrawl', m); } return; }
    if (M.phase === 'lobby') {
      if (m.t === 'kit' && KITS.test(m.kit)) { me.kit = m.kit; ws.serializeAttachment(me); if (M.seats[me.id]) M.seats[me.id].kit = m.kit; await this.save(); this.all(this.lobby()); }
      else if (m.t === 'set' && host) { const s = m.set || {}; if (STAGE.test(s.stage) && int(s.bots, 0, MAX - 1) && s.level >= 0 && s.level <= 1) { M.set = { stage: s.stage, bots: s.bots, level: s.level, bombs: !!s.bombs }; await this.save(); this.all(this.lobby()); } }
      else if (m.t === 'start' && host) {
        const P = this.people(), bots = Math.min(M.set.bots, MAX - P.length); if (P.length + bots < 2) { this.send(ws, { t: 'error', msg: 'Wait for a friend, or add a computer rival' }); return; }
        M.roster = P.map(({ p }) => ({ id: p.id, name: p.name, kit: p.kit })); for (let i = 0; i < bots; i++) M.roster.push({ id: 'b' + i, bot: M.set.level }); M.phase = 'load'; M.ready = []; M.match++; M.at = Date.now(); M.seed = 1 + (Math.random() * 2 ** 30 | 0); await this.save(); this.all({ t: 'start', match: M.match, seed: M.seed, roster: M.roster, set: M.set, host: M.host }); this.all(this.lobby()); await this.ctx.storage.setAlarm(Date.now() + READY_MS);
      } return;
    }
    if (m.t === 'ready' && m.match === M.match && seat >= 0) { if (!M.ready.includes(me.id)) M.ready.push(me.id); if (M.phase === 'load') await this.go(); return; } if (M.phase !== 'play' || seat < 0) return;
    if (m.t === 'i' && int(m.f, 0, 1e6) && int(m.n, 0, 1e6) && Array.isArray(m.c) && m.c.length <= 200 && m.c.every(c => int(c, 0, 8191))) this.all({ t: 'i', p: seat, f: m.f, n: m.n, c: m.c, r: int(m.r, 0, 5000) ? m.r : 0 }, ws);
    else if (m.t === 'chk' && host && int(m.f, 0, 1e6) && Array.isArray(m.v) && m.v.length <= MAX * 5) this.all({ t: 'chk', f: m.f, v: m.v }, ws);
    else if (m.t === 'sp' && host && int(m.f, 0, 1e6) && int(m.id, 0, MAX - 1) && (m.bot === null || (m.bot >= 0 && m.bot <= 1))) this.all({ t: 'sp', f: m.f, id: m.id, bot: m.bot, ...(int(m.n, 0, 1e6) && Array.isArray(m.c) && m.c.length <= 64 && m.c.every(c => int(c, 0, 8191)) ? { n: m.n, c: m.c } : {}) }, ws);
    else if (m.t === 'need' || m.t === 'back') { const h = this.people().find(x => x.p.id === M.host); if (h && h.ws !== ws) this.send(h.ws, { t: m.t, p: seat }); }
    else if (m.t === 'snap' && host && int(m.to, 0, MAX - 1)) { const x = this.people().find(q => q.p.id === M.roster[m.to]?.id); if (x) this.send(x.ws, { t: 'snap', o: m.o }); }
    else if (m.t === 'lost' && int(m.p, 0, MAX - 1) && m.p !== seat) { const x = this.people().find(q => q.p.id === M.roster[m.p]?.id); if (x && Date.now() - (this.heard.get(x.ws) || M.at) > QUIET) { try { x.ws.close(4002, 'quiet'); } catch { /* closed */ } await this.webSocketClose(x.ws); } }   // everybody waits for somebody who is silent
    else if (m.t === 'over' && host) { M.phase = 'lobby'; M.roster = []; await this.save(); this.all(this.lobby()); }
  }
  /** everybody has loaded (or the time is up): begin together */
  async go(force) { const M = this.M, here = new Set(this.people().map(x => x.p.id)), wait = M.roster.filter(r => r.bot === undefined && here.has(r.id) && !M.ready.includes(r.id)); if (wait.length && !force) return; if (wait.some(r => r.id === M.host)) { const next = M.roster.find(r => M.ready.includes(r.id) && here.has(r.id)); if (!next) { await this.ctx.storage.setAlarm(Date.now() + READY_MS); return; } M.host = next.id; this.all({ t: 'host', host: M.host }); } M.phase = 'play'; M.at = Date.now(); await this.save(); this.all({ t: 'go', match: M.match }); this.all(this.lobby()); for (const r of M.roster) if (r.bot === undefined && (!here.has(r.id) || wait.includes(r))) this.all({ t: 'gone', p: M.roster.indexOf(r) }); }
  async join(ws, me, m) {
    if (me.id) return; const M = this.M; if (!this.people().length) M.v = m.v; else if (m.v !== M.v) { this.send(ws, { t: 'error', code: 'version', msg: 'Your friend has another version of the game. Both of you: reload the page' }); ws.close(4000, 'version'); return; } const r = m.resume, seat = r && typeof r === 'object' && M.seats[r.id]; if (m.make === false && !this.people().length && !(seat && r.key === seat.key) && !(Date.now() - M.used < KEPT)) { this.send(ws, { t: 'error', code: 'none', msg: 'No room with this code. Check the code, or make a room' }); ws.close(4000, 'none'); return; } let p = null; if (seat && r.key === seat.key) { for (const x of this.people()) if (x.p.id === r.id) { x.ws.serializeAttachment({}); try { x.ws.close(4001, 'replaced'); } catch { /* closed */ } } p = { id: r.id, key: seat.key, name: clean(m.name) || seat.name, kit: KITS.test(m.kit) ? m.kit : seat.kit, n: seat.n }; }
    const P = this.people(); if (!p) { if (P.length >= MAX) { this.send(ws, { t: 'error', code: 'full', msg: `This room is full (${MAX} players)` }); ws.close(4000, 'full'); return; } p = { id: 'p' + crypto.randomUUID().slice(0, 8), key: crypto.randomUUID(), name: clean(m.name) || 'Player', kit: KITS.test(m.kit) ? m.kit : 'kai', n: M.next = (M.next || 0) + 1 }; }
    M.used = Date.now(); ws.serializeAttachment(p); if (!P.length && M.phase !== 'lobby' && !M.roster.some(q => q.id === p.id)) M.phase = 'lobby'; M.seats[p.id] = { key: p.key, name: p.name, kit: p.kit, n: p.n, t: Date.now() }; for (const [id, s] of Object.entries(M.seats)) if (Date.now() - s.t > 6 * 3600e3) delete M.seats[id]; const lead = !M.host || !this.people().some(x => x.p.id === M.host); if (lead) M.host = p.id;
    if (M.phase !== 'lobby' && lead && this.people().length === 1) { M.phase = 'lobby'; M.roster = []; }   // came back to an empty room: nobody has the match any more
    await this.save(); const s = M.roster.findIndex(q => q.id === p.id); this.send(ws, { t: 'welcome', id: p.id, key: p.key, host: M.host, match: M.phase === 'play' && s >= 0 ? { match: M.match, seed: M.seed, roster: M.roster, set: M.set } : null }); if (lead) this.all({ t: 'host', host: M.host }); this.all(this.lobby());
  }
  async webSocketClose(ws) {
    const me = ws.deserializeAttachment(); ws.serializeAttachment({}); this.heard.delete(ws); if (!me?.id) return; const M = await this.load(), P = this.people(); if (M.host === me.id) { M.host = P[0]?.p.id ?? null; if (M.host) this.all({ t: 'host', host: M.host }); } if (me.bye) delete M.seats[me.id]; M.used = Date.now();
    if (M.phase !== 'lobby') { const s = M.roster.findIndex(r => r.id === me.id); if (!P.length) { M.phase = 'lobby'; M.roster = []; } else if (s >= 0 && M.phase === 'play') this.all({ t: 'gone', p: s }); else if (M.phase === 'load') await this.go(); } await this.save(); this.all(this.lobby());
  }
  async webSocketError(ws) { await this.webSocketClose(ws); }
  async alarm() { const M = await this.load(); if (M.phase === 'load') await this.go(true); }
}
