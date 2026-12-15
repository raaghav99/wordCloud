// Mimic renderer + input. All rules live in rules.mjs (pure step function); this file only draws and gathers input.
import * as THREE from 'three';
import { createState, step, C, doneCount, hiders } from './rules.mjs';
import { aiInput, newMem } from './ai.mjs';

const $ = id => document.getElementById(id);
const canvas = $('c'), renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
const scene = new THREE.Scene(); scene.background = new THREE.Color(0x12162a); 
const cam = new THREE.PerspectiveCamera(42, 1, 0.5, 200);
scene.add(new THREE.HemisphereLight(0xcfe0ff, 0x2a2438, 1.15));
const sun = new THREE.DirectionalLight(0xfff0d8, 1.6); sun.position.set(8, 20, 6); scene.add(sun);

// --- arena: tiled floor, low wall ring, perimeter pillars (outside the walkable area) ---
const H = C.half;
const floorCv = document.createElement('canvas'); floorCv.width = floorCv.height = 128; { const g = floorCv.getContext('2d'); g.fillStyle = '#3b4468'; g.fillRect(0, 0, 128, 128); g.fillStyle = '#434d75'; g.fillRect(0, 0, 64, 64); g.fillRect(64, 64, 64, 64); }
const floorTex = new THREE.CanvasTexture(floorCv); floorTex.wrapS = floorTex.wrapT = THREE.RepeatWrapping; floorTex.repeat.set(12, 12); floorTex.colorSpace = THREE.SRGBColorSpace; floorTex.magFilter = THREE.NearestFilter;
const floor = new THREE.Mesh(new THREE.PlaneGeometry(H * 2, H * 2), new THREE.MeshLambertMaterial({ map: floorTex })); floor.rotation.x = -Math.PI / 2; scene.add(floor);
const wallM = new THREE.MeshLambertMaterial({ color: 0x59628e });
for (const [x, z, w, d] of [[0, -H - 0.3, H * 2 + 1.2, 0.6], [0, H + 0.3, H * 2 + 1.2, 0.6], [-H - 0.3, 0, 0.6, H * 2], [H + 0.3, 0, 0.6, H * 2]]) { const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.7, d), wallM); m.position.set(x, 0.35, z); scene.add(m); }
const pilM = new THREE.MeshLambertMaterial({ color: 0x7d86b0 });
for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2, r = H * 1.28; const m = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.9, 3 + (i % 3), 8), pilM); m.position.set(Math.cos(a) * r, 1.6, Math.sin(a) * r); scene.add(m); }

// --- figures (all look alike: capsule body + head; only the Hunter is different) ---
const PAL = [0x4f8cff, 0x37c28a, 0xf2b84b, 0xb06cf0, 0xee7b9a, 0x58c4d8, 0xd9d9e4, 0x9bcf4a];
const bodyG = new THREE.CapsuleGeometry(0.27, 0.55, 4, 10), headG = new THREE.SphereGeometry(0.22, 12, 10), shadowG = new THREE.CircleGeometry(0.4, 14);
const skin = new THREE.MeshLambertMaterial({ color: 0xf0c8a0 }), shadowM = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.3 });
function makeFigure(eid, hunter) {
  const g = new THREE.Group(), col = hunter ? 0xd0261c : PAL[(eid * 5 + 3) % PAL.length];
  const body = new THREE.Mesh(bodyG, new THREE.MeshLambertMaterial({ color: col })); body.position.y = 0.62; g.add(body);
  const head = new THREE.Mesh(headG, hunter ? new THREE.MeshLambertMaterial({ color: 0x2a0d0a }) : skin); head.position.y = 1.18; g.add(head);
  const sh = new THREE.Mesh(shadowG, shadowM); sh.rotation.x = -Math.PI / 2; sh.position.y = 0.02; g.add(sh);
  if (hunter) { g.scale.setScalar(1.18); const cone = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.3, 10), new THREE.MeshLambertMaterial({ color: 0xffd23f })); cone.position.y = 1.5; g.add(cone); }
  g.userData = { body, head, px: 0, pz: 0, bob: 0 }; return g;
}
const ringG = new THREE.RingGeometry(0.5, 0.62, 28);
function ring(color) { const m = new THREE.Mesh(ringG, new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, transparent: true, opacity: 0.95, depthWrite: false })); m.rotation.x = -Math.PI / 2; m.position.y = 0.05; return m; }

// --- beacons ---
const beaconViews = [];
function buildBeacons(s) {
  beaconViews.forEach(v => scene.remove(v.g)); beaconViews.length = 0;
  for (const b of s.beacons) {
    const g = new THREE.Group(); g.position.set(b.x, 0, b.z);
    const plate = new THREE.Mesh(new THREE.CylinderGeometry(C.beaconR, C.beaconR, 0.08, 36), new THREE.MeshLambertMaterial({ color: 0x2d8fff, emissive: 0x0a3a77 })); plate.position.y = 0.05; g.add(plate);
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 5, 10, 1, true), new THREE.MeshBasicMaterial({ color: 0x66bbff, transparent: true, opacity: 0.35, depthWrite: false })); beam.position.y = 2.5; g.add(beam);
    const prog = new THREE.Mesh(new THREE.RingGeometry(C.beaconR * 0.55, C.beaconR * 0.85, 40, 1, 0, 0.001), new THREE.MeshBasicMaterial({ color: 0xffd23f, side: THREE.DoubleSide, depthWrite: false })); prog.rotation.x = -Math.PI / 2; prog.position.y = 0.11; g.add(prog);
    scene.add(g); beaconViews.push({ g, plate, beam, prog, last: -1 });
  }
}
function updateBeacons(s) {
  s.beacons.forEach((b, i) => {
    const v = beaconViews[i], f = Math.min(1, b.prog / C.beaconNeed), q = Math.round(f * 60);
    if (q !== v.last) { v.last = q; v.prog.geometry.dispose(); v.prog.geometry = new THREE.RingGeometry(C.beaconR * 0.55, C.beaconR * 0.85, 40, 1, Math.PI / 2, -Math.max(0.001, f * Math.PI * 2)); }
    v.plate.material.color.setHex(b.done ? 0x38d46a : 0x2d8fff); v.plate.material.emissive.setHex(b.done ? 0x0c5a2a : (b.prog > 0 ? 0x2a5a99 : 0x0a3a77));
    v.beam.material.color.setHex(b.done ? 0x66ff99 : 0x66bbff); v.beam.material.opacity = b.done ? 0.2 : 0.3 + (b.prog > 0 ? 0.3 : 0);
    v.prog.material.color.setHex(b.done ? 0x66ff99 : 0xffd23f);
  });
}

// --- game session ---
let S = null, prevS = null, mem = [], humanId = 0, humanRole = 'hider', views = [], npcViews = [], acc = 0, seedN = (Date.now() & 0xffff) | 1, running = false, fx = [], lastT = 0;
const keys = {}, joy = { x: 0, z: 0 }, aimQueue = { shoot: null }, aim = { x: 0, z: 0, on: false };
const crosshair = ring(0xff5544); crosshair.scale.setScalar(1.3); crosshair.visible = false; scene.add(crosshair);

function start(role) {
  humanRole = role; seedN = (seedN * 1103515245 + 12345) & 0x7fffffff;
  const hunter = role === 'hunter' ? 0 : 3; humanId = role === 'hunter' ? 0 : 1;
  S = createState(seedN, { players: 8, hunter, npcs: 20 }); prevS = S; mem = S.players.map(p => newMem(p.id)); acc = 0; fx.forEach(f => scene.remove(f.m)); fx = [];
  views.forEach(v => scene.remove(v)); views = []; npcViews.forEach(v => scene.remove(v)); npcViews = [];
  S.players.forEach(p => { const v = makeFigure(p.eid, p.hunter); v.userData.px = p.x; v.userData.pz = p.z; v.position.set(p.x, 0, p.z); scene.add(v); views.push(v); });
  S.npcs.forEach(n => { const v = makeFigure(n.eid, false); v.userData.px = n.x; v.userData.pz = n.z; v.position.set(n.x, 0, n.z); scene.add(v); npcViews.push(v); });
  // team / self markers
  const me = views[humanId]; me.userData.mark = ring(0x44ffcc); me.userData.mark.scale.setScalar(1.35); me.add(me.userData.mark);
  const fs = cam.aspect < 1 ? 1.35 : 1; views.forEach(v => v.scale.multiplyScalar(fs)); npcViews.forEach(v => v.scale.multiplyScalar(fs));
  if (role === 'hider') S.players.forEach(p => { if (!p.hunter && p.id !== humanId) { const m = ring(0xffa94d); m.scale.setScalar(0.8); views[p.id].add(m); views[p.id].userData.mark = m; } });
  buildBeacons(S);
  $('menu').style.display = 'none'; $('over').style.display = 'none';
  $('hud').style.display = 'flex'; $('role').style.display = 'block'; $('cd').style.display = role === 'hunter' ? 'flex' : 'none';
  $('role').innerHTML = role === 'hunter'
    ? '<b style="color:#ff8a78">You are the HUNTER.</b> Tap / click a figure to shoot it. Hiders stand still on beacons: watch the progress rings. Shooting an innocent stuns you.'
    : '<b style="color:#6dffd0">You are a HIDER</b> (cyan ring; orange = fellow hiders). Walk onto a beacon and <b style="color:#ffd23f">stand still</b> to charge it. Keep moving like the crowd when the Hunter looks your way.';
  setTimeout(() => { if (S && S.t < 12) $('role').style.opacity = 0.0; }, 9000); $('role').style.opacity = 1;
  toast(role === 'hunter' ? 'Find them!' : 'Blend in!', 1400); running = true; resize();
}
function toast(t, ms = 1600) { const e = $('toast'); e.textContent = t; e.style.display = 'block'; clearTimeout(toast.t); toast.t = setTimeout(() => { e.style.display = 'none'; }, ms); }

function humanInput() {
  let mx = joy.x, mz = joy.z;
  if (keys.KeyA || keys.ArrowLeft) mx -= 1; if (keys.KeyD || keys.ArrowRight) mx += 1;
  if (keys.KeyW || keys.ArrowUp) mz -= 1; if (keys.KeyS || keys.ArrowDown) mz += 1;
  const o = { mx, mz, shoot: null };
  if (aimQueue.shoot) { o.shoot = aimQueue.shoot; aimQueue.shoot = null; }
  return o;
}
function tick() {
  const inputs = S.players.map(p => p.id === humanId ? humanInput() : aiInput(S, p.id, mem[p.id], 1));
  prevS = S; S = step(S, inputs);
  for (const e of S.events) onEvent(e);
  if (S.phase === 'over') finish();
}
function onEvent(e) {
  if (e.t === 'hit') { const p = S.players[e.id]; flash(e.x, e.z, 0xff4040); const v = views[e.id]; v.userData.dead = 1; if (e.id === humanId) toast('You were shot!', 2200); else toast(humanRole === 'hunter' ? 'Hider down!' : 'A hider was shot', 1100); }
  else if (e.t === 'innocent') { flash(e.x, e.z, 0xffcc33); const v = npcViews[S.npcs.findIndex(n => n.eid === e.eid)]; if (v) v.userData.dead = 1; toast(humanRole === 'hunter' ? 'Innocent! Stunned 3s' : 'Hunter hit an innocent!', 1400); }
  else if (e.t === 'whiff') flash(e.x, e.z, 0x99aaff);
  else if (e.t === 'beacon') { flash(e.x, e.z, 0x66ff99); toast(`Beacon ${e.n}/${C.beaconsToWin} charged`, 1400); }
}
function flash(x, z, color) { const m = ring(color); m.position.set(x, 0.12, z); m.scale.setScalar(0.5); scene.add(m); fx.push({ m, t: 0, life: 0.6 }); }
function finish() {
  running = false; stick.style.display = 'none'; const win = S.winner, meHunter = humanRole === 'hunter', won = (win === 'hunter') === meHunter;
  const left = hiders(S).filter(p => p.alive).length;
  $('otitle').textContent = won ? 'You win!' : 'You lose'; $('otitle').style.color = won ? '#7dff9b' : '#ff7a68';
  $('osub').textContent = win === 'hiders' ? `The Hiders charged ${doneCount(S)} beacons with ${left} left standing.` : (left ? `Time ran out with ${left} hiders still hiding: Hunter wins.` : 'Every hider was found.');
  $('again').textContent = 'Play again as ' + (meHunter ? 'Hunter' : 'Hider'); $('swap').textContent = 'Switch to ' + (meHunter ? 'Hider' : 'Hunter');
  setTimeout(() => { $('over').style.display = 'flex'; }, 900);
}
$('goHider').onclick = () => start('hider'); $('goHunter').onclick = () => start('hunter');
$('again').onclick = () => start(humanRole); $('swap').onclick = () => start(humanRole === 'hunter' ? 'hider' : 'hunter');

// --- input: keyboard, joystick, tap/click to shoot ---
addEventListener('keydown', e => { keys[e.code] = true; if (e.code === 'Space') e.preventDefault(); }); addEventListener('keyup', e => { keys[e.code] = false; });
const stick = $('stick'), knob = $('knob'); let stickId = null;
const touchLike = matchMedia('(pointer:coarse)').matches || 'ontouchstart' in window;
function groundPoint(cx, cy) { const r = canvas.getBoundingClientRect(); const v = new THREE.Vector2((cx - r.left) / r.width * 2 - 1, -((cy - r.top) / r.height) * 2 + 1); const rc = new THREE.Raycaster(); rc.setFromCamera(v, cam); const t = -rc.ray.origin.y / rc.ray.direction.y; return t > 0 ? { x: rc.ray.origin.x + rc.ray.direction.x * t, z: rc.ray.origin.z + rc.ray.direction.z * t } : null; }
function stickMove(cx, cy) { const r = stick.getBoundingClientRect(), dx = cx - (r.left + r.width / 2), dz = cy - (r.top + r.height / 2), m = Math.min(1, Math.hypot(dx, dz) / 45), a = Math.atan2(dz, dx); joy.x = Math.cos(a) * m * (m < 0.12 ? 0 : 1); joy.z = Math.sin(a) * m * (m < 0.12 ? 0 : 1); knob.style.transform = `translate(${Math.cos(a) * m * 40}px,${Math.sin(a) * m * 40}px)`; }
function inStickZone(x, y) { if (!touchLike) return false; const r = stick.getBoundingClientRect(); return Math.hypot(x - (r.left + r.width / 2), y - (r.top + r.height / 2)) < r.width / 2 + 24; }   // only touches ON the stick steer; everything else can shoot
canvas.addEventListener('pointerdown', e => {
  if (!running) return;
  if (inStickZone(e.clientX, e.clientY) && stickId == null) { stickId = e.pointerId; canvas.setPointerCapture(e.pointerId); stickMove(e.clientX, e.clientY); return; }
  if (humanRole === 'hunter') { const g = groundPoint(e.clientX, e.clientY); if (g) { aimQueue.shoot = g; window.__mimic && (window.__mimic.queued = (window.__mimic.queued || 0) + 1); } }
});
canvas.addEventListener('pointermove', e => { if (e.pointerId === stickId) stickMove(e.clientX, e.clientY); if (!touchLike) { const g = groundPoint(e.clientX, e.clientY); if (g) { aim.x = g.x; aim.z = g.z; aim.on = true; } } });
const endStick = e => { if (e.pointerId === stickId) { stickId = null; joy.x = joy.z = 0; knob.style.transform = ''; } };
canvas.addEventListener('pointerup', endStick); canvas.addEventListener('pointercancel', endStick);
canvas.addEventListener('contextmenu', e => e.preventDefault());

function resize() {
  const w = innerWidth, h = innerHeight; renderer.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix();
  // fit the whole arena for any aspect: wider fov + steeper (more top-down) view on portrait phones
  cam.fov = cam.aspect < 1 ? 62 : 42; const tilt = cam.aspect < 1 ? 1.38 : 1.15; cam.updateProjectionMatrix();
  const vf = cam.fov * Math.PI / 360, fitHalf = H + 1.6, hf = Math.atan(Math.tan(vf) * cam.aspect);
  const d = Math.max(fitHalf * 1.08 / Math.tan(vf) * Math.sin(tilt) , fitHalf / Math.tan(hf)) + 1;
  cam.position.set(0, Math.sin(tilt) * d, Math.cos(tilt) * d + 1.2); cam.lookAt(0, 0, 1.2);
  const touch = running && touchLike; stick.style.display = touch ? 'block' : 'none';
}
addEventListener('resize', resize);

function updateViews(alpha) {
  const upd = (v, a, b, ghost) => {
    const u = v.userData, x = b.x, z = b.z; // interpolate prev->cur
    const ix = a.x + (x - a.x) * alpha, iz = a.z + (z - a.z) * alpha, dx = ix - v.position.x, dz = iz - v.position.z, sp = Math.hypot(dx, dz);
    v.position.x = ix; v.position.z = iz;
    if (sp > 0.002) { const ty = Math.atan2(dx, dz); let d = ty - v.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d)); v.rotation.y += d * 0.3; u.bob += sp * 9; }
    const walking = sp > 0.004; u.body.position.y = 0.62 + (walking ? Math.abs(Math.sin(u.bob)) * 0.07 : 0); u.body.rotation.z = walking ? Math.sin(u.bob) * 0.08 : 0;
    if (u.dead) { v.rotation.x += (-1.4 - v.rotation.x) * 0.2; v.position.y += (-0.25 - v.position.y) * 0.1; v.traverse(o => { if (o.material && !o.userData.m) { o.material.transparent = true; o.material.opacity = Math.max(0.0, (o.material.opacity ?? 1) - 0.004); } }); if (u.mark) u.mark.visible = false; }
  };
  S.players.forEach((p, i) => upd(views[i], prevS.players[i], p)); S.npcs.forEach((n, i) => upd(npcViews[i], prevS.npcs[i], n));
  S.npcs.forEach((n, i) => { if (!n.alive) npcViews[i].userData.dead = 1; });
}
function frame(now) {
  requestAnimationFrame(frame); const dtr = Math.min(0.1, (now - lastT) / 1000 || 0); lastT = now;
  if (S) {
    if (running) { acc += dtr; while (acc >= C.dt) { acc -= C.dt; tick(); if (!running) break; } }
    updateViews(Math.min(1, acc / C.dt)); updateBeacons(S);
    const left = Math.max(0, C.time - S.t); $('tm').textContent = `${Math.floor(left / 60)}:${String(Math.floor(left % 60)).padStart(2, '0')}`;
    $('bc').textContent = `${doneCount(S)}/${C.beaconsToWin}`; $('al').innerHTML = `Hiders <b>${hiders(S).filter(p => p.alive).length}</b>`;
    const h = S.players[S.hunter]; const cd = $('cd'); if (humanRole === 'hunter') { cd.textContent = h.stun > 0 ? 'STUN ' + h.stun.toFixed(1) : h.cd > 0 ? h.cd.toFixed(1) : 'SHOOT'; cd.style.opacity = (h.cd > 0 || h.stun > 0) ? 0.5 : 1; }
    crosshair.visible = humanRole === 'hunter' && !touchLike && aim.on && running; crosshair.position.set(aim.x, 0.1, aim.z);
    S.pings.forEach(p => { /* pings drawn as expanding rings */ });
    for (const p of S.pings) { let f = fx.find(q => q.ping === p.x + ':' + p.z); if (!f) { const m = ring(0xffa94d); m.position.set(p.x, 0.13, p.z); scene.add(m); f = { m, ping: p.x + ':' + p.z, t: 0, life: C.ping, loop: true }; fx.push(f); } }
    fx = fx.filter(f => { f.t += dtr; const k = f.t / f.life; if (k >= 1 || (f.loop && !S.pings.some(p => p.x + ':' + p.z === f.ping))) { scene.remove(f.m); return false; } f.m.scale.setScalar(f.loop ? 1.5 + ((f.t * 1.2) % 1) * 5 : 0.5 + k * 2.5); f.m.material.opacity = f.loop ? 0.8 * (1 - ((f.t * 1.2) % 1)) : 1 - k; return true; });
  }
  renderer.render(scene, cam);
}
resize(); requestAnimationFrame(frame);
// test hooks (used by the Playwright smoke test)
window.__mimic = { get pending() { return aimQueue.shoot; }, screenOf: (x, z) => { const v = new THREE.Vector3(x, 0.6, z).project(cam), r = canvas.getBoundingClientRect(); return { x: (v.x + 1) / 2 * r.width + r.left, y: (1 - v.y) / 2 * r.height + r.top }; }, get state() { return S; }, start, shoot: (x, z) => { aimQueue.shoot = { x, z }; }, setSpeed: n => { for (let i = 0; i < n; i++) if (running) tick(); } };
