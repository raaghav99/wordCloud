// The line to a room (skybrawl/room.js): connect, come back after a drop, keep all games at the same pace, and the host's duties. The match itself is session.js.
import { STEPS } from './pace.js?v=302';
export const VERSION = 302, ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', newCode = () => [...crypto.getRandomValues(new Uint8Array(5))].map(b => ALPHABET[b % ALPHABET.length]).join(''), tidy = s => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
const LIVE = 'depth-skybrawl.temp66081.workers.dev', local = h => /^(127\.0\.0\.1|localhost)$/.test(h);
/** the page itself on its own Cloudflare address, the live rooms from everywhere else (Depth Arcade, GitHub Pages): all copies share the same rooms; ?server= only for this computer (tests) */
export function server(loc = location) { const q = new URLSearchParams(loc.search).get('server'); if (q && local(q.split(':')[0]) && local(loc.hostname)) return `ws://${q}`; return loc.hostname.startsWith('depth-skybrawl.') ? `wss://${loc.host}` : `wss://${LIVE}`; }
const keep = { get(c) { try { const k = JSON.parse(sessionStorage.getItem('s3-room')); return k?.code === c ? k : null; } catch { return null; } }, set(v) { try { v ? sessionStorage.setItem('s3-room', JSON.stringify(v)) : sessionStorage.removeItem('s3-room'); } catch { /* private window */ } } };
export function createNet({ me, on }) {
  let ws = null, tries = 0, timer = 0, gen = 0; const N = { code: '', id: null, host: null, lobby: null, state: 'off', rtt: 80, s: null, seat: -1, roster: null, match: 0, away: false, live: false, ahead: [], checks: [], owed: new Set(), last: 0, asked: 0, sent: 0, warned: 0 };
  const send = m => { if (ws?.readyState === 1) { ws.send(typeof m === 'string' ? m : JSON.stringify(m)); return true; } return false; }, state = (s, t) => { N.state = s; on.state(s, t); };
  function open() {
    const g = ++gen; clearTimeout(timer); try { ws?.close(); } catch { /* closed */ } let sock; try { sock = new WebSocket(`${server()}/room/${N.code}`); } catch { state('off', 'No connection'); return; } ws = sock; state(tries ? 'again' : 'wait'); const late = setTimeout(() => { if (g === gen && sock.readyState === 0) sock.close(); }, 8000);
    sock.onopen = () => { if (g !== gen) return; const k = keep.get(N.code); send({ t: 'join', ...me(), v: VERSION, resume: k ? { id: k.id, key: k.key } : undefined }); };
    sock.onmessage = e => { if (g !== gen) return; if (e.data === 'pong') { N.rtt += (performance.now() - N.sent - N.rtt) * 0.25; return; } let m; try { m = JSON.parse(e.data); } catch { return; } take(m); };
    sock.onclose = e => { clearTimeout(late); if (g !== gen) return; ws = null; if (N.s) N.away = true; if (e.code === 4000 || e.code === 4001) { const t = N.why || (e.code === 4001 ? 'This room is open in another window' : 'The room is full'); leave(); state('off', t); return; } if (++tries > 12) { leave(); state('off', 'No connection to the room. Check the internet and try again'); return; } state('again'); timer = setTimeout(open, Math.min(4000, 400 * tries)); };
  }
  function take(m) {
    const s = N.s; if (m.t === 'welcome') { tries = 0; N.id = m.id; N.host = m.host; keep.set({ code: N.code, id: m.id, key: m.key }); state('in'); const running = m.match && s && m.match.match === N.match; if (m.match && !running) { begin(m.match); N.live = true; N.away = true; } else if (!m.match && s) { drop(); on.lost(); } }
    else if (m.t === 'lobby') { N.host = m.host; N.lobby = m; if (m.phase === 'lobby' && s) { const over = s.m.over; drop(); on.closed(over); } on.lobby(m); }
    else if (m.t === 'host') N.host = m.host; else if (m.t === 'error') { N.why = m.msg; on.state(N.state, m.msg); } else if (m.t === 'start') begin(m); else if (m.t === 'go') { N.live = true; } else if (!s) return;
    else if (m.t === 'i') { s.remote(m.p, m.n, m.c); if (!N.away) N.ahead[m.p] = s.frame - (m.f + (N.rtt + (m.r || N.rtt)) / 2 * STEPS / 1000); }
    else if (m.t === 'sp') { s.special(m.f, m.id, m.bot); if (m.id === N.seat && m.bot !== null) N.away = true; }
    else if (m.t === 'snap') { s.restore(m.o); s.checked = m.o.f; N.checks = []; N.away = false; on.restored(); }
    else if (m.t === 'chk') { if (N.checks.push(m) > 8) N.checks.shift(); } else if (m.t === 'gone') bot(m.p); else if (m.t === 'need') N.owed.add(m.p); else if (m.t === 'back') { bot(m.p); N.owed.add(m.p); }
  }
  function begin(m) { N.match = m.match; N.roster = m.roster; N.seat = m.roster.findIndex(r => r.id === N.id); N.away = N.live = false; N.ahead = []; N.checks = []; N.owed.clear(); N.s = on.start(m, N.seat); }
  function drop() { N.s = null; N.away = N.live = false; }
  const host = () => N.host === N.id && !!N.s && !N.away, bot = p => { const s = N.s; if (!host() || p === N.seat || !s.p[p]?.human) return; const f = Math.max(s.p[p].known + 1, s.base); s.special(f, p, 0.6); send({ t: 'sp', f, id: p, bot: 0.6 }); };
  /** once per picture while a match runs */
  function tick(now) {
    const s = N.s; if (now - N.sent > 1500 && send('ping')) N.sent = now; if (!s) return; if (now - N.last > 500) { N.last = now; send({ t: 'a' }); } if (N.away) { if (N.live && now - N.asked > 700 && send({ t: 'back' })) N.asked = now; return; }
    const q = s.parcel(s.stall > 0); if (q) send({ ...q, r: Math.round(N.rtt) });
    if (host()) { const here = N.lobby?.players; if (here && N.live) N.roster.forEach((r, i) => { if (r.bot === undefined && !here.some(p => p.id === r.id)) bot(i); }); if (N.owed.size) { const o = s.snapshot(); if (o) for (const p of N.owed) { N.owed.delete(p); if (!send({ t: 'snap', to: p, o })) continue; if (!s.p[p].human) { const f = s.frame + 40; s.special(f, p, null); send({ t: 'sp', f, id: p, bot: null }); } } } const f = Math.floor(s.sure / 60) * 60; if (f > (s.checked || 0) && s.dirty > f) { const v = s.look(f); if (v) { s.checked = f; send({ t: 'chk', f, v }); } } }
    else { for (const c of [...N.checks]) { const a = s.agree(c.f, c.v); if (a === null) continue; N.checks.splice(N.checks.indexOf(c), 1); if (!a) { N.repairs = (N.repairs || 0) + 1; s.lost = true; } } if (s.lost && now - N.asked > 700 && send({ t: 'need' })) N.asked = now; }
    if (s.stall > 90 && now - N.warned > 1000) { N.warned = now; const p = s.slowest(); if (p >= 0) send({ t: 'lost', p }); }
  }
  function leave(forget = true) { gen++; clearTimeout(timer); send({ t: 'bye' }); try { ws?.close(1000); } catch { /* closed */ } ws = null; if (forget) keep.set(null); drop(); Object.assign(N, { code: '', id: null, host: null, lobby: null, state: 'off', why: '' }); tries = 0; }
  return Object.assign(N, { send, tick, leave, join(code) { leave(false); N.code = tidy(code); if (N.code.length < 4) { state('off', 'A room code has 5 letters or numbers'); return; } open(); }, sleep() { if (!N.s) return; gen++; clearTimeout(timer); N.away = true; try { ws?.close(1000); } catch { /* closed */ } ws = null; N.state = 'asleep'; }, wake() { if (N.code && ws?.readyState !== 1) { tries = 0; open(); } }, isHost: () => N.host !== null && N.host === N.id,
    /** how fast this game should run so that nobody is far ahead */
    get speed() { const l = N.ahead.filter((v, i) => v !== undefined && N.s?.p[i]?.human); if (!l.length) return 1; const a = Math.max(...l); return Math.max(0.9, Math.min(1.08, 1 - a * 0.015)); } });
}
