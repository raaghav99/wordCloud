// Online play without waiting: every player's game computes the whole match, only button presses travel. A friend's buttons that are not here yet are guessed
// (whatever is held stays held, for half a second; then the friend stands still); when they arrive and the guess was wrong, the match goes back to that moment and is computed again in the same picture.
import { step, pack, unpack } from './sim.js?v=304'; import { think } from './bots.js?v=304';
export const DELAY = 2, WINDOW = 60, PATIENT = 30, KEEP = 256, BEAT = 4, NAMES = ['jump', 'atk', 'strong', 'dodge', 'toss', 'hold', 'power'], HELD = ~(31 << 6);
/** buttons <-> one number: 3 bits left/right, 3 bits up/down, then one bit each */
export const encode = i => { let c = (Math.max(-3, Math.min(3, Math.round((i.x || 0) * 3))) + 3) | (Math.max(-3, Math.min(3, Math.round((i.y || 0) * 3))) + 3) << 3; NAMES.forEach((n, k) => { if (i[n]) c |= 1 << (6 + k); }); return c; };
export const REST = 3 | 3 << 3;
export const decode = c => { const o = { x: ((c & 7) - 3) / 3, y: ((c >> 3 & 7) - 3) / 3 }; NAMES.forEach((n, k) => { o[n] = !!(c >> (6 + k) & 1); }); return o; };
const LATE = new Set(['ko', 'back', 'over', 'count']);   // shown only when nothing can change them any more
export class Session {
  /** m = the match, me = my place in it (-1: only watching), people = places of all humans, show(event) = picture and sound */
  constructor({ m, me, people, show }) { Object.assign(this, { m, me, show, frame: 0, saved: new Array(KEEP), dirty: Infinity, specials: [], wait: [], seen: new Map(), stall: 0, window: WINDOW, rolled: 0, out: [], checks: [], base: 0 }); this.p = m.units.map(u => ({ human: people.includes(u.id), log: new Map(), known: people.includes(u.id) ? -1 : Infinity, used: new Map() })); }
  /** up to which step everybody's buttons are known */
  get sure() { let k = this.frame - 1; for (const p of this.p) if (p.known < k) k = p.known; return k; }
  guess(p, f) { if (f <= p.known) return p.log.get(f) ?? REST; const l = p.log.get(p.known); return l === undefined || f - p.known > PATIENT ? REST : l & HELD; }
  /** my buttons now; they count DELAY steps later, for everybody */
  local(i) { const p = this.p[this.me]; if (!p || !p.human) return; const c = encode(i), to = this.frame + DELAY; for (let f = p.known + 1; f <= to; f++) { const v = f === to || p.known < 0 ? c : p.log.get(p.known) & HELD; p.log.set(f, v); p.known = f; this.out.push(v); if (f < this.frame) this.dirty = Math.min(this.dirty, f); } }
  /** what to send, or null: at once when a button changed, otherwise a few times a second */
  parcel(force) { const n = this.out.length; if (!n) return null; const p = this.p[this.me], first = p.known - n + 1, before = p.log.get(first - 1); if (!force && n < BEAT && this.out.every(c => c === before)) return null; const c = this.out; this.out = []; return { t: 'i', f: this.frame, n: first, c }; }
  remote(id, first, codes) { const p = this.p[id]; if (!p || !p.human || id === this.me) return; codes.forEach((c, k) => { const f = first + k; if (f > p.known) p.log.set(f, c); }); /* also what is ahead of a hole: a snapshot fills the hole later */ while (p.log.has(p.known + 1)) { const f = ++p.known; if (f < this.frame && p.used.get(f) !== p.log.get(f)) this.dirty = Math.min(this.dirty, f); } }
  /** from step f on, place id is played by the computer (bot = skill) or again by its human (bot = null) */
  special(f, id, bot, n, c) { const p = this.p[id]; if (!p || f < this.base || this.specials.some(q => q.f === f && q.id === id)) return; if (bot !== null && Array.isArray(c)) this.remote(id, n, c); /* the last presses, in case they did not reach everybody */ this.specials.push({ f, id, bot }); if (bot === null) { p.human = true; p.known = f - 1; p.log.set(f - 1, REST); if (id === this.me) this.out = []; } else { p.human = false; for (const k of p.log.keys()) if (k >= f) p.log.delete(k); p.known = Infinity; } if (f < this.frame) this.dirty = Math.min(this.dirty, f); }
  one(f, again) {
    const m = this.m; for (const s of this.specials) if (s.f === f) m.units[s.id].bot = s.bot; this.saved[f % KEEP] = { f, s: pack(m) }; const inp = new Map(); m.units.forEach((u, i) => { if (u.bot !== null) { inp.set(i, think(m, u)); return; } const p = this.p[i], c = this.guess(p, f); p.used.set(f, c); inp.set(i, decode(c)); });
    for (const e of step(m, inp)) { if (LATE.has(e.k)) { this.wait.push([f, e]); continue; } const k = `${e.k}|${e.u}|${e.by}|${e.mv || e.fx || ''}`, l = this.seen.get(k); if (again && l !== undefined && Math.abs(l - f) < 9) continue; this.seen.set(k, f); this.show(e); }
  }
  redo() { const to = this.frame, d = this.dirty; this.dirty = Infinity; if (d >= to) return; const s = this.saved[d % KEEP]; if (!s || s.f !== d) { this.lost = true; return; } unpack(this.m, s.s); this.wait = this.wait.filter(w => w[0] < d); this.rolled = Math.max(this.rolled, to - d); for (let f = d; f < to; f++) this.one(f, true); }
  /** one step forward; false = must wait for somebody */
  advance() {
    this.redo(); if (this.frame - this.sure > this.window) { this.stall++; this.froze = (this.froze || 0) + 1; return false; } this.stall = 0; this.one(this.frame, false); this.frame++; const ok = this.sure; while (this.wait.length && this.wait[0][0] <= ok) this.show(this.wait.shift()[1]);
    if (this.frame % 120 === 0) for (const p of this.p) for (const M of [p.log, p.used]) for (const k of M.keys()) if (k < this.frame - KEEP && k < p.known - 1) M.delete(k); return true;
  }
  /** the newest presses of place id, up to k of them */
  tail(id, k) { const p = this.p[id], c = []; if (!p?.human) return { n: 0, c }; let f = p.known; while (f >= 0 && c.length < k && p.log.has(f)) c.unshift(p.log.get(f--)); return { n: f + 1, c }; }
  slowest() { let id = -1, k = Infinity; this.p.forEach((p, i) => { if (p.human && i !== this.me && p.known < k) { k = p.known; id = i; } }); return id; }
  // ── do all games agree?
  look(f) { const s = this.saved[f % KEEP]; return s && s.f === f ? s.s.units.flatMap(u => [u.x, u.y, u.vx, u.pct, u.lives].map(v => Math.round(v * 100) / 100)) : null; }
  /** compare with the host's numbers for step f: true, false, or null = not yet known here */
  agree(f, v) { if (f > this.sure + 1 || f >= this.frame || this.dirty <= f) return null; const l = this.look(f); return !l || l.every((x, i) => Math.abs(x - v[i]) < 0.05); }
  /** everything a friend needs to join in from step f */
  snapshot() { const f = Math.max(0, Math.min(this.frame - 1, this.sure + 1)), s = this.saved[f % KEEP]; if (!s || s.f !== f || this.dirty <= f) return null; return { f, s: s.s, p: this.p.map(p => p.human ? { k: p.known, c: Array.from({ length: Math.max(0, p.known - f + 2) }, (_, i) => p.log.get(f - 1 + i) ?? REST) } : null), x: this.specials.filter(q => q.f >= f) }; }
  restore(o) { unpack(this.m, o.s); this.frame = this.base = o.f; this.dirty = Infinity; this.lost = false; this.wait = []; const mine = this.p[this.me], had = mine?.human ? mine.known : NaN, out = this.out; this.out = []; this.specials = o.x; this.stall = 0; o.p.forEach((q, i) => { const p = this.p[i]; p.used.clear(); if (!q) { p.human = false; p.known = Infinity; p.log.clear(); return; } const old = p.human ? p.log : new Map(); p.human = true; p.log = new Map(); q.c.forEach((c, k) => p.log.set(o.f - 1 + k, c)); p.known = q.k; while (old.has(p.known + 1)) { p.known++; p.log.set(p.known, old.get(p.known)); }; }); if (mine?.human && mine.known === had) this.out = out; /* presses that still wait to be sent: without them everybody would wait for ever */ }
}
