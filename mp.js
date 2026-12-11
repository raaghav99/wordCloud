// Online multiplayer: lobby UI + WebSocket client. The game (game.js) gives callbacks in initMP(); this module never touches
// the 3D scene. Server: server/room.js (one Cloudflare Durable Object per room code, reached at /room/<CODE>).
export const mp = { wantRoom: false, on: false, ws: null, id: null, slot: 0, code: '', lobby: null, inRace: false, raceId: 0, racers: [], error: '' };
let api = null, pingT = null, wantOpen = false;
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const fmtT = t => (t == null ? 'DNF' : `${Math.floor(t / 60)}:${(t % 60).toFixed(3).padStart(6, '0')}`);
const ord = n => n + (['th', 'st', 'nd', 'rd'][(n % 100 > 10 && n % 100 < 14) ? 0 : n % 10] || 'th');
const newCode = () => { const a = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; let s = ''; for (let i = 0; i < 5; i++) s += a[Math.floor(Math.random() * a.length)]; return s; };
export const wsUrl = code => `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/room/${code}`;

export function mpSend(o) { if (mp.ws && mp.ws.readyState === 1) mp.ws.send(JSON.stringify(o)); }
export const isHost = () => !!(mp.lobby && mp.lobby.host === mp.id);

export function initMP(callbacks) {
  api = callbacks;
  $('mpclose').onclick = () => { showPanel(false); api.closed(); };
  $('mpgarage').onclick = () => api.garage();
  $('mpcreate').onclick = () => join(newCode());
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

function join(code) {
  const name = $('mpname').value.trim().slice(0, 16);
  if (!name) { setMsg('Type your name first'); $('mpname').focus(); return; }
  localStorage.setItem('sr:mpname', name);
  if (mp.ws) { mp.on = false; try { mp.ws.close(); } catch { /* ignore */ } }
  setMsg('Connecting…');
  let ws;
  try { ws = new WebSocket(wsUrl(code)); } catch { setMsg('Online play is not available on this server'); return; }
  mp.ws = ws; mp.code = code; mp.id = null; mp.lobby = null;
  ws.onopen = () => {
    mp.on = true; setMsg('');
    ws.send(JSON.stringify({ t: 'join', name, paint: api.paint() }));
    history.replaceState(null, '', `${location.pathname}?room=${code}${location.hash}`);
    clearInterval(pingT); pingT = setInterval(() => { if (ws.readyState === 1) ws.send('ping'); }, 20000);
  };
  ws.onmessage = ev => { if (ev.data === 'pong') return; let m; try { m = JSON.parse(ev.data); } catch { return; } onMsg(m); };
  ws.onerror = () => { if (!mp.on) setMsg('Could not reach the race server. Online play needs the Cloudflare server (it does not work on a plain static host).'); };
  ws.onclose = () => {
    if (mp.ws !== ws) return;
    const was = mp.on; mp.on = false; mp.ws = null; clearInterval(pingT);
    if (was) { setMsg('Disconnected from the room.'); api.left(); mp.inRace = false; mp.lobby = null; showPanel(true); }
  };
}
export function mpLeave() { leave(); }
function leave() {
  const ws = mp.ws; mp.on = false; mp.ws = null; mp.inRace = false; mp.lobby = null; mp.id = null; clearInterval(pingT);
  if (ws) try { ws.close(); } catch { /* ignore */ }
  history.replaceState(null, '', location.pathname + location.hash);
  api.left(); setMsg(''); showPanel(false);
}

function onMsg(m) {
  switch (m.t) {
    case 'welcome': mp.id = m.id; mp.slot = m.slot; api.joined(); break;
    case 'lobby': mp.lobby = m; if (!mp.inRace) render(); api.lobby(m); break;
    case 'start':
      mp.inRace = true; mp.raceId = m.raceId; mp.racers = m.racers;
      const me = m.racers.find(r => r.id === mp.id); if (me) mp.slot = me.slot;
      showPanel(false); api.start(m); break;
    case 's': api.states(m.s); break;
    case 'finish': api.finished(m); break;
    case 'results': mp.inRace = false; api.results(m.results); break;
    case 'left': api.gone(m.id); break;
    case 'error': setMsg(m.msg || 'Error'); break;
  }
}
export const racerName = id => (mp.racers.find(r => r.id === id) || (mp.lobby && mp.lobby.players.find(p => p.id === id)) || { name: '?' }).name;

function render() {
  if (!$('mp')) return;
  const inRoom = mp.on && mp.lobby;
  $('mpjoin').style.display = inRoom ? 'none' : 'block';
  $('mproom').style.display = inRoom ? 'block' : 'none';
  $('mpmsg').textContent = mp.error;
  if (!inRoom) return;
  const L = mp.lobby, host = isHost();
  $('mproomcode').textContent = mp.code;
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
