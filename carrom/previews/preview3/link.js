// The line to an online room (rooms/room.js): connect, come back after a drop, who is here. What the game says to the others is up to the game.
// The same file in Carrom and Brawl Arena (rooms/tests/shared.test.mjs checks that).
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', DOOR = 'depth-door.pages.dev', LIVE = 'depth-rooms.temp66081.workers.dev', local = h => /^(127\.0\.0\.1|localhost)$/.test(h);
export const newCode = () => [...crypto.getRandomValues(new Uint8Array(5))].map(b => ALPHABET[b % ALPHABET.length]).join(''), tidy = s => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
/** the ways into the rooms, best first: both lead to the same rooms, from every copy of the game. DOOR is answered in Delhi where LIVE goes through Europe (docs/ONLINE-RULES.md). ?server= only for this computer (tests) */
export function servers(loc = location) { const q = new URLSearchParams(loc.search).get('server'); return q && local(q.split(':')[0]) && local(loc.hostname) ? [`ws://${q}`] : [`wss://${DOOR}`, `wss://${LIVE}`]; }
/** on: bye() = the line is given up on purpose, calm() = the players still hear each other directly, so a silent room may take longer, state(name, text), lobby(l), welcome(match or null), message(m). me() = what the room should know about this player */
export function createLink({ game, version, me, on }) {
  const KEY = `room-${game}`, keep = { get(c) { try { const k = JSON.parse(sessionStorage.getItem(KEY)); return k?.code === c ? k : null; } catch { return null; } }, set(v) { try { v ? sessionStorage.setItem(KEY, JSON.stringify(v)) : sessionStorage.removeItem(KEY); } catch { /* private window */ } } };
  let ws = null, tries = 0, timer = 0, gen = 0, sent = 0, way = 0; const L = { code: '', id: null, host: null, lobby: null, state: 'off', rtt: 80 };
  const send = m => { if (ws?.readyState !== 1) return false; ws.send(typeof m === 'string' ? m : JSON.stringify(m)); return true; }, state = (s, t) => { L.state = s; on.state(s, t); }, hang = () => { on.bye?.(); gen++; clearTimeout(timer); try { ws?.close(1000); } catch { /* closed */ } ws = null; };
  function open() {
    const g = ++gen; clearTimeout(timer); try { ws?.close(); } catch { /* closed */ } let sock; const W = servers(), w = (way + tries) % W.length; try { sock = new WebSocket(`${W[w]}/${game}/${L.code}`); } catch { state('off', 'No connection'); return; } ws = sock; state(tries ? 'again' : 'wait'); const late = setTimeout(() => { if (g === gen && sock.readyState === 0) sock.close(); }, W.length > 1 && !tries ? 5000 : 8000);
    sock.onopen = () => { if (g !== gen) return; way = w; const k = keep.get(L.code); sent = 0; send({ t: 'join', ...me(), v: version, make: L.make, resume: k ? { id: k.id, key: k.key } : undefined }); };
    sock.onmessage = e => { if (g !== gen) return; if (e.data === 'pong') { L.rtt += (performance.now() - sent - L.rtt) * 0.25; sent = -sent; return; } let m; try { m = JSON.parse(e.data); } catch { return; } take(m); };
    sock.onclose = e => { clearTimeout(late); if (g !== gen) return; ws = null; if (e.code === 4000 || e.code === 4001) { const t = L.why || (e.code === 4001 ? 'This room is open in another window' : 'The room is full'); leave(); state('off', t); return; } if (++tries > 12) { leave(); state('off', 'No connection to the room. Check the internet and try again'); return; } state('again'); timer = setTimeout(open, Math.min(4000, 400 * tries)); };
  }
  function take(m) {
    if (m.t === 'welcome') { tries = 0; L.make = false; L.id = m.id; L.host = m.host; keep.set({ code: L.code, id: m.id, key: m.key }); state('in'); on.welcome(m.match); }
    else if (m.t === 'lobby') { L.host = m.host; L.lobby = m; on.lobby(m); } else if (m.t === 'host') { L.host = m.host; on.message(m); } else if (m.t === 'error') { L.why = m.msg; on.state(L.state, m.msg); } else on.message(m);
  }
  function leave() { send({ t: 'bye' }); hang(); keep.set(null); Object.assign(L, { code: '', id: null, host: null, lobby: null, state: 'off', why: '' }); tries = 0; }
  /** a short word now and then: keeps the line open, measures it, and notices when it is dead */
  setInterval(() => { if (ws?.readyState !== 1) return; const n = performance.now(); if (sent > 0 && n - sent > (on.calm?.() ? 30_000 : 9000)) { ws.close(); return; } if (sent <= 0 && n + sent > 1500 && send('ping')) sent = n; }, 500);
  return Object.assign(L, { send, leave, /** make = a new room; otherwise somebody must have made it */ join(code, make = false) { if (L.code) leave(); L.code = tidy(code); L.make = make; if (L.code.length < 4) { L.code = ''; state('off', 'A room code has 5 letters or numbers'); return; } open(); }, sleep() { if (L.code) { hang(); L.state = 'asleep'; } }, wake() { if (L.code && ws?.readyState !== 1) { tries = 0; open(); } }, isHost: () => L.host !== null && L.host === L.id, here: id => !!L.lobby?.players.some(p => p.id === id) });
}
