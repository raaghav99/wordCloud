// One dogfight room (Durable Object, WebSocket Hibernation). A pure relay: every client flies its own plane and sends its
// state ~15x/s; the room forwards it to the others. Shots are relayed as events; the VICTIM's client detects hits on its own
// plane and announces `hit` / `dead`, which the room forwards (so everybody can show it and keep the kill count).
import { DurableObject } from 'cloudflare:workers';

const MAX_PLAYERS = 8, MAX_MSG = 1024, BURST = 80, PER_S = 40;
const clean = (s, n) => String(s ?? '').replace(/[^\p{L}\p{N} _.\-]/gu, '').trim().slice(0, n);
const fin = v => typeof v === 'number' && Number.isFinite(v);
const arr = (a, n) => Array.isArray(a) && a.length === n && a.every(fin);

export class DogfightRoom extends DurableObject {
  constructor(ctx, env) { super(ctx, env); this.rate = new Map(); ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong')); }
  people() { return this.ctx.getWebSockets().map(ws => ({ ws, p: ws.deserializeAttachment() })).filter(x => x.p && x.p.id); }
  send(ws, m) { try { ws.send(JSON.stringify(m)); } catch { /* closed */ } }
  broadcast(m, except) { const s = JSON.stringify(m); for (const { ws } of this.people()) if (ws !== except) { try { ws.send(s); } catch { /* closed */ } } }
  async fetch() {
    const pair = new WebSocketPair();
    this.ctx.acceptWebSocket(pair[1]);
    return new Response(null, { status: 101, webSocket: pair[0] });
  }
  async webSocketMessage(ws, raw) {
    if (typeof raw !== 'string' || raw.length > MAX_MSG) return;
    const now = Date.now(); const r = this.rate.get(ws) || { n: BURST, t: now };
    r.n = Math.min(BURST, r.n + (now - r.t) / 1000 * PER_S); r.t = now;
    if (r.n < 1) return; r.n -= 1; this.rate.set(ws, r);
    let m; try { m = JSON.parse(raw); } catch { return; }
    if (!m || typeof m !== 'object') return;
    let me = ws.deserializeAttachment();
    if (m.t === 'join') {
      if (me && me.id) return;
      const ppl = this.people();
      if (ppl.length >= MAX_PLAYERS) { this.send(ws, { t: 'full' }); ws.close(1000, 'full'); return; }
      const used = new Set(ppl.map(x => x.p.id));
      let id = 1; while (used.has(id)) id++;
      me = { id, name: clean(m.name, 14) || 'Pilot ' + id };
      ws.serializeAttachment(me);
      this.send(ws, { t: 'welcome', id, players: ppl.map(x => ({ id: x.p.id, name: x.p.name })) });
      this.broadcast({ t: 'joined', id, name: me.name }, ws);
      return;
    }
    if (!me || !me.id) return;
    if (m.t === 's' && arr(m.p, 3) && arr(m.q, 4) && fin(m.v)) this.broadcast({ t: 's', id: me.id, p: m.p, q: m.q, v: m.v, hp: fin(m.hp) ? m.hp : 100 }, ws);
    else if (m.t === 'f' && arr(m.p, 3) && arr(m.d, 3)) this.broadcast({ t: 'f', id: me.id, p: m.p, d: m.d }, ws);
    else if (m.t === 'm' && arr(m.p, 3) && arr(m.d, 3) && fin(m.v) && fin(m.tid)) this.broadcast({ t: 'm', id: me.id, p: m.p, d: m.d, v: m.v, tid: m.tid }, ws);
    else if (m.t === 'dead' && fin(m.by)) this.broadcast({ t: 'dead', id: me.id, by: m.by }, ws);
    else if (m.t === 'spawn') this.broadcast({ t: 'spawn', id: me.id }, ws);
  }
  async webSocketClose(ws) { this.rate.delete(ws); const me = ws.deserializeAttachment(); if (me && me.id) this.broadcast({ t: 'left', id: me.id }, ws); }
  async webSocketError(ws) { await this.webSocketClose(ws); }
}
