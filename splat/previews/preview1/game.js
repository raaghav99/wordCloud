import * as THREE from 'three';
import { CFG, PILLARS, COLORS, newGame, step, scores, ranking, tileCenter } from './sim.js';
const $ = id => document.getElementById(id), qs = new URLSearchParams(location.search);
const COARSE = matchMedia('(pointer:coarse)').matches; if (COARSE) document.body.classList.add('touch');
let muted = localStorage.getItem('splat:mute') === '1', ac = null;
const tone = (f, d = 0.1, type = 'square', v = 0.12, slide = 0) => { if (muted) return; try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); const o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.value = f; if (slide) o.frequency.linearRampToValueAtTime(f + slide, ac.currentTime + d); g.gain.value = v; g.gain.linearRampToValueAtTime(0, ac.currentTime + d); o.connect(g).connect(ac.destination); o.start(); o.stop(ac.currentTime + d); } catch (e) { } };
const SFX = { shot: () => tone(500, 0.12, 'sawtooth', 0.1, -300), splash: () => tone(180, 0.18, 'triangle', 0.16, -80), splat: () => { tone(120, 0.3, 'square', 0.18, -60); tone(90, 0.4, 'sawtooth', 0.1); }, tick: () => tone(900, 0.06, 'square', 0.1), win: () => [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => tone(f, 0.2, 'square', 0.14), i * 110)), lose: () => tone(200, 0.5, 'sawtooth', 0.14, -120) };
$('mute').onclick = e => { e.stopPropagation(); muted = !muted; localStorage.setItem('splat:mute', muted ? '1' : '0'); $('mute').textContent = muted ? '🔇' : '🔊'; }; $('mute').textContent = muted ? '🔇' : '🔊';

// ---- scene
const canvas = $('c'), renderer = new THREE.WebGLRenderer({ canvas, antialias: true }); renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
const scene = new THREE.Scene(); scene.background = new THREE.Color(0x141a2b);
const cam = new THREE.PerspectiveCamera(42, 1, 1, 400);
function resize() { renderer.setSize(innerWidth, innerHeight, false); cam.aspect = innerWidth / innerHeight; const need = 46 / (2 * Math.tan(cam.fov * Math.PI / 360) * Math.min(cam.aspect, 1.55)); const d = Math.max(60, need * 1.02); cam.position.set(0, d * 0.88, d * 0.42); cam.lookAt(0, 0, 1); cam.updateProjectionMatrix(); }
addEventListener('resize', resize); resize();
scene.add(new THREE.HemisphereLight(0xffffff, 0x445066, 1.15)); const sun = new THREE.DirectionalLight(0xffffff, 0.7); sun.position.set(10, 30, 8); scene.add(sun);
const W = CFG.W, SZ = W * CFG.TILE;
const data = new Uint8Array(W * W * 4), tex = new THREE.DataTexture(data, W, W, THREE.RGBAFormat); tex.magFilter = THREE.NearestFilter; tex.minFilter = THREE.NearestFilter; tex.flipY = false; tex.needsUpdate = true;
const floor = new THREE.Mesh(new THREE.PlaneGeometry(SZ, SZ), new THREE.MeshBasicMaterial({ map: tex })); floor.rotation.x = -Math.PI / 2; scene.add(floor);
const grid = new THREE.GridHelper(SZ, W, 0x000000, 0x000000); grid.material.transparent = true; grid.material.opacity = 0.16; grid.position.y = 0.03; scene.add(grid);
const wallM = new THREE.MeshLambertMaterial({ color: 0x2c3558 });
for (const [x, z, w, d] of [[0, -SZ / 2 - 1, SZ + 4, 2], [0, SZ / 2 + 1, SZ + 4, 2], [-SZ / 2 - 1, 0, 2, SZ], [SZ / 2 + 1, 0, 2, SZ]]) { const m = new THREE.Mesh(new THREE.BoxGeometry(w, 2.4, d), wallM); m.position.set(x, 1.2, z); scene.add(m); }
for (const [x, z] of PILLARS) { const m = new THREE.Mesh(new THREE.CylinderGeometry(CFG.PILLAR_R, CFG.PILLAR_R, 3.2, 20), new THREE.MeshLambertMaterial({ color: 0x59638f })); m.position.set(x, 1.6, z); scene.add(m); }
const hex = c => new THREE.Color(c);
const BASE = [58, 66, 96];
function paintTexture(st) { for (let i = 0; i < W * W; i++) { const o = st.owner[i], k = i * 4; if (o < 0) { data[k] = BASE[0] + ((i + (i / W | 0)) % 2) * 6; data[k + 1] = BASE[1] + ((i + (i / W | 0)) % 2) * 6; data[k + 2] = BASE[2] + ((i + (i / W | 0)) % 2) * 6; } else { const c = hex(COLORS[o]); data[k] = c.r * 255 | 0; data[k + 1] = c.g * 255 | 0; data[k + 2] = c.b * 255 | 0; } data[k + 3] = 255; } tex.needsUpdate = true; }
const blobG = new THREE.SphereGeometry(0.55, 12, 10), pG = new THREE.SphereGeometry(0.22, 6, 6);
let meshes = [], blobMs = [], parts = [], marker = null;
function buildPlayers(st) {
  for (const m of meshes) scene.remove(m.g); meshes = [];
  for (const p of st.ps) { const g = new THREE.Group(), col = new THREE.MeshLambertMaterial({ color: COLORS[p.id] });
    const body = new THREE.Mesh(new THREE.SphereGeometry(CFG.PLAYER_R, 18, 14), col); body.position.y = CFG.PLAYER_R; g.add(body);
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.4, 0.9, 10), new THREE.MeshLambertMaterial({ color: 0xffffff })); nose.rotation.x = Math.PI / 2; nose.position.set(0, CFG.PLAYER_R, 1.0); g.add(nose);
    for (const s of [-0.3, 0.3]) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 8), new THREE.MeshBasicMaterial({ color: 0x111111 })); e.position.set(s, CFG.PLAYER_R + 0.3, 0.7); g.add(e); }
    if (!p.bot) { const a = new THREE.Mesh(new THREE.ConeGeometry(0.5, 0.9, 3), new THREE.MeshBasicMaterial({ color: 0xffffff })); a.rotation.x = Math.PI; a.position.y = 3.2; g.add(a); g.userData.arrow = a; }
    scene.add(g); meshes.push({ g, body, col }); }
}
function burst(x, z, color, n = 10) { for (let i = 0; i < n; i++) { const m = new THREE.Mesh(pG, new THREE.MeshBasicMaterial({ color })); m.position.set(x, 0.6, z); const a = Math.random() * 6.28, s = 4 + Math.random() * 6; scene.add(m); parts.push({ m, vx: Math.cos(a) * s, vz: Math.sin(a) * s, vy: 5 + Math.random() * 5, life: 0.55 }); } }

// ---- state / input
let st = null, mode = 1, level = 0.6, speed = +qs.get('speed') || 1, running = false, paused = false, acc = 0, last = 0, rAt = 0, msgT = 0, lowTick = -1;
try { const c = JSON.parse(localStorage.getItem('splat:cfg') || '{}'); if (c.level) level = c.level; if (c.mode) mode = c.mode; } catch (e) { }
for (const b of document.querySelectorAll('#lv [data-l]')) { const sel = () => document.querySelectorAll('#lv [data-l]').forEach(x => x.classList.toggle('sel', +x.dataset.l === level)); b.onclick = () => { level = +b.dataset.l; sel(); }; sel(); }
const keys = {}; addEventListener('keydown', e => { keys[e.code] = true; if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault(); onKey(e); }); addEventListener('keyup', e => { keys[e.code] = false; });
const touch = { mx: 0, mz: 0, fire: false, id: null, ox: 0, oz: 0 };
addEventListener('pointerdown', e => { if (!running || e.target.closest('button,.ov,a')) return; if (e.clientX < innerWidth * 0.62 && touch.id == null) { touch.id = e.pointerId; touch.ox = e.clientX; touch.oz = e.clientY; const s = $('stick'); s.style.display = 'block'; s.style.left = e.clientX + 'px'; s.style.top = e.clientY + 'px'; } });
addEventListener('pointermove', e => { if (e.pointerId !== touch.id) return; const dx = e.clientX - touch.ox, dz = e.clientY - touch.oz, l = Math.hypot(dx, dz) || 1, k = Math.min(1, l / 50); touch.mx = dx / l * k; touch.mz = dz / l * k; $('stick').firstChild.style.transform = `translate(${touch.mx * 40}px,${touch.mz * 40}px)`; });
const endTouch = e => { if (e.pointerId !== touch.id) return; touch.id = null; touch.mx = touch.mz = 0; $('stick').style.display = 'none'; }; addEventListener('pointerup', endTouch); addEventListener('pointercancel', endTouch);
$('fire').addEventListener('pointerdown', e => { e.stopPropagation(); touch.fire = true; }); for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) $('fire').addEventListener(ev, () => { touch.fire = false; });
const ax = (a, b) => (keys[a] ? 1 : 0) - (keys[b] ? 1 : 0);
function inputs() {
  if (mode === 2) return { 0: { mx: ax('KeyD', 'KeyA'), mz: ax('KeyS', 'KeyW'), fire: !!keys.Space || !!keys.KeyQ }, 1: { mx: ax('ArrowRight', 'ArrowLeft'), mz: ax('ArrowDown', 'ArrowUp'), fire: !!keys.Enter || !!keys.Slash } };
  const kx = ax('KeyD', 'KeyA') + ax('ArrowRight', 'ArrowLeft'), kz = ax('KeyS', 'KeyW') + ax('ArrowDown', 'ArrowUp');
  return { 0: { mx: kx || touch.mx, mz: kz || touch.mz, fire: !!keys.Space || !!keys.Enter || touch.fire } };
}
function onKey(e) {
  if (e.repeat) return; const k = e.key.toLowerCase();
  if ((e.code === 'Enter' || e.code === 'Space') && $('end').classList.contains('on')) { $('again').click(); return; }
  if (k === 'p' && running) { paused = !paused; show(paused ? 'PAUSED\nP to resume' : '', paused ? 3600000 : 0); return; }
  if (k === 'r' && running) { const t = performance.now(); if (rAt && t - rAt < 2000) { rAt = 0; start(mode); } else { rAt = t; show('Press R again to restart', 1500); } }
}
function show(t, ms = 900) { $('msg').textContent = t; msgT = t ? ms : 0; }
function start(m) {
  mode = m; localStorage.setItem('splat:cfg', JSON.stringify({ mode, level }));
  const seats = m === 2 ? [{ bot: false }, { bot: false }, { bot: true }, { bot: true }] : [{ bot: false }, { bot: true }, { bot: true }, { bot: true }];
  st = newGame({ seed: +qs.get('seed') || ((Math.random() * 1e9) | 0), players: seats }); st.level = level; st.countdown = qs.has('nocount') ? 0 : 2.4;
  buildPlayers(st); for (const b of blobMs) scene.remove(b); blobMs = []; paused = false; running = true; acc = 0; lowTick = -1;
  $('start').classList.remove('on'); $('end').classList.remove('on'); show('', 0); buildInks(); paintTexture(st); buildBar();
  $('keys').textContent = m === 2 ? 'P1: WASD + Space · P2: arrows + Enter' : 'Move: WASD / arrows · Splat: Space · P pause · R twice restart';
}
$('p1').onclick = () => start(1); $('p2').onclick = () => start(2); $('again').onclick = () => start(mode); $('tomenu').onclick = () => { running = false; $('end').classList.remove('on'); $('start').classList.add('on'); $('fire').style.display = ''; };
let inkEls = []; function buildInks() { const w = $('inks'); w.innerHTML = ''; inkEls = []; const humans = st.ps.filter(p => !p.bot); humans.forEach((p, i) => { const d = document.createElement('div'); d.className = 'ink'; d.innerHTML = `<i style="background:${COLORS[p.id]}"></i>`; w.appendChild(d); inkEls.push([p, d]); }); if (humans.length === 1) { const s = document.createElement('div'); w.appendChild(s); } }
let barEls = []; function buildBar() { const b = $('bar'); b.innerHTML = ''; barEls = st.ps.map(p => { const d = document.createElement('div'); d.style.background = COLORS[p.id]; d.style.width = '0%'; b.appendChild(d); return d; }); }
function bestKey() { return 'splat:best:' + mode; }
function finish() {
  running = false; const c = scores(st), rk = ranking(st), tot = W * W, top = c[rk[0]], tied = rk.filter(i => c[i] === top);
  const humans = st.ps.filter(p => !p.bot).map(p => p.id), won = humans.some(i => c[i] === top);
  $('et').textContent = mode === 2 ? (tied.length > 1 ? 'Draw!' : `${st.ps[rk[0]].name} wins`) : (won ? (tied.length > 1 ? 'Tied for the win!' : 'You win!') : `${st.ps[rk[0]].name} wins`);
  $('rank').innerHTML = rk.map((i, n) => `<div class="${c[i] === top ? 'w' : ''}"><span><i style="background:${COLORS[i]}"></i>${n + 1}. ${st.ps[i].bot ? st.ps[i].name : (mode === 1 ? 'You' : st.ps[i].name)}</span><span>${Math.round(100 * c[i] / tot)}% · ${st.ps[i].splats} splat${st.ps[i].splats === 1 ? '' : 's'}</span></div>`).join('');
  let line = ''; try { const my = Math.round(100 * c[0] / tot), pb = +localStorage.getItem(bestKey()) || 0; line = my > pb ? `New best: ${my}% of the arena!` : `Your best: ${pb}%`; if (my > pb) localStorage.setItem(bestKey(), String(my)); const r = JSON.parse(localStorage.getItem('splat:rec') || '{"w":0,"g":0}'); r.g++; if (won) r.w++; localStorage.setItem('splat:rec', JSON.stringify(r)); line += ` · Record: ${r.w} win${r.w === 1 ? '' : 's'} in ${r.g}`; } catch (e) { }
  $('recl').textContent = line; $('end').classList.add('on'); (won ? SFX.win : SFX.lose)();
}
try { const b = +localStorage.getItem('splat:best:1') || 0; $('best').textContent = b ? `Your best (1 player): ${b}% of the arena` : ''; } catch (e) { }

// ---- loop
function frame(now) {
  requestAnimationFrame(frame); const dtr = Math.min(0.1, (now - last) / 1000 || 0); last = now;
  if (msgT > 0 && (msgT -= dtr * 1000) <= 0) $('msg').textContent = '';
  if (st && running && !paused) {
    if (st.countdown > 0) { const was = Math.ceil(st.countdown); st.countdown -= dtr; const nw = Math.ceil(st.countdown); if (nw !== was || was === Math.ceil(2.4)) { show(st.countdown > 0 ? String(nw) : 'GO!', 700); if (st.countdown > 0) tone(440, 0.15); else tone(880, 0.3); } }
    else { acc += dtr * speed; const inp = inputs(); let n = 0; while (acc >= 1 / 60 && n++ < 60 * 12) { acc -= 1 / 60; step(st, inp); for (const ev of st.events) onEvent(ev); if (st.over) break; } if (st.over && running) finish(); }
  }
  if (st) render(dtr);
  renderer.render(scene, cam);
}
function onEvent(ev) {
  const me = ev.id === 0 || ev.by === 0 || ev.id === 1 && mode === 2;
  if (ev.e === 'shot') { if (ev.id === 0) SFX.shot(); } else if (ev.e === 'splash') { burst(ev.x, ev.z, COLORS[ev.id], 9); if (ev.id === 0) SFX.splash(); }
  else if (ev.e === 'splat') { burst(st.ps[ev.id].x, st.ps[ev.id].z, COLORS[ev.by], 14); if (ev.by === 0 || ev.id === 0) { SFX.splat(); show(ev.by === 0 ? 'SPLAT!' : 'YOU GOT SPLATTED', 700); if (ev.id === 0 && navigator.vibrate && COARSE) navigator.vibrate(60); } }
}
function render(dt) {
  paintTexture(st);
  st.ps.forEach((p, i) => { const m = meshes[i]; m.g.position.set(p.x, 0, p.z); m.g.rotation.y = p.a; const s = p.stunT > 0 ? 0.55 + 0.1 * Math.sin(st.t * 30) : 1; m.body.scale.set(1 + (1 - s) * 0.6, s, 1 + (1 - s) * 0.6); m.col.color.set(p.stunT > 0 ? '#9aa3b5' : COLORS[p.id]); m.g.visible = !(p.grace > 0 && p.stunT <= 0 && Math.floor(st.t * 14) % 2); if (m.g.userData.arrow) m.g.userData.arrow.position.y = 3.2 + Math.sin(st.t * 5) * 0.25; });
  while (blobMs.length < st.blobs.length) { const m = new THREE.Mesh(blobG, new THREE.MeshBasicMaterial({ color: 0xffffff })); scene.add(m); blobMs.push(m); }
  while (blobMs.length > st.blobs.length) scene.remove(blobMs.pop());
  st.blobs.forEach((b, i) => { blobMs[i].position.set(b.x, 1.3, b.z); blobMs[i].material.color.set(COLORS[b.id]); });
  for (let i = parts.length - 1; i >= 0; i--) { const q = parts[i]; q.life -= dt; q.vy -= 22 * dt; q.m.position.x += q.vx * dt; q.m.position.z += q.vz * dt; q.m.position.y = Math.max(0.1, q.m.position.y + q.vy * dt); if (q.life <= 0) { scene.remove(q.m); q.m.material.dispose(); parts.splice(i, 1); } }
  const c = scores(st), tot = W * W; barEls.forEach((d, i) => { d.style.width = (100 * c[i] / tot) + '%'; d.textContent = c[i] / tot > 0.08 ? Math.round(100 * c[i] / tot) + '%' : ''; });
  const left = Math.max(0, Math.ceil(CFG.TIME - st.t)); $('clock').textContent = left; $('clock').classList.toggle('low', left <= 10);
  if (left <= 5 && left > 0 && left !== lowTick && running) { lowTick = left; SFX.tick(); }
  for (const [p, d] of inkEls) { d.firstChild.style.width = (100 * p.ink / CFG.INK_MAX) + '%'; d.classList.toggle('low', p.ink < CFG.SHOT_COST); }
}
requestAnimationFrame(frame);
window.__splat = { get st() { return st; }, get running() { return running; }, get paused() { return paused; }, get mode() { return mode; }, get level() { return level; }, start, setSpeed: v => { speed = v; }, keys, scoresNow: () => scores(st), tileCenter };
