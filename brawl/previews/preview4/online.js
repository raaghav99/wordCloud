// A running match with friends: passes the button presses on, keeps all games at the same pace, and does the host's duties. The line itself is link.js, the match session.js.
import { DT } from './sim.js?v=404';
const STEPS = 1 / DT;
/** on: start(match, seat) gives a Session; restored(); closed(over) = the room is a lobby again; lost() = the match is gone */
export function createOnline({ link, on }) {
  const fresh = () => ({ s: null, seat: -1, roster: null, match: 0, away: false, live: false, ahead: [], checks: [], owed: new Set(), last: 0, asked: 0, warned: 0 }), N = fresh(), send = link.send;
  function begin(m) { Object.assign(N, fresh(), { match: m.match, roster: m.roster, seat: m.roster.findIndex(r => r.id === link.id) }); N.s = on.start(m, N.seat); }
  function drop() { N.s = null; N.away = N.live = false; }
  const host = () => link.isHost() && !!N.s && !N.away, bot = p => { const s = N.s; if (!host() || p === N.seat || !s.p[p]?.human) return; const f = Math.max(s.p[p].known + 1, s.base); s.special(f, p, 0.6); send({ t: 'sp', f, id: p, bot: 0.6 }); };
  /** once per picture while a match runs */
  function tick(now) {
    const s = N.s; if (!s) return; if (link.state !== 'in') { N.away = true; return; } if (now - N.last > 500) { N.last = now; send({ t: 'a' }); } if (N.away) { if (N.live && now - N.asked > 700 && send({ t: 'back' })) N.asked = now; return; }
    const q = s.parcel(s.stall > 0); if (q) send({ ...q, r: Math.round(link.rtt) });
    if (host()) { if (link.lobby && N.live) N.roster.forEach((r, i) => { if (!r.bot && !link.here(r.id)) bot(i); }); if (N.owed.size) { const o = s.snapshot(); if (o) for (const p of N.owed) { N.owed.delete(p); if (!send({ t: 'snap', to: p, o })) continue; if (!s.p[p].human) { const f = s.frame + 40; s.special(f, p, null); send({ t: 'sp', f, id: p, bot: null }); } } } const f = Math.floor(s.sure / 60) * 60; if (f > (s.checked || 0) && s.dirty > f) { const v = s.look(f); if (v) { s.checked = f; send({ t: 'chk', f, v }); } } }
    else { for (const c of [...N.checks]) { const a = s.agree(c.f, c.v); if (a === null) continue; N.checks.splice(N.checks.indexOf(c), 1); if (!a) { N.repairs = (N.repairs || 0) + 1; s.lost = true; } } if (s.lost && now - N.asked > 700 && send({ t: 'need' })) N.asked = now; }
    if (s.stall > 90 && now - N.warned > 1000) { N.warned = now; const p = s.slowest(); if (p >= 0) send({ t: 'lost', p }); }
  }
  return Object.assign(N, { tick, drop,
    welcome(m) { const s = N.s; if (m && !(s && m.match === N.match)) { begin(m); N.live = N.away = true; } else if (m) N.away = true; else if (s) { drop(); on.lost(); } },
    lobby(l) { if (l.phase === 'lobby' && N.s) { const over = N.s.m.over; drop(); on.closed(over); } },
    message(m) {
      const s = N.s; if (m.t === 'start') { begin(m); return; } if (!s) return; if (m.t === 'go') N.live = true;
      else if (m.t === 'i') { s.remote(m.p, m.n, m.c); if (!N.away) N.ahead[m.p] = s.frame - (m.f + (link.rtt + (m.r || link.rtt)) / 2 * STEPS / 1000); }
      else if (m.t === 'sp') { s.special(m.f, m.id, m.bot); if (m.id === N.seat && m.bot !== null) N.away = true; }
      else if (m.t === 'snap') { s.restore(m.o); s.checked = m.o.f; N.checks = []; N.away = false; on.restored(); }
      else if (m.t === 'chk') { if (N.checks.push(m) > 8) N.checks.shift(); } else if (m.t === 'gone') bot(m.p); else if (m.t === 'need') N.owed.add(m.p); else if (m.t === 'back') { bot(m.p); N.owed.add(m.p); }
    },
    /** how fast this game should run so that nobody is far ahead */
    get speed() { const l = N.ahead.filter((v, i) => v !== undefined && N.s?.p[i]?.human); return l.length ? Math.max(0.9, Math.min(1.08, 1 - Math.max(...l) * 0.015)) : 1; } });
}
