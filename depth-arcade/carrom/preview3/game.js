// Carrom, preview 3. Joins the parts: turn flow, camera, picture, sound and screens. Rules and physics live in their own files.
import * as THREE from 'three';
import { P, stepSim, anyMoving, predict, clonePieces, speedOf } from './physics.js?v=303';
import { newState, settle, homeStriker, placeStriker, strikerX, strikerFree, SEAT_A, rot, coinsLeft } from './rules.js?v=303';
import { answer } from './think.js?v=303';
import { createBoard, createPieces, createGuide } from './board.js?v=303';
import { createRooms } from './rooms.js?v=303';
import { LEVEL, autoLevel, measure, judge } from './quality.js?v=303';
import { initSound, setMute, play, played } from './sound.js?v=303';
import { initInput } from './input.js?v=303';
import { initUI } from './ui.js?v=303';
import { load, launch, makeShot } from './shots.js?v=303'; import { createLink } from './link.js?v=303'; import { createLobby } from './lobby.js?v=303'; import { fullOnPhones } from './full.js?v=303';
const VERSION = 303;   // friends need the same one; raise it with ?v= whenever rules, physics or messages change
const $ = id => document.getElementById(id), clamp = (v, a, b) => Math.max(a, Math.min(b, v)), ease = (dt, k) => 1 - Math.exp(-dt * k), read = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const S = { control: 'pull', guide: '2', points: '0', gfx: 'auto', sound: '1', buzz: '1', room: 'veranda', level: 'normal', lang: (navigator.language || '').startsWith('hi') ? 'hi' : 'en', ...read('c3-set', {}) }, save = () => localStorage.setItem('c3-set', JSON.stringify(S));
{ const q = new URLSearchParams(location.search); for (const k of ['gfx', 'room']) if (q.get(k)) S[k] = q.get(k); }

const canvas = $('gl'), renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }), scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(28, 1, 10, 900);
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.shadowMap.autoUpdate = false; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.92;
let level = LEVEL[S.gfx] ? S.gfx : autoLevel();
const rooms = createRooms(scene, renderer), pieces = createPieces(scene), guide = createGuide(scene);

const G = { mode: 'menu', phase: 'idle', st: newState(), gen: 0, paused: false, aim: Math.PI / 2, pw: 0.55, pull: null, keys: false, fast: null, wait: 0, then: null, bot: null, log: [], acc: 0, t: 0, final: Infinity, yaw: 0, shake: 0, undo: null, undone: false, net: null };
const human = () => G.net ? G.st.seat === G.net.seat : G.st.mode === 'cpu' ? G.st.seat === 0 : G.st.mode === 'team' ? G.st.seat === 0 : true, myTurn = () => G.mode === 'play' && !G.paused && G.phase === 'place' && !ui.open && !(G.net && ui.paused);
const later = (s, fn) => { G.wait = s; G.then = fn; };   // counted in the frame loop: stops with the pause and dies with the game
const buzz = v => { if (S.buzz === '1' && navigator.vibrate) try { navigator.vibrate(v); } catch { /* not allowed */ } };
const NAMES = { cpu: ['You', 'Computer'], two: ['Player 1', 'Player 2'], team: ['Your team', 'Other team'] };

// The worker thinks; if this browser has none (or it breaks), the same code runs here.
let worker = null, asked = 0; const waiting = new Map();
try { worker = new Worker(new URL('./think.js?v=303', import.meta.url), { type: 'module' }); worker.onmessage = e => { const w = waiting.get(e.data.id); waiting.delete(e.data.id); w?.done(e.data.r); }; worker.onerror = e => { e.preventDefault?.(); worker = null; const all = [...waiting.values()]; waiting.clear(); for (const w of all) w.done(answer(w.q)); }; } catch { worker = null; }
const ask = q => new Promise(done => { q = { ...structuredClone(q), id: ++asked }; if (!worker) { setTimeout(() => done(answer(q)), 30); return; } waiting.set(q.id, { q: structuredClone(q), done }); worker.postMessage(q); });

function start(mode) { initSound(); G.gen++; G.net = null; G.st = newState({ mode, points: mode === 'team' && S.points === '1' }); Object.assign(G, { mode: 'play', phase: 'idle', paused: false, then: null, bot: null, log: [], pull: null, fast: null, undo: null, undone: false, final: Infinity, yaw: 0 }); pieces.reset(); ui.mode('play'); fit(); turn(); }
function menu() { G.gen++; G.net = null; G.st = newState(); Object.assign(G, { mode: 'menu', phase: 'idle', paused: false, then: null, bot: null, pull: null, fast: null }); pieces.reset(); ui.mode('menu'); ui.turn(''); if (link.code) friends(true); fit(); }
function turn() {
  if (G.net) { netTurn(); return; }
  homeStriker(G.st); G.aim = Math.PI / 2; G.pull = null; dirty(); const st = G.st;
  if (human()) { G.phase = 'place'; if (st.shots[0] + st.shots[1]) { play('turn', 0.5); buzz(18); } if (st.queenPending[st.turn]) ui.say('Now pocket one of your coins'); else if (st.mode === 'two') ui.say(NAMES.two[st.turn]); }
  else { G.phase = 'think'; const b = G.bot = { shot: null, show: 0 }; ask({ job: 'plan', st, level: S.level }).then(r => { if (G.bot === b) b.shot = r; }); }
}
function shoot(aim, v) {
  if (G.net) { const m = makeShot(G.st, G.net.n + 1, strikerX(G.st), aim, v); sendShot(m); roll(m); return; }
  const st = G.st, s = st.striker, w = rot(Math.cos(aim) * v, Math.sin(aim) * v, SEAT_A[st.seat]); if (st.mode === 'cpu' && st.turn === 0 && !G.undone) G.undo = structuredClone(st);
  s.vx = w.x; s.vy = w.y; off(v);
}
/** the striker has left the finger */
function off(v) {
  const st = G.st, s = st.striker; G.phase = 'roll'; G.log = []; G.acc = 0; G.t = 0; G.final = Infinity; const log = G.log; ask({ job: 'last', st }).then(t => { if (G.log === log) G.final = t; }); play('strike', 0.25 + v / P.MAX_V * 0.75, s.x); if (human()) localStorage.setItem('c3-lesson', '1');
}
const events = { hit(k, x, y, striker) { play(striker ? 'strike' : 'coin', k, x); if (k > 0.45) G.shake = Math.max(G.shake, k * 0.5); if (striker && k > 0.3 && human()) buzz(12); }, wall(k, x) { play('wall', k * 0.9, x); } };
function stopped() {
  const st = G.st, r = G.net ? netSettle() : settle(st, G.log); if (r.msgs.length) ui.say((r.who && r.who !== 'You' ? r.who + ': ' : '') + r.msgs.slice(-2).join('. '), true);
  if (r.over && G.net) { netOver(r); return; }
  if (r.over) { G.phase = 'over'; const n = NAMES[st.mode], w = r.winner, me = st.mode !== 'two'; play('win', w === 0 || !me ? 0.8 : 0); later(1.1, () => ui.end(w === 2 ? 'A draw' : me && w === 0 ? 'You win!' : `${n[w]} wins`, st.points ? `${st.score[0]} to ${st.score[1]} points` : `${st.score[0]} to ${st.score[1]} coins${r.stale ? '. Nobody scored for a long time' : ''}`)); return; }
  G.phase = 'settle'; later(r.msgs.length ? 0.75 : 0.4, turn);
}
function undo() { if (!G.undo || G.undone || !['think', 'slide', 'settle', 'roll'].includes(G.phase)) return; G.gen++; G.st = G.undo; G.undo = null; G.undone = true; G.then = null; G.bot = null; pieces.reset(); ui.say('Shot taken back'); turn(); }
function pause(v) { if (G.mode !== 'play' || G.phase === 'over') return; if (ui.back()) return; if (G.net) { input.cancel(); ui.show('pause', v ?? !ui.paused); return; } G.paused = v ?? !G.paused; input.cancel(); ui.show('pause', G.paused); }

const ui = initUI({ S, save, on: { play: m => start(m), again: () => start(G.st.mode), friends: () => { initSound(); friends(true); }, menu: () => { if (G.net && G.phase !== 'over') { link.leave(); lobby.address(); } menu(); }, undo, pause, shoot: () => input.fire(), power: v => { G.pw = clamp(v, 0.05, 1); }, setting(k, v) { initSound(); play('tap', 0.5); if (k === 'room') { rooms.set(v); dirty(); } if (k === 'sound') setMute(v === '0'); if (k === 'gfx') { localStorage.removeItem('c3-auto'); applyLevel(LEVEL[v] ? v : autoLevel()); if (v === 'auto') probe = 20; } if (k === 'control') G.keys = false; } } });
const input = initInput({ canvas, cam, G, S, myTurn, shoot, say: t => ui.say(t), changed: () => dirty(), touched: initSound, pause: () => pause() });
setMute(S.sound === '0');
// ───────────── with friends: every shot travels with the position after it (shots.js), so both boards are always the same. G.net.n = number of the last shot
fullOnPhones({ sideways: false, play: 'button' });   // a round board is fine either way up
const link = createLink({ game: 'carrom', version: VERSION, me: () => ({ name: lobby.name }), on: {
  state(s, t) { if (s === 'off' && G.net && G.phase !== 'over') { menu(); friends(true); } lobby.state(s, t); },
  lobby(l) { lobby.paint(); if (G.net?.live && l.phase === 'lobby' && ['wait', 'place', 'think', 'idle'].includes(G.phase)) ended(); },
  welcome(m) { const N = G.net; if (!m) { if (N && G.phase !== 'over') ended(); return; } if (!N || N.match !== m.match) { netStart(m); G.net.live = true; turn(); return; } if (N.last?.n === m.n + 1) { link.send(N.last); return; } if (!same(m.st, N.st)) reset(m.n, m.st); },
  message(m) {
    if (m.t === 'start') { netStart(m); link.send({ t: 'ready', match: m.match }); ui.turn('Waiting for the others'); return; } const N = G.net; if (!N) return;
    if (m.t === 'go') { if (!N.live) { N.live = true; turn(); } } else if (m.t === 'state') { if (!same(m.st, N.st)) reset(m.n, m.st); }
    else if (m.t === 'shot') { if (m.n !== N.n + 1) { link.send({ t: 'ask' }); return; } Object.assign(N, { n: m.n, st: m.st, last: null }); if (G.phase === 'think') { G.bot = null; G.phase = 'wait'; } if (G.phase === 'wait') follow(m); else if (G.phase === 'place') reset(m.n, m.st); else N.queue.push(m); }
    else if (m.t === 'aim' && m.n === N.n && G.phase === 'wait') { N.tx = m.x; N.look = m.a === null ? null : { a: m.a, p: m.p }; }
  } } }), same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const lobby = createLobby({ link, back: () => friends(false), first: () => ({ size: 2, sides: 'together', points: S.points === '1', level: S.level }), choices: [{ k: 'size', number: true, options: [['2', '1 v 1'], ['4', '2 v 2']] }, { k: 'sides', options: [['together', 'Partners'], ['mixed', 'Rivals']], show: s => s.size === 4 }] });
function friends(v) { $('menu').classList.toggle('on', !v); lobby.show(v); }
function ended() { menu(); lobby.note('The game has ended'); }
const player = () => G.net.roster[G.net.roster.length === 2 ? G.st.seat >> 1 : G.st.seat], nameOf = r => r.id === link.id ? 'You' : r.bot ? 'Computer' : r.name, netNames = () => [0, 1].map(t => G.net.roster.filter((_, i) => i % 2 === t).map(nameOf).join(' + '));
function netStart(m) {
  lobby.show(false); G.gen++; const two = m.roster.length === 2, i = m.roster.findIndex(r => r.id === link.id), seat = two ? i * 2 : i; G.st = newState({ mode: two ? 'two' : 'team', points: !two && !!m.set.points }); if (m.st) load(G.st, m.st);
  G.net = { match: m.match, roster: m.roster, level: m.set.level, seat, n: m.n, st: m.st, last: null, queue: [], live: false, look: null, tx: null, gone: 0, sent: 0, was: '' }; Object.assign(G, { mode: 'play', phase: 'idle', paused: false, then: null, bot: null, log: [], pull: null, fast: null, undo: null, undone: false, final: Infinity, yaw: SEAT_A[seat] }); pieces.reset(); ui.mode('play', true); fit();
}
/** the room's board counts: drop everything and go on from there */
function reset(n, st) { const N = G.net; G.gen++; G.st = newState({ mode: G.st.mode, points: G.st.points }); if (st) load(G.st, st); Object.assign(N, { n, st, last: null, queue: [], look: null }); Object.assign(G, { then: null, bot: null, pull: null, phase: 'idle', log: [] }); input.cancel(); pieces.reset(); if (st?.res.over) netOver(st.res); else turn(); }
function sendShot(m) { Object.assign(G.net, { n: m.n, st: m.st, last: m }); link.send(m); }
function follow(m) { G.phase = 'slide'; G.bot = { shot: { x: m.x, aim: m.a, v: m.v }, msg: m, show: G.net.look ? 0.25 : 0 }; }
function roll(m) { G.net.look = null; G.net.result = m.st; launch(G.st, m); off(m.v); }
function netTurn() {
  const N = G.net, q = N.queue, st = G.st; while (q.length > 1) load(st, q.shift().st);   // was away for a while: only the last shot is shown
  homeStriker(st); G.aim = Math.PI / 2; G.pull = null; N.tx = N.look = null; N.gone = 0; dirty(); if (q.length) { follow(q.shift()); return; }
  if (human()) { G.phase = 'place'; play('turn', 0.5); buzz(18); if (st.queenPending[st.turn]) ui.say('Now pocket one of your coins'); } else G.phase = 'wait';
}
/** somebody else is to play. For the computer, and for people who have been away for a while, the first in the room plays */
function netWait(dt) {
  const N = G.net, r = player(), st = G.st; N.gone = !r.bot && !link.here(r.id) ? N.gone + dt : 0; if (N.tx !== null) { const x = strikerX(st); placeStriker(st, x + (N.tx - x) * ease(dt, 14)); dirty(); }
  if (link.state !== 'in' || !link.isHost() || !(r.bot || N.gone > 10)) return; G.phase = 'think'; const b = G.bot = { shot: null, show: 0 }, gen = G.gen; ask({ job: 'plan', st, level: N.level }).then(q => { if (G.bot !== b || G.gen !== gen) return; b.msg = makeShot(st, N.n + 1, q.x, q.aim, q.v); sendShot(b.msg); b.shot = q; });
}
function netSettle() { const N = G.net, who = nameOf(player()); load(G.st, N.result); return { ...N.result.res, who }; }
function netOver(r) { const st = G.st, w = r.winner, my = st.mode === 'team' ? G.net.seat % 2 : G.net.seat >> 1, /* two people sit on 0 and 2 */ names = netNames(), [a, b] = [st.score[my], st.score[1 - my]]; G.phase = 'over'; ui.turn(''); play('win', w === my ? 0.8 : 0); if (link.isHost()) link.send({ t: 'over' }); later(1.1, () => ui.end(w === 2 ? 'A draw' : w === my ? 'You win!' : `${names[w]} ${names[w].includes(' + ') ? 'win' : 'wins'}`, `${a} to ${b} ${st.points ? 'points' : 'coins'}`)); }
function netShow(now, aim, pw, mine) {
  const N = G.net, who = nameOf(player()); if (N.live && G.phase !== 'over') ui.turn(link.state !== 'in' ? 'Connecting again' : human() ? G.phase === 'place' ? 'Your turn' : '' : N.gone > 0 ? `${who} is away. The computer plays soon` : who === 'Computer' ? '' : `${who}'s turn`);
  if (mine && now - N.sent > 110) { const m = { t: 'aim', x: strikerX(G.st), a: aim, p: pw }, k = `${m.x.toFixed(1)} ${aim?.toFixed(2)} ${pw.toFixed(1)}`; if (k !== N.was) { N.was = k; N.sent = now; link.send(m); } }
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) link.wake(); if (!G.net && document.hidden && G.mode === 'play' && !G.paused && !ui.open) pause(true); });

// ───────────── camera: the whole board, as large as the free part of the screen allows
const CORNERS = []; for (const x of [-43.8, 43.8]) for (const z of [-43.8, 43.8]) for (const y of [-1, 2.4]) CORNERS.push(new THREE.Vector3(x, y, z));
const base = { dist: 200, tilt: 1, off: 0 }, look = new THREE.Vector3(), v3 = new THREE.Vector3();
function put(dist, tilt, off, yaw, sx = 0, sy = 0) { const c = Math.cos(yaw), s = Math.sin(yaw), z = Math.cos(tilt) * dist + off; cam.position.set(z * s + sx * c, Math.sin(tilt) * dist, z * c - sx * s); look.set(off * s, sy, off * c); cam.lookAt(look); cam.updateMatrixWorld(); }
function fit() {
  cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix(); const tall = cam.aspect < 1, menuM = G.mode === 'menu';
  if (menuM) { Object.assign(base, { dist: tall ? 400 : 240, tilt: 0.78, off: 0 }); cam.setViewOffset(innerWidth, innerHeight, tall ? 0 : -innerWidth * 0.2, tall ? innerHeight * 0.26 : 0, innerWidth, innerHeight); return; } cam.clearViewOffset();
  const short = innerHeight < 520, top = tall ? 0.7 : short ? 0.97 : 0.93, bottom = tall ? -0.74 : short ? -0.86 : -0.88, tilt = tall ? 1.22 : 1.08; let off = 0, dist = 200;
  for (let k = 0; k < 6; k++) { let lo = 60, hi = 900, b; for (let i = 0; i < 24; i++) { dist = (lo + hi) / 2; put(dist, tilt, off, 0); b = [9, -9, 0]; for (const c of CORNERS) { v3.copy(c).project(cam); b[0] = Math.min(b[0], v3.y); b[1] = Math.max(b[1], v3.y); b[2] = Math.max(b[2], Math.abs(v3.x)); } if (b[2] < 0.985 && b[1] - b[0] < top - bottom) hi = dist; else lo = dist; } off += ((top + bottom) / 2 - (b[0] + b[1]) / 2) * dist * Math.tan(cam.fov * Math.PI / 360) / Math.sin(tilt); }
  Object.assign(base, { dist, tilt, off });
}
function resize() { renderer.setPixelRatio(Math.min(devicePixelRatio || 1, LEVEL[level].ratio)); renderer.setSize(innerWidth, innerHeight, false); fit(); dirty(); }
addEventListener('resize', resize);
let shadow = true, board = null, probe = 0; const dirty = () => { shadow = true; };
async function applyLevel(l) { level = l; const q = LEVEL[l]; rooms.shadows(q.shadow); const old = board; board = await createBoard(scene, { size: q.board, gloss: q.gloss }); if (old) { scene.remove(old); old.traverse(o => { o.geometry?.dispose(); o.material?.map?.dispose(); o.material?.dispose(); }); } resize(); }
const onScreen = (x, y) => { v3.set(x, 1, -y).project(cam); return [(v3.x + 1) / 2 * innerWidth, (1 - v3.y) / 2 * innerHeight]; };

// ───────────── every frame
function update(dt) {
  if (G.mode !== 'play' || G.paused) return; const st = G.st; if (G.then && (G.wait -= dt) <= 0) { const f = G.then; G.then = null; f(); return; }
  if (G.phase === 'think') { if (G.bot.shot) G.phase = 'slide'; }
  else if (G.phase === 'wait') netWait(dt);
  else if (G.phase === 'slide') { const b = G.bot, k = G.fast !== null ? 3 : 1, x = strikerX(st), d = b.shot.x - x, step = dt * 62 * k; if (Math.abs(d) > step) placeStriker(st, x + Math.sign(d) * step); else { placeStriker(st, b.shot.x); b.show += dt * k; if (b.show > 0.5) { G.bot = null; if (b.msg) roll(b.msg); else shoot(b.shot.aim, b.shot.v); } } dirty(); }
  else if (G.phase === 'roll') {
    const slow = G.t > G.final - 0.35 && G.t < G.final + 0.1 ? 0.28 : 1; G.acc += dt * slow * (G.fast !== null && !human() ? 2.4 : 1); const n = Math.min(60, Math.floor(G.acc / P.DT)); G.acc -= n * P.DT;
    for (const p of stepSim(st.ps, n, events)) { G.log.push(p); play('pocket', 0.9, p.x); if (human()) buzz(p.kind === 's' ? [50, 40, 50] : 28); }
    G.t += n * P.DT; dirty(); if (!anyMoving(st.ps)) { G.phase = 'settle'; G.fast = null; later(0.35, stopped); }
  }
}
function draw(now, dt) {
  const st = G.st, mine = myTurn(), s = st.striker; if (pieces.sync(st.ps, dt)) dirty();
  let aim = null, pw = 0, full = S.guide; if (mine) { if (G.pull) { aim = G.pull.aim; pw = G.pull.pw; } else if (S.control === 'tap' || G.keys) { aim = G.aim; pw = G.pw; } } else if (G.phase === 'wait' && G.net.look) { aim = G.net.look.a; pw = G.net.look.p; full = '1'; } else if (G.phase === 'slide' && G.bot.show > 0) { aim = G.bot.shot.aim; pw = 0.4; full = '1'; }
  if (aim === null) guide.hide(); else { const w = rot(Math.cos(aim), Math.sin(aim), SEAT_A[st.seat]), len = full === '2' ? 26 + pw * 74 : full === '1' ? 17 : 6; guide.show(predict(st.ps, s.x, s.y, w.x, w.y, len), full === '2'); }
  guide.halo(G.mode === 'play' && mine && !G.pull, s.x, s.y, strikerFree(st), now);
  const want = G.net || (G.mode === 'play' && st.mode === 'two') ? SEAT_A[G.net ? G.net.seat : st.seat] : 0; G.yaw += (want - G.yaw) * ease(dt, 5); G.shake *= Math.exp(-dt * 16); const a = G.mode === 'menu' ? Math.sin(now / 9000) * 0.35 + 0.35 : G.yaw; put(base.dist, base.tilt, base.off, a, Math.sin(now * 0.09) * G.shake, Math.cos(now * 0.11) * G.shake);
  if (G.mode === 'play') {
    if (G.net) netShow(now, aim, pw, mine); ui.cards(st, G.net ? netNames() : NAMES[st.mode]); ui.tap(mine && S.control === 'tap', G.pw); ui.undo(!!G.undo && !G.undone && !human() && ['think', 'slide'].includes(G.phase)); const [x, y] = onScreen(s.x, s.y);
    ui.power(mine && (G.pull || (G.keys && S.control !== 'tap')) ? pw : null, x, y); ui.hand(mine && !G.pull && !G.keys && S.control === 'pull' && !localStorage.getItem('c3-lesson'), x, y);
  } else { ui.power(null); ui.hand(false); ui.tap(false, 0); ui.undo(false); }
  if (shadow) { renderer.shadowMap.needsUpdate = true; shadow = false; } renderer.render(scene, cam);
}
let last = performance.now();
function frame(now) { const dt = Math.min(0.05, (now - last) / 1000); last = now; update(dt); draw(now, dt); if (probe && --probe === 0 && S.gfx === 'auto') { const ms = measure(renderer, scene, cam), l = judge(level, ms); G.ms = ms; if (l !== level) applyLevel(l).then(() => { probe = 20; }); } requestAnimationFrame(frame); }
rooms.set(rooms && ['veranda', 'living', 'club'].includes(S.room) ? S.room : 'veranda'); menu(); await applyLevel(level); probe = 30; document.body.classList.add('ready'); requestAnimationFrame(frame);
if (lobby.arrive()) friends(true);
window.__cr = { link, lobby, reset, guide, G, S, P, cam, scene, renderer, rooms, ui, input, start, menu, shoot, turn, played, coinsLeft: t => coinsLeft(G.st, t), strikerX: () => strikerX(G.st), onScreen, get level() { return level; }, measure: () => measure(renderer, scene, cam), sim(n) { for (let i = 0; i < n; i++) update(1 / 60); }, clonePieces, speedOf };
