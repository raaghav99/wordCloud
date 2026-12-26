// One online room for Carrom or Brawl Arena (Durable Object, WebSocket Hibernation API): lobby -> the host starts -> the room passes messages on -> back to the lobby.
// The room knows no game rules. It checks who may say what, how much and how often. Brawl Arena sends button presses (every game computes the match);
// Carrom sends whole shots with their result, and the room keeps the last one for people who come back.
import { DurableObject } from 'cloudflare:workers'; import { relay, sum, BIG } from './relay.js';
export const READY_MS = 15_000, QUIET = 1800, KEPT = 3600e3;
const SMALL = 2048, SHOT = 6000, SNAP = 120_000, BURST = 160, RATE = 75, KIT = /^[a-z]{2,10}$/, WORD = /^[a-z]{3,10}$/, LEVELS = ['easy', 'normal', 'hard'];
const clean = s => String(s ?? '').replace(/[^\p{L}\p{N} _.\-]/gu, '').trim().slice(0, 12), int = (v, a, b) => Number.isInteger(v) && v >= a && v <= b, num = (v, a) => Number.isFinite(v) && Math.abs(v) <= a, one = (v, list) => list.includes(v) ? v : list[0], SIDES = ['together', 'mixed'];
/** friends on one side against the computer, or split over both sides. n = seats of a side; seat numbers alternate between the sides. Gives [person or null] */
const places = (P, size, sides) => { const out = Array(size).fill(null), order = sides === 'mixed' ? [...out.keys()] : [...out.keys()].sort((a, b) => a % 2 - b % 2 || a - b); P.forEach((p, i) => { out[order[i]] = p; }); return out; };
export const GAMES = {
  carrom: { max: 4, long: 60 * 60_000, set: s => ({ size: s.size === 4 ? 4 : 2, sides: one(s.sides, SIDES), points: !!s.points, level: one(s.level, ['normal', ...LEVELS]) }),
    seats(P, s) { if (s.size === 2 && P.length === 2) return places(P, 2, 'mixed'); if (s.size === 2 && P.length > 2) return { msg: 'One against one is for two people. Choose 2 v 2' }; return P.length < 2 ? { msg: 'Wait for a friend' } : places(P, 4, s.sides); } },
  brawl: { max: 8, long: 15 * 60_000, set: s => ({ mode: one(s.mode, ['gems', 'last']), map: WORD.test(s.map) ? s.map : 'garden', sides: one(s.sides, SIDES), level: one(s.level, ['normal', ...LEVELS]) }),
    seats(P, s) { if (P.length < 2) return { msg: 'Wait for a friend' }; if (s.mode === 'last') return places(P, 8, 'mixed'); return P.length > 6 ? { msg: 'Gem Grab is for up to six. Choose Last One' } : places(P, 6, s.sides); } } };
export class PlayRoom extends DurableObject {
  constructor(ctx, env) { super(ctx, env); this.M = null; this.rate = new WeakMap(); this.heard = new Map(); ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong')); }
  async load() { if (!this.M) this.M = Object.assign({ game: null, phase: 'lobby', host: null, match: 0, seats: {}, set: null, roster: [], ready: [], at: 0, n: 0, turn: 0, st: null }, (await this.ctx.storage.get('m')) || {}); const M = this.M; if (M.phase !== 'lobby' && Date.now() - M.at > this.G.long) M.phase = 'lobby'; return M; }
  get G() { return GAMES[this.M?.game] || GAMES.brawl; }
  save() { return this.ctx.storage.put('m', this.M); }
  people() { return this.ctx.getWebSockets().map(ws => ({ ws, p: ws.deserializeAttachment() })).filter(x => x.p?.id).sort((a, b) => a.p.n - b.p.n); }   // in the order they came: Cloudflare lists sockets in any order
  send(ws, m) { try { ws.send(typeof m === 'string' ? m : JSON.stringify(m)); } catch { /* closed */ } }
  all(m, but) { const s = JSON.stringify(m); for (const { ws } of this.people()) if (ws !== but) this.send(ws, s); }
  lobby() { const M = this.M; return { t: 'lobby', phase: M.phase, host: M.host, set: M.set, players: this.people().map(({ p }) => ({ id: p.id, name: p.name, kit: p.kit })) }; }
  running(id) { const M = this.M; return M.phase === 'play' && M.roster.some(r => r.id === id) ? { match: M.match, seed: M.seed, roster: M.roster, set: M.set, n: M.n, st: M.st } : null; }
  allow(ws) { const n = Date.now(); let b = this.rate.get(ws); if (!b) this.rate.set(ws, b = { n: BURST, t: n }); b.n = Math.min(BURST, b.n + (n - b.t) / 1000 * RATE); b.t = n; return b.n >= 1 && (b.n--, true); }
  async fetch(q) {
    if (q.headers.get('Upgrade') !== 'websocket') return new Response('Expected WebSocket upgrade', { status: 426 }); const game = new URL(q.url).pathname.split('/')[1], M = await this.load(); if (!GAMES[game] || (M.game && M.game !== game)) return new Response('Not here', { status: 404 }); if (!M.game) { M.game = game; M.set = GAMES[game].set({}); }
    const [client, server] = Object.values(new WebSocketPair()); this.ctx.acceptWebSocket(server); server.serializeAttachment({}); return new Response(null, { status: 101, webSocket: client });
  }
  async webSocketMessage(ws, raw) {
    if (typeof raw !== 'string' || raw.length > SNAP || !this.allow(ws)) return; let m; try { m = JSON.parse(raw); } catch { return; } if (!m || typeof m !== 'object' || raw.length > (m.t === 'snap' ? SNAP : m.t === 'shot' ? SHOT : m.t === 'rtc' ? BIG : SMALL)) return;
    const M = await this.load(), me = ws.deserializeAttachment() || {}; this.heard.set(ws, Date.now()); if (m.t === 'join') return this.join(ws, me, m); if (!me.id) return; const host = me.id === M.host, seat = M.roster.findIndex(r => r.id === me.id);
    if (m.t === 'bye') { me.bye = true; ws.serializeAttachment(me); return; }
    if (M.game === 'brawl') { if (relay(this, ws, me, m)) return; if (m.t === 'sum') { if (me.sum !== M.match) { me.sum = M.match; ws.serializeAttachment(me); sum('brawl', m); } return; } }
    if (M.phase === 'lobby') {
      if (m.t === 'kit' && KIT.test(m.kit)) { me.kit = m.kit; ws.serializeAttachment(me); if (M.seats[me.id]) M.seats[me.id].kit = m.kit; await this.save(); this.all(this.lobby()); }
      else if (m.t === 'set' && host && m.set && typeof m.set === 'object') { M.set = this.G.set({ ...M.set, ...m.set }); await this.save(); this.all(this.lobby()); }
      else if (m.t === 'start' && host) {
        const L = this.G.seats(this.people().map(x => x.p), M.set); if (!Array.isArray(L)) { this.send(ws, { t: 'error', msg: L.msg }); return; }
        M.roster = L.map((p, i) => p ? { id: p.id, name: p.name, kit: p.kit } : { id: 'b' + i, bot: true }); Object.assign(M, { phase: 'load', ready: [], match: M.match + 1, at: Date.now(), seed: 1 + (Math.random() * 2 ** 30 | 0), n: 0, turn: 0, st: null }); await this.save(); this.all({ t: 'start', match: M.match, seed: M.seed, roster: M.roster, set: M.set, host: M.host, n: 0, st: null }); this.all(this.lobby()); await this.ctx.storage.setAlarm(Date.now() + READY_MS);
      } return;
    }
    if (m.t === 'ready' && m.match === M.match && seat >= 0) { if (!M.ready.includes(me.id)) M.ready.push(me.id); if (M.phase === 'load') await this.go(); return; } if (M.phase !== 'play' || seat < 0) return;
    if (m.t === 'over' && host) { Object.assign(M, { phase: 'lobby', roster: [], st: null }); await this.save(); this.all(this.lobby()); return; }
    await (M.game === 'carrom' ? this.turns(ws, m, seat, host) : this.live(ws, m, seat, host));
  }
  /** Carrom: whoever is to play sends the shot together with the position after it; the host plays for the computer and for people who are away */
  async turns(ws, m, seat, host) {
    const M = this.M, r = M.roster[M.turn], away = r.bot || !this.people().some(x => x.p.id === r.id), may = seat === M.turn || (host && away);
    if (m.t === 'aim' && may && num(m.x, 40) && (m.a === null || num(m.a, 10)) && num(m.p, 1)) this.all({ t: 'aim', n: M.n, x: m.x, a: m.a, p: m.p }, ws);
    else if (m.t === 'shot') { if (!may || m.n !== M.n + 1 || !num(m.x, 40) || !num(m.a, 10) || !num(m.v, 400) || !Array.isArray(m.s) || m.s.length !== 4 || !m.s.every(v => num(v, 400)) || !m.st || !int(m.st.seat, 0, M.roster.length === 2 ? 2 : 3)) { this.send(ws, { t: 'state', n: M.n, st: M.st }); return; } M.n = m.n; M.st = m.st; M.turn = M.roster.length === 2 ? m.st.seat >> 1 : m.st.seat; M.at = Date.now(); await this.save(); this.all({ t: 'shot', n: m.n, x: m.x, a: m.a, v: m.v, s: m.s, st: m.st }, ws); }
    else if (m.t === 'ask') this.send(ws, { t: 'state', n: M.n, st: M.st });
  }
  /** Brawl Arena: button presses, checks and repairs */
  async live(ws, m, seat, host) {
    const M = this.M, max = this.G.max, at = id => this.people().find(x => x.p.id === id);
    if (m.t === 'i' && int(m.f, 0, 1e6) && int(m.n, 0, 1e6) && Array.isArray(m.c) && m.c.length <= 200 && m.c.every(c => int(c, 0, 2 ** 30 - 1))) this.all({ t: 'i', p: seat, f: m.f, n: m.n, c: m.c, r: int(m.r, 0, 5000) ? m.r : 0 }, ws);
    else if (m.t === 'chk' && host && int(m.f, 0, 1e6) && Array.isArray(m.v) && m.v.length <= max * 5) this.all({ t: 'chk', f: m.f, v: m.v }, ws);
    else if (m.t === 'sp' && host && int(m.f, 0, 1e6) && int(m.id, 0, max - 1) && (m.bot === null || (m.bot >= 0 && m.bot <= 1))) this.all({ t: 'sp', f: m.f, id: m.id, bot: m.bot, ...(int(m.n, 0, 1e6) && Array.isArray(m.c) && m.c.length <= 64 && m.c.every(c => int(c, 0, 2 ** 30 - 1)) ? { n: m.n, c: m.c } : {}) }, ws);
    else if (m.t === 'need' || m.t === 'back') { const h = at(M.host); if (h && h.ws !== ws) this.send(h.ws, { t: m.t, p: seat }); }
    else if (m.t === 'snap' && host && int(m.to, 0, max - 1)) { const x = at(M.roster[m.to]?.id); if (x) this.send(x.ws, { t: 'snap', o: m.o }); }
    else if (m.t === 'lost' && int(m.p, 0, max - 1) && m.p !== seat) { const x = at(M.roster[m.p]?.id); if (x && Date.now() - (this.heard.get(x.ws) || M.at) > QUIET) { try { x.ws.close(4002, 'quiet'); } catch { /* closed */ } await this.webSocketClose(x.ws); } }   // everybody waits for somebody who is silent
  }
  /** everybody has loaded (or the time is up): begin together */
  async go(force) { const M = this.M, here = new Set(this.people().map(x => x.p.id)), wait = M.roster.filter(r => !r.bot && here.has(r.id) && !M.ready.includes(r.id)); if (wait.length && !force) return; if (wait.some(r => r.id === M.host)) { const next = M.roster.find(r => M.ready.includes(r.id) && here.has(r.id)); if (!next) { await this.ctx.storage.setAlarm(Date.now() + READY_MS); return; } M.host = next.id; this.all({ t: 'host', host: M.host }); } M.phase = 'play'; M.at = Date.now(); await this.save(); this.all({ t: 'go', match: M.match }); this.all(this.lobby()); for (const r of M.roster) if (!r.bot && (!here.has(r.id) || wait.includes(r))) this.all({ t: 'gone', p: M.roster.indexOf(r) }); }
  async join(ws, me, m) {
    if (me.id) return; const M = this.M, max = this.G.max; if (!this.people().length) M.v = m.v; else if (m.v !== M.v) { this.send(ws, { t: 'error', code: 'version', msg: 'Your friend has another version of the game. Both of you: reload the page' }); ws.close(4000, 'version'); return; } const r = m.resume, seat = r && typeof r === 'object' && Object.hasOwn(M.seats, r.id) && M.seats[r.id]; if (m.make === false && !this.people().length && !(seat && r.key === seat.key) && !(Date.now() - M.used < KEPT)) { this.send(ws, { t: 'error', code: 'none', msg: 'No room with this code. Check the code, or make a room' }); ws.close(4000, 'none'); return; } let p = null; if (seat && r.key === seat.key) { for (const x of this.people()) if (x.p.id === r.id) { x.ws.serializeAttachment({}); try { x.ws.close(4001, 'replaced'); } catch { /* closed */ } } p = { id: r.id, key: seat.key, name: clean(m.name) || seat.name, kit: KIT.test(m.kit) ? m.kit : seat.kit, n: seat.n }; }
    const P = this.people(); if (!p) { if (P.length >= max) { this.send(ws, { t: 'error', code: 'full', msg: `This room is full (${max} players)` }); ws.close(4000, 'full'); return; } p = { id: 'p' + crypto.randomUUID().slice(0, 8), key: crypto.randomUUID(), name: clean(m.name) || 'Player', kit: KIT.test(m.kit) ? m.kit : 'none', n: M.next = (M.next || 0) + 1 }; }
    M.used = Date.now(); ws.serializeAttachment(p); if (!P.length && M.phase !== 'lobby' && !M.roster.some(q => q.id === p.id)) M.phase = 'lobby'; M.seats[p.id] = { key: p.key, name: p.name, kit: p.kit, n: p.n, t: Date.now() }; for (const [id, s] of Object.entries(M.seats)) if (Date.now() - s.t > 6 * 3600e3) delete M.seats[id]; const lead = !M.host || !this.people().some(x => x.p.id === M.host); if (lead) M.host = p.id;
    if (M.phase !== 'lobby' && lead && this.people().length === 1 && M.game !== 'carrom') { M.phase = 'lobby'; M.roster = []; }   // came back to an empty room: nobody has the match any more (Carrom: the room itself has the board)
    await this.save(); this.send(ws, { t: 'welcome', id: p.id, key: p.key, host: M.host, match: this.running(p.id) }); if (lead) this.all({ t: 'host', host: M.host }); this.all(this.lobby());
  }
  async webSocketClose(ws) {
    const me = ws.deserializeAttachment(); ws.serializeAttachment({}); this.heard.delete(ws); if (!me?.id) return; const M = await this.load(), P = this.people(); if (M.host === me.id) { M.host = P[0]?.p.id ?? null; if (M.host) this.all({ t: 'host', host: M.host }); } if (me.bye) delete M.seats[me.id]; M.used = Date.now();
    if (M.phase !== 'lobby') { const s = M.roster.findIndex(r => r.id === me.id), keep = M.game === 'carrom' && M.phase === 'play' && !me.bye; if (!P.length && !keep) { M.phase = 'lobby'; M.roster = []; } else if (s >= 0 && M.phase === 'play') this.all({ t: 'gone', p: s }); else if (M.phase === 'load') await this.go(); } await this.save(); this.all(this.lobby());
  }
  async webSocketError(ws) { await this.webSocketClose(ws); }
  async alarm() { const M = await this.load(); if (M.phase === 'load') await this.go(true); }
}
