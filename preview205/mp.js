// Online multiplayer: lobby UI + WebSocket client. The game (game.js) gives callbacks in initMP(); this module never touches
// the 3D scene. Server: server/room.js (one Cloudflare Durable Object per room code, reached at /room/<CODE>).
import { fastInit, fastHit, fastRoom, fastIce, fastSig, fastStop, fastState } from './fast.js?v=546';
export const mp = { wantRoom: false, on: false, ws: null, id: null, key: null, slot: 0, code: '', lobby: null, inRace: false, raceId: 0, racers: [], error: '', reconnecting: false, quitRace: 0, ready: false };
let lastRx = 0, checkT = null, busy = false;
// how long a message takes to the server and back (ms): the best of the last ten answers, so a busy moment does not count
let pings = [], rtts = [], fair = [], rttT = null;
// did this page stand still (loading, a very busy device)? An answer that had to wait for that says nothing about the network
const STOOD_MS = 250; let beatAt = 0, stoodAt = -1e9, beatT = null;
const beat = () => { const now = performance.now(); if (now - beatAt > STOOD_MS) stoodAt = now; beatAt = now; };
export const mpRtt = () => rtts.length ? Math.min(...rtts) : 0;
/** the usual ping of the last ten seconds, and how long an answer is overdue (ms) */
export const mpPing = () => { const l = fair.slice(-5).sort((a, b) => a - b); return l.length ? l[l.length >> 1] : 0; };
export const mpWaits = () => mp.on && pings.length ? performance.now() - Math.max(pings[0], stoodAt) : 0;
const ping = ws => { if (ws.readyState === 1) { pings.push(performance.now()); ws.send('ping'); } };
const pong = () => { const t = pings.shift(); if (t === undefined) return; beat(); const ms = performance.now() - t; rtts.push(ms); if (rtts.length > 10) rtts.shift(); if (stoodAt <= t) { fair.push(ms); if (fair.length > 10) fair.shift(); } };
let api = null, pingT = null, wantOpen = false, retryT = null, retryN = 0;
const RETRY_MS = [500, 1000, 2000, 3000, 4000, 5000, 5000, 5000];   // about 25 s of reconnect attempts after a drop
const seatKey = code => 'sr:seat:' + code;
const $ = id => document.getElementById(id);
const out = { id: null, till: 0 };   // the player whose Remove was tapped once
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const fmtT = t => (t == null ? 'DNF' : `${Math.floor(t / 60)}:${(t % 60).toFixed(3).padStart(6, '0')}`);
const ord = n => n + (['th', 'st', 'nd', 'rd'][(n % 100 > 10 && n % 100 < 14) ? 0 : n % 10] || 'th');
const newCode = () => { const a = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; let s = ''; for (let i = 0; i < 5; i++) s += a[Math.floor(Math.random() * a.length)]; return s; };
// The doors to the rooms: the first one is reached in Delhi from India; if it does not answer, the next one leads to the same rooms.
const HOME = /^(localhost|127\.0\.0\.1)$/.test(location.hostname) && !/[?&]doors=1/.test(location.search);
const DOORS = HOME ? [location.host] : ['sculta-gate.pages.dev', 'sculta-rooms.temp66081.workers.dev'];
let door = 0;
export const wsUrl = code => `${HOME && location.protocol !== 'https:' ? 'ws' : 'wss'}://${DOORS[door % DOORS.length]}/room/${code}?v=3`;   // v=3: rooms with a Ready button, of this build only (server/worker.js)
const tab = Math.random().toString(36).slice(2);
const bc = typeof BroadcastChannel === 'function' ? new BroadcastChannel('sr:seats') : null;   // two tabs of one browser must not fight over one seat
if (bc) bc.onmessage = e => { if (e.data.ask && mp.id && e.data.ask === mp.id && (mp.on || mp.reconnecting)) bc.postMessage({ taken: mp.id, to: e.data.tab }); };
const seatTaken = id => new Promise(ok => {
  if (!bc) return ok(false);
  const h = e => { if (e.data.taken === id && e.data.to === tab) done(true); }, done = v => { clearTimeout(t); bc.removeEventListener('message', h); ok(v); }, t = setTimeout(() => done(false), 900);
  bc.addEventListener('message', h); bc.postMessage({ ask: id, tab });
});
function loadSeat(code) {
  for (const st of ['sessionStorage', 'localStorage']) try { const s = JSON.parse(window[st].getItem(seatKey(code)) || 'null'); if (s && s.id && s.key && !(Date.now() - s.at > 6e5)) return s; } catch { /* blocked storage */ }
  return null;
}
// a mark for this device that is different in every room: a room can keep out a removed player, and nothing can be followed from one room to the next
const mark = code => { let k = window.SCULTA_DEV; try { if (!k) { k = localStorage.getItem('sr:dev'); if (!k) localStorage.setItem('sr:dev', k = Math.random().toString(36).slice(2, 12) + Math.random().toString(36).slice(2, 12)); } } catch { return undefined; } let a = 7, b = 11; for (const c of k + code) { a = Math.imul(a ^ c.charCodeAt(0), 0x01000193) >>> 0; b = Math.imul(b + c.charCodeAt(0), 0x85ebca6b) >>> 0; b ^= b >>> 13; } return a.toString(16).padStart(8, '0') + (b >>> 0).toString(16).padStart(8, '0'); };
function saveSeat(code, s) { for (const st of ['sessionStorage', 'localStorage']) try { if (s) window[st].setItem(seatKey(code), JSON.stringify({ ...s, at: Date.now() })); else window[st].removeItem(seatKey(code)); } catch { /* blocked storage */ } }

export function mpSend(o) {
  if (mp.ws && mp.ws.readyState === 1) mp.ws.send(JSON.stringify(o));
  else if (o.t === 'finish') mp.pendingFinish = o;   // connection is down: send it as soon as we are back
}
// QR code of the invite link (qrcode-generator, MIT): any phone camera can scan it to join the room.
let qrLib = null, qrFor = '';
async function drawQR(url) {
  const cv = $('mpqr'); if (!cv || qrFor === url) return; qrFor = url;
  try {
    if (!qrLib) qrLib = (await import('../preview202/vendor/qr/qrcode.mjs')).default;
    const q = qrLib(0, 'M'); q.addData(url); q.make();
    const n = q.getModuleCount(), px = Math.max(1, Math.floor(132 / (n + 2))), size = px * (n + 2); cv.width = cv.height = size;
    const x = cv.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, size, size); x.fillStyle = '#000';
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) x.fillRect((c + 1) * px, (r + 1) * px, px, px);
  } catch { $('mpqr').style.display = 'none'; }
}
export const isHost = () => !!(mp.lobby && mp.lobby.host === mp.id);

export function initMP(callbacks) {
  api = callbacks;
  $('mpgocreate').onclick = () => setStep('create'); $('mpgojoin').onclick = () => setStep('join'); $('mpstepback').onclick = () => setStep('pick');
  $('mpclose').onclick = () => { showPanel(false); api.closed(); };
  $('mpgarage').onclick = () => api.garage();
  $('mpnewcode').addEventListener('keydown', e => { if (e.key === 'Enter') $('mpcreate').click(); e.stopPropagation(); });
  $('mpcreate').onclick = () => {
    const c = $('mpnewcode').value.trim().toUpperCase();
    if (c && !/^[A-Z0-9]{3,12}$/.test(c)) return setMsg('A room name has 3 to 12 letters or digits. Leave it empty and we make one for you');
    join(c || newCode(), null, true);
  };
  $('mpjoinbtn').onclick = () => { if (!$('mpname').value.trim()) { setMsg('Type your name first'); $('mpname').focus(); return; } const c = $('mpcode').value.trim().toUpperCase(); if (/^[A-Z0-9]{3,12}$/.test(c)) join(c); else setMsg('Type the room code from your friend: 3 to 12 letters or digits'); };
  $('mpcode').addEventListener('keydown', e => { if (e.key === 'Enter') $('mpjoinbtn').click(); e.stopPropagation(); });
  $('mpname').addEventListener('keydown', e => { if (e.key === 'Enter') { const st = $('mpjoin').dataset.step; if (st === 'join' && !$('mpcode').value.trim()) $('mpcode').focus(); else $(st === 'create' ? 'mpcreate' : 'mpjoinbtn').click(); } e.stopPropagation(); });
  try { $('mpname').value = localStorage.getItem('sr:mpname') || ''; } catch { /* blocked storage */ }
  $('mpready').onclick = () => setReady(!mp.ready);
  $('mpnyes').onclick = () => { nudge(null); if (api.inGarage()) api.leaveGarage(); setReady(true); };   // (out of the garage: the chosen car is kept)
  $('mpnno').onclick = () => nudge(null);
  fastInit({ send: mpSend, hit: (id, a) => { if (mp.inRace) api.hit(id, a); }, state: (id, car) => { if (mp.inRace) api.states([[id, ...car]]); }, clock: () => api.clock(), race: () => mp.inRace ? mp.raceId : 0 });
  setInterval(netLine, 500);
  $('mpstart').onclick = () => { wantStart = Date.now(); mpSend({ t: 'start', track: +$('mptrack').value }); check(); };   // (check: is the connection really alive? if not, reconnect and press Start again, see 'lobby')
  $('mptrack').onchange = () => mpSend({ t: 'track', track: +$('mptrack').value });
  $('mpback').onclick = () => { mp.quitRace = 0; mpSend({ t: 'rejoin' }); };
  $('mpend').onclick = () => mpSend({ t: 'abort' });
  $('mpleave').onclick = () => { const c = mp.code; leave(); $('mpcode').value = c; showPanel(true, 'join'); };   // out of the room, but one tap from coming back
  for (const ev of ['visibilitychange', 'pageshow', 'online']) (ev === 'visibilitychange' ? document : window).addEventListener(ev, () => { if (!document.hidden) wake(); });
  $('mpcopy').onclick = async () => { const url = `${location.origin}${location.pathname}?room=${mp.code}`; try { await navigator.clipboard.writeText(url); setMsg('Link copied. Send it to your friends'); } catch { setMsg(url); } };
  $('mp').addEventListener('pointerdown', e => e.stopPropagation());
  const q = new URLSearchParams(location.search).get('room');
  if (q && /^[A-Za-z0-9]{3,12}$/.test(q)) { $('mpcode').value = q.toUpperCase(); mp.wantRoom = true; $('mpinvcode').textContent = q.toUpperCase(); showPanel(true, 'invite'); if ($('mpname').value.trim()) join(q.toUpperCase()); else $('mpname').focus({ preventScroll: true }); }   // an invite link: only your name is missing
}
// create or join first, then only the fields for that; an invite link asks for the name alone
const TITLES = { pick: 'Race your friends', create: 'Create a room', join: 'Join a room', invite: 'Join the race' };
function setStep(st) { $('mpjoin').dataset.step = st; $('mptitle').textContent = TITLES[st]; setMsg(''); if (st === 'create' || st === 'join') { const n = $('mpname'), e = st === 'join' && n.value.trim() ? $('mpcode') : n; e.focus({ preventScroll: true }); } }
export function showPanel(open, step) {
  if (open && step) setStep(step);
  wantOpen = open; $('mp').style.display = open ? 'flex' : 'none';
  render();
}
function setMsg(t) { mp.error = t; const e = $('mpmsg'); if (e) e.textContent = t; }

// Phones cut the connection without telling the page (locked screen, another app). Ask for a sign of life; none in 4 s = gone.
function wake() {
  if (mp.reconnecting && !mp.on) { retryN = 0; clearTimeout(retryT); if (!mp.ws) join(mp.code, { id: mp.id, key: mp.key }); return; }
  check();
}
function check() {
  const ws = mp.ws; if (!ws || !mp.on || checkT) return;
  const t = performance.now(); try { ping(ws); } catch { /* closed */ }
  checkT = setTimeout(() => { checkT = null; if (mp.ws === ws && mp.on && lastRx < t) { const f = ws.onclose; ws.onclose = null; try { ws.close(); } catch { /* ignore */ } if (f) f({ code: 1006 }); } }, 4000);
}
// ---------- Ready: everybody presses it, then the host starts. Going into the garage takes it back until you come out
export function setReady(on) { mp.ready = on; sayReady(); render(); }
const sayReady = () => { if (mp.lobby && !mp.inRace) mpSend({ t: 'rdy', on: mp.ready && !api.inGarage(), garage: api.inGarage() }); };
export const mpGarage = () => sayReady();   // the garage was opened or closed
function nudge(m) {   // the friendly note for whoever is not ready: over everything, also in the garage
  const e = $('mpnudge'); if (!m) { e.hidden = true; return; }
  if (mp.inRace || mp.ready && !api.inGarage()) return;
  $('mpntext').textContent = m.n > 1 ? 'Everyone is waiting for you' : 'Your friends want to start';
  $('mpnmore').textContent = api.inGarage() ? 'Your car is saved when you press Ready.' : 'Press Ready and the race can begin.';
  e.hidden = false; $('mpnyes').focus({ preventScroll: true }); api.ding();
}
function told(who) {   // to the host: who is not ready, and whether they were asked just now
  const now = who.filter(w => w.told), old = who.filter(w => !w.told), names = l => l.map(w => w.name).join(', ').replace(/, ([^,]*)$/, ' and $1'), is = l => l.length > 1 ? 'are' : 'is';
  const a = [now.length && `${names(now)} ${is(now)} not ready yet. We asked ${now.length > 1 ? 'them' : now[0].name} to press Ready.`, old.length && `${names(old)} already ${old.length > 1 ? 'know' : 'knows'} that you are waiting. You can ask again in ${Math.max(...old.map(w => w.in))} s.`];
  waitTxt = a.filter(Boolean).join(' '); clearTimeout(waitT); waitT = setTimeout(() => { waitTxt = ''; render(); }, 12000); render();
}
/** tell one player that our two cars bumped: through the room, and on the fast line if there is one */
export const mpHit = (id, a) => { fastHit(id, a); mpSend({ t: 'sig', to: id, d: JSON.stringify({ n: 0, hit: a }) }); };
let waitTxt = '', waitT = null;
// the small line under the players: which way the game found to the friends. It looks by itself while everybody gets ready, and nobody waits for it: the race can start at any time
const netLine = () => {
  const e = $('mpnet'); if (!e || !mp.lobby || !mp.on || $('mp').style.display === 'none') return; const f = fastState(), room = Math.round(mpRtt()), friends = mp.lobby.players.length - 1;
  const t = friends < 1 ? `Connection ${room} ms` : f.checking ? 'Checking for the best connection…' : f.n === friends ? `Best connection: ${f.direct ? 'direct' : 'fast line'}, ${f.ms} ms` : f.n ? `Best connection: direct with ${f.n} of ${friends} friends, server for the rest, ${room} ms` : `Best connection: server, ${room} ms`;
  const slow = mpPing() > 200 && !(f.n === friends && friends > 0 && !f.checking) ? Math.round(mpPing()) : 0, T = slow ? `📶 Slow network detected: ${slow} ms. Your friends' cars may jump` : t;
  if (e.textContent !== T) e.textContent = T; e.classList.toggle('busy', !slow && friends > 0 && f.checking); e.classList.toggle('slow', !!slow);
};
async function join(code, resume = null, create = false, doorsLeft = DOORS.length - 1) {
  const name = $('mpname').value.trim().slice(0, 16) || (resume && resume.name) || '';
  if (!name) { setMsg('Type your name first'); $('mpname').focus(); return; }
  try { localStorage.setItem('sr:mpname', name); } catch { /* private mode */ }
  setMsg('');   // forget an old error: only a reason from THIS connection may replace the generic 'Disconnected' text
  if (!resume) {   // a fresh join; the seat saved for this room (after a reload, or the link opened again) lets us take our place back
    if (busy) return;   // a second tap while connecting
    if (mp.on && mp.lobby && mp.code === code) { showPanel(true); return; }
    const s = loadSeat(code); if (s) { busy = true; if (!(await seatTaken(s.id))) resume = s; busy = false; }
  }
  if (mp.ws) { const old = mp.ws; mp.ws = null; mp.on = false; try { old.close(); } catch { /* ignore */ } }
  clearTimeout(retryT);
  if (!mp.reconnecting) setMsg('Connecting…');
  let ws;
  try { ws = new WebSocket(wsUrl(code)); } catch { setMsg('Online play is not available on this server'); return; }
  mp.ws = ws; mp.code = code;
  if (!mp.reconnecting) { mp.id = null; mp.lobby = null; }
  let opened = false; const other = () => { if (opened || mp.ws !== ws) return false; door++; if (doorsLeft < 1 || mp.reconnecting) return false; clearTimeout(openT); ws.onclose = null; try { ws.close(); } catch { /* ignore */ } mp.ws = null; join(code, resume || { none: 1 }, create, doorsLeft - 1); return true; };   // this door is shut: the next one, without a word
  const openT = setTimeout(() => { if (mp.ws === ws && ws.readyState === 0) { if (other()) return; const f = ws.onclose; ws.onclose = null; try { ws.close(); } catch { /* ignore */ } setMsg('The race server does not answer. Check your internet and tap Join again.'); f({ code: 1006 }); } }, doorsLeft ? 5000 : 8000);
  ws.onopen = () => {
    opened = true; clearTimeout(openT); lastRx = performance.now();
    if (mp.ws !== ws) return;
    mp.on = true; if (!mp.reconnecting) setMsg('');
    ws.send(JSON.stringify({ t: 'join', v: 3, dev: mark(code), maps: 10, create, name, paint: api.paint(), look: api.look(), ...(resume && resume.id ? { resume: { id: resume.id, key: resume.key } } : {}) }));
    history.replaceState(null, '', `${location.pathname}?room=${code}${location.hash}`);
    pings = []; rtts = []; fair = []; beatAt = performance.now(); clearInterval(beatT); beatT = setInterval(() => { if (mp.ws === ws) beat(); else clearInterval(beatT); }, 100); clearInterval(rttT); for (const t of [100, 400, 700, 1000]) setTimeout(() => { if (mp.ws === ws) ping(ws); }, t); rttT = setInterval(() => { if (mp.ws === ws) ping(ws); else clearInterval(rttT); }, 2000);
    clearInterval(pingT); pingT = setInterval(() => { check(); if (mp.id && mp.key) saveSeat(code, { id: mp.id, key: mp.key }); }, 8000);   // (the saved seat stays fresh: it ran out 10 minutes after joining, and a reload then made you a new player)
  };
  ws.onmessage = ev => { lastRx = performance.now(); if (mp.ws !== ws) return; if (ev.data === 'pong') return pong(); let m; try { m = JSON.parse(ev.data); } catch { return; } onMsg(m); };
  ws.onerror = () => { if (!mp.on && !mp.reconnecting && !doorsLeft) setMsg('Could not reach the race server. Online play needs the Cloudflare server (it does not work on a plain static host).'); };
  ws.onclose = ev => {
    if (other()) return;
    clearTimeout(openT);
    if (mp.ws !== ws) return;
    const was = mp.on || mp.reconnecting; mp.on = false; mp.ws = null; clearInterval(pingT);
    if (!was) return;
    if (ev && ev.code === 4003) return giveUp(mp.error || 'The host removed you from this room.');
    if (ev && ev.code === 4001) return giveUp('This seat was opened in another tab or window, so it closed here.');
    if (!mp.reconnecting) { lostAt = Date.now(); if (api.event) api.event('connection_lost', { code: ev && ev.code }); }
    // in a race: drive on and keep trying for 3 minutes (giving up after 25 s threw you out of the race at full speed)
    if (mp.id && (retryN < RETRY_MS.length || (mp.inRace && Date.now() - lostAt < 180000))) {   // dropped: keep the race going and quietly reconnect to the same seat
      mp.reconnecting = true; render(); api.connection(false);
      const seat = { id: mp.id, key: mp.key, name };
      retryT = setTimeout(() => { if (mp.reconnecting) join(code, seat); }, RETRY_MS[Math.min(retryN++, RETRY_MS.length - 1)]);
      return;
    }
    giveUp(mp.error || 'Disconnected from the room.');   // (a reason from the server, e.g. "Room is full", wins over the generic text)
  };
}
let lostAt = 0, wantStart = 0;
/** ms since the server last said anything */
export const mpQuiet = () => Math.round(performance.now() - lastRx);
function giveUp(text) {
  fastStop(); nudge(null); mp.ready = false;
  if (api.event) api.event('room_lost', { why: String(text).slice(0, 80) });
  mp.reconnecting = false; retryN = 0; clearTimeout(retryT);
  $('mpcode').value = mp.code;
  api.left(); setMsg(text); mp.inRace = false; mp.lobby = null; mp.id = null; showPanel(true);
}
export function mpLeave() { leave(); }
/** out of the running race, back to the room: wait there for friends or for the next race */
export function mpLeaveRace() {
  if (!mp.inRace) return;
  mpSend({ t: 'quit' }); mp.quitRace = mp.raceId; mp.inRace = false; mp.pendingFinish = null;
  api.raceLeft(); setMsg(''); showPanel(true);
}
function leave() {
  const ws = mp.ws;
  saveSeat(mp.code, mp.id && mp.key && mp.lobby && mp.lobby.phase === 'racing' ? { id: mp.id, key: mp.key } : null);   // left during a race: the seat stays, so Join puts you back into it
  fastStop(); nudge(null); mp.ready = false; waitTxt = '';
  mp.on = false; mp.ws = null; mp.inRace = false; mp.lobby = null; mp.id = null; mp.key = null; mp.reconnecting = false; mp.quitRace = 0; retryN = 0;
  clearInterval(pingT); clearTimeout(checkT); checkT = null; clearTimeout(retryT);
  if (ws) { try { if (ws.readyState === 1) ws.send(JSON.stringify({ t: 'bye' })); ws.close(); } catch { /* ignore */ } }
  history.replaceState(null, '', location.pathname + location.hash);
  api.left(); setMsg(''); showPanel(false);
}
/** host only: end the running race for everyone (the room then sends the results) */
export function mpAbort() { if (isHost() && mp.inRace) mpSend({ t: 'abort' }); }

function onMsg(m) {
  switch (m.t) {
    case 'welcome': {
      const back = mp.reconnecting; mp.reconnecting = false; retryN = 0;
      mp.id = m.id; mp.key = m.key || null; mp.slot = m.slot;
      saveSeat(mp.code, { id: m.id, key: m.key }); api.welcome();
      if (m.alone) setMsg(`Nobody is in room ${mp.code} right now. Check the code, or wait here for your friends.`);
      if (m.race && m.race === mp.quitRace) mpSend({ t: 'quit' });   // left while the connection was down
      if (back && api.event) api.event('reconnected', { secs: Math.round((Date.now() - lostAt) / 1000) });
      if (back || mp.inRace) { setMsg(''); api.connection(true); }
      if (mp.inRace && m.race === mp.raceId) { if (mp.pendingFinish) { mpSend(mp.pendingFinish); mp.pendingFinish = null; } break; }   // reconnected mid-race: keep driving
      if (mp.inRace) { mp.inRace = false; api.raceOver(); break; }   // the race ended while we were away: the lobby shows the results
      api.joined(back); break;
    }
    case 'lobby': mp.lobby = m; fastRoom(mp.id, m.players.map(p => p.id));
      { const me = m.players.find(p => p.id === mp.id); if (me && !mp.inRace && m.phase === 'lobby' && m.host !== mp.id && (me.ok !== (mp.ready && !api.inGarage()) || me.garage !== api.inGarage())) sayReady(); }   // (after a reconnect the room has forgotten it)
      if (waitTxt && !late().length) waitTxt = '';
      if (m.starting || m.phase === 'racing') wantStart = 0;
      else if (wantStart && isHost()) { const late = Date.now() - wantStart > 15000; wantStart = 0; if (!late) mpSend({ t: 'start', track: m.track }); }   // Start was pressed on a dead connection
      if (!mp.inRace) render(); api.lobby(m); break;
    case 'start': {
      if (m.raceId === mp.quitRace || (m.again && mp.inRace && m.raceId === mp.raceId)) break;   // we left this race / are still driving it
      setMsg(''); wantStart = 0; mp.ready = false; waitTxt = ''; nudge(null);
      mp.pendingFinish = null;
      mp.inRace = true; mp.raceId = m.raceId; mp.racers = m.racers;
      const me = m.racers.find(r => r.id === mp.id); if (me) mp.slot = me.slot;
      showPanel(false); api.start(m); break;
    }
    case 'entered': if (mp.inRace && m.racer.id !== mp.id) { mp.racers = [...mp.racers.filter(r => r.id !== m.racer.id), m.racer]; api.entered(m.racer, m.at); } break;   // came back into the race
    case 's': if (mp.inRace) api.states(m.s); break;
    case 'finish': if (mp.inRace) api.finished(m); break;
    case 'deadline': if (mp.inRace) api.deadline(m.in); break;
    case 'results': if (mp.inRace) { mp.inRace = false; api.results(m.results); } break;   // (watching from the room: the lobby message lists them)
    case 'out': if (mp.inRace) { mp.quitRace = mp.raceId; mp.inRace = false; api.raceLeft(); setMsg(m.msg); showPanel(true); } break;
    case 'left': if (m.back) api.away(m.id); else if (mp.inRace) api.gone(m.id); break;
    case 'nudge': nudge(m); break;
    case 'wait': if (Array.isArray(m.who)) told(m.who); break;
    case 'ice': fastIce(m); break;
    case 'sig': { let h = null; try { h = JSON.parse(m.d); } catch { /* not a note of ours */ } if (h && h.hit) { if (mp.inRace) api.hit(m.from, h.hit); } else if (h && Number.isFinite(h.late)) { if (mp.inRace) api.late(m.from, h); } else fastSig(m.from, m.d); break; }
    case 'error': setMsg(m.msg || 'Error'); break;
  }
}
export const racerName = id => (mp.racers.find(r => r.id === id) || (mp.lobby && mp.lobby.players.find(p => p.id === id)) || { name: '?' }).name;

const late = () => mp.lobby ? mp.lobby.players.filter(p => p.id !== mp.lobby.host && p.ok === false) : [];   // who has not pressed Ready
function render() {
  if (!$('mp')) return;
  const inRoom = (mp.on || mp.reconnecting) && mp.lobby;
  $('mpjoin').hidden = !!inRoom; $('mproom').hidden = $('mpleave').hidden = !inRoom; $('mpclose').hidden = !!inRoom; $('mptitle').textContent = inRoom ? 'Room' : TITLES[$('mpjoin').dataset.step];
  $('mpmsg').textContent = mp.reconnecting ? 'Connection lost, reconnecting…' : mp.error;
  if (!inRoom) return;
  const L = mp.lobby, host = isHost();
  $('mproomcode').textContent = mp.code;
  drawQR(`${location.origin}${location.pathname}?room=${mp.code}`);
  $('mpplayers').innerHTML = L.players.map(p => { const what = [p.id === mp.id && 'you', p.id === L.host && 'host', p.racing ? 'racing' : p.garage ? 'in the garage' : p.id !== L.host && p.ok === false ? 'not ready' : p.ready === false && 'loading'].filter(Boolean).join(', '), set = L.phase === 'lobby' && p.ok && p.id !== L.host; return `<li${set ? ' class="set"' : ''}><i style="background:#${api.paintHex(p.paint)}"></i><span>${esc(p.name)}</span>${what ? `<small>${what}</small>` : ''}${host && L.kick && p.id !== mp.id ? `<button type="button" class="out" data-id="${esc(p.id)}" aria-label="Remove ${esc(p.name)}">${out.id === p.id && Date.now() < out.till ? 'Remove?' : '✕'}</button>` : ''}</li>`; }).join('');
  for (const b of $('mpplayers').querySelectorAll('.out')) b.onclick = () => { if (out.id === b.dataset.id && Date.now() < out.till) { out.id = null; mpSend({ t: 'kick', id: b.dataset.id }); } else { out.id = b.dataset.id; out.till = Date.now() + 4000; setTimeout(() => { if (mp.lobby && !mp.inRace) render(); }, 4100); } render(); };   // (two taps: never by accident)
  const mine = (L.players.find(p => p.id === mp.id) || {}).paint, taken = new Set(L.players.filter(p => p.id !== mp.id).map(p => p.paint));
  $('mppaint').innerHTML = '';
  for (let i = 0; i < api.paintCount; i++) {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'sw' + (i === mine ? ' on' : ''); b.style.background = '#' + api.paintHex(i);
    b.disabled = taken.has(i); b.title = taken.has(i) ? 'Taken by another player' : 'Pick this colour';
    b.onclick = () => { if (i !== mine) { mpSend({ t: 'paint', paint: i }); api.pick(i); } };
    $('mppaint').appendChild(b);
  }
  $('mpgarage').style.display = L.starting ? 'none' : L.phase === 'lobby' || !L.players.find(p => p.id === mp.id)?.racing ? '' : 'none';
  $('mptrack').value = String(L.track); $('mptrack').disabled = !host || L.starting || L.phase === 'racing';
  $('mpstart').style.display = host && L.phase === 'lobby' ? '' : 'none';
  const back = L.phase === 'racing' && !!(L.players.find(p => p.id === mp.id) || {}).back; $('mpback').style.display = back ? '' : 'none';
  $('mpready').style.display = !host && L.phase === 'lobby' ? '' : 'none'; $('mpready').classList.toggle('on', !!mp.ready); $('mpready').querySelector('span').textContent = mp.ready ? 'You are ready' : 'Ready'; $('mpready').setAttribute('aria-pressed', String(!!mp.ready)); $('mpready').disabled = !!L.starting;
  const wait = late(), names = wait.map(p => p.id === mp.id ? 'you' : p.name).join(', ').replace(/, ([^,]*)$/, ' and $1');
  $('mpstart').classList.toggle('dim', wait.length > 0); $('mpstart').disabled = !!L.starting; $('mpend').style.display = host && L.phase === 'racing' ? '' : 'none';
  $('mpwait').textContent = L.starting ? 'Starting as soon as everyone has loaded the track…' : L.phase === 'racing' ? (back ? 'The race you left is still running.' : host ? 'A race is running. Wait for the next one, or end it now.' : 'A race is running. You will join the next one.') : host ? (L.players.length < 2 ? 'Send the link to your friends. You can also start alone.' : waitTxt || (wait.length ? `Waiting for ${names} to press Ready.` : 'Everyone is ready. Start the race!')) : !mp.ready ? 'Press Ready when you are done here.' : wait.length ? `Waiting for ${names}.` : 'Everyone is ready. The host starts the race.';
  $('mpresults').innerHTML = L.results && L.results.length ? '<h3>Last race</h3><ol>' + L.results.map(r => `<li>${esc(r.name)}, ${fmtT(r.time)}${r.left ? ' (left)' : ''}</li>`).join('') + '</ol>' : '';
}
export { ord as mpOrd, fmtT as mpTime, esc as mpEsc };
