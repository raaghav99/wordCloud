// The fast line: an extra copy of the button presses goes straight from player to player (WebRTC, no relay). The room carries everything as well,
// so a blocked or lost fast line changes nothing but the delay: nobody waits for it. Each packet says what has arrived and carries everything the friend does not have yet. The same file in Sky Brawl and Brawl Arena (rooms/tests/shared.test.mjs).
export const COPIES = 60; const TRIES = [4000, 20_000, 90_000], OPEN = 10_000, LONG = 900, FULL = 4096, int = (v, a, b) => Number.isInteger(v) && v >= a && v <= b;
/** send = word to the room; onpress(id, match, frame, first, codes, delay in ms); have(id) = the last step of this friend that is here, or -1 */
export function createFast({ send, onpress, have = () => -1, RTC = globalThis.RTCPeerConnection, now = () => performance.now() }) {
  const P = new Map(); let ice = null, asked = 0, ids = [], me = null, early = []; const stop = p => { clearTimeout(p.timer); const { pc, ch } = p; p.pc = p.ch = null; p.wait = []; p.up = false; if (ch) ch.onclose = ch.onopen = ch.onmessage = null; if (pc) { pc.onicecandidate = pc.onconnectionstatechange = pc.ondatachannel = null; try { pc.close(); } catch { /* closed */ } } };
  const say = (p, d) => send({ t: 'rtc', to: p.id, d }), later = (p, ms, f) => { clearTimeout(p.timer); p.timer = setTimeout(() => { if (P.get(p.id) === p) f(); }, ms); };
  /** the one who came first calls; the other asks for a call when none comes */
  function lost(p) { const was = p.up; stop(p); if (was) p.tries = 0; const t = TRIES[p.tries++]; if (t) later(p, t, () => p.calls ? call(p) : (say(p, { hi: 1 }), later(p, OPEN, () => lost(p)))); }
  function line(p, k) {
    stop(p); p.k = k; const pc = p.pc = new RTC({ iceServers: ice.servers, iceTransportPolicy: 'all' }); later(p, OPEN, () => { if (!p.up) lost(p); });
    pc.onicecandidate = e => { if (e.candidate && p.pc === pc) say(p, { k, ice: e.candidate.toJSON() }); }; pc.onconnectionstatechange = () => { if (p.pc === pc && pc.connectionState === 'failed') lost(p); }; return pc;
  }
  function channel(p, ch) { p.ch = ch; ch.onopen = () => { if (p.ch !== ch) return; clearTimeout(p.timer); Object.assign(p, { up: true, rtt: 0, got: -1, match: -1, their: -1, at: 0, last: 0, left: 120, tick: now() }); }; ch.onclose = () => { if (p.ch === ch) lost(p); }; ch.onmessage = e => take(p, e.data); if (ch.readyState === 'open') ch.onopen(); }
  async function call(p) { const k = 1 + Math.floor(Math.random() * 1e9), pc = line(p, k); channel(p, pc.createDataChannel('p', { ordered: false, maxRetransmits: 0 })); try { await pc.setLocalDescription(await pc.createOffer()); if (p.pc === pc) say(p, { k, sdp: pc.localDescription.sdp }); } catch { if (p.pc === pc) lost(p); } }
  async function answer(p, d) { const pc = line(p, d.k); pc.ondatachannel = e => { if (p.pc === pc) channel(p, e.channel); }; try { await pc.setRemoteDescription({ type: 'offer', sdp: d.sdp }); await pc.setLocalDescription(await pc.createAnswer()); if (p.pc !== pc) return; say(p, { k: d.k, sdp: pc.localDescription.sdp }); await flush(p, pc); } catch { if (p.pc === pc) lost(p); } }
  const flush = async (p, pc) => { for (const c of p.wait.splice(0)) if (p.pc === pc) await pc.addIceCandidate(c).catch(() => {}); };
  async function signal(id, d) {
    const p = P.get(id); if (!d) return; if (!p || !ice?.servers) { if (!ice && early.length < 80) early.push([id, d]); return; } /* a call that comes before we may answer waits: thrown away, the next one would come many seconds later */ if (d.hi) { if (p.calls && !(p.up && now() - p.last < 3000)) { p.tries = 0; call(p); } return; }
    if (typeof d.sdp === 'string') { if (!p.calls) { p.tries = 0; await answer(p, d); } else if (d.k === p.k && p.pc) { const pc = p.pc; try { await pc.setRemoteDescription({ type: 'answer', sdp: d.sdp }); await flush(p, pc); } catch { if (p.pc === pc) lost(p); } } }
    else if (d.ice && d.k === p.k && p.pc) { if (p.pc.remoteDescription) p.pc.addIceCandidate(d.ice).catch(() => {}); else if (p.wait.length < 40) p.wait.push(d.ice); }
  }
  function sync() {
    for (const [id, p] of P) if (!ids.includes(id) || !ids.includes(me)) { stop(p); P.delete(id); } if (!ids.includes(me) || ids.length < 2 || !RTC) return; const n = now(); if (ice && n > ice.till) { ice = null; asked = 0; } if (!ice && (!asked || n - asked > 60_000)) { if (send({ t: 'ice' })) asked = n; } if (!ice?.servers) return;
    for (const id of ids) if (id !== me && !P.has(id)) { const p = { id, calls: ids.indexOf(me) < ids.indexOf(id), tries: 0, wait: [], up: false, timer: 0, pc: null, ch: null }; P.set(id, p); if (p.calls) call(p); else later(p, OPEN, () => { if (!p.up) { p.tries = 1; say(p, { hi: 1 }); later(p, OPEN, () => lost(p)); } }); }
    if (early.length) (async () => { for (const [id, d] of early.splice(0)) signal(id, d); })();
  }
  /** nothing that arrives is trusted: size, amount, whole numbers; who it is from is known by the line */
  function take(p, s) {
    const n = now(); p.left = Math.min(120, p.left + (n - p.tick) / 1000 * 90); p.tick = n; if (p.left < 1 || typeof s !== 'string' || s.length > LONG) return; p.left--; let m; try { m = JSON.parse(s); } catch { return; }
    if (!Array.isArray(m) || m.length < 7 || m.length > 6 + COPIES || !m.every(Number.isInteger)) return; const [match, f, first, stamp, echo, got, ...c] = m; if (!int(got, -1, 1e6) || !int(f, 0, 1e6) || !int(first, 0, 1e6) || !c.every(v => int(v, 0, 2 ** 30 - 1))) return;
    if (echo >= 0) { const r = n - echo; if (r >= 0 && r < 5000) p.rtt = p.rtt ? p.rtt + (r - p.rtt) * 0.15 : r; } if (stamp > p.their) { p.their = stamp; p.at = n; } if (match !== p.match) { p.match = match; p.got = got; } else if (got > p.got) p.got = got; p.last = n; onpress(p.id, match, f, first, c, p.rtt / 2);
  }
  return {
    /** who is in the room now, in the order they came */
    room(list, mine) { ids = list; me = mine; sync(); }, get up() { return [...P.values()].filter(p => p.up).map(p => p.id); },
    message(m) { if (m.t === 'ice') { ice = { servers: Array.isArray(m.servers) ? m.servers : null, direct: !!m.direct }; ice.till = now() + 3 * 3600e3; sync(); } else if (m.t === 'rtc') signal(m.from, m.d); },
    /** my presses up to step last; tail(k) gives the newest k of them. Every friend gets what they do not have yet, at least the newest three */
    press(match, f, last, tail) { const n = now(); for (const p of P.values()) if (p.up && p.ch.readyState === 'open' && p.ch.bufferedAmount < FULL) { const t = tail(Math.max(3, Math.min(COPIES, last - (p.match === match ? p.got : -1)))), h = have(p.id); try { if (t.c.length) p.ch.send(JSON.stringify([match, f, t.n, Math.round(n), p.their < 0 ? -1 : Math.round(p.their + n - p.at), h < 1e6 ? h : -1, ...t.c])); } catch { /* closing */ } } },
    /** delay to this friend in ms, or null when nothing came by the fast line for a second */
    delay(id) { const p = P.get(id); return p?.up && p.rtt && now() - p.last < 1000 ? p.rtt / 2 : null; }, close() { for (const p of P.values()) stop(p); P.clear(); ids = []; early = []; } };
}
