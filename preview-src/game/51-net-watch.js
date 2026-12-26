// ---------- a slow network: say so, and keep count of what made a friend's car jump, us or the network ----------
const SLOW_MS = 200, JUMP_U = 5;   // a ping over this is slow; a friend's car drawn further off than this is a jump one can see
const NW = { t: 0, told: -1e9, tells: 0, race: 0, slowT: 0, pings: [], my_net: 0, friend: 0, my_device: 0, game: 0, quiet: 0, hungAt: -1e9, netAt: -1e9 };
// whose network is slow right now: { who: 'me' or the friend's id, ms } or null. ping: there and back to the room; waits: how long an answer is overdue; far: friends with the seconds their reports take (one way)
function slowNet({ ping, waits, far, direct }) {
  if (waits > 1200) return { who: 'me', ms: Math.round(waits) };
  if (ping > SLOW_MS && !direct) return { who: 'me', ms: Math.round(ping) };   // (every friend on a good line straight to us: the way to the room does not matter)
  const f = far.filter(f => f.lag * 1000 - ping / 2 > SLOW_MS / 2 && f.lag * 1000 > SLOW_MS * 0.8 || f.quiet > 1200).sort((a, b) => b.lag - a.lag)[0];
  return f ? { who: f.id, ms: Math.round(Math.max(f.lag * 1000, f.quiet > 1200 ? f.quiet : 0)) } : null;
}
function netWatch() {
  if (!mp.on) { NW.slowT = 0; return; }
  const now = performance.now(), ping = mpPing(), waits = mpWaits(), F = fastState(), racing = mp.inRace && state.mode === 'racing', far = [];
  if (racing && ping) NW.pings.push(ping);
  if (racing) for (const [id, o] of remotes) if (o.racing && !o.finished && !o.away && o.snaps.length && !o.snaps[0].grid) far.push({ id, lag: o.lag || 0, quiet: now - (o.lastArr || now) });
  const s = document.hidden ? null : slowNet({ ping, waits, far, direct: F.of > 0 && F.direct === F.of && !far.some(f => f.lag > 0.12) });
  if (s && s.who === 'me') NW.netAt = now;
  NW.slowT = s ? NW.slowT + 1 : 0; if (NW.slowT < 3 || now - NW.told < 60000) return;   // three seconds in a row, once a minute
  NW.told = now; const me = s.who === 'me';
  if (racing && NW.tells++ < 3) flashWarn(me ? `📶 Slow network detected: ${s.ms} ms` : `📶 Slow network: ${racerName(s.who)}`, 3500, true);
  logEvent('net_slow', { who: me ? 'me' : 'friend', ms: s.ms, ping: Math.round(ping), racing, friends: F.of, direct: F.direct }, 30000);
}
setInterval(netWatch, 1000);
// a friend's car was drawn far from where it belongs: whose fault? 'game' means ours: there the log says what was going on
function netJump(o, off, now) {
  if (off < JUMP_U) { if (off < 2) o.jumping = false; return; } if (o.jumping || !o.racing || state.mode !== 'racing' || o.snaps[0].grid) return; o.jumping = true;
  const why = now - NW.hungAt < 2000 ? 'my_device' : now - NW.netAt < 3000 || mpWaits() > 700 ? 'my_net' : now - (o.gapAt ?? -1e9) < 2000 || (o.lag || 0) > 0.2 ? 'friend' : 'game'; NW[why]++;
  if (why === 'game') logEvent('car_jump', { off: Math.round(off), kmh: Math.round(Math.hypot(o.r.vx || 0, o.r.vz || 0, o.snaps.at(-1).vf) * 3.6), bump: o.touch > 0 || now - (o.hitAt ?? -1e9) < 1500, ping: Math.round(mpPing()), lag: Math.round((o.lag || 0) * 1000), direct: fastState().direct }, 10000);
}
// one line for each race: how the network was, and what the jumps came from
function netReport() {
  if (NW.race === mp.raceId || !NW.pings.length) return; NW.race = mp.raceId; const p = [...NW.pings].sort((a, b) => a - b), F = fastState(), n = { my_net: NW.my_net, friend: NW.friend, my_device: NW.my_device, game: NW.game }, top = Object.entries(n).sort((a, b) => b[1] - a[1])[0];
  logEvent('net_race', { ping: Math.round(p[p.length >> 1]), pingMax: Math.round(p.at(-1)), friends: F.of, direct: F.direct, ...n, quiet: Math.round(NW.quiet), why: top[1] ? top[0] : 'smooth' });
}
function netReset() { Object.assign(NW, { pings: [], my_net: 0, friend: 0, my_device: 0, game: 0, quiet: 0, tells: 0, hungAt: -1e9, race: 0 }); }
addEventListener('pagehide', () => { if (mp.inRace) netReport(); });
