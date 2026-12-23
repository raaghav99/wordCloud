// People on screen: one mesh each (body, hair, weapon) with cartoon shading and an ink outline. The rules say what somebody does; here it becomes a pose.
import * as THREE from 'three';
import { GLTFLoader } from './lib/loaders/GLTFLoader.js'; import { clone } from './lib/utils/SkeletonUtils.js';
import { LOOKS, armsOf, hairOf } from './looks.js?v=301';
const V = '?v=301', loader = new GLTFLoader(), files = new Map(), bases = new Map(), clips = {}, WORN = /Hat|Cape|Hood|Helmet|Cloak/; let arms = null;
const file = n => { if (!files.has(n)) files.set(n, loader.loadAsync(`chars/${n}.glb${V}`)); return files.get(n); };
export async function loadMoves() { if (arms) return; const g = await file('moves'); arms = true; for (const c of g.animations) clips[c.name] = c; }
/** the finished figure for a look, with empty hands */
export function loadLook(id) { if (!bases.has(id)) bases.set(id, Promise.all([file(LOOKS[id].model), loadMoves()]).then(([g]) => bake(g, LOOKS[id]))); return bases.get(id); }
function repaint(map, f) {   // the figure's colour picture with other colours
  const im = map.image, c = document.createElement('canvas'), w = c.width = im.width, h = c.height = im.height, x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0); const d = x.getImageData(0, 0, w, h), k = new THREE.Color(), seen = new Map();
  for (let i = 0; i < d.data.length; i += 4) { const id = d.data[i] << 16 | d.data[i + 1] << 8 | d.data[i + 2]; let v = seen.get(id); if (v === undefined) { k.setRGB(d.data[i] / 255, d.data[i + 1] / 255, d.data[i + 2] / 255); f(k); v = Math.round(k.r * 255) << 16 | Math.round(k.g * 255) << 8 | Math.round(k.b * 255); seen.set(id, v); } d.data[i] = v >> 16; d.data[i + 1] = v >> 8 & 255; d.data[i + 2] = v & 255; }
  x.putImageData(d, 0, 0); const t = new THREE.CanvasTexture(c); t.flipY = map.flipY; t.colorSpace = map.colorSpace; t.wrapS = map.wrapS; t.wrapT = map.wrapT; return t;
}
function bake(src, look) {
  const scene = clone(src.scene); scene.updateMatrixWorld(true); const list = []; scene.traverse(o => { if (o.isMesh) list.push(o); }); const first = list.find(o => o.isSkinnedMesh), sk = first.skeleton, P = [], N = [], O = [], U = [], T = [], K = [], J = [], W = [], I = [], v = new THREE.Vector3(), n = new THREE.Vector3(), nm = new THREE.Matrix3(); let map = null;
  const hc = new THREE.Color(look.hairColor || 0);
  const put = (geo, M, bone, held = 0, face = false) => {
    const a = geo.attributes, base = P.length / 3, soft = new Map(), keys = []; nm.getNormalMatrix(M);
    for (let i = 0; i < a.position.count; i++) {
      v.fromBufferAttribute(a.position, i).applyMatrix4(M); n.fromBufferAttribute(a.normal, i).applyMatrix3(nm).normalize(); P.push(v.x, v.y, v.z); N.push(n.x, n.y, n.z); U.push(a.uv ? a.uv.getX(i) : 0, a.uv ? a.uv.getY(i) : 0);
      if (a.aTint) { T.push(a.aTint.getX(i), a.aTint.getY(i), a.aTint.getZ(i), 1); K.push(a.aKind.getX(i), a.aKind.getY(i), held); } else { const hair = face && look.hairColor && Math.floor(a.uv.getX(i) * 8) === 1 && a.uv.getY(i) < 0.25 ? 1 : 0;   /* the hair's place in the colour picture */ if (hair) T.push(hc.r, hc.g, hc.b, 1); else T.push(0, 0, 0, 0); K.push(hair, geo.userData.glow || 0, held); }
      const k = `${v.x.toFixed(3)},${v.y.toFixed(3)},${v.z.toFixed(3)}`; keys.push(k); const s = soft.get(k); if (s) s.add(n); else soft.set(k, n.clone());
      if (bone < 0) for (let q = 0; q < 4; q++) { J.push(a.skinIndex.getComponent(i, q)); W.push(a.skinWeight.getComponent(i, q)); } else { J.push(bone, 0, 0, 0); W.push(1, 0, 0, 0); }
    }
    for (const k of keys) { const s = soft.get(k), l = s.length() || 1; O.push(s.x / l, s.y / l, s.z / l); }   // rounded corners for the outline, so that it has no gaps
    if (geo.index) for (let i = 0; i < geo.index.count; i++) I.push(geo.index.getX(i) + base); else for (let i = 0; i < a.position.count; i++) I.push(i + base);
  };
  for (const o of list) {
    let M, bone = -1; if (look.drop.test(o.name)) continue;
    if (o.isSkinnedMesh) M = o.bindMatrix; else { let p = o.parent; while (p && (bone = sk.bones.indexOf(p)) < 0) p = p.parent; if (bone < 0 || !WORN.test(o.name)) continue; M = sk.boneInverses[bone].clone().invert().multiply(sk.bones[bone].matrixWorld.clone().invert().multiply(o.matrixWorld)); }
    if (o.material.map) map = o.material.map; o.geometry.userData.glow = /glow/i.test(o.material.name) ? 1 : 0; put(o.geometry, M, bone, 0, /_Head$/.test(o.name));
  }
  const bone = re => sk.bones.findIndex(q => re.test(q.name)), head = bone(/^head$/i), ID = new THREE.Matrix4();
  for (const g of hairOf(look)) put(g, ID, head); for (const g of look.extra()) put(g, ID, g.attributes.position.getY(0) > 1.4 ? head : bone(/^chest$/i));
  const geo = new THREE.BufferGeometry(), set = (k, a, s, Ty = THREE.Float32BufferAttribute) => geo.setAttribute(k, new Ty(a, s)); set('position', P, 3); set('normal', N, 3); set('aOut', O, 3); set('uv', U, 2); set('aTint', T, 4); set('aKind', K, 3); set('skinIndex', J, 4, THREE.Uint16BufferAttribute); set('skinWeight', W, 4); geo.setIndex(I);
  const holder = first.parent, mk = name => { const m = new THREE.SkinnedMesh(geo, new THREE.MeshBasicMaterial()); m.name = name; holder.add(m); m.updateMatrixWorld(true); m.bind(sk, new THREE.Matrix4()); return m; }; for (const o of list) o.removeFromParent(); mk('body'); mk('ink'); if (look.paint && map) map = repaint(map, look.paint); if (map) map.anisotropy = 4; return { scene, map };
}
// ───────────── cartoon shading: three steps of light, a bright edge, gold for the awakened
export const RAMP = (() => { const t = new THREE.DataTexture(new Uint8Array([120, 120, 178, 232, 255, 255]), 6, 1, THREE.RedFormat); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t; })();
const time = { value: 0 }; export const tick = t => { time.value = t; };
export function skin(map, color) {
  const u = { uFlash: { value: 0 }, uHit: { value: new THREE.Color(1, 1, 1) }, uRim: { value: new THREE.Color(color) }, uGold: { value: 0 }, uIce: { value: 0 }, uBare: { value: 0 }, uT: time }, m = new THREE.MeshToonMaterial({ map, gradientMap: RAMP });
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aTint; attribute vec3 aKind; uniform float uBare; varying vec4 vTint; varying vec3 vKind; varying float vHigh;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvTint = aTint; vKind = aKind; vHigh = position.y;').replace('#include <project_vertex>', 'transformed *= 1. - aKind.z * uBare;\n#include <project_vertex>');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uFlash, uGold, uIce, uT; uniform vec3 uRim, uHit; varying vec4 vTint; varying vec3 vKind; varying float vHigh;')
      .replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb = mix(diffuseColor.rgb, vTint.rgb, vTint.a); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1., .72, .12), vKind.x * uGold); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.55, .85, 1.), uIce * .75);')
      .replace('#include <opaque_fragment>', 'float edge = 1. - abs(dot(normalize(vViewPosition), normal)), rim = smoothstep(.55, .95, edge); outgoingLight += uRim * rim * .35; outgoingLight += vTint.rgb * vKind.y * .9 * vTint.a + vec3(.35, .9, 1.) * vKind.y * (1. - vTint.a); outgoingLight += uGold * (vec3(1., .62, .1) * rim * 1.1 + vKind.x * vec3(.7, .42, .02) * (.8 + .2 * sin(uT * 14. + vHigh * 9.))); outgoingLight += uIce * vec3(.1, .3, .45) * rim; outgoingLight = mix(outgoingLight, uHit, uFlash);\n#include <opaque_fragment>');
  };
  m.customProgramCacheKey = () => 'hero'; m.userData.u = u; return m;
}
function ink(u) {
  const w = { value: 0.022 }, m = new THREE.MeshBasicMaterial({ color: 0x1b1730, side: THREE.BackSide }); m.onBeforeCompile = s => { s.uniforms.uW = w; s.uniforms.uBare = u.uBare; s.uniforms.uGold = u.uGold; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aOut, aKind; uniform float uW, uBare;').replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed += aOut * uW;').replace('#include <project_vertex>', 'transformed *= 1. - aKind.z * uBare;\n#include <project_vertex>'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uGold;').replace('#include <opaque_fragment>', 'outgoingLight = mix(outgoingLight, vec3(.55, .2, .02), uGold);\n#include <opaque_fragment>'); };
  m.customProgramCacheKey = () => 'ink'; m.userData.w = w; return m;
}
const made = new Map(), shape = (id, c) => { const k = id + c; if (!made.has(k)) made.set(k, armsOf(id, c).map(g => { if (!g) return null; const n = g.attributes.position.count, a = new Float32Array(n * 3), q = g.attributes.aKind; for (let i = 0; i < n; i++) { a[i * 3] = q.getX(i); a[i * 3 + 1] = q.getY(i); } g.setAttribute('aKind', new THREE.BufferAttribute(a, 3)); g.setAttribute('aOut', g.attributes.normal); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2)); return g; })); return made.get(k); };
export const weaponShape = shape;
const Z = 1.18, LOOP = new Set(['Running_A', 'Running_B', 'Idle', 'Idle_Combat', '2H_Melee_Idle', 'Jump_Idle', '2H_Melee_Attack_Spinning', 'Cheer', 'Spellcast_Long', 'Taunt']);
export class Actor {
  constructor(base, { scale = 1, rim = 0xffffff, idle = 'Idle', outline = true } = {}) {
    this.root = new THREE.Group(); this.tilt = new THREE.Group(); this.tilt.position.y = 1.05 * scale; this.body = clone(base.scene); this.body.position.y = -1.05; this.root.add(this.tilt); this.tilt.add(this.body); this.scale = scale; this.idle = idle;
    this.body.traverse(o => { if (o.name === 'body') this.mesh = o; if (o.name === 'ink') this.line = o; if (/^handslot\.?r$/.test(o.name)) this.hand = o; if (/^handslot\.?l$/.test(o.name)) this.left = o; }); this.held = []; this.kinds = {}; this.weapon = ''; this.mat = this.mesh.material = skin(base.map, rim); this.u = this.mat.userData.u; this.line.material = ink(this.u); this.line.skeleton.dispose(); this.line.skeleton = this.mesh.skeleton; this.line.visible = outline; this.mesh.castShadow = true; this.mesh.frustumCulled = this.line.frustumCulled = false;
    this.mix = new THREE.AnimationMixer(this.body); this.act = new Map(); this.now = null; Object.assign(this, { turn: Z, lean: 0, spin: 0, sq: 0, mv: null, last: '', shake: 0, o: 1 }); this.play(idle);
  }
  /** put a weapon in the hands; each one is made once and then only shown or hidden */
  arm(id, color) {
    if (this.weapon === id) return; this.weapon = id; for (const m of this.held) m.visible = false; this.held = []; if (id === 'none') return;
    let l = this.kinds[id]; if (!l) { l = this.kinds[id] = []; shape(id, color).forEach((g, i) => { if (!g) return; const a = new THREE.Mesh(g, this.steel ||= skin(null, color)), b = new THREE.Mesh(g, this.line.material); a.castShadow = true; for (const m of [a, b]) { m.frustumCulled = false; (i ? this.left : this.hand).add(m); l.push(m); } }); if (this.steel) this.steel.userData.u.uFlash = this.u.uFlash; }
    this.held = l; for (const m of l) m.visible = true;
  }
  play(name, { from = 0, speed = 1, fade = 14, again = false, hold = -1 } = {}) { let a = this.act.get(name); if (!a) { a = this.mix.clipAction(clips[name]); a.play(); a.setEffectiveWeight(0); this.act.set(name, a); } if (this.now !== a || again) { a.reset(); a.setLoop(LOOP.has(name) ? THREE.LoopRepeat : THREE.LoopOnce); a.clampWhenFinished = true; a.time = from; a.play(); a.setEffectiveWeight(this.now === a ? 1 : this.now ? 0.35 : 1); this.now = a; } a.fade = fade; a.setEffectiveTimeScale(speed); if (hold >= 0) { a.time = hold; a.setEffectiveTimeScale(0); } for (const b of this.act.values()) if (b !== a) b.fade = fade; }
  /** u = what the rules say: state, mv (move), st (time in it), ground, vx, vy, face, lag (frozen by a hit) */
  update(dt, u) {
    const v = u.mv, d = u.lag > 0 || u.ice > 0 ? 0 : dt, key = u.state; let lean = 0;
    if (u.pose) { this.play(u.pose, { fade: 8 }); this.mv = null; }
    else if (u.state === 'atk' && v) {
      if (this.mv !== v || u.st < this.st) { const T = v.su + v.ac * 0.35, lead = Math.min(v.at, T * 2.6); if (v.loop) this.play(v.clip, { speed: 2.4, again: true, fade: 30 }); else this.play(v.clip, { from: v.at - lead, speed: lead / T, again: true, fade: 34 }); this.mv = v; }
      if (!v.loop && u.st > v.su + v.ac) this.now.setEffectiveTimeScale(v.keep ? 0.05 : 1.5); const e = u.st < v.su ? u.st / v.su : u.st < v.su + v.ac ? 1 : Math.max(0, 1 - (u.st - v.su - v.ac) / Math.max(0.1, v.re)); lean = (v.lean || 0) * e;
    } else {
      this.mv = null;
      if (u.state === 'dead') this.play('Death_A', { speed: 1.4, fade: 20 }); else if (u.state === 'power') this.play('Spellcast_Long', { speed: 1.6, fade: 18 }); else if (u.state === 'stun') this.play(u.fly ? 'Hit_B' : 'Hit_A', { again: this.last !== 'stun' || u.stun > this.stun, speed: u.fly ? 0.7 : 1.2, fade: 30 }); else if (u.state === 'dodge') this.play('Dodge_Forward', { again: this.last !== 'dodge', speed: 1.35, fade: 26 }); else if (u.state === 'rise') this.play('Lie_StandUp', { speed: 1.3, fade: 20 });
      else if (!u.ground) { if (u.vy > 4) this.play('Jump_Start', { from: 0.18, speed: 1.3, again: u.vy > (this.vy ?? 0) + 6, fade: 20 }); else this.play('Jump_Idle', { fade: 8 }); } else if (Math.abs(u.vx) > 0.8) this.play('Running_A', { speed: Math.max(0.6, Math.abs(u.vx) / (6.2 * this.scale)), fade: 16 }); else if (u.landed > 0) this.play('Jump_Land', { from: 0.12, speed: 1.6, fade: 26 }); else this.play(this.idle, { fade: 12 });
      if (u.state === 'free' && !u.ground) lean = Math.max(-10, Math.min(14, u.vx * u.face * 0.9)); if (u.state === 'free' && u.ground) lean = Math.min(9, Math.abs(u.vx) * 0.8); if (u.state === 'dash') lean = 24; if (u.slide) lean = -14;
    }
    if (!u.ground && u.vy > 10 && this.wasG && u.state === 'free') this.sq = 0.16; if (u.landed > 0.1 && !this.wasG) this.sq = -0.16; this.wasG = u.ground; this.vy = u.vy; this.stun = u.stun; this.st = u.st; this.last = key; this.sq *= Math.exp(-dt * 11);
    for (const a of this.act.values()) { const w = a.getEffectiveWeight(), t = a === this.now ? 1 : 0; if (w !== t) { const n = w + (t - w) * (1 - Math.exp(-dt * (a.fade || 14))); a.setEffectiveWeight(Math.abs(n - t) < 0.015 ? t : n); } } this.mix.update(d);
    const face = u.look !== undefined ? u.look : u.face * Z; this.turn += (face - this.turn) * (1 - Math.exp(-dt * 24)); this.root.rotation.y = this.turn; this.lean += (lean * Math.PI / 180 - this.lean) * (1 - Math.exp(-dt * 26)); this.spin = u.state === 'stun' && u.fly ? this.spin + d * 11 : this.spin * Math.exp(-dt * 16) % 6.283; this.tilt.rotation.x = this.lean - this.spin; const q = this.scale; this.tilt.scale.set(q * (1 - this.sq * 0.6), q * (1 + this.sq), q * (1 - this.sq * 0.6));
    this.shake = u.lag > 0 && u.state === 'stun' ? Math.sin(performance.now() * 0.09) * 0.11 : 0; const f = this.u.uFlash; if (f.value > 0) f.value = Math.max(0, f.value - dt * 8); const g = this.u.uGold, G = u.gold > 0 ? 1 : 0; g.value += (G - g.value) * (1 - Math.exp(-dt * 9)); this.u.uIce.value = u.ice > 0 ? 1 : 0;
  }
  flash(v = 0.85, c = 0xffffff) { this.u.uFlash.value = v; this.u.uHit.value.set(c); }
  see(o) { if (o === this.o) return; const t = o < 0.99; if (this.mat.transparent !== t) { this.mat.transparent = t; this.mat.needsUpdate = true; } this.mat.opacity = o; this.o = o; this.root.visible = o > 0.02; this.line.visible = !t; if (this.steel) { if (this.steel.transparent !== t) { this.steel.transparent = t; this.steel.needsUpdate = true; } this.steel.opacity = o; } }
  free() { this.root.removeFromParent(); this.mix.stopAllAction(); this.mix.uncacheRoot(this.body); this.mat.dispose(); this.line.material.dispose(); this.steel?.dispose(); this.mesh.skeleton.dispose(); }
}
