// Online multiplayer: lobby UI + WebSocket client. The game (game.js) gives callbacks in initMP(); this module never touches
// the 3D scene. Server: server/room.js (one Cloudflare Durable Object per room code, reached at /room/<CODE>).
export const mp = { wantRoom: false, on: false, ws: null, id: null, key: null, slot: 0, code: '', lobby: null, inRace: false, raceId: 0, racers: [], error: '', reconnecting: false };
let api = null, pingT = null, wantOpen = false, retryT = null, retryN = 0;
const RETRY_MS = [500, 1000, 2000, 3000, 4000, 5000, 5000, 5000];   // about 25 s of reconnect attempts after a drop
const seatKey = code => 'sr:seat:' + code;
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const fmtT = t => (t == null ? 'DNF' : `${Math.floor(t / 60)}:${(t % 60).toFixed(3).padStart(6, '0')}`);
const ord = n => n + (['th', 'st', 'nd', 'rd'][(n % 100 > 10 && n % 100 < 14) ? 0 : n % 10] || 'th');
const newCode = () => { const a = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; let s = ''; for (let i = 0; i < 5; i++) s += a[Math.floor(Math.random() * a.length)]; return s; };
export const wsUrl = code => `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/room/${code}`;

export function mpSend(o) {
  if (mp.ws && mp.ws.readyState === 1) mp.ws.send(JSON.stringify(o));
  else if (o.t === 'finish') mp.pendingFinish = o;   // connection is down: send it as soon as we are back
}
// QR code of the invite link (qrcode-generator, MIT): any phone camera can scan it to join the room.
let qrLib = null, qrFor = '';
async function drawQR(url) {
  const cv = $('mpqr'); if (!cv || qrFor === url) return; qrFor = url;
  try {
    if (!qrLib) qrLib = (await import('./vendor/qr/qrcode.mjs')).default;
    const q = qrLib(0, 'M'); q.addData(url); q.make();
    const n = q.getModuleCount(), px = Math.max(1, Math.floor(132 / (n + 2))), size = px * (n + 2); cv.width = cv.height = size;
    const x = cv.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, size, size); x.fillStyle = '#000';
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) x.fillRect((c + 1) * px, (r + 1) * px, px, px);
  } catch { $('mpqrbox').style.display = 'none'; }
}
export const isHost = () => !!(mp.lobby && mp.lobby.host === mp.id);

export function initMP(callbacks) {
  api = callbacks;
  $('mpclose').onclick = () => { showPanel(false); api.closed(); };
  $('mpgarage').onclick = () => api.garage();
  $('mpnewcode').addEventListener('keydown', e => { if (e.key === 'Enter') $('mpcreate').click(); e.stopPropagation(); });
  $('mpcreate').onclick = () => {
    const c = $('mpnewcode').value.trim().toUpperCase();
    if (c && !/^[A-Z0-9]{3,12}$/.test(c)) return setMsg('Room code: 3-12 letters or digits, or leave it empty for a random one');
    join(c || newCode());
  };
  $('mpjoinbtn').onclick = () => { const c = $('mpcode').value.trim().toUpperCase(); if (/^[A-Z0-9]{3,12}$/.test(c)) join(c); else setMsg('Enter a room code (3-12 letters / digits)'); };
  $('mpcode').addEventListener('keydown', e => { if (e.key === 'Enter') $('mpjoinbtn').click(); e.stopPropagation(); });
  $('mpname').addEventListener('keydown', e => e.stopPropagation());
  $('mpname').value = localStorage.getItem('sr:mpname') || '';
  $('mpstart').onclick = () => mpSend({ t: 'start', track: +$('mptrack').value });
  $('mpleave').onclick = () => leave();
  $('mpcopy').onclick = async () => { const url = `${location.origin}${location.pathname}?room=${mp.code}`; try { await navigator.clipboard.writeText(url); setMsg('Link copied — send it to your friends'); } catch { setMsg(url); } };
  $('mp').addEventListener('pointerdown', e => e.stopPropagation());
  const q = new URLSearchParams(location.search).get('room');
  if (q && /^[A-Za-z0-9]{3,12}$/.test(q)) { $('mpcode').value = q.toUpperCase(); mp.wantRoom = true; showPanel(true); }
}
export function showPanel(open) {
  wantOpen = open; $('mp').style.display = open ? 'flex' : 'none';
  render();
}
function setMsg(t) { mp.error = t; const e = $('mpmsg'); if (e) e.textContent = t; }

function join(code, resume = null) {
  const name = $('mpname').value.trim().slice(0, 16) || (resume && resume.name) || '';
  if (!name) { setMsg('Type your name first'); $('mpname').focus(); return; }
  try { localStorage.setItem('sr:mpname', name); } catch { /* private mode */ }
  setMsg('');   // forget an old error: only a reason from THIS connection may replace the generic 'Disconnected' text
  if (!resume) {   // a fresh join; the seat saved for this room (same tab, after a reload) lets us take our place back
    try { const s = JSON.parse(sessionStorage.getItem(seatKey(code)) || 'null'); if (s && s.id && s.key) resume = s; } catch { /* ignore */ }
  }
  if (mp.ws) { const old = mp.ws; mp.ws = null; mp.on = false; try { old.close(); } catch { /* ignore */ } }
  clearTimeout(retryT);
  if (!mp.reconnecting) setMsg('Connecting…');
  let ws;
  try { ws = new WebSocket(wsUrl(code)); } catch { setMsg('Online play is not available on this server'); return; }
  mp.ws = ws; mp.code = code;
  if (!mp.reconnecting) { mp.id = null; mp.lobby = null; }
  ws.onopen = () => {
    if (mp.ws !== ws) return;
    mp.on = true; if (!mp.reconnecting) setMsg('');
    ws.send(JSON.stringify({ t: 'join', name, paint: api.paint(), look: api.look(), ...(resume ? { resume: { id: resume.id, key: resume.key } } : {}) }));
    history.replaceState(null, '', `${location.pathname}?room=${code}${location.hash}`);
    clearInterval(pingT); pingT = setInterval(() => { if (ws.readyState === 1) ws.send('ping'); }, 20000);
  };
  ws.onmessage = ev => { if (mp.ws !== ws || ev.data === 'pong') return; let m; try { m = JSON.parse(ev.data); } catch { return; } onMsg(m); };
  ws.onerror = () => { if (!mp.on && !mp.reconnecting) setMsg('Could not reach the race server. Online play needs the Cloudflare server (it does not work on a plain static host).'); };
  ws.onclose = () => {
    if (mp.ws !== ws) return;
    const was = mp.on || mp.reconnecting; mp.on = false; mp.ws = null; clearInterval(pingT);
    if (!was) return;
    if (mp.id && retryN < RETRY_MS.length) {   // dropped: keep the race going and quietly reconnect to the same seat
      mp.reconnecting = true; api.connection(false);
      const seat = { id: mp.id, key: mp.key, name };
      retryT = setTimeout(() => { if (mp.reconnecting) join(code, seat); }, RETRY_MS[retryN++]);
      return;
    }
    giveUp(mp.error || 'Disconnected from the room.');   // (a reason from the server, e.g. "Room is full", wins over the generic text)
  };
}
function giveUp(text) {
  mp.reconnecting = false; retryN = 0; clearTimeout(retryT);
  setMsg(text); api.left(); mp.inRace = false; mp.lobby = null; mp.id = null; showPanel(true);
}
export function mpLeave() { leave(); }
function leave() {
  const ws = mp.ws;
  try { sessionStorage.removeItem(seatKey(mp.code)); } catch { /* ignore */ }
  mp.on = false; mp.ws = null; mp.inRace = false; mp.lobby = null; mp.id = null; mp.key = null; mp.reconnecting = false; retryN = 0;
  clearInterval(pingT); clearTimeout(retryT);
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
      try { sessionStorage.setItem(seatKey(mp.code), JSON.stringify({ id: m.id, key: m.key })); } catch { /* ignore */ }
      if (back || mp.inRace) { setMsg(''); api.connection(true); }
      if (mp.inRace && m.race === mp.raceId) { if (mp.pendingFinish) { mpSend(mp.pendingFinish); mp.pendingFinish = null; } break; }   // reconnected mid-race: keep driving
      if (mp.inRace) { mp.inRace = false; api.raceOver(); break; }   // the race ended while we were away: the lobby shows the results
      api.joined(); break;
    }
    case 'lobby': mp.lobby = m; if (!mp.inRace) render(); api.lobby(m); break;
    case 'start': {
      mp.pendingFinish = null;
      mp.inRace = true; mp.raceId = m.raceId; mp.racers = m.racers;
      const me = m.racers.find(r => r.id === mp.id); if (me) mp.slot = me.slot;
      showPanel(false); api.start(m); break;
    }
    case 's': api.states(m.s); break;
    case 'finish': api.finished(m); break;
    case 'deadline': api.deadline(m.in); break;
    case 'results': mp.inRace = false; api.results(m.results); break;
    case 'left': if (m.back) api.away(m.id); else api.gone(m.id); break;
    case 'error': setMsg(m.msg || 'Error'); break;
  }
}
export const racerName = id => (mp.racers.find(r => r.id === id) || (mp.lobby && mp.lobby.players.find(p => p.id === id)) || { name: '?' }).name;

function render() {
  if (!$('mp')) return;
  const inRoom = mp.on && mp.lobby;
  $('mpjoin').style.display = inRoom ? 'none' : '';
  $('mproom').style.display = inRoom ? '' : 'none';
  $('mpmsg').textContent = mp.error;
  if (!inRoom) return;
  const L = mp.lobby, host = isHost();
  $('mproomcode').textContent = mp.code;
  drawQR(`${location.origin}${location.pathname}?room=${mp.code}`);
  $('mpplayers').innerHTML = L.players.map(p => `<li><i style="background:#${api.paintHex(p.paint)}"></i>${esc(p.name)}${p.id === L.host ? ' ⭐' : ''}${p.id === mp.id ? ' <em>(you)</em>' : ''}${p.racing ? ' 🏁' : ''}</li>`).join('');
  const mine = (L.players.find(p => p.id === mp.id) || {}).paint, taken = new Set(L.players.filter(p => p.id !== mp.id).map(p => p.paint));
  $('mppaint').innerHTML = '';
  for (let i = 0; i < api.paintCount; i++) {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'sw' + (i === mine ? ' on' : ''); b.style.background = '#' + api.paintHex(i);
    b.disabled = taken.has(i); b.title = taken.has(i) ? 'Taken by another player' : 'Pick this colour';
    b.onclick = () => { if (i !== mine) { mpSend({ t: 'paint', paint: i }); api.pick(i); } };
    $('mppaint').appendChild(b);
  }
  $('mpgarage').style.display = L.phase === 'lobby' || !L.players.find(p => p.id === mp.id)?.racing ? '' : 'none';
  $('mptrack').value = String(L.track); $('mptrack').disabled = !host;
  $('mpstart').style.display = host && L.phase === 'lobby' ? '' : 'none';
  $('mpwait').textContent = L.phase === 'racing' ? 'A race is running — you will join the next one.' : host ? (L.players.length < 2 ? 'Share the code. You can also start alone.' : '') : 'Waiting for the host ⭐ to start…';
  $('mpresults').innerHTML = L.results && L.results.length ? '<h3>Last race</h3><ol>' + L.results.map(r => `<li>${esc(r.name)} — ${fmtT(r.time)}${r.left ? ' (left)' : ''}</li>`).join('') + '</ol>' : '';
}
export { ord as mpOrd, fmtT as mpTime, esc as mpEsc };
