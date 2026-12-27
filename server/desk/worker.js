// Bugs and ideas from players. POST /new { kind, text, ... } -> { id }; GET /mine?ids=a,b -> what we answered; the owner's tool reads and answers with DESK_KEY.
// No names, no addresses: a report is the text, the game's own facts (version, track, car, kind of phone) and a random number that only the sender's browser knows.
export const STATES = ['new', 'looking', 'fixed', 'planned', 'not a bug', 'no'], KEEP_DAYS = 120, PER_DAY = 300, PER_SENDER = 5, SENDER_MS = 600_000;
const FACTS = { build: 20, track: 3, car: 24, drive: 10, online: 5, fps: 4, mode: 12 }, ID = /^[a-z0-9]{20}$/;
const FROM = o => !o || /^https:\/\/(sculta-racer\.[a-z0-9-]+\.workers\.dev|sculta-racer\.pages\.dev|raaghav99\.github\.io)$|^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(o);
const senders = new Map();   // address -> times, only in memory, forgotten after ten minutes
function tooMany(ip, now) { for (const [k, v] of senders) if (now - v.at(-1) > SENDER_MS) senders.delete(k); const v = (senders.get(ip) || []).filter(t => now - t < SENDER_MS); if (v.length >= PER_SENDER) return true; v.push(now); senders.set(ip, v); return false; }
export const clean = s => typeof s === 'string' ? s.normalize('NFC').replace(/[\u0000-\u0009\u000b-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, ' ').replace(/ {2,}/g, ' ').replace(/\n{3,}/g, '\n\n').trim() : '';
const same = async (a, b) => { const h = async s => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))), [x, y] = [await h(a), await h(b)]; let d = 0; for (let i = 0; i < 32; i++) d |= x[i] ^ y[i]; return d === 0; };

export default {
  async fetch(q, env) {
    const u = new URL(q.url), from = q.headers.get('Origin'), H = { 'content-type': 'application/json', 'cache-control': 'no-store', vary: 'Origin', ...(from && FROM(from) ? { 'access-control-allow-origin': from, 'access-control-allow-headers': 'content-type', 'access-control-allow-methods': 'GET, POST', 'access-control-max-age': '86400' } : {}) };
    const say = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: H }), desk = () => env.DESK.get(env.DESK.idFromName('desk'));
    if (!FROM(from)) return say({ error: 'from' }, 403);
    if (q.method === 'OPTIONS') return new Response(null, { status: 204, headers: H });
    if (u.pathname === '/new' && q.method === 'POST') {
      if (env.OPEN !== '1') return say({ error: 'closed' }, 503);
      if (+(q.headers.get('Content-Length') || 0) > 6000) return say({ error: 'long' }, 413);
      let m; try { const t = await q.text(); if (t.length > 6000) return say({ error: 'long' }, 413); m = JSON.parse(t); } catch { return say({ error: 'text' }, 400); }
      const text = clean(m && m.text); if (text.length < 8 || text.length > 600 || !['bug', 'idea'].includes(m.kind)) return say({ error: 'text' }, 400);
      if (tooMany(q.headers.get('CF-Connecting-IP') || '?', Date.now())) return say({ error: 'often' }, 429);
      const ua = q.headers.get('User-Agent') || '', facts = { device: /iPhone|iPad/.test(ua) ? 'ios' : /Android/.test(ua) ? 'android' : /Mac/.test(ua) ? 'mac' : /Windows/.test(ua) ? 'windows' : 'other' };
      for (const [k, n] of Object.entries(FACTS)) if (['string', 'number', 'boolean'].includes(typeof m[k])) facts[k] = String(m[k]).slice(0, n);
      const id = await desk().add(m.kind, text, JSON.stringify(facts)); return id ? say({ id }) : say({ error: 'full' }, 503);
    }
    if (u.pathname === '/mine' && q.method === 'GET') return say({ list: await desk().mine((u.searchParams.get('ids') || '').split(',').filter(x => ID.test(x)).slice(0, 20)) });
    if (u.pathname === '/desk') {   // the owner's tool
      if (!env.DESK_KEY || !(await same(q.headers.get('Authorization') || '', 'Bearer ' + env.DESK_KEY))) return say({ error: 'key' }, 401);
      if (q.method === 'GET') return say({ list: await desk().all(u.searchParams.get('open') === '1') });
      let m; try { m = await q.json(); } catch { return say({ error: 'text' }, 400); }
      if (m && m.remove === true && ID.test(m.id)) return say({ ok: await desk().remove(m.id) });   // the player asked for it
      if (!STATES.includes(m.state) || !ID.test(m.id)) return say({ error: 'text' }, 400);
      return say({ ok: await desk().answer(m.id, m.state, clean(m.reply).slice(0, 300)) });
    }
    return say({ error: 'nothing here' }, 404);
  },
};

import { DurableObject } from 'cloudflare:workers';
export class Desk extends DurableObject {
  constructor(ctx, env) { super(ctx, env); this.db = ctx.storage.sql; this.db.exec('CREATE TABLE IF NOT EXISTS r (id TEXT PRIMARY KEY, at INTEGER, kind TEXT, text TEXT, facts TEXT, state TEXT, reply TEXT, answered INTEGER)'); }
  async add(kind, text, facts, now = Date.now()) {
    if (this.db.exec('SELECT count(*) n FROM r WHERE at > ?', now - 86400_000).one().n >= PER_DAY) return null;
    this.db.exec('DELETE FROM r WHERE at < ?', now - KEEP_DAYS * 86400_000);
    const id = Array.from(crypto.getRandomValues(new Uint8Array(20)), b => (b % 36).toString(36)).join('');
    this.db.exec("INSERT INTO r VALUES (?, ?, ?, ?, ?, 'new', '', NULL)", id, now, kind, text, facts); return id;
  }
  mine(ids) { return ids.map(id => this.db.exec('SELECT id, at, kind, text, state, reply FROM r WHERE id = ?', id).toArray()[0]).filter(Boolean); }
  all(open) { return this.db.exec(`SELECT * FROM r ${open ? "WHERE state IN ('new', 'looking')" : ''} ORDER BY at DESC LIMIT 500`).toArray(); }
  remove(id) { return this.db.exec('DELETE FROM r WHERE id = ?', id).rowsWritten > 0; }
  answer(id, state, reply) { return this.db.exec('UPDATE r SET state = ?, reply = ?, answered = ? WHERE id = ?', state, reply, Date.now(), id).rowsWritten > 0; }
}
