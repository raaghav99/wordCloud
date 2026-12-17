// Crumble renderer + UI. All rules live in sim.js (deterministic); this file only draws and collects input.
import * as THREE from 'three';
import { createGame, step, key, DIRS, CRACK, SHRINK_START, SHRINK_EVERY } from './sim.js';
import { botAction } from './ai.js';
import { mulberry32 } from './sim.js';
import { sfx, unlock, isMuted, setMuted } from './sfx.js';

const Q = new URLSearchParams(location.search);
const TICK = +Q.get('tick') || (Q.get('fast') ? 12 : 540);       // ms per game tick
const AUTO = !!Q.get('auto');                // human also bot-controlled (tests)
const COLORS = [0xff4d4d, 0x4da6ff, 0xffd23f, 0x5be37d, 0xc77dff, 0xff9a3c, 0x3ee6e6, 0xff7ac8];
const NAMES = ['You', 'Rex', 'Mo', 'Zed', 'Pip', 'Kit', 'Bo', 'Ash'];
const $ = id => document.getElementById(id);
$('back').href = location.pathname.includes('/preview') ? '../../' : '../';   // hub: depth-arcade/crumble/previewN/ -> ../../ ; Pages build crumble/ -> ../
const S3 = Math.sqrt(3);
const wx = (q, r) => S3 * (q + r / 2), wz = r => 1.5 * r;

const renderer = new THREE.WebGLRenderer({ canvas: $('c'), antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
const scene = new THREE.Scene(); scene.background = new THREE.Color(0x12304a); scene.fog = new THREE.Fog(0x12304a, 25, 60);
scene.add(new THREE.HemisphereLight(0xcfe8ff, 0x203040, 1.1));
const sun = new THREE.DirectionalLight(0xffffff, 1.6); sun.position.set(6, 14, 8); scene.add(sun);
const cam = new THREE.PerspectiveCamera(40, 1, 0.5, 400);
const voidMesh = new THREE.Mesh(new THREE.CircleGeometry(60, 40), new THREE.MeshBasicMaterial({ color: 0x07121f })); voidMesh.rotation.x = -Math.PI / 2; voidMesh.position.y = -6; scene.add(voidMesh);
let tileMeshes = new Map(), falling = [], pMeshes = [], aimMesh, nextMesh, sim = null, rnd = null;
let camOff = new THREE.Vector3(0, 10, 6), portrait = false; const camT = new THREE.Vector3();
function resize() {
  const w = innerWidth, h = innerHeight; renderer.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix();
  portrait = cam.aspect < 0.8;                      // phones held upright: zoom in and follow the player
  const el = 58 * Math.PI / 180, span = portrait ? 17 : 24, tv = Math.tan(cam.fov * Math.PI / 360);
  const d = Math.max((span / 2) / (tv * cam.aspect), 13 / (tv * Math.sin(el) * 1.7)) * 1.0;
  camOff.set(0, Math.sin(el) * d, Math.cos(el) * d); placeCam(true);
  scene.fog.near = d * 1.6; scene.fog.far = d * 3.5; voidMesh.scale.setScalar(Math.max(1, d / 40));
}
function placeCam(snap) {
  let tx = 0, tz = 0.5;
  if (portrait && sim && sim.players) { const me = sim.players[0], g = pMeshes[0]; if (g && !sim.over) { tx = Math.max(-5, Math.min(5, g.position.x)); tz = Math.max(-4, Math.min(5, g.position.z)); } }
  if (snap) camT.set(tx, 0, tz); else { camT.x += (tx - camT.x) * 0.15; camT.z += (tz - camT.z) * 0.15; }
  cam.position.set(camT.x + camOff.x, camOff.y, camT.z + camOff.z); cam.lookAt(camT.x, 0, camT.z);
}
addEventListener('resize', resize); resize();

// ground glow + void

const hexGeo = new THREE.CylinderGeometry(0.97, 0.97, 0.6, 6);
const tileCol = [new THREE.Color(0x3fb6a8), new THREE.Color(0x35a094)], sandCol = new THREE.Color(0xd9c27a), warnCol = new THREE.Color(0xffa13a), deadCol = new THREE.Color(0xe53935);
const world = new THREE.Group(); scene.add(world);

let dashReq = false, shake = 0, puffs = [], mistake = 0.07, shoves = 0, lastPush = {}, matchId = 0, mode = 'menu', nPlayers = 8, tNext = 0, tPrev = 0, countdown = 0, pending = null, ended = false, seed = 1;

function build() {
  world.clear(); tileMeshes = new Map(); falling = []; pMeshes = [];
  for (const t of sim.tiles.values()) {
    const m = new THREE.Mesh(hexGeo, new THREE.MeshStandardMaterial({ color: tileCol[(t.q - t.r + 100) % 2], roughness: 0.7, flatShading: true }));
    m.position.set(wx(t.q, t.r), 0, wz(t.r)); m.userData = { q: t.q, r: t.r, life: -2 }; world.add(m); tileMeshes.set(key(t.q, t.r), m);
  }
  sim.players.forEach((p, i) => {
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.5, 20, 14), new THREE.MeshStandardMaterial({ color: COLORS[i], roughness: 0.35 })); body.position.y = 0.85; g.add(body);
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.45, 12), new THREE.MeshStandardMaterial({ color: 0xffffff })); nose.rotation.x = -Math.PI / 2; nose.position.set(0, 0.85, -0.62); nose.name = 'nose'; g.add(nose);
    if (i === 0) {   // "you" marker: bobbing arrow + label above the piece
      const ar = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.6, 4), new THREE.MeshBasicMaterial({ color: 0xffd23f })); ar.rotation.x = Math.PI; ar.position.y = 2.15; ar.name = 'youArrow'; g.add(ar);
      const cv = document.createElement('canvas'); cv.width = 128; cv.height = 48; const cx = cv.getContext('2d'); cx.font = '900 34px system-ui,sans-serif'; cx.textAlign = 'center'; cx.lineWidth = 8; cx.strokeStyle = '#0b1a2e'; cx.strokeText('YOU', 64, 38); cx.fillStyle = '#ffd23f'; cx.fillText('YOU', 64, 38);
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(cv), depthTest: false })); sp.scale.set(1.5, 0.56, 1); sp.position.y = 2.75; sp.renderOrder = 5; g.add(sp);
    }
    if (i === 0) { const ring = new THREE.Mesh(new THREE.TorusGeometry(0.72, 0.07, 8, 28), new THREE.MeshBasicMaterial({ color: 0xffffff })); ring.rotation.x = Math.PI / 2; ring.position.y = 0.36; g.add(ring); }
    g.userData = { x: wx(p.q, p.r), z: wz(p.r), px: wx(p.q, p.r), pz: wz(p.r), fall: 0, hd: p.dir };
    world.add(g); pMeshes.push(g);
  });
  nextMesh = new THREE.Mesh(new THREE.RingGeometry(0.7, 0.93, 6), new THREE.MeshBasicMaterial({ color: 0xffd23f, transparent: true, opacity: 0.9, side: THREE.DoubleSide })); nextMesh.rotation.x = -Math.PI / 2; nextMesh.rotation.z = Math.PI / 6; nextMesh.position.y = 0.34; world.add(nextMesh);
  aimMesh = new THREE.Mesh(new THREE.ConeGeometry(0.45, 0.8, 3), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85 })); aimMesh.rotation.order = 'YXZ'; aimMesh.rotation.x = -Math.PI / 2; aimMesh.position.y = 0.45; world.add(aimMesh);
}
function headRot(d) { const vx = S3 * (DIRS[d][0] + DIRS[d][1] / 2), vz = 1.5 * DIRS[d][1]; return Math.atan2(-vx, -vz); }

function startMatch(n) {
  matchId++;
  nPlayers = n; seed = (Math.random() * 1e9) | 0; rnd = mulberry32(seed);
  sim = createGame({ players: n }); shoves = 0; dashReq = false; shake = 0; puffs = []; lastPush = {}; $('feed').innerHTML = ''; build(); ended = false; pending = null;
  mode = 'count'; countdown = 3; tNext = performance.now() + (Q.get('fast') ? 100 : 2300); tPrev = performance.now();
  $('menu').style.display = 'none'; $('res').style.display = 'none';
  for (const id of ['top', 'hint']) $(id).style.display = 'block'; $('roster').style.display = 'flex';
  const hint = matchMedia('(pointer:coarse)').matches ? 'Tap the board to steer · keep moving · shove rivals off' : 'Click the board (or Q E A D Z C / arrows) to steer · keep moving · shove rivals off';
  $('hint').textContent = hint; updateHud();
}
function headingToward(px, pz, tx, tz) { // choose the hex direction closest to the vector
  let best = 0, bd = -2; const L = Math.hypot(tx - px, tz - pz) || 1;
  DIRS.forEach((d, i) => { const vx = S3 * (d[0] + d[1] / 2), vz = 1.5 * d[1]; const dot = ((tx - px) * vx + (tz - pz) * vz) / (L * Math.hypot(vx, vz)); if (dot > bd) { bd = dot; best = i; } });
  return best;
}
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hit = new THREE.Vector3();
addEventListener('pointerdown', unlock); addEventListener('keydown', unlock);
$('c').addEventListener('pointerdown', e => {
  if (mode !== 'play' && mode !== 'count') return; const me = sim.players[0]; if (!me.alive) return;
  ndc.set(e.clientX / innerWidth * 2 - 1, -(e.clientY / innerHeight) * 2 + 1); ray.setFromCamera(ndc, cam);
  if (!ray.ray.intersectPlane(plane, hit)) return;
  if (Math.hypot(hit.x - wx(me.q, me.r), hit.z - wz(me.r)) < 0.8) { dashReq = true; return; }   // tap your own piece = dash
  pending = headingToward(wx(me.q, me.r), wz(me.r), hit.x, hit.z);
});
$('dash').addEventListener('pointerdown', e => { e.stopPropagation(); e.preventDefault(); if (mode === 'play') dashReq = true; });
const KEYS = { d: 0, e: 1, q: 2, a: 3, z: 4, c: 5 };
let rAt = 0;
function restartKey(e) {   // R twice within 2 s restarts the match (a single press only asks)
  if (e.key.toLowerCase() !== 'r' || e.repeat || (mode !== 'play' && mode !== 'count')) return false; const t = performance.now();
  if (rAt && t - rAt < 2000) { rAt = 0; startMatch(nPlayers); } else { rAt = t; toast('Press R again to restart'); } return true;
}
addEventListener('keydown', e => {
  if ((e.key === 'Enter' || e.key === ' ') && !e.repeat && $('res').style.display === 'flex') { e.preventDefault(); $('again').click(); return; }   // Enter/Space on results = again
  if (restartKey(e) || pauseKey(e)) return;
  if (mode !== 'play' && mode !== 'count') return; const me = sim.players[0]; if (!me.alive) return;
  const k = e.key.toLowerCase(); if (k === ' ' || k === 'shift') { dashReq = true; e.preventDefault(); return; }
  const cur = pending ?? me.dir;
  if (k in KEYS) pending = KEYS[k]; else if (k === 'arrowleft') pending = (cur + 1) % 6; else if (k === 'arrowright') pending = (cur + 5) % 6; else return;
  e.preventDefault();
});

function doTick() {
  const inputs = sim.players.map(p => !p.alive ? null : (p.id === 0 && !AUTO) ? (dashReq && p.cd === 0 ? 6 + (pending ?? p.dir) : pending) : botAction(sim, p.id, rnd, mistake));
  pending = null; dashReq = false; const before = sim.players.map(p => [p.q, p.r]);
  step(sim, inputs);
  sim.players.forEach((p, i) => { const g = pMeshes[i].userData; g.px = wx(before[i][0], before[i][1]); g.pz = wz(before[i][1]); g.x = wx(p.q, p.r); g.z = wz(p.r); });
  for (const ev of sim.events) if (ev.t === 'tile') { const m = tileMeshes.get(key(ev.q, ev.r)); if (m) { tileMeshes.delete(key(ev.q, ev.r)); falling.push({ m, v: 0 }); } }
  for (const ev of sim.events) {
    if (ev.t === 'push') { lastPush[ev.id] = { by: ev.by, tick: sim.tick }; if (ev.by === 0) shoves++; shoveFx(ev); }
    else if (ev.t === 'fall') { const lp = lastPush[ev.id], by = lp && sim.tick - lp.tick <= 3 ? lp.by : -1;
      feed(by >= 0 ? `<b>${NAMES[by]}</b> shoved ${NAMES[ev.id]} off` : `${NAMES[ev.id]} fell`, ev.id === 0 || by === 0); }
  }
  let crum = false, shove = false, fell = false;
  for (const ev of sim.events) { if (ev.t === 'tile') crum = true; else if (ev.t === 'push') shove = true; else if (ev.t === 'fall') fell = true; }
  if (inputs[0] >= 6 && sim.players[0].cd > 0) sfx.dash();   // my dash: whoosh
  if (sim.players[0].alive) sfx.step(); if (crum) sfx.crumble(); if (shove) sfx.shove(); if (fell) sfx.fall();
  tPrev = tNext; tNext += TICK;
  updateHud();
  if (sim.over && !ended) { ended = true; const mid = matchId; setTimeout(() => { if (mid === matchId) showResult(); }, Q.get('fast') ? 50 : 1400); mode = 'over-wait'; }
}
function shoveFx(ev) {
  const g = pMeshes[ev.id], x = wx(sim.players[ev.id].q, sim.players[ev.id].r), z = wz(sim.players[ev.id].r);
  const m = new THREE.Mesh(new THREE.RingGeometry(0.4, 0.62, 24), new THREE.MeshBasicMaterial({ color: ev.by === 0 || ev.id === 0 ? 0xffd23f : 0xffffff, transparent: true, opacity: 0.95, side: THREE.DoubleSide, depthTest: false }));
  m.rotation.x = -Math.PI / 2; m.position.set(x, 0.5, z); m.renderOrder = 6; world.add(m); puffs.push({ m, t: 0 });
  if (ev.by === 0 || ev.id === 0) { shake = 0.45; toast(ev.by === 0 ? 'SHOVE!' : 'SHOVED!'); }
}
function toast(t) { const el = $('toast'); el.textContent = t; el.style.display = 'block'; el.style.animation = 'none'; void el.offsetWidth; el.style.animation = 'tp .9s forwards'; clearTimeout(toast.h); toast.h = setTimeout(() => el.style.display = 'none', 900); }
function bestLasted(n) {   // longest survival on this device
  try { const k = 'crumble:bestlast'; const b = +localStorage.getItem(k) || 0; if (n > b) { localStorage.setItem(k, String(n)); return b ? ` · new best! (was ${b})` : ''; } return ` · best ${b}`; } catch (e) { return ''; }
}
function recordText(won) {   // wins in games on this device
  try { const k = 'crumble:rec'; const r = JSON.parse(localStorage.getItem(k) || '{"w":0,"g":0}'); r.g++; if (won) r.w++; localStorage.setItem(k, JSON.stringify(r)); return `Matches: ${r.w} win${r.w === 1 ? '' : 's'} in ${r.g}`; } catch (e) { return ''; }
}
function shovedBy(me) {   // who pushed you off, if somebody did in your last moves
  const lp = lastPush[0]; return !me.alive && lp && lp.by >= 0 && (me.out - lp.tick) <= 3 ? ` · shoved off by ${NAMES[lp.by]}` : '';
}
function feed(html, big) { const d = document.createElement('div'); d.innerHTML = html; if (big) d.style.border = '2px solid #ffd23f'; const f = $('feed'); f.appendChild(d); while (f.children.length > 4) f.firstChild.remove(); setTimeout(() => d.remove(), 4000); }
function updateHud() {
  const alive = sim.players.filter(p => p.alive).length; const t = sim.tick;
  const warn = t >= SHRINK_START - 4 ? ' · <b>RING FALLING</b>' : '';
  $('top').innerHTML = `Alive <b>${alive}</b>/${sim.players.length}${warn}`;
  $('roster').innerHTML = sim.players.map((p, i) => `<div class="${p.alive ? '' : 'out'}"><i style="background:#${COLORS[i].toString(16).padStart(6, '0')}"></i>${NAMES[i]}</div>`).join('');
  const me = sim.players[0]; if (!me.alive && !sim.over) $('hint').textContent = 'You are out. Watching the rest...';
}
function showResult() {
  mode = 'over'; sim.winner === 0 ? sfx.win() : sfx.lose();
  const rows = [...sim.players].sort((a, b) => a.place - b.place || a.id - b.id);
  $('rtab').innerHTML = rows.map(p => `<tr><td>${p.place}</td><td><i style="background:#${COLORS[p.id].toString(16).padStart(6, '0')}"></i>${NAMES[p.id]}</td></tr>`).join('');
  const me = sim.players[0]; $('rt').textContent = me.place === 1 ? (sim.winner === 0 ? 'YOU WIN!' : 'DRAW AT THE TOP') : `YOU: ${me.place}${['th', 'st', 'nd', 'rd'][me.place % 10 < 4 && (me.place < 11 || me.place > 13) ? me.place % 10 : 0]} PLACE`;
  $('rstat').textContent = `You lasted ${me.alive ? sim.tick : me.out} of ${sim.tick} moves · ${shoves} shove${shoves === 1 ? '' : 's'}` + bestLasted(me.alive ? sim.tick : me.out) + shovedBy(me) + ' · ' + recordText(sim.winner === 0); $('res').style.display = 'flex'; ['top', 'hint'].forEach(id => $(id).style.display = 'none'); $('roster').style.display = 'none'; $('msg').style.display = 'none';
}
function saveCfg() { try { localStorage.setItem('crumble:cfg', JSON.stringify({ n: nPlayers, m: mistake })); } catch (e) { } }
try { const c = JSON.parse(localStorage.getItem('crumble:cfg') || 'null'); if (c) { const nb = [...document.querySelectorAll('#np button')].find(x => +x.dataset.n === c.n), mb = [...document.querySelectorAll('#df button')].find(x => +x.dataset.m === c.m); if (nb) { nPlayers = c.n; document.querySelectorAll('#np button').forEach(x => x.classList.toggle('sel', x === nb)); } if (mb) { mistake = c.m; document.querySelectorAll('#df button').forEach(x => x.classList.toggle('sel', x === mb)); } } } catch (e) { }   // remember the last player count and bot level
document.querySelectorAll('#np button').forEach(b => b.onclick = () => { nPlayers = +b.dataset.n; saveCfg(); document.querySelectorAll('#np button').forEach(x => x.classList.toggle('sel', x === b)); });
const mb = $('mute'); const paintMute = () => { mb.textContent = isMuted() ? '\u{1F507}' : '\u{1F50A}'; mb.setAttribute('aria-label', isMuted() ? 'Sound off' : 'Sound on'); };
mb.onclick = e => { e.stopPropagation(); unlock(); setMuted(!isMuted()); paintMute(); }; paintMute();
document.querySelectorAll('#df button').forEach(b => b.onclick = () => { mistake = +b.dataset.m; saveCfg(); document.querySelectorAll('#df button').forEach(x => x.classList.toggle('sel', x === b)); });
$('play').onclick = () => startMatch(nPlayers);
$('again').onclick = () => startMatch(nPlayers);
$('tomenu').onclick = () => { $('res').style.display = 'none'; $('menu').style.display = 'flex'; mode = 'menu'; };

const tmp = new THREE.Color();
let paused = false, lastNow = 0;
function pauseKey(e) {   // P pauses / resumes during a match
  if (e.key.toLowerCase() !== 'p' || e.repeat || (mode !== 'play' && mode !== 'count')) return false; paused = !paused;
  const m = $('msg'); if (paused) { m.textContent = 'PAUSED · P to resume'; m.style.display = 'block'; } else if (mode === 'play') m.style.display = 'none'; return true;
}
function frame(now) {
  requestAnimationFrame(frame);
  const fdt = lastNow ? now - lastNow : 0; lastNow = now; if (paused) { tNext += fdt; tPrev += fdt; if (mode !== 'play' && mode !== 'count') paused = false; }
  if (sim && !paused && (mode === 'count' || mode === 'play')) {
    if (mode === 'count') {
      const left = tNext - now;
      if (!Q.get('fast')) { const n = Math.max(1, Math.ceil((left - 200) / 700)); const txt = left > 2300 - 0 ? 'READY' : String(Math.min(3, n)); if (txt !== $('msg').textContent && n <= 3) sfx.beep(false); $('msg').textContent = txt; $('msg').style.display = 'block'; }
      if (left <= 0) { mode = 'play'; sfx.beep(true); $('msg').textContent = 'GO!'; setTimeout(() => { if ($('msg').textContent === 'GO!') $('msg').style.display = 'none'; }, 600); tPrev = now; tNext = now + TICK; }
    } else { if (now - tNext > 1500) { tNext = now + TICK; tPrev = now; }   // tab was in the background: do not fast-forward the match
      let g = 0; while (now >= tNext && !sim.over && g++ < 8) doTick(); }
  }
  if (sim) { draw(now); placeCam(false); }
  for (let i = puffs.length - 1; i >= 0; i--) { const f = puffs[i]; f.t += 0.06; f.m.scale.setScalar(1 + f.t * 3); f.m.material.opacity = Math.max(0, 0.95 - f.t); if (f.t >= 0.95) { world.remove(f.m); puffs.splice(i, 1); } }
  if (shake > 0.01) { cam.position.x += (Math.random() - 0.5) * shake; cam.position.y += (Math.random() - 0.5) * shake * 0.6; shake *= 0.88; } else shake = 0;
  const me0 = sim && sim.players[0]; if (me0) { const b = $('dash'); b.style.display = mode === 'play' && me0.alive ? 'block' : 'none'; const rdy = me0.cd === 0; b.textContent = rdy ? 'DASH' : 'DASH ' + me0.cd; b.classList.toggle('cool', !rdy); }
  renderer.render(scene, cam);
}
function draw(now) {
  const a = (mode === 'play') ? Math.min(1, Math.max(0, 1 - (tNext - now) / TICK)) : 1;
  for (const [k, m] of tileMeshes) {
    const t = sim.tiles.get(k); const L = t ? t.life : -1;
    if (L < 0) { m.material.color.copy(tileCol[(m.userData.q - m.userData.r + 100) % 2]); m.position.y = 0; m.position.x = wx(m.userData.q, m.userData.r); }
    else { const f = L > 6 ? 0 : 1 - L / 6; tmp.copy(L > 6 ? sandCol : warnCol).lerp(deadCol, f); m.material.color.lerp(tmp, 0.5); m.position.y = -0.14 * f; m.position.x = wx(m.userData.q, m.userData.r) + (L <= 2 ? Math.sin(now / 30 + m.userData.r) * 0.04 : 0); }
  }
  for (let i = falling.length - 1; i >= 0; i--) { const f = falling[i]; f.v += 0.012; f.m.position.y -= f.v; f.m.rotation.z += 0.03; f.m.material.opacity = 1; if (f.m.position.y < -14) { world.remove(f.m); falling.splice(i, 1); } }
  sim.players.forEach((p, i) => {
    const g = pMeshes[i], u = g.userData;
    if (p.alive) { g.position.x = u.px + (u.x - u.px) * a; g.position.z = u.pz + (u.z - u.pz) * a; g.position.y = Math.abs(Math.sin(a * Math.PI)) * 0.12; }
    else { u.fall += 0.016; g.position.y -= u.fall * 1.2; g.position.x = u.x; g.position.z = u.z; g.rotation.x += 0.05; }
    if (p.alive) g.rotation.y = headRot(p.dir);
    g.visible = g.position.y > -14;
  });
  const me = sim.players[0], pd = pending ?? me.dir;
  aimMesh.visible = nextMesh.visible = me.alive && (mode === 'play' || mode === 'count');
  const ya = pMeshes[0].getObjectByName('youArrow'); if (ya) ya.position.y = 2.15 + Math.sin(now / 220) * 0.18;
  if (nextMesh.visible) { const nq = me.q + DIRS[pd][0], nr = me.r + DIRS[pd][1], nt = sim.tiles.get(key(nq, nr)); const bad = !nt || (nt.life >= 0 && nt.life <= 1); nextMesh.position.x = wx(nq, nr); nextMesh.position.z = wz(nr); nextMesh.material.color.setHex(bad ? 0xff3b30 : 0xffd23f); nextMesh.material.opacity = 0.65 + 0.3 * Math.sin(now / 120); }
  if (aimMesh.visible) { const mg = pMeshes[0]; aimMesh.position.x = mg.position.x + S3 * (DIRS[pd][0] + DIRS[pd][1] / 2) * 0.95; aimMesh.position.z = mg.position.z + 1.5 * DIRS[pd][1] * 0.95; aimMesh.rotation.y = headRot(pd); }
}
requestAnimationFrame(frame);

window.__crumble = { shovedBy, lastPush: () => lastPush, recordText, get paused() { return paused; }, bestLasted, youMarker: () => !!pMeshes[0]?.getObjectByName('youArrow'), nextVisible: () => nextMesh.visible, matchId: () => matchId, shoves: () => shoves, dash: () => { dashReq = true; }, fx: ev => shoveFx(ev), toastText: () => $('toast').style.display === 'block' ? $('toast').textContent : '', puffCount: () => puffs.length, mistake: () => mistake, projectMe() { const v = pMeshes[0].position.clone().project(cam); return { x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight, fogFar: scene.fog.far, camDist: cam.position.length() }; }, get sim() { return sim; }, get mode() { return mode; }, start: n => startMatch(n || 8), muted: isMuted, setHeading: d => { pending = d; }, errors: [] };
addEventListener('error', e => window.__crumble.errors.push(String(e.message)));
if (Q.get('autostart')) startMatch(+Q.get('n') || 8);
