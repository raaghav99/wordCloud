// Hexgrab (Depth Arcade preview1): single-player vs bots. Rendering + input only; every rule lives in rules.js.
import * as THREE from 'three';
import * as R from './rules.js';

const $ = id => document.getElementById(id);
const Q = new URLSearchParams(location.search);
const FAST = Q.has('fast'), AUTO = Q.has('auto');
const T_PICK = FAST ? 0.6 : 7, T_REVEAL = FAST ? 0.15 : 1.3, T_SETTLE = FAST ? 0.1 : 0.6;
const COLORS = ['#3a8dff', '#ff4d4d', '#3ddc84', '#ffd23f', '#b56cff', '#ff8c2b', '#2ee6d6', '#ff6fb5'];
const NAMES = ['You', 'Red', 'Green', 'Gold', 'Violet', 'Orange', 'Teal', 'Pink'];
const SYM = ['●', '■', '▲', '◆', '◯', '▼', '▬', '⬢'];   // colour-blind aid: one distinct shape per seat (3D icon on towers + HUD)
const ICONS = [() => new THREE.SphereGeometry(0.2, 12, 8), () => new THREE.BoxGeometry(0.34, 0.34, 0.34), () => new THREE.ConeGeometry(0.24, 0.42, 4),
  () => new THREE.OctahedronGeometry(0.26), () => new THREE.TorusGeometry(0.2, 0.07, 8, 16), () => new THREE.TetrahedronGeometry(0.28),
  () => new THREE.BoxGeometry(0.5, 0.1, 0.2), () => new THREE.DodecahedronGeometry(0.24)].map(f => f());
const SQ3 = Math.sqrt(3);
// synthesised sounds (WebAudio, no assets) + mute switch
let muted = localStorage.getItem('hexgrab:mute') === '1', ac = null;
function tone(f, d = 0.12, type = 'sine', vol = 0.12, slide = 0, delay = 0) {
  if (muted) return; try {
    ac = ac || new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === 'suspended') ac.resume();
    const t0 = ac.currentTime + delay, o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f, t0);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, f + slide), t0 + d);
    g.gain.setValueAtTime(vol, t0); g.gain.exponentialRampToValueAtTime(0.001, t0 + d); o.connect(g).connect(ac.destination); o.start(t0); o.stop(t0 + d + 0.02);
  } catch { /* audio not available */ }
}
const SFX = { tick: () => tone(1000, 0.05, 'square', 0.04), pick: () => tone(660, 0.07, 'triangle'), lock: () => { tone(440, 0.09, 'square', 0.07); tone(880, 0.12, 'triangle', 0.1, 0, 0.07); },
  win: () => { tone(523, 0.1, 'triangle'); tone(784, 0.16, 'triangle', 0.12, 0, 0.08); }, steal: () => { tone(300, 0.2, 'sawtooth', 0.09, 400); tone(900, 0.12, 'triangle', 0.1, 0, 0.12); },
  bounce: () => tone(200, 0.22, 'square', 0.08, -120), lose: () => tone(330, 0.3, 'sawtooth', 0.07, -200),
  fanfare: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.22, 'triangle', 0.12, 0, i * 0.12)) };
const wx = t => SQ3 * (R.TILES[t].q + R.TILES[t].r / 2), wz = t => 1.5 * R.TILES[t].r;

// ---------- three scene
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'low-power' });
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
document.body.prepend(renderer.domElement);
const scene = new THREE.Scene(); scene.background = new THREE.Color('#101826');
scene.add(new THREE.HemisphereLight('#dfe9ff', '#2a3350', 1.5));
const sun = new THREE.DirectionalLight('#fff3dd', 2.2); sun.position.set(-6, 14, 8); scene.add(sun);
const camera = new THREE.PerspectiveCamera(40, 1, 0.5, 100);
const ground = new THREE.Mesh(new THREE.CylinderGeometry(9.2, 9.6, 0.3, 48), new THREE.MeshStandardMaterial({ color: '#17233a', roughness: 1 }));
ground.position.y = -0.2; scene.add(ground);

function fit() {
  const w = innerWidth, h = innerHeight; renderer.setSize(w, h); camera.aspect = w / h;
  const portrait = w < h, vf = THREE.MathUtils.degToRad(camera.fov / 2), hf = Math.atan(Math.tan(vf) * camera.aspect);
  const tilt = THREE.MathUtils.degToRad(portrait ? 62 : 56);
  const needW = 8.3 / Math.tan(hf), needH = (portrait ? 7.2 : 10.2) / Math.tan(vf);
  const d = Math.max(needW, needH);
  const ty = portrait ? 0.2 : 1.5;   // aim a bit below the middle so the bottom buttons stay clear
  camera.position.set(0, Math.sin(tilt) * d, ty + Math.cos(tilt) * d); camera.lookAt(0, 0, ty);
  camera.updateProjectionMatrix();
}
addEventListener('resize', fit); fit();

// ---------- tiles
const shade = ['#2f4466', '#2a3d5c', '#344a6e'];
const hexGeo = new THREE.CylinderGeometry(0.96, 0.96, 0.32, 6); hexGeo.translate(0, 0.16, 0);
const towerGeo = new THREE.CylinderGeometry(0.46, 0.55, 1, 12); towerGeo.translate(0, 0.5, 0);
const capGeo = new THREE.CylinderGeometry(0.6, 0.5, 0.14, 12);
const roofGeo = new THREE.ConeGeometry(0.62, 0.55, 12);
const coinGeo = new THREE.CylinderGeometry(0.34, 0.34, 0.09, 16);
const ringGeo = new THREE.RingGeometry(0.66, 0.86, 6); ringGeo.rotateZ(Math.PI / 6); ringGeo.rotateX(-Math.PI / 2);
const flagGeo = new THREE.ConeGeometry(0.36, 0.8, 4); flagGeo.rotateX(Math.PI);
const gold = new THREE.MeshStandardMaterial({ color: '#ffc83a', metalness: 0.5, roughness: 0.35, emissive: '#6a4a00' });
const tiles = R.TILES.map((tl, t) => {
  const g = new THREE.Group(); g.position.set(wx(t), 0, wz(t)); scene.add(g);
  const base = new THREE.Mesh(hexGeo, new THREE.MeshStandardMaterial({ color: shade[(tl.q - tl.r + 90) % 3], roughness: 0.8 })); g.add(base); base.userData.t = t;
  const tower = new THREE.Group(); tower.position.y = 0.32; g.add(tower);
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.45, metalness: 0.1 });
  const body = new THREE.Mesh(towerGeo, mat), cap = new THREE.Mesh(capGeo, mat), roof = new THREE.Mesh(roofGeo, mat);
  const icon = new THREE.Mesh(ICONS[0], mat); tower.add(body, cap, roof, icon);
  const coins = new THREE.Group(); coins.position.y = 0.32; g.add(coins);
  for (let i = 0; i < R.VALUE[t] - 1; i++) { const c = new THREE.Mesh(coinGeo, gold); c.position.y = 0.06 + i * 0.1; coins.add(c); }
  if (R.VALUE[t] === 3) { const c = new THREE.Mesh(new THREE.OctahedronGeometry(0.28), gold); c.position.y = 0.5; c.userData.spin = true; coins.add(c); }
  const ring = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: '#fff', transparent: true, opacity: 0, depthWrite: false })); ring.position.y = 0.36; g.add(ring);
  return { g, base, tower, body, cap, roof, mat, coins, ring, icon, pop: 1, owner: -2, home: false };
});
tiles.forEach(t => { t.tower.visible = false; });
const baseMeshes = tiles.map(x => x.base);

function paintTile(t, g, animate) {
  const o = g.owner[t], tl = tiles[t], home = g.homes.includes(t);
  if (tl.owner === o && tl.home === home) return; tl.owner = o; tl.home = home;
  tl.tower.visible = o >= 0; tl.coins.visible = o < 0;
  if (o >= 0) {
    const col = new THREE.Color(COLORS[o]); tl.mat.color.copy(col); tl.mat.emissive.copy(col).multiplyScalar(0.12);
    tl.base.material.color.copy(col).multiplyScalar(0.38);
    const h = home ? 1.15 : 0.45 + R.VALUE[t] * 0.42;
    tl.body.scale.y = h; tl.cap.position.y = h; tl.roof.position.y = h + 0.3; tl.roof.visible = home;
    tl.cap.visible = !home; tl.icon.geometry = ICONS[o]; tl.icon.position.y = h + (home ? 0.75 : 0.3); tl.icon.material = tl.mat;
    if (animate) tl.pop = 0;
  } else tl.base.material.color.set(shade[(R.TILES[t].q - R.TILES[t].r + 90) % 3]);
}

// ---------- game flow
let G2 = null, G = null, phase = 'menu', timer = 0, pick = -1, N = 6, picks = null, events = null, markers = [], seedCounter = Number(Q.get('seed')) || (Date.now() % 100000);
const me = 0;
let weak = 0, weakTiles = [], valid = [];   // tiles the human may choose (claimable now)

function claimable(g, p) { return R.validTargets(g, p).filter(t => g.owner[t] < 0 || R.validTargets(g, p).includes(t) && strengthOf(g, p, t) > R.defence(g, t)); }
function strengthOf(g, p, t) { return R.NEIGH[t].reduce((s, u) => s + (g.owner[u] === p ? 1 : 0), 0); }

function newGame() {
  paused = false; G = R.createGame(seedCounter++, N); clearMarkers(); clearLabels(); clearRings(); G2 = null;
  tiles.forEach((t, i) => { t.owner = -2; paintTile(i, G, false); t.pop = 1; });
  startRound(); SFX.pick();
  ['hint', 'bar', 'round'].forEach(i => { $(i).style.display = ''; });
  $('menu').classList.remove('on'); $('end').classList.remove('on'); hud();
}
function startRound() {
  paused = false;
  phase = 'pick'; timer = T_PICK; pick = -1; picks = null;
  valid = claimable(G, me);
  weakTiles = R.validTargets(G, me).filter(t => !valid.includes(t)); weak = weakTiles.length;   // enemy tiles next to you that are too well guarded to take
  const wk = weak ? ` · ${weak} enemy tile${weak > 1 ? 's' : ''} too strong` : '';
  setHint((!valid.length ? 'Nothing to take this round' : G.round < 3 ? 'Pick a tile next to your land (glowing)' : 'Tap a glowing tile') + wk);
  $('go').style.display = 'block'; $('go').disabled = true;
  hud();
}
function lockIn() {
  if (phase !== 'pick') return; paused = false;
  SFX.lock(); picks = R.aiPicks(G, me, LEVEL); picks[me] = pick;
  const r = R.step(G, picks); events = r.events; G2 = r.state;
  phase = 'reveal'; timer = T_REVEAL; $('go').style.display = 'none'; clearRings();
  showReveal(events); setHint(myResult(events)); revealSound(events);
}
function myResult(ev) {
  const e = ev.find(x => x.p === me);
  if (!e || e.result === 'skip') return 'You sat this one out';
  if (e.result === 'win') return e.prev >= 0 ? `Captured from ${NAMES[e.prev]}!` : 'Yours!';
  return e.rivals ? `Bounced! ${e.rivals + 1} players wanted it` : 'Too well defended';
}
function revealSound(ev) {
  const e = ev.find(x => x.p === me);
  if (e && e.result === 'win') (e.prev >= 0 ? SFX.steal : SFX.win)(); else if (e && e.result === 'bounce') SFX.bounce();
  else if (ev.some(x => x.result === 'win' && x.prev === me)) SFX.lose();
}
// steal preview: when you select a tile somebody owns, show your strength against its guard BEFORE you lock in (rivals may still pick it too)
function previewSteal(t) {
  clearLabels(); if (G.owner[t] < 0 || G.owner[t] === me) return;
  const mine = strengthOf(G, me, t), def = R.defence(G, t), ok = mine > def;
  const el = document.createElement('div'); el.className = 'lbl ' + (ok ? 'ok' : 'bad'); el.dataset.preview = '1';
  el.textContent = ok ? `${mine} vs ${def} guard: you take it` : mine === def ? `${mine} = ${def} guard: bounces` : `${mine} vs ${def} guard: too weak`;
  const p = tileScreen(t, 1.3); el.style.left = p.x + 'px'; el.style.top = p.y + 'px'; $('lbls').appendChild(el);
}
function clearLabels() { $('lbls').innerHTML = ''; }
// small numbers on contested / stolen tiles so the outcome is understandable: "2 vs 1" (attacker strength vs defence), "2 = 2" for ties
function showLabels(ev) {
  clearLabels(); const per = new Map();
  ev.filter(e => e.t >= 0).forEach(e => { if (!per.has(e.t)) per.set(e.t, []); per.get(e.t).push(e); });
  for (const [t, es] of per) {
    if (es.length < 2 && es[0].prev < 0 && es[0].result === 'win') continue;   // plain empty tile: nothing to explain
    const sorted = es.map(x => x.s).sort((a, b) => b - a), tied = sorted.length > 1 && sorted[0] === sorted[1];
    const won = es.some(x => x.result === 'win'), def = es[0].def, owned = es[0].prev >= 0;
    let txt;
    if (tied) txt = sorted.slice(0, 3).join(' = ');
    else if (sorted.length > 1) txt = sorted[0] + ' vs ' + sorted[1];
    else txt = sorted[0] + (owned && sorted[0] === def ? ' = ' : ' vs ') + def + (owned ? ' guard' : '');   // equal strength on a guarded tile bounces, so show "="
    if (sorted.length > 1 && owned && !tied) txt += ' vs ' + def + ' guard';
    const el = document.createElement('div'); el.className = 'lbl ' + (won ? 'ok' : 'bad'); el.textContent = txt;
    const p = tileScreen(t, 1.3); el.style.left = p.x + 'px'; el.style.top = p.y + 'px'; $('lbls').appendChild(el);
  }
}
function endReveal() {
  clearLabels();
  const prev = G; G = G2; tiles.forEach((_, t) => paintTile(t, G, true));
  clearMarkers(); phase = 'settle'; timer = T_SETTLE; hud(); void prev;
}
function afterSettle() { if (G.over) showEnd(); else startRound(); }

// ---------- markers
function clearMarkers() { markers.forEach(m => scene.remove(m)); markers = []; }
function clearRings() { tiles.forEach(t => { t.ring.material.opacity = 0; }); }
function showReveal(ev) {
  clearMarkers(); showLabels(ev);
  const per = new Map();
  ev.filter(e => e.t >= 0).forEach(e => { if (!per.has(e.t)) per.set(e.t, []); per.get(e.t).push(e); });
  for (const [t, es] of per) es.forEach((e, i) => {
    const a = es.length > 1 ? (i / es.length) * Math.PI * 2 : 0, rr = es.length > 1 ? 0.42 : 0;
    const m = new THREE.Mesh(flagGeo, new THREE.MeshStandardMaterial({ color: COLORS[e.p], emissive: COLORS[e.p], emissiveIntensity: 0.5 }));
    m.position.set(wx(t) + Math.cos(a) * rr, 2.1, wz(t) + Math.sin(a) * rr); m.userData = { e, y: 2.1 };
    if (e.result === 'bounce') { m.material.transparent = true; m.material.opacity = 0.55; }
    scene.add(m); markers.push(m);
    if (e.result === 'bounce' && i === 0) { // red cross
      const x = new THREE.Group();
      for (const s of [1, -1]) { const b = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.12, 0.2), new THREE.MeshBasicMaterial({ color: '#ff3b3b' })); b.rotation.y = s * Math.PI / 4; x.add(b); }
      x.position.set(wx(t), 0.7, wz(t)); scene.add(x); markers.push(x); x.userData = { spin: 0 };
    }
  });
}

// ---------- input
const WHITE = new THREE.Color('#fff');
const ray = new THREE.Raycaster(), ptr = new THREE.Vector2();
renderer.domElement.addEventListener('pointerdown', ev => {
  if (phase !== 'pick') return;
  ptr.set(ev.clientX / innerWidth * 2 - 1, -(ev.clientY / innerHeight) * 2 + 1);
  ray.setFromCamera(ptr, camera);
  const hit = ray.intersectObjects(baseMeshes, false)[0]; if (!hit) return;
  const t = hit.object.userData.t;
  if (!valid.includes(t)) { setHint(G.owner[t] === me ? 'That is your land. Pick a glowing tile' : 'Pick a glowing tile next to your land'); return; }
  if (t === pick) { lockIn(); return; }   // tap again = lock in
  pick = t; SFX.pick(); previewSteal(t); $('go').disabled = false; setHint('Tap LOCK IN, tap it again, or wait');
});
$('go').onclick = () => { if (pick >= 0) lockIn(); };
let rAt = 0, paused = false;
addEventListener('keydown', e => { if (e.key.toLowerCase() === 'p' && !e.repeat && G && phase === 'pick') { paused = !paused; setHint(paused ? 'Paused · press P to resume' : 'Tap a glowing tile'); return; }
  if (e.key.toLowerCase() === 'r' && !e.repeat && G && phase !== 'over') { const t = performance.now(); if (rAt && t - rAt < 2000) { rAt = 0; newGame(); } else { rAt = t; setHint('Press R again to restart'); } return; }   // R twice restarts
  if ((e.key === 'Enter' || e.key === ' ') && phase === 'over' && !e.repeat) { e.preventDefault(); $('again').click(); return; }
  if ((e.key === 'Enter' || e.key === ' ') && phase === 'pick' && pick >= 0) lockIn(); });
let LEVEL = +localStorage.getItem('hexgrab:level') || 0;   // bot level -1/0/1
const paintLv = () => document.querySelectorAll('[data-lv]').forEach(x => x.classList.toggle('sel', +x.dataset.lv === LEVEL));
document.querySelectorAll('[data-lv]').forEach(b => b.onclick = () => { LEVEL = +b.dataset.lv; localStorage.setItem('hexgrab:level', String(LEVEL)); paintLv(); }); paintLv();
document.querySelectorAll('[data-n]').forEach(b => b.onclick = () => { N = +b.dataset.n; document.querySelectorAll('[data-n]').forEach(x => x.classList.toggle('sel', x === b)); });
$('play').onclick = newGame; $('again').onclick = newGame;
if (Q.get('n')) N = Number(Q.get('n'));
if (Q.has('start')) newGame();

function tileScreen(t, y = 0.4) { const v = new THREE.Vector3(wx(t), y, wz(t)).project(camera); return { x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight }; }
$('mute').onclick = () => { muted = !muted; localStorage.setItem('hexgrab:mute', muted ? '1' : '0'); $('mute').textContent = muted ? '🔇' : '🔊'; if (!muted) SFX.pick(); };
$('mute').textContent = muted ? '🔇' : '🔊';
// ---------- HUD
function setHint(s) { $('hint').textContent = s; }
function hud() {
  if (!G) return;
  $('top').innerHTML = [...Array(G.n).keys()].map(p => `<div class="chip${p === me ? ' me' : ''}"><i style="background:${COLORS[p]}">${SYM[p]}</i>${p === me ? 'YOU ' : ''}${G.score[p]}<small>${G.count[p]}▢</small></div>`).join('');
  $('round').textContent = `ROUND ${Math.min(G.round + 1, G.maxRounds)} / ${G.maxRounds}`;
}
function recordLine(won) {   // wins / games on this device
  try { const k = 'hexgrab:rec'; const r = JSON.parse(localStorage.getItem(k) || '{"w":0,"g":0}'); r.g++; if (won) r.w++; localStorage.setItem(k, JSON.stringify(r)); return `<div class="rec"><span>Your record</span><span>${r.w} win${r.w === 1 ? '' : 's'} in ${r.g} game${r.g === 1 ? '' : 's'}</span></div>`; } catch (e) { return ''; }
}
function marginLine(rk, won) {   // how far ahead / behind you finished
  const mine = G.score[me], other = Math.max(...rk.filter(p => p !== me).map(p => G.score[p])), d = Math.abs(mine - other);
  return `<div class="rec"><span>${d === 0 ? 'Level on points' : won ? 'You won by' : 'You finished behind by'}</span><span>${d === 0 ? '' : d + ' pt' + (d === 1 ? '' : 's')}</span></div>`;
}
function showEnd() {
  phase = 'over'; $('go').style.display = 'none'; clearRings(); setHint('');
  const rk = R.ranking(G), won = G.winners.includes(me);
  $('etitle').textContent = won ? (G.winners.length > 1 ? 'Tied for the win!' : 'You win!') : `${NAMES[G.winners[0]]} wins`;
  $('rank').innerHTML = rk.map((p, i) => `<div class="${G.winners.includes(p) ? 'w' : ''}"><i style="background:${COLORS[p]}">${SYM[p]}</i>${i + 1}. ${p === me ? 'You' : NAMES[p]}<span>${G.score[p]} pts · ${G.count[p]} tiles</span></div>`).join('') + marginLine(rk, won) + recordLine(won);
  $('end').classList.add('on'); (won ? SFX.fanfare : SFX.lose)();
}

// ---------- loop
const clock = new THREE.Clock();
function easeBack(x) { const c = 2.2; return 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2); }
function frame() {
  const dt = Math.min(clock.getDelta(), 0.05), now = clock.elapsedTime;
  if (G) {
    const t0 = timer; if (!paused) timer -= dt;
    if (phase === 'pick' && !AUTO) { const a = Math.ceil(t0), b = Math.ceil(timer); if (a !== b && b >= 1 && b <= 3) SFX.tick(); }   // last three seconds: tick
    if (phase === 'pick') {
      if (AUTO && pick < 0) { pick = R.aiPick(G, me); }
      $('bar').firstElementChild.style.transform = `scaleX(${Math.max(0, timer / T_PICK)})`;
      if (AUTO ? timer < T_PICK - 0.05 : false) lockIn();
      else if (timer <= 0) { if (pick < 0) { picks = null; } lockIn2(); }
      const pulse = 0.55 + 0.35 * Math.sin(now * 6);
      tiles.forEach((tl, t) => {
        const isV = valid.includes(t), isP = pick === t;
        tl.ring.material.opacity = isP ? 1 : isV ? pulse * 0.9 : 0;
        tl.ring.material.color.set(isP ? '#ffd23f' : G.owner[t] >= 0 ? '#ff7a7a' : '#ffffff');
        tl.ring.scale.setScalar(isP ? 1.12 + 0.05 * Math.sin(now * 10) : 1);
        if (!isV && !isP && weakTiles.includes(t)) { tl.ring.material.opacity = 0.3; tl.ring.material.color.set('#8a8a8a'); tl.ring.scale.setScalar(0.92); }   // too strong: dim grey ring
        if (!isV && !isP && G.owner[t] === me) { tl.ring.material.opacity = 0.3 + 0.25 * Math.sin(now * 4); tl.ring.material.color.set(COLORS[me]).lerp(WHITE, 0.5); }
      });
      if (valid.length === 0 && pick < 0 && timer < T_PICK - 0.9) lockIn();   // nothing to take: do not make the player wait
    } else if (phase === 'reveal' || phase === 'settle') {
      tiles.forEach((tl, t) => { if (G.owner[t] === me) { tl.ring.material.opacity = 0.3 + 0.25 * Math.sin(now * 4); tl.ring.material.color.set(COLORS[me]).lerp(WHITE, 0.5); tl.ring.scale.setScalar(1); } });
      if (phase === 'settle') { if (timer <= 0) afterSettle(); } else {
      $('bar').firstElementChild.style.transform = 'scaleX(0)';
      if (timer <= 0) endReveal(); }
    }
    tiles.forEach(tl => {
      if (tl.pop < 1) { tl.pop = Math.min(1, tl.pop + dt * 3.2); const s = Math.max(0.001, easeBack(tl.pop)); tl.tower.scale.setScalar(s); }
      else tl.tower.scale.setScalar(1);
      tl.coins.children.forEach(c => { if (c.userData.spin) c.rotation.y = now * 2; });
    });
    markers.forEach(m => { if (m.userData.e) m.position.y = m.userData.y + Math.sin(now * 8) * 0.12; if (m.userData.spin !== undefined) m.scale.setScalar(1 + 0.1 * Math.sin(now * 12)); });
  }
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}
function lockIn2() { if (phase !== 'pick') return; lockIn(); }
requestAnimationFrame(frame);

// test / debug hooks (also handy for the later mp.js hookup)
window.__hexgrab = {
  get state() { return G; }, get phase() { return phase; }, set phase(v) { phase = v; }, get pick() { return pick; }, get valid() { return valid; },
  marginLine, recordLine, get level() { return LEVEL; }, get paused() { return paused; }, SFX, get timer() { return timer; }, set timer(v) { timer = v; }, tileScreen, previewSteal, get weak() { return weak; }, get weakTiles() { return weakTiles; }, restart: newGame, get muted() { return muted; }, get labels() { return [...document.querySelectorAll('.lbl')].map(e => e.textContent); },
};
