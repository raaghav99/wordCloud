// The room's part of the fast line (fast.js in the games): it introduces two players to each other, and hands out short-lived passwords for Cloudflare's relay (TURN).
// Off switch: the variable FAST = "off", or no TURN_ID / TURN_KEY (both are secrets of the Worker). Then the games play through the room only, as before.
const LIFE = 6 * 3600, FRESH = 2 * 3600e3, KEEP = /^(turn:[^:]+:(3478|443)\?transport=udp|turns:[^:]+:443\?transport=tcp)$/;
export const BIG = 12_000;
/** handles 'rtc' (to one person in the same room) and 'ice'; true = it was one of them */
export function relay(room, ws, me, m) {
  if (m.t === 'rtc') { if (typeof m.to === 'string' && m.d && typeof m.d === 'object') { const x = room.people().find(q => q.p.id === m.to); if (x && x.ws !== ws) room.send(x.ws, { t: 'rtc', from: me.id, d: m.d }); } return true; }
  if (m.t !== 'ice') return false; passwords(room).then(a => room.send(ws, { t: 'ice', ...a })); return true;
}
async function passwords(room) {
  const e = room.env || {}; if (e.FAST === 'test') return { servers: [], direct: true }; if (e.FAST === 'off' || !e.TURN_ID || !e.TURN_KEY) return { servers: null }; const n = Date.now(); if (room.turn && room.turn.till > n) return room.turn.a;
  const a = (async () => { try { const r = await fetch(`https://rtc.live.cloudflare.com/v1/turn/keys/${e.TURN_ID}/credentials/generate-ice-servers`, { method: 'POST', headers: { Authorization: `Bearer ${e.TURN_KEY}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ ttl: LIFE }) }); if (!r.ok) throw new Error(`relay ${r.status}`); const l = (await r.json()).iceServers.filter(s => s.username).map(s => ({ urls: [s.urls].flat().filter(u => KEEP.test(u)), username: s.username, credential: s.credential })).filter(s => s.urls.length); if (!l.length) throw new Error('relay: no address'); return { servers: l }; } catch (x) { console.error(x.message); room.turn.till = Date.now() + 60_000; return { servers: null }; } })();
  room.turn = { a, till: n + FRESH }; return a;   // one password for the whole room, a new one after two hours
}
/** the numbers of one player's match, for the question "why was it slow?": no names, no addresses */
export function sum(game, m) { const n = (v, top) => Number.isFinite(v) ? Math.max(0, Math.min(top, Math.round(v * 10) / 10)) : -1; console.log({ src: 'match', game, delay: n(m.delay, 9999), worst: n(m.worst, 9999), fast: n(m.fast, 100), frozen: n(m.frozen, 100), fps: n(m.fps, 500), secs: n(m.secs, 9999), repairs: n(m.repairs, 999) }); }
