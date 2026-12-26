// A running match with friends: passes the button presses on, keeps all games at the same pace, and does the host's duties. The line itself is link.js, the match session.js.
import { DT } from './sim.js?v=407'; import { createFast } from './fast.js?v=407';
const STEPS = 1 / DT;
/** on: start(match, seat) gives a Session; restored(); closed(over) = the room is a lobby again; lost() = the match is gone */
export function createOnline({ link, on }) {
  const fresh = () => ({ s: null, seat: -1, roster: null, match: 0, away: false, live: false, ahead: [], checks: [], owed: new Set(), last: 0, asked: 0, warned: 0, slow: [], known: -1, pressed: 0, stat: { t0: 0, n: 0, fast: 0, d: [], at: 0 } }), N = fresh(), send = link.send;
  function begin(m) { Object.assign(N, fresh(), { match: m.match, roster: m.roster, seat: m.roster.findIndex(r => r.id === link.id) }); N.s = on.start(m, N.seat); }
  /** the same presses once more on the fast line, each time with all that the friend does not have: a lost one comes with the next, or by the room */
  const fast = createFast({ send, have: id => N.s?.p[N.roster?.findIndex(r => r.id === id)]?.known ?? -1, onpress(id, match, f, n, c, ms) { const s = N.s, p = s && match === N.match ? N.roster.findIndex(r => r.id === id) : -1; if (p < 0 || p === N.seat || n > s.frame + 600) return; s.remote(p, n, c); if (!N.away && ms) N.ahead[p] = s.frame - (f + ms * STEPS / 1000); } });
  function copy(now) { const s = N.s, k = s.p[N.seat]; if (!k?.human || k.known < 0 || (k.known === N.known && now - N.pressed < 50)) return; const t = s.tail(N.seat, 2); if (k.known - N.known < 2 && t.c[0] === t.c[1] && now - N.pressed < 50) return; N.known = k.known; N.pressed = now; fast.press(N.match, s.frame, k.known, n => s.tail(N.seat, n)); }
  /** the longest way to a friend, one way, in ms; fast = everybody is reached by the fast line */
  function line() { let ms = 0, all = true; N.roster?.forEach((r, i) => { if (i === N.seat || !N.s?.p[i]?.human) return; const d = fast.delay(r.id); if (d === null) all = false; ms = Math.max(ms, d ?? N.slow[i] ?? 0); }); return ms ? { ms: Math.round(ms), fast: all } : null; }
  function count(now) { const q = N.stat; if (!q.t0) q.t0 = q.at = now; q.n++; if (now - q.at > 1000) { q.at = now; const l = line(); if (l) { q.d.push(l.ms); if (l.fast) q.fast++; } } }
  function report() { const q = N.stat, s = N.s, secs = (performance.now() - (q?.t0 || 0)) / 1000, d = [...(q?.d || [])].sort((a, b) => a - b); if (!s || !q.t0 || secs < 15 || !d.length) return; send({ t: 'sum', delay: d[d.length >> 1], worst: d.at(-1), fast: q.fast / d.length * 100, frozen: (s.froze || 0) / (s.frame + (s.froze || 0)) * 100, fps: q.n / secs, secs, repairs: N.repairs || 0 }); }
  function drop() { report(); N.s = null; N.away = N.live = false; }
  const host = () => link.isHost() && !!N.s && !N.away, bot = p => { const s = N.s; if (!host() || p === N.seat || !s.p[p]?.human) return; const f = Math.max(s.p[p].known + 1, s.base), t = s.tail(p, 60); s.special(f, p, 0.6); send({ t: 'sp', f, id: p, bot: 0.6, ...t }); };
  /** once per picture while a match runs */
  function tick(now) {
    const s = N.s; if (!s) return; if (link.state !== 'in') { N.away = true; return; } if (now - N.last > 250) { N.last = now; send({ t: 'a' }); } if (N.away) { if (N.live && now - N.asked > 700 && send({ t: 'back' })) N.asked = now; return; }
    const q = s.parcel(s.stall > 0); if (q) send({ ...q, r: Math.round(link.rtt) }); if (N.live) { copy(now); count(now); }
    if (host()) { if (link.lobby && N.live) N.roster.forEach((r, i) => { if (!r.bot && !link.here(r.id)) bot(i); }); if (N.owed.size) { const o = s.snapshot(); if (o) for (const p of N.owed) { N.owed.delete(p); if (!send({ t: 'snap', to: p, o })) continue; if (!s.p[p].human) { const f = s.frame + 40; s.special(f, p, null); send({ t: 'sp', f, id: p, bot: null }); } } } const f = Math.floor(s.sure / 60) * 60; if (f > (s.checked || 0) && s.dirty > f) { const v = s.look(f); if (v) { s.checked = f; send({ t: 'chk', f, v }); } } }
    else { for (const c of [...N.checks]) { const a = s.agree(c.f, c.v); if (a === null) continue; N.checks.splice(N.checks.indexOf(c), 1); if (!a) { N.repairs = (N.repairs || 0) + 1; s.lost = true; } } if (s.lost && now - N.asked > 700 && send({ t: 'need' })) N.asked = now; }
    if (s.stall > 6 && now - N.warned > 200) { N.warned = now; const p = s.slowest(); if (p >= 0) send({ t: 'lost', p }); }
  }
  // not Object.assign: it would read "get speed" once and keep that value for ever
  return Object.defineProperties(N, Object.getOwnPropertyDescriptors({ tick, drop, line, fast, bye() { report(); fast.close(); },
    welcome(m) { const s = N.s; fast.close(); if (m && !(s && m.match === N.match)) { begin(m); N.live = N.away = true; } else if (m) N.away = true; else if (s) { drop(); on.lost(); } },
    lobby(l) { fast.room(l.players.map(p => p.id), link.id); if (l.phase === 'lobby' && N.s) { const over = N.s.m.over; drop(); on.closed(over); } },
    message(m) {
      const s = N.s; if (m.t === 'rtc' || m.t === 'ice') { fast.message(m); return; } if (m.t === 'start') { begin(m); return; } if (!s) return; if (m.t === 'go') N.live = true;
      else if (m.t === 'i') { s.remote(m.p, m.n, m.c); N.slow[m.p] = (link.rtt + (m.r || link.rtt)) / 2; if (!N.away && fast.delay(N.roster[m.p]?.id) === null) N.ahead[m.p] = s.frame - (m.f + N.slow[m.p] * STEPS / 1000); }
      else if (m.t === 'sp') { s.special(m.f, m.id, m.bot, m.n, m.c); if (m.id === N.seat && m.bot !== null) N.away = true; }
      else if (m.t === 'snap') { s.restore(m.o); s.checked = m.o.f; N.checks = []; N.away = false; on.restored(); }
      else if (m.t === 'chk') { if (N.checks.push(m) > 8) N.checks.shift(); } else if (m.t === 'gone') bot(m.p); else if (m.t === 'need') N.owed.add(m.p); else if (m.t === 'back') { bot(m.p); N.owed.add(m.p); }
    },
    /** how fast this game should run so that nobody is far ahead */
    get speed() { const l = N.ahead.filter((v, i) => v !== undefined && N.s?.p[i]?.human); return l.length ? Math.max(0.9, Math.min(1.08, 1 - Math.max(...l) * 0.015)) : 1; } }));
}
