// The brawlers on screen: KayKit figures (CC0) joined into one mesh each, legs and upper body animated apart so that they can run and shoot at once.
import * as THREE from 'three';
import { GLTFLoader } from './lib/loaders/GLTFLoader.js';
import { clone } from './lib/utils/SkeletonUtils.js';
const loader = new GLTFLoader(), models = new Map(), clips = {}, parts = new Map(), LEGS = /^(root|hips|upperleg|lowerleg|foot|toes)/, WORN = /Hat|Cape|Hood|Helmet/;
export const TEAM = [0x2f86ff, 0xff4a3d];
export async function loadMoves() { if (clips.Idle) return; const g = await loader.loadAsync('chars/moves.glb?v=407'); for (const c of g.animations) clips[c.name] = c; }
export function loadModel(kit) {
  const key = kit.model; if (!models.has(key)) models.set(key, loader.loadAsync(`chars/${key}.glb?v=407`).then(g => bake(g, kit.hold))); return models.get(key);
}
function bake(g, hold) {
  g.scene.updateMatrixWorld(true); const list = []; g.scene.traverse(o => { if (o.isMesh) list.push(o); }); const first = list.find(o => o.isSkinnedMesh), sk = first.skeleton, P = [], N = [], U = [], J = [], W = [], G = [], I = [], v = new THREE.Vector3(), n = new THREE.Vector3(), nm = new THREE.Matrix3(); let map = null;
  for (const o of list) {
    let M, bone = -1; if (o.isSkinnedMesh) M = o.bindMatrix; else { let p = o.parent; while (p && (bone = sk.bones.indexOf(p)) < 0) p = p.parent; if (bone < 0 || !(WORN.test(o.name) || hold.includes(o.name))) continue; M = sk.boneInverses[bone].clone().invert().multiply(sk.bones[bone].matrixWorld.clone().invert().multiply(o.matrixWorld)); }
    const a = o.geometry.attributes, base = P.length / 3, glow = /glow/i.test(o.material.name) ? 1 : 0; if (o.material.map) map = o.material.map; nm.getNormalMatrix(M);
    for (let i = 0; i < a.position.count; i++) { v.fromBufferAttribute(a.position, i).applyMatrix4(M); n.fromBufferAttribute(a.normal, i).applyMatrix3(nm).normalize(); P.push(v.x, v.y, v.z); N.push(n.x, n.y, n.z); U.push(a.uv ? a.uv.getX(i) : 0, a.uv ? a.uv.getY(i) : 0); G.push(glow); if (bone < 0) for (let k = 0; k < 4; k++) { J.push(a.skinIndex.getComponent(i, k)); W.push(a.skinWeight.getComponent(i, k)); } else { J.push(bone, 0, 0, 0); W.push(1, 0, 0, 0); } }
    const ix = o.geometry.index; for (let i = 0; i < ix.count; i++) I.push(ix.getX(i) + base);
  }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); geo.setAttribute('aGlow', new THREE.Float32BufferAttribute(G, 1)); geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(J, 4)); geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(W, 4)); geo.setIndex(I);
  const mesh = new THREE.SkinnedMesh(geo, new THREE.MeshStandardMaterial()), holder = first.parent; for (const o of list) o.removeFromParent(); mesh.name = 'body'; holder.add(mesh); mesh.updateMatrixWorld(true); mesh.bind(sk, new THREE.Matrix4()); if (map) { map.anisotropy = 4; } return { scene: g.scene, map };
}
function skin(map, team) {
  const u = { uFlash: { value: 0 }, uRim: { value: new THREE.Color(team) } }, m = new THREE.MeshStandardMaterial({ map, roughness: 0.75 });
  m.onBeforeCompile = s => { Object.assign(s.uniforms, u); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aGlow; varying float vGlow;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlow = aGlow;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uFlash; uniform vec3 uRim; varying float vGlow;').replace('#include <opaque_fragment>', 'float rim = pow(1. - abs(dot(normalize(vViewPosition), normal)), 2.6); outgoingLight += uRim * rim * .55; outgoingLight = mix(outgoingLight, vec3(.45, .95, 1.), vGlow); outgoingLight = mix(outgoingLight, vec3(1.), uFlash);\n#include <opaque_fragment>'); };
  m.customProgramCacheKey = () => 'brawler'; m.userData.u = u; return m;
}
const part = (name, legs) => { const k = name + (legs ? '|l' : '|u'); if (!parts.has(k)) { const c = clips[name]; parts.set(k, new THREE.AnimationClip(k, c.duration, c.tracks.filter(t => LEGS.test(t.name) === legs))); } return parts.get(k); };
const MOVES = { // [animation, start, speed]
  rowan: { idle: 'Idle_Combat', hit: ['1H_Melee_Attack_Slice_Horizontal', 0.22, 1.7], sup: ['Block', 0, 1] }, bruna: { idle: '2H_Melee_Idle', hit: ['2H_Melee_Attack_Slice', 0.25, 1.9], sup: ['2H_Melee_Attack_Chop', 0.1, 1.5] }, finn: { idle: '2H_Ranged_Aiming', hit: ['2H_Ranged_Shoot', 0.1, 1.7], sup: ['2H_Ranged_Shoot', 0.1, 1.2] },
  iris: { idle: 'Idle', hit: ['Spellcast_Shoot', 0.2, 1.7], sup: ['Spellcast_Raise', 0.5, 1.8] }, nyx: { idle: 'Idle_Combat', hit: ['Dualwield_Melee_Attack_Slice', 0.25, 2], sup: ['Dodge_Backward', 0, 1] }, mort: { idle: 'Idle_Combat', hit: ['Spellcast_Shoot', 0.2, 1.7], sup: ['Spellcast_Raise', 0.5, 1.8] }, minion: { idle: 'Idle_Combat', hit: ['Unarmed_Melee_Attack_Punch_A', 0.25, 2], sup: ['Taunt', 0, 1] } };
export class Actor {
  constructor(base, id, team, scale = 1.25) {
    this.root = new THREE.Group(); this.body = clone(base.scene); this.root.add(this.body); this.body.scale.setScalar(scale); this.body.traverse(o => { if (o.name === 'body') this.mesh = o; }); this.mat = this.mesh.material = skin(base.map, team); this.mesh.castShadow = true; this.mesh.frustumCulled = false; this.mix = new THREE.AnimationMixer(this.body); this.act = new Map(); this.M = MOVES[id]; this.now = { l: null, u: null }; this.busy = 0; this.turn = 0; this.dead = false; this.loco(this.M.idle, 1);
  }
  action(name, legs) { const k = name + legs; if (!this.act.has(k)) { const a = this.mix.clipAction(part(name, legs)); a.enabled = true; a.setEffectiveWeight(0); a.play(); this.act.set(k, a); } return this.act.get(k); }
  set(slot, name, speed, w = 12) { const a = this.action(name, slot === 'l'); if (this.now[slot] !== a) { a.target = 1; if (this.now[slot]) this.now[slot].target = 0; if (slot === 'l' || !this.busy) a.time = this.now.l?.time % a.getClip().duration || 0; this.now[slot] = a; } a.setEffectiveTimeScale(speed); a.rate = w; }
  loco(name, speed) { this.set('l', name, speed); if (!this.busy) this.set('u', name, speed); }
  /** an attack with the upper body (or with the whole body) */
  once(name, from = 0, speed = 1, whole = false, hold = false) { const c = clips[name], go = slot => { const a = this.action(name, slot === 'l'); a.reset(); a.enabled = true; a.setLoop(THREE.LoopOnce); a.clampWhenFinished = true; a.time = from; a.setEffectiveTimeScale(speed); a.setEffectiveWeight(0.6); a.play(); if (this.now[slot] && this.now[slot] !== a) this.now[slot].target = 0; a.target = 1; a.rate = 24; this.now[slot] = a; }; go('u'); if (whole) go('l'); this.busy = hold ? 1e9 : Math.max(0.12, (c.duration - from) / speed * 0.8); this.whole = whole ? this.busy : 0; }
  attack() { this.once(...this.M.hit); } super() { this.once(...this.M.sup); }
  fall() { this.dead = true; this.once('Death_A', 0, 1.25, true, true); } cheer() { this.once('Cheer', 0, 1, true, true); this.now.u.setLoop(THREE.LoopRepeat); this.now.l.setLoop(THREE.LoopRepeat); }
  rise() { this.dead = false; this.busy = this.whole = 0; this.loco(this.M.idle, 1); }
  update(dt, vx, vz, face, speed) {
    this.turn += Math.atan2(Math.sin(face - this.turn), Math.cos(face - this.turn)) * (1 - Math.exp(-dt * 18)); this.root.rotation.y = this.turn; if (this.busy) this.busy = Math.max(0, this.busy - dt); if (this.whole) this.whole = Math.max(0, this.whole - dt);
    if (!this.dead && !this.whole) { const v = Math.hypot(vx, vz); if (v < 0.7) this.loco(this.M.idle, 1); else { const a = Math.atan2(Math.sin(Math.atan2(vx, vz) - this.turn), Math.cos(Math.atan2(vx, vz) - this.turn)), k = v / 6.4; if (Math.abs(a) < 0.9) this.loco('Running_A', k); else if (Math.abs(a) > 2.2) this.loco('Walking_Backwards', k * 1.5); else this.loco(a > 0 ? 'Running_Strafe_Left' : 'Running_Strafe_Right', k); } }
    for (const a of this.act.values()) if (a.target !== undefined) { const w = a.getEffectiveWeight(), t = a.target, n = w + (t - w) * (1 - Math.exp(-dt * (a.rate || 12))); a.setEffectiveWeight(t === 0 && n < 0.01 ? 0 : n); a.paused = false; } this.mix.update(dt * (speed ?? 1)); const f = this.mat.userData.u.uFlash; if (f.value > 0) f.value = Math.max(0, f.value - dt * 7);
  }
  flash() { this.mat.userData.u.uFlash.value = 0.75; } see(o) { const t = o < 0.99; if (this.mat.transparent !== t) { this.mat.transparent = t; this.mat.needsUpdate = true; } this.mat.opacity = o; this.root.visible = o > 0.02; this.mesh.castShadow = o > 0.5; }
  free() { this.root.removeFromParent(); this.mix.stopAllAction(); this.mix.uncacheRoot(this.body); this.mat.dispose(); this.mesh.skeleton.dispose(); }
}
