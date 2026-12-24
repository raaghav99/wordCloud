import * as THREE from 'three';
// KEEPS THE RACE SMOOTH on a weak or hot processor. Looks at the processor and the memory once before a race, then at every half second of driving, and leaves
// things out in five steps: 0 = everything ... 4 = your car, the road, the walls, the rivals and the nearest trees.
// Telling the graphics chip to draw hundreds of separate objects is about 70 % of the processor's work. So every race starts at step 1: all trees and all wheels in a few batches
// (same picture, a fraction of the orders; step 0, without batches, is only there to compare), and only steps 2 to 4 leave things out. Objects are only not drawn, never built again: a step costs no hitch.
export const S = { tier: 1, cpu: 1, ram: navigator.deviceMemory || 0, threads: navigator.hardwareConcurrency || 0, pressure: '', fps: 0, js: 0, steps: 0, on: true };
const ALL = Infinity;
// how far (metres, to the near edge of the thing) each kind is drawn in each step
const REACH = {
  trees:  [ALL, ALL, 420, 230, 110],   // (drawn in batches, see treeBatches)
  people: [ALL, ALL, 130, -1, -1],
  grass:  [ALL, ALL, 50, -1, -1],
  small:  [ALL, ALL, 170, 80, 45],
  walls:  [ALL, ALL, 420, 260, 170],
  town:   [ALL, ALL, ALL, ALL, -1],
  extra:  [ALL, ALL, ALL, -1, -1],    // flags, boats, lamps
  signs:  [ALL, ALL, ALL, -1, -1],    // braking boards
};
let list = [], cast = [], lastTier = -1, scanT = 0;
const kindOf = (o, r) => { const n = o.name || '';
  if (/^(tl_|th_|treeshadows|sm_)/.test(n)) return '';
  if (/^people/.test(n)) return 'people'; if (/^gr_|^nt_/.test(n)) return 'grass'; if (/^flag|yachts|quaylamps/.test(n)) return 'extra'; if (/^brake/.test(n)) return 'signs';
  if (/^houses|^towers/.test(n)) return 'town'; if (n || !o.isMesh || o.renderOrder < 0) return ''; return r < 20 ? 'small' : r < 160 ? 'walls' : ''; };
let G = null, nKids = -1, lods = [];
/** a new track stands: which things may be left out (looked at again when something is added: trees and people are loaded a little later) */
export function scan(group, trees) {
  G = group; lods = trees || lods; list = []; cast = []; lastTier = -1;
  group.updateMatrixWorld(true);
  group.traverse(o => { if (!(o.isMesh || o.isPoints)) return; let s = null; try { if (o.isInstancedMesh) { if (!o.boundingSphere) o.computeBoundingSphere(); s = o.boundingSphere; } else { if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere(); s = o.geometry.boundingSphere; } } catch { /* keep it */ }
    if (o.castShadow) cast.push(o); if (!s || !(s.radius >= 0)) return; const e = o.matrixWorld.elements, k = Math.max(Math.hypot(e[0], e[1], e[2]), Math.hypot(e[8], e[9], e[10])), r = s.radius * k, kind = kindOf(o, r); if (!kind) return; const c = s.center.clone().applyMatrix4(o.matrixWorld); list.push({ o, kind, x: c.x, z: c.z, r, off: !(o.layers.mask & 1) }); });
  nKids = group.children.length;
}
const hide = (l, off) => { if (l.off !== off) { l.off = off; if (off) l.o.layers.disable(0); else l.o.layers.enable(0); } };
/** which things are near enough now (five times a second, and at once after a step) */
export function look(cam, dt, cars, scene, trees) {
  const t = S.tier; wheelBatches(t > 0 ? cars : null, scene, t);
  scanT += dt; if (t === lastTier && (t === 0 || scanT < 0.2)) return; scanT = 0;
  if (G && (G.children.length !== nKids || trees !== lods)) scan(G, trees);
  if (t !== lastTier) { for (const o of cast) o.castShadow = t < 2; lastTier = t; }
  const x = cam.position.x, z = cam.position.z; for (const l of list) { const R = REACH[l.kind][t]; hide(l, R < 0 || R !== ALL && Math.hypot(l.x - x, l.z - z) - l.r > (l.off ? R - 8 : R)); }   // (8 m between coming and going: no flicker at the edge)
  treeBatches(cam, t);
}
// ---------- trees: normally one mesh per 200 m of forest, kind and part (about 100 orders). In steps 1 to 4 one per kind and part, filled with the trees near and in front of the camera
const _m = new THREE.Matrix4(), _m2 = new THREE.Matrix4(), _c = new THREE.Color(), _f = new THREE.Vector3();
const seen = (o, on) => { if (on) o.layers.enable(0); else o.layers.disable(0); };
function treeBatches(cam, t) {
  if (t === 0) { for (const L of lods) if (L.sm && L.sm.on) { L.sm.on = false; for (const m of L.sm.meshes) m.visible = false; for (const C of L.cells) for (const m of C.meshes) seen(m, true); for (const m of L.hiMeshes) seen(m, true); } return; }
  const R = REACH.trees[t], fine = t < 2, x = cam.position.x, z = cam.position.z; cam.getWorldDirection(_f); const fl = Math.hypot(_f.x, _f.z) || 1, fx = _f.x / fl, fz = _f.z / fl;
  for (const L of lods) {
    if (!L.sm) { L.sm = { on: false, meshes: L.loParts.map(p => { const m = new THREE.InstancedMesh(p.geo, p.mat, L.list.length); m.name = 'sm_trees'; m.setColorAt(0, _c.setScalar(1)); m.count = 0; m.frustumCulled = false; m.visible = false; G.add(m); return m; }) }; nKids = G.children.length; }
    if (!L.sm.on) { L.sm.on = true; for (const m of L.sm.meshes) m.visible = true; for (const C of L.cells) for (const m of C.meshes) seen(m, false); }
    for (const m of L.hiMeshes) seen(m, fine);
    let n = 0; for (let k = 0; k < L.list.length; k++) { if (fine && L.was && L.was[k]) continue; const dx = L.list[k][0] - x, dz = L.list[k][1] - z, d = Math.hypot(dx, dz); if (d > R || d > 40 && dx * fx + dz * fz < d * 0.2) continue;   // (78 degrees to each side of the view: enough for the fastest turn until the next look)
      _m.fromArray(L.base, k * 16); _c.setScalar(L.cols[k]); for (let p = 0; p < L.sm.meshes.length; p++) { L.sm.meshes[p].setMatrixAt(n, _m2.multiplyMatrices(_m, L.loParts[p].matrix)); L.sm.meshes[p].setColorAt(n, _c); } n++; }
    for (const m of L.sm.meshes) { m.count = n; for (const [a, s] of [[m.instanceMatrix, 16], [m.instanceColor, 3]]) { a.clearUpdateRanges(); a.addUpdateRange(0, Math.max(1, n) * s); a.needsUpdate = true; } }
  }
}
// ---------- wheels: every car has 24 pieces of wheel (tyre, disc, rim and their pictures), each one an order. Together: one batch for metal, one for tyres, one for the pictures
let B = null; const MAT = {};   // (the materials live on when a batch is made again: their shaders are ready)
const ok = c => c && c.visible && c.wheels && !c.wheelsOff;
function dropWheels() { if (!B) return; for (const e of B.items) seen(e.o, true); for (const m of [B.metal, B.tyre, B.rim]) if (m) { m.removeFromParent(); m.dispose(); } B = null; }
function restWheels() { if (!B || B.rest) return; B.rest = true; for (const e of B.items) { seen(e.o, true); e.on = undefined; } for (const m of [B.metal, B.tyre, B.rim]) if (m) m.visible = false; }
function wheelBatches(cars, scene, t) {
  if (!cars) { restWheels(); return; }
  const now = cars.filter(c => c && c.wheels && c.wheels.length); if (B && (B.cars.length !== now.length || B.cars.some((c, i) => c !== now[i]) || B.scene !== scene)) dropWheels();
  if (!B) { if (!now.length) return; const metal = [], tyre = [], rim = [];
    for (const car of now) for (const w of car.wheels) w.mesh.traverse(o => { if (!o.isMesh) return; const g = o.geometry; if (o !== w.mesh && o.material.map) rim.push({ o, car }); else if (g.index && !o.material.map && Object.keys(g.attributes).sort().join() === 'normal,position') (o.material.metalness > 0.4 ? metal : tyre).push({ o, car }); });   // (a wheel made in another way stays as it is)
    const batch = (L, cs, key) => { if (!L.length) return null; let v = 0, i = 0; for (const e of L) { v += e.o.geometry.attributes.position.count; i += e.o.geometry.index.count; } const src = L[L.length - 1].o.material, mat = MAT[key] ||= src.clone(); mat.color.setScalar(1); const b = new THREE.BatchedMesh(L.length, v, i, mat); b.name = 'sm_wheels'; b.frustumCulled = b.perObjectFrustumCulled = b.sortObjects = false; b.castShadow = cs; b.receiveShadow = L[0].o.receiveShadow; for (const e of L) { e.id = b.addInstance(b.addGeometry(e.o.geometry)); b.setColorAt(e.id, e.o.material.color); e.src = src; } scene.add(b); return b; };
    B = { cars: now, scene, metal: batch(metal, false, 'metal'), tyre: batch(tyre, true, 'tyre'), rim: null, items: [], lists: [metal, tyre, rim] };
    if (rim.length) { const s = rim[0].o, m = B.rim = new THREE.InstancedMesh(s.geometry, MAT.rim ||= s.material.clone(), rim.length); m.name = 'sm_wheels'; m.frustumCulled = false; scene.add(m); }
    B.items = [...metal, ...tyre, ...rim]; for (const e of B.items) seen(e.o, false); }
  if (B.rest) { B.rest = false; for (const m of [B.metal, B.tyre, B.rim]) if (m) m.visible = true; }
  if (B.tyre) B.tyre.castShadow = t < 2;
  for (const [k, b] of [[0, B.metal], [1, B.tyre]]) if (b) { const s = B.lists[k][0].src; b.material.envMap = s.envMap; b.material.envMapIntensity = s.envMapIntensity; for (const e of B.lists[k]) { const on = ok(e.car); if (e.on !== on) { e.on = on; b.setVisibleAt(e.id, on); seen(e.o, !on); } if (on) b.setMatrixAt(e.id, e.o.matrixWorld); } }
  if (B.rim) { const s = B.lists[2][0].o.material; B.rim.material.envMap = s.envMap; B.rim.material.envMapIntensity = s.envMapIntensity; let n = 0; for (const e of B.lists[2]) { const on = ok(e.car); if (e.on !== on) { e.on = on; seen(e.o, !on); } if (on) B.rim.setMatrixAt(n++, e.o.matrixWorld); } B.rim.count = n; B.rim.instanceMatrix.needsUpdate = true; }
}
// ---------- the processor: a fixed piece of work, timed. 1 = the computer this was made on, 0.5 = half as fast
const A = new Float32Array(4096); let sink = 0;
function work() { let s = 0; for (let k = 0; k < 40; k++) for (let i = 0; i < 4096; i++) { const v = A[i] * 0.99 + i * 0.001 + k; A[i] = v; s += Math.sqrt(v * v + 1) * 0.5; } return s; }
export function probe() { let best = 1e9; for (let i = 0; i < 8; i++) { const t = performance.now(); sink += work(); best = Math.min(best, performance.now() - t); } S.ms = best; S.cpu = Math.round(100 * REF / Math.max(0.01, best)) / 100; return S.cpu; }
const REF = 1;   // ms of the same work on that computer
for (let i = 0; i < 30; i++) sink += work();   // (the browser makes the loop fast after some rounds: not part of the time)
if (typeof PressureObserver === 'function') try { new PressureObserver(r => { S.pressure = r[r.length - 1].state; }).observe('cpu', { sampleInterval: 2000 }).catch(() => {}); } catch { /* not allowed here */ }   // Chrome and Edge on computers: "serious" / "critical" = busy or hot
/** the step to begin with */
export function firstTier(last) {
  const c = probe(); let t = c > 0.3 ? 1 : c > 0.17 ? 2 : 3;
  if (S.pressure === 'critical' || (S.ram && S.ram <= 2)) t = Math.max(t, 2);
  return Math.max(t, last | 0);
}
/** the best graphics level this device should build: 0 low, 1 medium, 2 high */
export const maxLevel = () => S.cpu < 0.17 || (S.ram && S.ram <= 2) ? 0 : S.cpu < 0.4 || (S.ram && S.ram <= 4) ? 1 : 2;
export const lowRam = () => !!S.ram && S.ram <= 4;

// ---------- while driving
// gpu: { down(), } from the game: takes one thing off the graphics chip and returns how to put it back, or null when nothing is left
const W = { t: 0, f: [], js: 0, wait: 0, good: 0, need: 8, undoneAt: -1e9, stack: [], last: null, flat: 0, cap: 0 }; let hz = 16.7;
export function restart(tier) { Object.assign(W, { t: 0, f: [], js: 0, wait: 1, good: 0, need: 8, undoneAt: -1e9, stack: [], last: null, flat: 0, cap: 0 }); S.tier = tier; for (let k = 1; k < tier; k++) W.stack.push(() => { S.tier--; }); }
const cpuDown = () => S.tier < 4 ? (S.tier++, () => { S.tier--; }) : null;
export function tick(ms, js, gpuDown, onBattery) {
  if (!S.on || ms > 400) return;   // (a tab that was away)
  W.f.push(ms); W.t += ms; W.js += js; if (W.t < 600 || W.f.length < 8) return;
  const n = W.f.length, f = W.t / n, j = W.js / n, a = W.f.sort((x, y) => x - y), p10 = a[Math.floor(n * 0.1)], p90 = a[Math.floor(n * 0.9)]; S.fps = Math.round(1000 / f); S.js = +j.toFixed(1); W.f = []; W.t = W.js = 0;
  if (W.wait > 0) { W.wait--; return; }
  hz = Math.max(6.5, Math.min(20, Math.min(hz + 0.02, a[n >> 1])));
  const steady30 = p10 > 30.5 && p90 < 36.5 && j < 15;   // 30 pictures a second on the dot: the battery saver of the browser or the phone, nothing here can change that
  if (steady30 && (onBattery || W.cap)) { W.cap = Math.max(W.cap, 1); W.good = 0; return; }
  const now = performance.now();
  if (f > Math.max(20.8, hz * 1.25)) {
    W.good = 0; if (now - W.undoneAt < 7000) { W.need = Math.min(120, W.need * 2); W.undoneAt = -1e9; }   // that was too early: wait longer before the next try
    const cpuFirst = j > f * 0.45, helped = !W.last || W.last.f - f > W.last.f * 0.05; let cpu = W.last && !helped ? !W.last.cpu : cpuFirst;
    if (steady30) { if (++W.flat > 2) { W.cap = 1; for (let k = 0; k < 2 && W.stack.length; k++) W.stack.pop()(); return; } } else W.flat = 0;
    for (let k = f > 34 ? 2 : 1; k > 0; k--) { let u = cpu ? cpuDown() : gpuDown(); if (!u) { cpu = !cpu; u = cpu ? cpuDown() : gpuDown(); } if (!u) break; W.stack.push(u); S.steps++; }
    W.last = { cpu, f }; W.wait = 1;
  } else { W.last = null; W.cap = 0; W.flat = 0;
    if (f < Math.max(17.9, hz * 1.07) && j < 8.5 && W.stack.length && S.pressure !== 'serious' && S.pressure !== 'critical') { if ((W.good += j < 5 ? 1.2 : 0.6) >= W.need) { W.good = 0; W.undoneAt = now; W.stack.pop()(); W.wait = 1; } } else W.good = 0; }
}
