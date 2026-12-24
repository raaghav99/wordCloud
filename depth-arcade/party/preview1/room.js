// A room that never waits: people come and go whenever they like. Whoever comes takes over a computer player at once; whoever goes is replaced by the computer again.
// Nothing here knows about the screen, so the same file can run in the browser or on a server.
import * as real from './real.js?v=1'; import * as sling from './sling.js?v=1'; import * as bomb from './bomb.js?v=1';
export const GAMES = { real, sling, bomb }, DT = 1 / 30, MIN = 8, REST = 6;
const NAMES = ['Ada', 'Bo', 'Cleo', 'Dov', 'Esme', 'Finch', 'Gus', 'Hana', 'Ivo', 'June', 'Kai', 'Luz', 'Milo', 'Nell', 'Otto', 'Pia', 'Quin', 'Rosa', 'Sven', 'Tess', 'Uma', 'Vito', 'Wren', 'Yuki'];
export const dice = seed => { let s = seed >>> 0 || 1; return () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };
export class Room {
  constructor(game, seed = 1, level = 0.5) { this.game = game; this.G = GAMES[game]; this.rnd = dice(seed); this.level = level; this.people = new Map(); this.ev = []; this.round = 0; this.fresh(); }
  /** a new round: everybody who is here, and computer players up to at least MIN */
  fresh() { this.round++; this.rest = REST; const P = [...this.people.values()], names = [...NAMES].sort(() => this.rnd() - 0.5), n = Math.max(MIN, P.length), seats = P.map(p => ({ name: p.name, who: p.id })); while (seats.length < n) seats.push({ name: names[seats.length % 24], who: null }); for (let i = n - 1; i > 0; i--) { const j = this.rnd() * (i + 1) | 0; [seats[i], seats[j]] = [seats[j], seats[i]]; } this.w = this.G.create(seats, this.rnd, this.level); this.w.seats.forEach((s, i) => { if (s.who !== null) this.people.get(s.who).seat = i; }); }
  /** somebody opens the page. If no computer player is left to take over, they watch until the next round (seat -1) */
  join(id, name) { const p = { id, name: String(name || 'Player').slice(0, 12), seat: -1, wins: 0, in: {} }; this.people.set(id, p); if (this.people.size === 1 && this.w.t > 0) { this.fresh(); return p; } this.sit(p); return p; }
  sit(p) { const w = this.w; if (w.over) return; let i = w.seats.findIndex(s => s.alive && s.who === null); if (i < 0 && this.G.extra) i = this.G.extra(w, p.name); if (i < 0) return; const s = w.seats[i]; s.who = p.id; s.bot = s.name; s.name = p.name; p.seat = i; this.ev.push({ k: 'join', s: i, name: p.name }); }
  leave(id) { const p = this.people.get(id); if (!p) return; this.people.delete(id); const s = this.w.seats[p.seat]; if (s && s.who === id) { s.who = null; if (s.bot) s.name = s.bot; s.ai = null; this.ev.push({ k: 'leave', s: p.seat, name: p.name }); } }
  /** what a person does: { mx, mz, act, ax, az, lock } */
  input(id, i) { const p = this.people.get(id); if (p) p.in = { ...i, act: i.act || p.in.act }; }
  /** is any person still playing? If not, the rest is played faster */
  get awake() { return [...this.people.values()].some(p => this.w.seats[p.seat]?.alive); }
  step() {
    const w = this.w, out = this.ev; this.ev = []; if (w.over) { if ((this.rest -= DT) <= 0) this.fresh(); return out; }
    const inp = w.seats.map((s, i) => s.who === null ? s.alive ? this.G.think(w, i, this.rnd, this.level) : null : this.people.get(s.who).in); this.G.step(w, inp, DT, this.rnd); for (const p of this.people.values()) p.in = { ...p.in, act: false }; out.push(...w.ev); w.ev = [];
    if (w.over) { const s = w.seats[w.over.win]; if (s && s.who !== null) this.people.get(s.who).wins++; out.push({ k: 'over', win: w.over.win }); } return out;
  }
}
/** the place of everybody at the end: 1 = winner. Called by the games when a seat is out */
export const left = w => w.seats.reduce((a, s) => a + s.alive, 0);
