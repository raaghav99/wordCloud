// The room's part of the direct line (fast.js in the games): it introduces two players to each other. No relay, no key, no cost (docs/ONLINE-RULES.md):
// the players' own browsers find the way with a public address service (STUN); where that is blocked they play through the room.
// Off switch: the variable FAST = "off". FAST = "test" is for tests on one computer: no address service.
const STUN = [{ urls: 'stun:stun.cloudflare.com:3478' }];
export const BIG = 12_000;
/** handles 'rtc' (to one person in the same room) and 'ice'; true = it was one of them */
export function relay(room, ws, me, m) {
  if (m.t === 'rtc') { if (typeof m.to === 'string' && m.d && typeof m.d === 'object') { const x = room.people().find(q => q.p.id === m.to); if (x && x.ws !== ws) room.send(x.ws, { t: 'rtc', from: me.id, d: m.d }); } return true; }
  if (m.t !== 'ice') return false; const f = room.env?.FAST; room.send(ws, { t: 'ice', servers: f === 'off' ? null : f === 'test' ? [] : STUN, direct: true }); return true;
}
/** the numbers of one player's match, for the question "why was it slow?": no names, no addresses */
export function sum(game, m) { const n = (v, top) => Number.isFinite(v) ? Math.max(0, Math.min(top, Math.round(v * 10) / 10)) : -1; console.log({ src: 'match', game, delay: n(m.delay, 9999), worst: n(m.worst, 9999), fast: n(m.fast, 100), frozen: n(m.frozen, 100), fps: n(m.fps, 500), secs: n(m.secs, 9999), repairs: n(m.repairs, 999) }); }
