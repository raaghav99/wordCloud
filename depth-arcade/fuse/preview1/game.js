import * as THREE from 'three';
import { newGame, step, seatAngle, CFG } from './rules.js';
import { newAI, aiTaps } from './ai.js';

const Q = new URLSearchParams(location.search);
const N = Math.max(6, Math.min(8, +Q.get('n') || 8));
const SEED = +Q.get('seed') || (Date.now() % 100000);
const HUMAN = 0;
const COLORS = [0xffd23f, 0xff5a5a, 0x4aa8ff, 0x5be37a, 0xc77dff, 0xff9a3c, 0x3fe0d0, 0xff7ac8];
const NAMES = ['YOU', 'Bolt', 'Pip', 'Moss', 'Zed', 'Rue', 'Kit', 'Nox'];
const $ = id => document.getElementById(id);
let RX = 5.4, RZ = 4.2;   // ring radii (ellipse; set per aspect in resize)
const pos = (a, k = 1) => new THREE.Vector3(Math.sin(a) * RX * k, 0, Math.cos(a) * RZ * k);

// ---- scene
const renderer = new THREE.WebGLRenderer({ canvas: $('c'), antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
const scene = new THREE.Scene(); scene.background = new THREE.Color(0x24407a); scene.fog = new THREE.Fog(0x24407a, 20, 40);
const cam = new THREE.PerspectiveCamera(45, 1, 0.1, 100);
function resize() {
  const w = innerWidth, h = innerHeight; renderer.setSize(w, h, false); cam.aspect = w / h;
  const portrait = w / h < 1;
  RX = portrait ? 3.1 : 5.6; RZ = portrait ? 5.4 : 3.9;
  const d = portrait ? 24 : 15.5;
  cam.position.set(0, d * (portrait ? 0.93 : 0.8), d * (portrait ? 0.36 : 0.6)); cam.lookAt(0, 0, portrait ? 0.2 : 0.9); if (portrait) cam.clearViewOffset(); else cam.setViewOffset(w, h, 0, -50, w, h);
  cam.updateProjectionMatrix();
  floor.scale.set(RX / 6.2 + 0.18, 1, RZ / 6.2 + 0.18); rim.scale.set(RX / 6.2 + 0.18, RZ / 6.2 + 0.18, 1);
}
addEventListener('resize', resize);
scene.add(new THREE.HemisphereLight(0xcfe6ff, 0x3a2a55, 1.1));
const sun = new THREE.DirectionalLight(0xffffff, 1.6); sun.position.set(4, 10, 6); scene.add(sun);
const floor = new THREE.Mesh(new THREE.CylinderGeometry(6.2, 6.4, 0.6, 48), new THREE.MeshStandardMaterial({ color: 0x35508f, roughness: 0.8 })); floor.position.y = -0.3; scene.add(floor);
const rim = new THREE.Mesh(new THREE.TorusGeometry(6.25, 0.12, 8, 64), new THREE.MeshStandardMaterial({ color: 0xffd23f })); rim.rotation.x = Math.PI / 2; scene.add(rim);
function label(text, color) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 80; const g = c.getContext('2d');
  g.font = '900 52px system-ui'; g.textAlign = 'center'; g.lineWidth = 10; g.strokeStyle = '#0b1a2e'; g.strokeText(text, 128, 58); g.fillStyle = color; g.fillText(text, 128, 58);
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthTest: false })); sp.scale.set(2.0, 0.62, 1); sp.renderOrder = 5; return sp;
}
const people = [];
for (let i = 0; i < N; i++) {
  const g = new THREE.Group(), col = COLORS[i];
  const mat = new THREE.MeshStandardMaterial({ color: col, roughness: 0.5 });
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.5, 0.7, 6, 14), mat); body.position.y = 0.85; g.add(body);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.4, 16, 12), new THREE.MeshStandardMaterial({ color: 0xffe0bd })); head.position.y = 1.75; g.add(head);
  for (const x of [-0.14, 0.14]) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), new THREE.MeshBasicMaterial({ color: 0x111111 })); e.position.set(x, 1.8, 0.36); g.add(e); }
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.75, 0.95, 28), new THREE.MeshBasicMaterial({ color: col, side: THREE.DoubleSide })); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.02; g.add(ring);
  const shield = new THREE.Mesh(new THREE.SphereGeometry(1.15, 16, 12), new THREE.MeshBasicMaterial({ color: 0x7fe0ff, transparent: true, opacity: 0.12 })); shield.position.y = 1.1; g.add(shield);
  const lab = label(NAMES[i], '#' + col.toString(16).padStart(6, '0')); lab.position.y = 2.7; g.add(lab);
  if (i === HUMAN) { const ar = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.55, 4), new THREE.MeshBasicMaterial({ color: 0xffd23f, depthTest: false })); ar.rotation.x = Math.PI; ar.position.y = 3.35; ar.name = 'youArrow'; ar.renderOrder = 6; g.add(ar); }
  const a = seatAngle(i, N); g.rotation.y = a + Math.PI; scene.add(g);
  people.push({ g, mat, shield, body });
}
// bomb
const bomb = new THREE.Group();
const bm = new THREE.Mesh(new THREE.SphereGeometry(0.42, 18, 14), new THREE.MeshStandardMaterial({ color: 0x151515, roughness: 0.35, emissive: 0x000000 })); bomb.add(bm);
const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 0.18, 10), new THREE.MeshStandardMaterial({ color: 0x888888 })); cap.position.y = 0.46; bomb.add(cap);
const spark = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffd23f })); spark.position.y = 0.72; bomb.add(spark);
scene.add(bomb);
// aim arrow on the floor
const arrow = new THREE.Group();
const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.05, 1), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9 })); arrow.add(shaft);
const head = new THREE.Mesh(new THREE.ConeGeometry(0.55, 0.9, 3), new THREE.MeshBasicMaterial({ color: 0xffffff })); head.rotation.x = Math.PI / 2; head.rotation.z = Math.PI; arrow.add(head);
arrow.position.y = 0.06; scene.add(arrow);
// blast + sparks
const blast = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), new THREE.MeshBasicMaterial({ color: 0xff8a2a, transparent: true, opacity: 0 })); scene.add(blast);
let blastT = 99, blastAt = new THREE.Vector3();

// ---- sound (synth, no assets)
let actx = null, muted = localStorage.getItem('fuse:mute') === '1';
function tone(f, d, type = 'sine', v = 0.2, slide = 0, delay = 0) { if (muted) return; try { actx = actx || new (window.AudioContext || window.webkitAudioContext)(); const t = actx.currentTime + delay, o = actx.createOscillator(), g = actx.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, f + slide), t + d); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.001, t + d); o.connect(g).connect(actx.destination); o.start(t); o.stop(t + d + 0.02); } catch (e) { } }
const SFX = { throw: () => tone(500, 0.12, 'triangle', 0.2, 500), block: () => { tone(900, 0.1, 'square', 0.15); tone(1300, 0.12, 'square', 0.12, 0, 0.06); }, boom: () => { tone(140, 0.5, 'sawtooth', 0.35, -100); tone(70, 0.6, 'square', 0.25, -30); }, go: () => tone(660, 0.15, 'triangle', 0.2), win: () => [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.18, 'triangle', 0.2, 0, i * 0.12)), tick: () => tone(1500, 0.03, 'square', 0.05) };
const mb = $('mute'); const paintMute = () => { mb.textContent = muted ? '🔇' : '🔊'; mb.setAttribute('aria-label', muted ? 'Sound off' : 'Sound on'); };
mb.onclick = e => { e.stopPropagation(); muted = !muted; localStorage.setItem('fuse:mute', muted ? '1' : '0'); paintMute(); }; paintMute();
// ---- game state
let S, AI, acc = 0, tapQueued = false, tapAt = 0, last = 0, started = false, bot = Q.has('bot');
let LEVEL = +localStorage.getItem('fuse:level') || 0;   // bot level shift
const paintLevel = () => document.querySelectorAll('#lv button').forEach(b => { b.style.opacity = +b.dataset.b === LEVEL ? 1 : 0.55; });
document.querySelectorAll('#lv button').forEach(b => b.onclick = () => { LEVEL = +b.dataset.b; localStorage.setItem('fuse:level', String(LEVEL)); paintLevel(); if (!started) reset(); }); paintLevel();
function reset() { S = newGame(N, SEED + (resetCount++)); AI = newAI(N, SEED, LEVEL); acc = 0; }
let resetCount = 0;
reset();
const chips = [];
for (let i = 0; i < N; i++) { const d = document.createElement('div'); d.className = 'chip' + (i === HUMAN ? ' me' : ''); d.innerHTML = `<i style="background:#${COLORS[i].toString(16).padStart(6, '0')}"></i><span>${NAMES[i]}</span><em></em>`; $('chips').appendChild(d); chips.push(d); }
function tap() { tapQueued = true; tapAt = performance.now(); }
addEventListener('pointerdown', e => { if (e.target.closest('.ov,a')) return; tap(); });
let rAt = 0, paused = false;
addEventListener('keydown', e => { if (e.key.toLowerCase() === 'p' && !e.repeat && started && S.phase !== 'over') { paused = !paused; return; }   // P pauses
  if (e.key.toLowerCase() === 'r' && !e.repeat && started) { const t = performance.now(); if (rAt && t - rAt < 2000) { rAt = 0; reset(); begin(); } else rAt = t; return; }   // R twice restarts
  if ((e.code === 'Space' || e.code === 'Enter') && $('end').classList.contains('on')) { e.preventDefault(); if (!e.repeat) $('again').click(); return; }   // Enter/Space on results = play again
  if (e.code === 'Space' || e.code === 'Enter') { e.preventDefault(); if (started && !e.repeat) tap(); } });
function begin() { $('start').classList.remove('on'); $('end').classList.remove('on'); started = true; }
$('play').onclick = begin;
$('again').onclick = () => { reset(); begin(); };
if (Q.has('auto') || bot) begin();

const seatPos = i => pos(seatAngle(i, N), 1);
function holderOffset(i) { return pos(seatAngle(i, N), 0.72); }
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, (now - last) / 1000 || 0); last = now;
  if (started && S.phase !== 'over' && !paused) {
    acc += dt;
    while (acc >= 1 / 60) {
      acc -= 1 / 60;
      const taps = aiTaps(AI, S, bot ? -1 : HUMAN, 1 / 60);
      if (tapQueued) { if (performance.now() - tapAt < 400) taps[HUMAN] = true; tapQueued = false; }   // kept until a sim step consumes it (high-refresh displays have frames with no step); stale taps are dropped
      const prev = S; S = step(S, taps, 1 / 60);
      for (const ev of S.events) onEvent(ev);
      if (prev.phase !== 'over' && S.phase === 'over') showEnd();
    }
  }
  if (!started || S.phase === 'over') tapQueued = false;
  draw(now / 1000, dt);
}
let closeUntil = 0;
function onEvent(ev) {
  if ((ev.type === 'throw' || ev.type === 'reflect') && ev.to === HUMAN && navigator.vibrate && matchMedia('(pointer:coarse)').matches) navigator.vibrate(30);   // the bomb is coming at you
  if (ev.type === 'throw' && ev.from === HUMAN && S.fuse < 1.5 && S.fuse > 0) closeUntil = performance.now() + 1300;   // threw it away with the fuse nearly out
  if (ev.type === 'throw' || ev.type === 'reflect') SFX.throw(); else if (ev.type === 'go') SFX.go();
  if (ev.type === 'block') SFX.block(); if (ev.type === 'boom') SFX.boom(); if (ev.type === 'over') SFX.win();
  if (ev.type === 'boom') { blastT = 0; blastAt.copy(seatPos(ev.at)).setY(1.2); if (navigator.vibrate && ev.at === HUMAN) navigator.vibrate(200); }
  if (ev.type === 'block') { const p = people[ev.at]; p.flash = 0.4; }
}
function draw(t, dt) {
  const holdPos = new THREE.Vector3();
  const fl = S.flight;
  if (S.phase === 'boom' && S.loser >= 0) bomb.visible = false; else bomb.visible = S.phase !== 'over';
  if (fl) {
    const k = Math.min(1, fl.t / fl.dur), a = holderOffset(fl.from), b = holderOffset(fl.to);
    holdPos.lerpVectors(a, b, k); holdPos.y = 1.6 + Math.sin(k * Math.PI) * 2.2;
  } else { holdPos.copy(holderOffset(S.holder)); holdPos.y = 1.5; }
  bomb.position.copy(holdPos);
  const left = Math.max(0, S.fuse), urgency = S.phase === 'play' ? 1 - left / S.fuse0 : 0;
  const rate = 3 + urgency * 14, pulse = (Math.sin(t * rate * 2) + 1) / 2;
  bm.material.emissive.setRGB(urgency * pulse * 0.9, 0, 0); bomb.scale.setScalar(1 + pulse * 0.1 * (0.3 + urgency));
  spark.scale.setScalar(0.8 + Math.random() * 0.6);
  const holding = S.phase === 'play' && !fl;
  arrow.visible = holding;
  if (holding) {
    const a = holderOffset(S.holder), b = seatPos(nearest()).multiplyScalar(0.8), d = new THREE.Vector3().subVectors(b, a), len = d.length();
    arrow.position.copy(a).addScaledVector(d, 0.5).setY(0.06); arrow.rotation.y = Math.atan2(d.x, d.z);
    shaft.scale.z = Math.max(0.5, len - 1.2); shaft.position.z = -0.45; head.position.z = len / 2 - 0.5;
  }
  const target = holding ? nearest() : (fl ? fl.to : -1);
  const ya = people[HUMAN].g.getObjectByName('youArrow'); if (ya) ya.position.y = 3.35 + Math.sin(t * 5) * 0.15;
  people.forEach((p, i) => {
    const hot = (holding && i === S.holder) || (S.phase === 'boom' && i === S.loser);
    const pr = new THREE.Vector3().copy(seatPos(i)); p.g.position.x = pr.x; p.g.position.z = pr.z;
    p.g.position.y = Math.abs(Math.sin(t * 8 + i)) * (hot ? 0.18 : 0) + (i === target && holding ? 0.2 : 0);
    p.g.scale.setScalar(i === target ? 1.12 : 1);
    p.shield.visible = S.phase === 'play' && S.shields[i];
    p.shield.material.color.setHex((p.flash || 0) > 0 ? 0xffffff : 0x7fe0ff); p.flash = Math.max(0, (p.flash || 0) - dt);
    p.mat.emissive.setRGB(hot ? 0.5 * pulse : 0, 0, 0);
    if (S.phase === 'boom' && i === S.loser) { p.body.rotation.z = Math.sin(t * 30) * 0.2; p.mat.color.setHex(0x2b2b2b); const sq = Math.min(1, blastT * 6); p.body.scale.set(1 + 0.3 * sq, 1 - 0.45 * sq, 1 + 0.3 * sq); } else { p.body.rotation.z = 0; p.body.scale.set(1, 1, 1); p.mat.color.setHex(COLORS[i]); }   // boomed: scorched and squashed flat
  });
  blastT += dt;
  blast.visible = blastT < 0.8; if (blast.visible) { blast.position.copy(blastAt); blast.scale.setScalar(0.5 + blastT * 7); blast.material.opacity = 0.9 * (1 - blastT / 0.8); }
  hud(target);
  renderer.render(scene, cam);
}
function nearest() { let b = -1, bd = 9; for (let i = 0; i < N; i++) { if (i === S.holder || !S.active[i]) continue; const d = Math.abs(((S.aim - seatAngle(i, N)) % (Math.PI * 2) + Math.PI * 3) % (Math.PI * 2) - Math.PI); if (d < bd) { bd = d; b = i; } } return b; }
let lastMsg = '';
function hud(target) {
  $('round').textContent = S.round > CFG.rounds ? `SUDDEN DEATH ${S.round - CFG.rounds}/${CFG.extra}` : `Round ${S.round} / ${CFG.rounds}`;
  chips.forEach((c, i) => { c.querySelector('em').textContent = '💥'.repeat(S.strikes[i]); c.classList.toggle('hot', S.holder === i && S.phase === 'play' && !S.flight); });
  let msg = '', btn = '', cls = '';
  const you = S.holder === HUMAN && !S.flight && S.phase === 'play';
  const inc = S.flight && S.flight.to === HUMAN && !S.flight.reflected && S.shields[HUMAN];
  if (S.phase === 'intro') msg = `Round ${S.round}<small>${S.holder === HUMAN ? 'You start with the bomb' : NAMES[S.holder] + ' starts with the bomb'}</small>`;
  else if (S.phase === 'boom') msg = S.loser === HUMAN ? 'BOOM! You got it' : `BOOM! ${NAMES[S.loser]}`;
  else if (you) { msg = ''; btn = 'THROW!'; }
  else if (inc) { msg = ''; btn = 'BLOCK!'; cls = 'block'; }
  else if (performance.now() < closeUntil) msg = 'PHEW! Close call';
  else if (S.phase === 'play' && !S.active[HUMAN]) { btn = 'Sudden death: you are safe, watch'; cls = 'idle'; }
  else if (S.phase === 'play') { btn = S.shields[HUMAN] ? 'Get ready to block' : 'Shield used'; cls = 'idle'; }
  if (rAt && performance.now() - rAt < 2000) msg = 'Press R again to restart';
  if (paused) msg = 'PAUSED<small>P to resume</small>';
  if (msg !== lastMsg) { $('msg').innerHTML = msg; lastMsg = msg; }
  const b = $('btn'); b.style.display = btn && started ? 'block' : 'none'; b.textContent = btn; b.className = cls;
  const co = $('coach'); const want = started && S.round <= 2 && S.phase !== 'over' ? (you ? 'Tap THROW when the arrow points at someone' : inc ? 'The bomb is flying at YOU: tap BLOCK now!' : S.phase === 'intro' || S.phase === 'play' ? 'Tap to throw the bomb at others. Tap when it flies at YOU to block.' : '') : ''; if (co.textContent !== want) { co.textContent = want; co.style.display = want ? 'block' : 'none'; }
  document.body.dataset.phase = S.phase; 
}
function recordLine(won) {   // wins / games on this device
  try { const k = 'fuse:rec'; const r = JSON.parse(localStorage.getItem(k) || '{"w":0,"g":0}'); r.g++; if (won) r.w++; localStorage.setItem(k, JSON.stringify(r)); return `<div class="rec"><span>Your record</span><span>${r.w} win${r.w === 1 ? '' : 's'} in ${r.g} game${r.g === 1 ? '' : 's'}</span></div>`; } catch (e) { return ''; }
}
function showEnd() {
  const order = [...S.strikes.keys()].sort((a, b) => S.strikes[a] - S.strikes[b]);
  $('et').textContent = S.winners.includes(HUMAN) ? (S.winners.length > 1 ? 'You tied for the win!' : 'YOU WIN!') : `${NAMES[S.winners[0]]} wins`;
  $('rank').innerHTML = order.map(i => `<div class="${S.winners.includes(i) ? 'w' : ''}"><span>${NAMES[i]}</span><span>${S.strikes[i]} strike${S.strikes[i] === 1 ? '' : 's'}</span></div>`).join('') + recordLine(S.winners.includes(HUMAN));
  $('end').classList.add('on');
}
window.__fuse = { seatScreen: i => { const v = seatPos(i).clone(); v.y = 0; v.project(cam); return { x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight }; }, recordLine, get level() { return LEVEL; }, get paused() { return paused; }, onEvent, get closeUntil() { return closeUntil; }, bodyScaleY: i => people[i].body.scale.y, get muted() { return muted; }, get state() { return S; }, get started() { return started; }, tap, N };
resize(); requestAnimationFrame(frame);
