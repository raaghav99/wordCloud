// Online play without waiting: every player's game computes the whole match, only button presses travel. A friend's buttons that are not here yet are guessed
// (whatever is held stays held, for half a second; then the friend stands still); when they arrive and the guess was wrong, the match goes back to that moment and is computed again in the same picture.
import { step, minion } from './sim.js?v=407'; import { think } from './bots.js?v=407'; import { readMap } from './maps.js?v=407';
export const DELAY = 2, WINDOW = 60, PATIENT = 30, KEEP = 256, BEAT = 4, FIRE = 1 << 10, SUP = 1 << 11, REST = 15 | 15 << 5;
const cl = (v, a, b) => Math.max(a, Math.min(b, v)), TURN = Math.PI * 2;
/** buttons <-> one number: 5 bits left/right, 5 up/down, attack, super, and only with those 10 bits direction and 6 bits distance */
export const encode = i => { let c = cl(Math.round((i.mx || 0) * 15), -15, 15) + 15 | cl(Math.round((i.mz || 0) * 15), -15, 15) + 15 << 5; if (i.fire) c |= FIRE; if (i.sup) c |= SUP; if (i.fire || i.sup) { const a = i.aim ?? 0; c |= (Math.round(a / TURN * 1024) & 1023) << 12 | cl(Math.round((i.dist ?? 25) / 0.4), 0, 63) << 22; } return c; };
export const decode = c => { const o = { mx: ((c & 31) - 15) / 15, mz: ((c >> 5 & 31) - 15) / 15, fire: !!(c & FIRE), sup: !!(c & SUP) }; if (o.fire || o.sup) { o.aim = (c >> 12 & 1023) * TURN / 1024; o.dist = (c >> 22 & 63) * 0.4; } return o; };
/** worth sending at once: attack or super pressed or let go, or a clearly different way */
const urgent = (a, b) => ((a ^ b) & (FIRE | SUP)) !== 0 || Math.abs((a & 31) - (b & 31)) + Math.abs((a >> 5 & 31) - (b >> 5 & 31)) > 7;
// ───────────── the whole match as plain data and back. Tiles, crates and walking distances are never changed in place, so they are only pointed at
const CONST = new Set(['k', 'kit', 'name', 'home', 'act', 'swing', 'owner', 'ai']), who = (m, o) => m.units.includes(o) ? o.id : [o.x, o.z];
export const pack = m => ({ s: m.s, t: m.t, ids: m.ids, mineT: m.mineT, hx: m.hx, hz: m.hz, hold: m.hold && { ...m.hold }, over: m.over && { ...m.over }, g: m.g, crates: m.crates, gems: m.gems.map(g => ({ ...g })), cubes: m.cubes.map(g => ({ ...g })), shots: m.shots.map(s => ({ ...s, by: s.by.id, done: [...s.done] })), areas: m.areas.map(a => ({ ...a, by: a.by.id })),
  units: m.units.map(u => { const o = {}; for (const k in u) if (!CONST.has(k)) o[k] = u[k]; if (u.act) { o._a = { ...u.act }; delete o._a.s; if (u.act.done) o._a.done = [...u.act.done]; } if (u.swing) o._s = [u.swing.t, u.swing.aim]; if (u.owner) { o._o = u.owner.id; o._h = [u.home.x, u.home.z]; } if (u.ai) { const b = u.ai; o._b = { ...b, goal: who(m, b.goal), tgt: b.tgt && m.units.includes(b.tgt) ? b.tgt.id : 0, dir: [...b.dir], crate: b.crate ? { ...b.crate } : null }; } return o; }) });
export function unpack(m, o) {
  const old = new Map(m.units.map(u => [u.id, u])), heroes = m.heroes; for (const k of ['s', 't', 'ids', 'mineT', 'hx', 'hz', 'g', 'crates']) m[k] = o[k]; m.hold = o.hold && { ...o.hold }; m.over = o.over && { ...o.over }; m.gems = o.gems.map(g => ({ ...g })); m.cubes = o.cubes.map(g => ({ ...g }));
  m.units = o.units.map(q => heroes[q.id - 1] || old.get(q.id) || m.pool.get(q.id) || {}); const at = id => heroes[id - 1] || m.units.find(u => u.id === id) || null;
  o.units.forEach((q, i) => { const u = m.units[i]; for (const k in u) if (!CONST.has(k) && !(k in q)) delete u[k]; for (const k in q) if (k[0] !== '_') u[k] = q[k]; if (q._o) minion(u, at(q._o), { x: q._h[0], z: q._h[1] }); u.act = q._a ? { ...q._a, s: u.k.sup } : null; if (q._a?.done) u.act.done = [...q._a.done]; u.swing = q._s ? { t: q._s[0], aim: q._s[1], s: u.k.attack } : null; });
  o.units.forEach((q, i) => { const u = m.units[i], b = q._b; if (!b) { delete u.ai; return; } u.ai = { ...b, goal: Array.isArray(b.goal) ? { x: b.goal[0], z: b.goal[1] } : at(b.goal), tgt: b.tgt ? at(b.tgt) : null, dir: [...b.dir], crate: b.crate ? { ...b.crate } : null }; });
  m.shots = o.shots.map(s => ({ ...s, by: at(s.by), done: [...s.done] })); m.areas = o.areas.map(a => ({ ...a, by: at(a.by) })); return m;
}
const text = f => f && btoa(String.fromCharCode(...new Uint8Array(f.buffer, f.byteOffset, f.byteLength))), field = t => t && new Float32Array(Uint8Array.from(atob(t), c => c.charCodeAt(0)).buffer);
/** packed <-> what can be sent */
export const wire = o => ({ ...o, g: 0, crates: [...o.crates], units: o.units.map(u => u._b ? { ...u, _b: { ...u._b, f: text(u._b.f) } } : u) });
export const unwire = (m, o) => { const crates = new Map(o.crates), g = readMap(m.map).g; for (const [i, hp] of crates) if (hp <= 0) g[i] = '.'; return { ...o, g, crates, units: o.units.map(u => u._b ? { ...u, _b: { ...u._b, f: field(u._b.f) } } : u) }; };
const LATE = e => ['fall', 'back', 'over', 'count', 'hold', 'lost', 'tick'].includes(e.k) || (e.k === 'crate' && e.hp <= 0);   // shown only when nothing can change them any more
export class Session {
  /** m = the match, me = my seat, people = seats of all humans, show(event) = picture and sound. Seat i is the unit m.heroes[i] */
  constructor({ m, me, people, show }) { Object.assign(this, { m, me, show, frame: 0, saved: new Array(KEEP), dirty: Infinity, specials: [], wait: [], seen: new Map(), stall: 0, window: WINDOW, rolled: 0, out: [], base: 0 }); this.p = m.heroes.map((_, i) => ({ human: people.includes(i), log: new Map(), known: people.includes(i) ? -1 : Infinity, used: new Map() })); }
  /** up to which step everybody's buttons are known */
  get sure() { let k = this.frame - 1; for (const p of this.p) if (p.known < k) k = p.known; return k; }
  guess(p, f) { if (f <= p.known) return p.log.get(f) ?? REST; const l = p.log.get(p.known); return l === undefined || f - p.known > PATIENT ? REST : l & ~SUP; }
  /** my buttons now; they count DELAY steps later, for everybody */
  local(i) { const p = this.p[this.me]; if (!p || !p.human) return; const c = encode(i), to = this.frame + DELAY; for (let f = p.known + 1; f <= to; f++) { const v = f === to || p.known < 0 ? c : p.log.get(p.known) & ~SUP; p.log.set(f, v); p.known = f; this.out.push(v); if (f < this.frame) this.dirty = Math.min(this.dirty, f); } }
  /** what to send, or null: at once when a button changed, otherwise a few times a second */
  parcel(force) { const n = this.out.length; if (!n) return null; const p = this.p[this.me], first = p.known - n + 1, before = p.log.get(first - 1) ?? REST; if (!force && n < BEAT && !this.out.some((c, i) => urgent(c, i ? this.out[i - 1] : before))) return null; const c = this.out; this.out = []; return { t: 'i', f: this.frame, n: first, c }; }
  remote(id, first, codes) { const p = this.p[id]; if (!p || !p.human || id === this.me) return; codes.forEach((c, k) => { const f = first + k; if (f > p.known) p.log.set(f, c); }); /* also what is ahead of a hole: a snapshot fills the hole later */ while (p.log.has(p.known + 1)) { const f = ++p.known; if (f < this.frame && p.used.get(f) !== p.log.get(f)) this.dirty = Math.min(this.dirty, f); } }
  /** from step f on, seat id is played by the computer (bot = skill) or again by its human (bot = null) */
  special(f, id, bot, n, c) { const p = this.p[id]; if (!p || f < this.base || this.specials.some(q => q.f === f && q.id === id)) return; if (bot !== null && Array.isArray(c)) this.remote(id, n, c); /* the last presses, in case they did not reach everybody */ this.specials.push({ f, id, bot }); if (bot === null) { p.human = true; p.known = f - 1; p.log.set(f - 1, REST); if (id === this.me) this.out = []; } else { p.human = false; for (const k of p.log.keys()) if (k >= f) p.log.delete(k); p.known = Infinity; } if (f < this.frame) this.dirty = Math.min(this.dirty, f); }
  one(f, again) {
    const m = this.m; for (const s of this.specials) if (s.f === f) m.heroes[s.id].bot = s.bot; this.saved[f % KEEP] = { f, s: pack(m) }; const inp = new Map(); for (const u of m.units) { if (u.bot !== null) { if (u.alive) inp.set(u.id, think(m, u)); continue; } const p = this.p[u.id - 1], c = this.guess(p, f); p.used.set(f, c); inp.set(u.id, decode(c)); }
    for (const e of step(m, inp)) { if (LATE(e)) { this.wait.push([f, e]); continue; } const k = `${e.k}|${e.u ?? Math.round(e.x)}|${e.by ?? ''}|${e.dmg ?? e.i ?? ''}`, l = this.seen.get(k); if (again && l !== undefined && Math.abs(l - f) < 9) continue; this.seen.set(k, f); this.show(e); }
  }
  redo() { const to = this.frame, d = this.dirty; this.dirty = Infinity; if (d >= to) return; const s = this.saved[d % KEEP]; if (!s || s.f !== d) { this.lost = true; return; } unpack(this.m, s.s); this.wait = this.wait.filter(w => w[0] < d); this.rolled = Math.max(this.rolled, to - d); for (let f = d; f < to; f++) this.one(f, true); }
  /** one step forward; false = must wait for somebody */
  advance() {
    this.redo(); if (this.frame - this.sure > this.window) { this.stall++; this.froze = (this.froze || 0) + 1; return false; } this.stall = 0; this.one(this.frame, false); this.frame++; const ok = this.sure; while (this.wait.length && this.wait[0][0] <= ok) this.show(this.wait.shift()[1]);
    if (this.frame % 120 === 0) { for (const p of this.p) for (const M of [p.log, p.used]) for (const k of M.keys()) if (k < this.frame - KEEP && k < p.known - 1) M.delete(k); for (const [k, f] of this.seen) if (f < this.frame - 60) this.seen.delete(k); for (const id of this.m.pool.keys()) if (id < this.m.ids - 400) this.m.pool.delete(id); } return true;
  }
  /** the newest presses of place id, up to k of them */
  tail(id, k) { const p = this.p[id], c = []; if (!p?.human) return { n: 0, c }; let f = p.known; while (f >= 0 && c.length < k && p.log.has(f)) c.unshift(p.log.get(f--)); return { n: f + 1, c }; }
  slowest() { let id = -1, k = Infinity; this.p.forEach((p, i) => { if (p.human && i !== this.me && p.known < k) { k = p.known; id = i; } }); return id; }
  // ── do all games agree?
  look(f) { const s = this.saved[f % KEEP]; return s && s.f === f ? s.s.units.slice(0, this.p.length).flatMap(u => [u.x, u.z, u.hp, u.charge, u.gems + u.cubes].map(v => Math.round(v * 100) / 100)) : null; }
  /** compare with the host's numbers for step f: true, false, or null = not yet known here */
  agree(f, v) { if (f > this.sure + 1 || f >= this.frame || this.dirty <= f) return null; const l = this.look(f); return !l || l.every((x, i) => Math.abs(x - v[i]) < 0.05); }
  /** everything a friend needs to join in from step f */
  snapshot() { const f = Math.max(0, Math.min(this.frame - 1, this.sure + 1)), s = this.saved[f % KEEP]; if (!s || s.f !== f || this.dirty <= f) return null; return { f, s: wire(s.s), p: this.p.map(p => p.human ? { k: p.known, c: Array.from({ length: Math.max(0, p.known - f + 2) }, (_, i) => p.log.get(f - 1 + i) ?? REST) } : null), x: this.specials.filter(q => q.f >= f) }; }
  restore(o) { unpack(this.m, unwire(this.m, o.s)); this.frame = this.base = o.f; this.dirty = Infinity; this.lost = false; this.wait = []; const mine = this.p[this.me], had = mine?.human ? mine.known : NaN, out = this.out; this.out = []; this.specials = o.x; this.stall = 0; o.p.forEach((q, i) => { const p = this.p[i]; p.used.clear(); if (!q) { p.human = false; p.known = Infinity; p.log.clear(); return; } const old = p.human ? p.log : new Map(); p.human = true; p.log = new Map(); q.c.forEach((c, k) => p.log.set(o.f - 1 + k, c)); p.known = q.k; while (old.has(p.known + 1)) { p.known++; p.log.set(p.known, old.get(p.known)); } }); if (mine?.human && mine.known === had) this.out = out; /* presses that still wait to be sent: without them everybody would wait for ever */ }
}
