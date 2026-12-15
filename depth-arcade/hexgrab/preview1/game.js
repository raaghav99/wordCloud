// Hexgrab (Depth Arcade preview1): single-player vs bots. Rendering + input only; every rule lives in rules.js.
import * as THREE from 'three';
import * as R from './rules.js';

const $ = id => document.getElementById(id);
const Q = new URLSearchParams(location.search);
const FAST = Q.has('fast'), AUTO = Q.has('auto');
const T_PICK = FAST ? 0.6 : 7, T_REVEAL = FAST ? 0.15 : 1.3, T_SETTLE = FAST ? 0.1 : 0.6;
const COLORS = ['#3a8dff', '#ff4d4d', '#3ddc84', '#ffd23f', '#b56cff', '#ff8c2b', '#2ee6d6', '#ff6fb5'];
const NAMES = ['You', 'Red', 'Green', 'Gold', 'Violet', 'Orange', 'Teal', 'Pink'];
const SQ3 = Math.sqrt(3);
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
  tower.add(body, cap, roof);
  const coins = new THREE.Group(); coins.position.y = 0.32; g.add(coins);
  for (let i = 0; i < R.VALUE[t] - 1; i++) { const c = new THREE.Mesh(coinGeo, gold); c.position.y = 0.06 + i * 0.1; coins.add(c); }
  if (R.VALUE[t] === 3) { const c = new THREE.Mesh(new THREE.OctahedronGeometry(0.28), gold); c.position.y = 0.5; c.userData.spin = true; coins.add(c); }
  const ring = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: '#fff', transparent: true, opacity: 0, depthWrite: false })); ring.position.y = 0.36; g.add(ring);
  return { g, base, tower, body, cap, roof, mat, coins, ring, pop: 1, owner: -2, home: false };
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
    tl.cap.visible = !home;
    if (animate) tl.pop = 0;
  } else tl.base.material.color.set(shade[(R.TILES[t].q - R.TILES[t].r + 90) % 3]);
}

// ---------- game flow
let G = null, phase = 'menu', timer = 0, pick = -1, N = 6, picks = null, events = null, markers = [], seedCounter = Number(Q.get('seed')) || (Date.now() % 100000);
const me = 0;
let valid = [];   // tiles the human may choose (claimable now)

function claimable(g, p) { return R.validTargets(g, p).filter(t => g.owner[t] < 0 || R.validTargets(g, p).includes(t) && strengthOf(g, p, t) > R.defence(g, t)); }
function strengthOf(g, p, t) { return R.NEIGH[t].reduce((s, u) => s + (g.owner[u] === p ? 1 : 0), 0); }

function newGame() {
  G = R.createGame(seedCounter++, N); clearMarkers();
  tiles.forEach((t, i) => { t.owner = -2; paintTile(i, G, false); t.pop = 1; });
  startRound();
  ['hint', 'bar', 'round'].forEach(i => { $(i).style.display = ''; });
  $('menu').classList.remove('on'); $('end').classList.remove('on'); hud();
}
function startRound() {
  phase = 'pick'; timer = T_PICK; pick = -1; picks = null;
  valid = claimable(G, me);
  setHint(valid.length ? 'Tap a glowing tile next to your land' : 'Nothing to take this round');
  $('go').style.display = 'block'; $('go').disabled = true;
  hud();
}
function lockIn() {
  if (phase !== 'pick') return;
  picks = R.aiPicks(G, me); picks[me] = pick;
  const r = R.step(G, picks); events = r.events; G2 = r.state;
  phase = 'reveal'; timer = T_REVEAL; $('go').style.display = 'none'; clearRings();
  showReveal(events); setHint(myResult(events));
}
let G2 = null;
function myResult(ev) {
  const e = ev.find(x => x.p === me);
  if (!e || e.result === 'skip') return 'You sat this one out';
  if (e.result === 'win') return e.prev >= 0 ? `Captured from ${NAMES[e.prev]}!` : 'Yours!';
  return e.rivals ? `Bounced! ${e.rivals + 1} players wanted it` : 'Too well defended';
}
function endReveal() {
  const prev = G; G = G2; tiles.forEach((_, t) => paintTile(t, G, true));
  clearMarkers(); phase = 'settle'; timer = T_SETTLE; hud(); void prev;
}
function afterSettle() { if (G.over) showEnd(); else startRound(); }

// ---------- markers
function clearMarkers() { markers.forEach(m => scene.remove(m)); markers = []; }
function clearRings() { tiles.forEach(t => { t.ring.material.opacity = 0; }); }
function showReveal(ev) {
  clearMarkers();
  const per = new Map();
  ev.filter(e => e.t >= 0).forEach(e => { if (!per.has(e.t)) per.set(e.t, []); per.get(e.t).push(e); });
  for (const [t, es] of per) es.forEach((e, i) => {
    const a = es.length > 1 ? (i / es.length) * Math.PI * 2 : 0, rr = es.length > 1 ? 0.42 : 0;
    const m = new THREE.Mesh(flagGeo, new THREE.MeshStandardMaterial({ color: COLORS[e.p], emissive: COLORS[e.p], emissiveIntensity: 0.5 }));
    m.position.set(wx(t) + Math.cos(a) * rr, 2.1, wz(t) + Math.sin(a) * rr); m.userData = { e, y: 2.1 };
    if (e.result === 'bounce') { m.material.transparent = true; m.material.opacity = 0.55; }
    scene.add(m); markers.push(m);
    if (e.result === 'bounce') { // red cross
      const x = new THREE.Group();
      for (const s of [1, -1]) { const b = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.12, 0.2), new THREE.MeshBasicMaterial({ color: '#ff3b3b' })); b.rotation.y = s * Math.PI / 4; x.add(b); }
      x.position.set(wx(t), 0.7, wz(t)); scene.add(x); markers.push(x); x.userData = { spin: 0 };
    }
  });
}

// ---------- input
const ray = new THREE.Raycaster(), ptr = new THREE.Vector2();
renderer.domElement.addEventListener('pointerdown', ev => {
  if (phase !== 'pick') return;
  ptr.set(ev.clientX / innerWidth * 2 - 1, -(ev.clientY / innerHeight) * 2 + 1);
  ray.setFromCamera(ptr, camera);
  const hit = ray.intersectObjects(baseMeshes, false)[0]; if (!hit) return;
  const t = hit.object.userData.t;
  if (!valid.includes(t)) { setHint('Pick a glowing tile next to your land'); return; }
  if (t === pick) { lockIn(); return; }   // tap again = lock in
  pick = t; $('go').disabled = false; setHint('Tap LOCK IN, tap it again, or wait');
});
$('go').onclick = () => { if (pick >= 0) lockIn(); };
addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && phase === 'pick' && pick >= 0) lockIn(); });
document.querySelectorAll('[data-n]').forEach(b => b.onclick = () => { N = +b.dataset.n; document.querySelectorAll('[data-n]').forEach(x => x.classList.toggle('sel', x === b)); });
$('play').onclick = newGame; $('again').onclick = newGame;
if (Q.get('n')) N = Number(Q.get('n'));
if (Q.has('start')) newGame();

// ---------- HUD
function setHint(s) { $('hint').textContent = s; }
function hud() {
  if (!G) return;
  $('top').innerHTML = [...Array(G.n).keys()].map(p => `<div class="chip${p === me ? ' me' : ''}"><i style="background:${COLORS[p]}">${p === me ? '★' : p + 1}</i>${G.score[p]}<small>${G.count[p]}▢</small></div>`).join('');
  $('round').textContent = `ROUND ${Math.min(G.round + 1, G.maxRounds)} / ${G.maxRounds}`;
}
function showEnd() {
  phase = 'over'; $('go').style.display = 'none'; clearRings(); setHint('');
  const rk = R.ranking(G), won = G.winners.includes(me);
  $('etitle').textContent = won ? (G.winners.length > 1 ? 'Tied for the win!' : 'You win!') : `${NAMES[G.winners[0]]} wins`;
  $('rank').innerHTML = rk.map((p, i) => `<div class="${G.winners.includes(p) ? 'w' : ''}"><i style="background:${COLORS[p]}"></i>${i + 1}. ${p === me ? 'You' : NAMES[p]}<span>${G.score[p]} pts · ${G.count[p]} tiles</span></div>`).join('');
  $('end').classList.add('on');
}

// ---------- loop
const clock = new THREE.Clock();
function easeBack(x) { const c = 2.2; return 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2); }
function frame() {
  const dt = Math.min(clock.getDelta(), 0.05), now = clock.elapsedTime;
  if (G) {
    timer -= dt;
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
      });
    } else if (phase === 'reveal') {
      $('bar').firstElementChild.style.transform = 'scaleX(0)';
      if (timer <= 0) endReveal();
    } else if (phase === 'settle') { if (timer <= 0) afterSettle(); }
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
  get state() { return G; }, get phase() { return phase; }, get pick() { return pick; }, get valid() { return valid; },
  tileScreen(t) { const v = new THREE.Vector3(wx(t), 0.4, wz(t)).project(camera); return { x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight }; },
};
