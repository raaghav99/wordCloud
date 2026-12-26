// THE FAST LINE. Car reports go straight from player to player (WebRTC) on top of the way through the room.
// - The room always carries everything. This line only brings a report earlier; the first copy to arrive counts. Blocked, slow or lost: nobody notices, nothing waits.
// - One line per pair of players. The notes with which two players find each other go through the room; whoever has the smaller id calls, the other one answers.
// - DIRECT (device to device, no server between, costs nothing): tried by itself between every two players of a room (owner, 2026-12-26: no switch, all automatic).
//   Both games first say through the room that they can and may ({ p2p: 1 }); nothing is opened before both said so. It shows the two devices each other's internet address.
// - Everybody else: through a relay (TURN) that hides the address, if the room has one. Today it has none, so they use the room alone.
// - What arrives here was not checked by the room. So it is checked here, it only moves a drawn car, and the sender is the player at the other end of the line.
const OPEN_MS = 12000, RETRY = [4000, 20000, 90000], PING_MS = 1000, MAX_U = 105, KEEP = 15;
const STUN = [{ urls: ['stun:stun.cloudflare.com:3478', 'stun:stun.l.google.com:19302'] }], QUIET_MS = 5000;   // STUN only answers "this is your address from outside"; no game data goes there
export const FAST = { on: !/[?&]fast=0/.test(location.search) && typeof RTCPeerConnection === 'function', off: '', ways: null, direct: false, asked: 0, p2p: true, shut: false };   // p2p: this game may use direct lines; shut: the server switched every fast line off
const CHECK_MS = 8000, seen = new Map();   // how long the room says "checking" at most; when each player came
const yes = new Set(), told = new Set();   // who said yes to direct; whom we told that we do
const straight = id => FAST.p2p && !FAST.shut && yes.has(id);
const peers = new Map();   // id -> { id, pc, ch, open, tries, no, wait: [], pings: [], rtt, shift, timers }
let io = null, me = null, want = [], pingT = null; const early = new Map();   // early: calls that came before our own access to the relay

/** api: { send(o) to the room, state(id, list), clock() = ms since GO, race() = number of the running race or 0 } */
export function fastInit(api) { io = api; }
/** who is in the room now (called with every lobby message) */
export function fastRoom(id, ids) {
  if (!FAST.on || !io) return;
  if (me !== id) { fastStop(); me = id; }
  want = ids.filter(x => x !== me).slice(0, 7);
  for (const k of [...peers.keys(), ...early.keys(), ...yes, ...told]) if (!want.includes(k)) { drop(k); early.delete(k); yes.delete(k); told.delete(k); }
  for (const k of [...seen.keys()]) if (!want.includes(k)) seen.delete(k); for (const k of want) if (!seen.has(k)) seen.set(k, performance.now());
  if (!want.length) return;
  if (!FAST.ways || Date.now() - FAST.asked > 60 * 60e3) { if (Date.now() - FAST.asked > 60e3) { FAST.asked = Date.now(); io.send({ t: 'ice' }); } }   // access runs out after two hours: a new one in time
  if (FAST.p2p) for (const k of want) if (!told.has(k)) hello(k, true);
  for (const k of want) if (!peers.has(k) && me < k && (FAST.ways || straight(k))) call(k, 0);
}
/** direct lines on or off (always on in the game; the tests use it) */
export function fastDirect(on) {
  if (FAST.p2p === !!on) return; FAST.p2p = !!on; if (!me || !FAST.on) return;
  if (!on) { for (const k of told) hello(k, false); told.clear(); for (const [k, p] of [...peers]) if (p.p2p) drop(k); }
  fastRoom(me, want);
}
// ask: we are new here, tell us too whether you want it
function hello(id, ask) { if (FAST.p2p) told.add(id); if (io) io.send({ t: 'sig', to: id, d: JSON.stringify({ n: 0, p2p: FAST.p2p ? 1 : 0, ...(ask ? { ask: 1 } : {}) }) }); }
export function fastIce(m) {
  if (!FAST.on) return;
  FAST.shut = m.off === 'switched off'; if (FAST.shut) for (const k of [...peers.keys()]) drop(k);
  if (!Array.isArray(m.servers) || (!m.servers.length && !m.direct)) { FAST.off = String(m.off || 'none'); return; }
  FAST.off = ''; FAST.ways = m.servers; FAST.direct = m.direct === true && /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
  if (me) fastRoom(me, want);
  for (const [from, d] of early) { early.delete(from); fastSig(from, d); }
}
export function fastStop() { for (const k of [...peers.keys()]) drop(k); early.clear(); yes.clear(); told.clear(); seen.clear(); me = null; want = []; FAST.ways = null; FAST.asked = 0; clearInterval(pingT); pingT = null; }

function shut(p) { clearTimeout(p.openT); p.open = false; for (const x of [p.ch, p.pc]) if (x) { x.onclose = x.onopen = x.onmessage = x.onicecandidate = x.onconnectionstatechange = null; try { x.close(); } catch { /* closed already */ } } p.ch = p.pc = null; }
function drop(id) { const p = peers.get(id); if (!p) return; clearTimeout(p.againT); shut(p); peers.delete(id); }
function make(id, no, tries) {
  const old = peers.get(id); if (old) { clearTimeout(old.againT); shut(old); }
  const p = { id, no, tries, p2p: straight(id), open: false, wait: [], pings: [], rtt: null, shift: null, race: 0, openT: 0, againT: 0 }; peers.set(id, p);
  const pc = p.pc = new RTCPeerConnection({ iceServers: [...(p.p2p ? STUN : []), ...(FAST.ways || [])], iceTransportPolicy: p.p2p || FAST.direct ? 'all' : 'relay' });
  const ch = p.ch = pc.createDataChannel('car', { negotiated: true, id: 0, ordered: false, maxRetransmits: 0 });   // a late report is worthless: never sent twice, never waited for
  pc.onicecandidate = e => { if (e.candidate && e.candidate.candidate) note(p, { c: e.candidate.toJSON() }); };
  pc.onconnectionstatechange = () => { if (p.pc === pc && (pc.connectionState === 'failed' || pc.connectionState === 'closed')) lost(p); };
  ch.onopen = () => { clearTimeout(p.openT); p.open = true; p.since = p.last = performance.now(); for (const t of [0, 150, 300, 450]) setTimeout(() => ping(p), t); pingT ||= setInterval(() => { for (const q of peers.values()) ping(q); }, PING_MS); };
  ch.onclose = () => lost(p); ch.onmessage = e => heard(p, e.data);
  p.openT = setTimeout(() => { if (!p.open) lost(p); }, OPEN_MS);
  return p;
}
function lost(p) {   // no way through, or the line broke: try again a few times, then let it be
  if (peers.get(p.id) !== p) return;
  const tries = p.open && performance.now() - p.since > 10000 ? 0 : p.tries + 1; shut(p); p.tries = tries; p.rtt = null;
  if (me < p.id && tries <= RETRY.length) p.againT = setTimeout(() => { if (peers.get(p.id) === p && want.includes(p.id)) call(p.id, tries); }, RETRY[Math.max(0, tries - 1)]);
}
const note = (p, d) => { if (io) io.send({ t: 'sig', to: p.id, d: JSON.stringify({ n: p.no, ...d }) }); };
async function call(id, tries) {
  let p; try { p = make(id, Date.now() % 1e9, tries); await p.pc.setLocalDescription(await p.pc.createOffer()); if (p.pc) note(p, { o: p.pc.localDescription.sdp }); } catch { if (p) lost(p); }
}
/** a note from another player, brought by the room */
export async function fastSig(from, d) {
  if (!FAST.on || !me || typeof from !== 'string' || !want.includes(from)) return;
  let m; try { m = JSON.parse(d); } catch { return; } if (!m || typeof m !== 'object' || !Number.isFinite(m.n)) return;
  if (m.p2p === 1 || m.p2p === 0) return heardYes(from, m);
  let p = peers.get(from);
  try {
    if (typeof m.o === 'string') {   // they call
      if (me < from) return; if (!FAST.ways && !straight(from)) { early.set(from, d); return; }
      p = make(from, m.n, 0); await p.pc.setRemoteDescription({ type: 'offer', sdp: m.o }); await p.pc.setLocalDescription(await p.pc.createAnswer()); if (!p.pc) return;
      note(p, { a: p.pc.localDescription.sdp }); p.told = true; for (const c of p.wait.splice(0)) await p.pc.addIceCandidate(c);
      return;
    }
    if (!p || !p.pc || p.no !== m.n) return;   // from an older try
    if (typeof m.a === 'string') { if (!(me < from) || p.told) return; await p.pc.setRemoteDescription({ type: 'answer', sdp: m.a }); p.told = true; for (const c of p.wait.splice(0)) await p.pc.addIceCandidate(c); }
    else if (m.c && typeof m.c === 'object') { if (p.told) await p.pc.addIceCandidate(m.c); else if (p.wait.length < 30) p.wait.push(m.c); }
  } catch { if (p && peers.get(from) === p && !p.open) lost(p); }
}

function heardYes(from, m) {   // the other game may (or may not) use direct lines
  const p = peers.get(from);
  if (!m.p2p) { yes.delete(from); if (p && p.p2p) drop(from); return fastRoom(me, want); }
  yes.add(from); if (!FAST.p2p) return;
  if (m.ask) hello(from, false);
  if (me < from && straight(from) && (m.ask || !p || !p.p2p)) call(from, 0);   // (ask: their page is new, so an older line is dead)
}

// ---------- talking: [0, my time] ping, [1, that time, my clock since GO, my race] answer, [2, car report], [3, a bump between us two]
const put = (p, a) => { if (p.open && p.ch && p.ch.readyState === 'open' && p.ch.bufferedAmount < 4000) try { p.ch.send(JSON.stringify(a)); } catch { /* closing */ } };
const ping = p => put(p, [0, Math.round(performance.now() * 10) / 10]);
/** car: the numbers of one report, in the order of the room's 's' message without the id */
export function fastSend(car) { if (peers.size) for (const p of peers.values()) put(p, [2, ...car]); }
export function fastHit(id, a) { const p = peers.get(id); if (p) put(p, [3, ...a]); }
const ok = v => typeof v === 'number' && Number.isFinite(v), lim = (v, m) => Math.max(-m, Math.min(m, v));
function heard(p, raw) {
  if (typeof raw !== 'string' || raw.length > 400) return; let a; try { a = JSON.parse(raw); } catch { return; } if (!Array.isArray(a)) return;
  if (a[0] === 0 && ok(a[1])) return put(p, [1, a[1], Math.round(io.clock() * 10) / 10, io.race()]);
  if (a[0] === 1 && a.slice(1, 4).every(ok)) {   // how long there and back, and how far the two clocks are apart: the quickest of the last answers knows best
    const now = performance.now(), rtt = now - a[1]; if (rtt < 0 || rtt > 3000) return; p.last = now;
    if (p.race !== a[3]) { p.race = a[3]; p.pings = []; }
    p.pings.push({ rtt, shift: now - rtt / 2 - a[2] }); if (p.pings.length > KEEP) p.pings.shift();
    const best = p.pings.reduce((x, y) => y.rtt < x.rtt ? y : x); p.rtt = best.rtt; p.shift = best.shift; return;
  }
  if (a[0] === 3) return io.hit(p.id, a.slice(1));   // we two bumped (the room brings the same; the game takes the first)
  if (a[0] !== 2 || a.length !== 12) return; const c = a.slice(1); if (!c.every(ok)) return;   // x, z, h, vf, st, pg, lap, nitro, flags, vl, ts
  if (Math.abs(c[0]) > 1e4 || Math.abs(c[1]) > 1e4 || Math.abs(c[3]) > MAX_U * 2 || c[6] < 0 || c[6] > 4) return;
  c[3] = lim(c[3], MAX_U); c[4] = lim(c[4], 1); c[7] = c[7] ? 1 : 0; c[8] = c[8] & 15; c[9] = lim(c[9], MAX_U); io.state(p.id, c);
}
/** our clock minus theirs (both count from GO), measured on the fast line in this race; null = not known */
export const fastShift = (id, race) => { const p = peers.get(id); return p && p.shift !== null && p.race === race ? p.shift : null; };
/** for the small line in the room: how many friends are on the fast line (and answered lately), the slowest one there and back, how many said yes to direct, and whether the best way is still being looked for */
export function fastState() { let n = 0, ms = 0, direct = 0; const now = performance.now(), good = p => p && p.open && now - p.last < QUIET_MS; for (const p of peers.values()) if (good(p)) { n++; if (p.p2p) direct++; ms = Math.max(ms, p.rtt || 0); } return { n, direct, of: want.length, yes: yes.size, checking: FAST.on && !FAST.shut && want.some(k => now - seen.get(k) < CHECK_MS && !(good(peers.get(k)) && peers.get(k).rtt !== null)), ms: Math.round(ms), off: FAST.on ? FAST.off : 'not here' }; }
