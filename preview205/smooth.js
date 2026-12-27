// KEEPS THE RACE SMOOTH on a weak or hot processor (from preview 208). It looks at the processor and the memory before a race, then at every half second of driving, and leaves
// scenery out in steps: 1 = everything ... 4 = your car, the road, the walls, the rivals and the nearest trees. When there is room again it all comes back, step by step.
// Things are only not drawn, never built again: a step costs no hitch. (Trees, people and wheels are drawn in batches anyway in this version: world.js, cull.js, wheels.js.)
export const S = { tier: 1, cpu: 1, ram: navigator.deviceMemory || 0, threads: navigator.hardwareConcurrency || 0, pressure: '', fps: 0, js: 0, late: 0, gpu: 0, steps: 0, on: !/[?&]smooth=0\b/.test(location.search) };   // (?smooth=0: never leave anything out, to compare)
const OFF = !S.on;
const ALL = Infinity;
// how far (metres, to the near edge of the thing) each kind is drawn in each step; -1 = not at all
const REACH = {
  trees:  [ALL, ALL, 420, 230, 110],
  people: [ALL, ALL, 130, -1, -1],
  grass:  [ALL, ALL, 50, -1, -1],
  small:  [ALL, ALL, 170, 80, 45],
  walls:  [ALL, ALL, 420, 260, 170],
  town:   [ALL, ALL, ALL, ALL, -1],
  extra:  [ALL, ALL, ALL, -1, -1],    // flags, boats, lamps, tumbleweed
  signs:  [ALL, ALL, ALL, -1, -1],    // braking boards, backs of signs, posts
};
/** for the forest and the people (world.js, cull.js), which pick what is in view themselves */
export const reach = kind => REACH[kind][S.tier];
let list = [], cast = [], lastTier = 1, scanT = 0, G = null, nKids = -1;
const kindOf = (o, r) => { const n = o.name || '';
  if (/^(tl_|th_|treeshadows|people|flag)/.test(n)) return ''; if (/^gr_|^nt_|^ferns/.test(n)) return 'grass'; if (/yachts|^quaylamps|^weeds|^blowsand|^startglow/.test(n)) return 'extra'; if (/^brake|^signback|^railposts/.test(n)) return 'signs';
  if (/^houses|^towers|^lighthouse|^wheel$|^pavilion/.test(n)) return 'town'; if (n || !o.isMesh || o.renderOrder < 0) return ''; return r < 20 ? 'small' : r < 160 ? 'walls' : ''; };
/** a new track stands: which things may be left out (looked at again when something is added: some things are loaded a little later) */
export function scan(group) {
  G = group; list = []; cast = []; lastTier = 1; group.updateMatrixWorld(true);
  group.traverse(o => { if (!(o.isMesh || o.isPoints)) return; let s = null; try { if (o.isInstancedMesh) { if (!o.boundingSphere) o.computeBoundingSphere(); s = o.boundingSphere; } else { if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere(); s = o.geometry.boundingSphere; } } catch { /* keep it */ }
    if (o.castShadow || o.userData.smCast) { o.userData.smCast = true; cast.push(o); } if (!s || !(s.radius >= 0)) return; const e = o.matrixWorld.elements, k = Math.max(Math.hypot(e[0], e[1], e[2]), Math.hypot(e[8], e[9], e[10])), r = s.radius * k, kind = kindOf(o, r); if (!kind) return; const c = s.center.clone().applyMatrix4(o.matrixWorld); list.push({ o, kind, x: c.x, z: c.z, r, off: !(o.layers.mask & 1) }); });
  nKids = group.children.length;
}
const hide = (l, off) => { if (l.off !== off) { l.off = off; if (off) l.o.layers.disable(0); else l.o.layers.enable(0); } };
/** which things are near enough now (five times a second, and at once after a step). In step 1 it has nothing to do */
export function look(cam, dt) {
  const t = S.tier; scanT += dt; if (t === lastTier && (t < 2 || scanT < 0.2)) return; scanT = 0;
  if (G && G.children.length !== nKids) { scan(G); lastTier = -1; }
  if (t !== lastTier) { for (const o of cast) o.castShadow = t < 2; lastTier = t; }
  const x = cam.position.x, z = cam.position.z; for (const l of list) { const R = REACH[l.kind][t]; hide(l, R < 0 || R !== ALL && Math.hypot(l.x - x, l.z - z) - l.r > (l.off ? R - 8 : R)); }   // (8 m between coming and going: no flicker at the edge)
}
// ---------- the processor: a fixed piece of work, timed. 1 = the computer this was made on, 0.5 = half as fast
const A = new Float32Array(4096); let sink = 0;
function work() { let s = 0; for (let k = 0; k < 40; k++) for (let i = 0; i < 4096; i++) { const v = A[i] * 0.99 + i * 0.001 + k; A[i] = v; s += Math.sqrt(v * v + 1) * 0.5; } return s; }
export function probe() { let best = 1e9; for (let i = 0; i < 8; i++) { const t = performance.now(); sink += work(); best = Math.min(best, performance.now() - t); } S.ms = best; S.cpu = Math.round(100 * REF / Math.max(0.01, best)) / 100; return S.cpu; }
const REF = 1;   // ms of the same work on that computer
for (let i = 0; i < 30; i++) sink += work();   // (the browser makes the loop fast after some rounds: not part of the time)
const Pressure = globalThis['PressureObserver'];
if (typeof Pressure === 'function') try { new Pressure(r => { S.pressure = r[r.length - 1].state; }).observe('cpu', { sampleInterval: 2000 }).catch(() => {}); } catch { /* not allowed here */ }   // Chrome and Edge on computers: "serious" / "critical" = busy or hot
/** the step to begin with */
export function firstTier(last) {
  if (OFF) return 1;
  const c = probe(); let t = c > 0.3 ? 1 : c > 0.17 ? 2 : 3;
  if (S.pressure === 'critical' || (S.ram && S.ram <= 2)) t = Math.max(t, 2);
  return Math.max(t, last | 0);
}
/** the best graphics level this device should build: 0 low, 1 medium, 2 high */
export const maxLevel = () => OFF ? 2 : S.cpu < 0.17 || (S.ram && S.ram <= 2) ? 0 : S.cpu < 0.4 || (S.ram && S.ram <= 4) ? 1 : 2;
export const lowRam = () => !OFF && !!S.ram && S.ram <= 4;

// ---------- while driving
// gpu: { down(), } from the game: takes one thing off the graphics chip and returns how to put it back, or null when nothing is left
const W = { t: 0, f: [], js: 0, wait: 0, good: 0, need: 8, undoneAt: -1e9, stack: [], last: null, flat: 0, cap: 0, bad: 0, meh: 0, soft: null }; let hz = 16.7, softOff = false;
const count = () => { S.gpu = W.stack.filter(u => u.gpu).length; };   // how many things are taken off the graphics chip now
/** a new race. gpu: so many things less for the graphics chip from the start, as in the last race (SM7) */
export function restart(tier, gpu = 0, gpuDown = null) { const need = gpu > 0 ? W.need : 8; Object.assign(W, { t: 0, f: [], js: 0, wait: 1, good: 0, need: 8, undoneAt: -1e9, stack: [], last: null, flat: 0, cap: 0, bad: 0, meh: 0, soft: null }); W.need = need; S.tier = tier; for (let k = 1; k < tier; k++) W.stack.push(() => { S.tier--; });
  if (S.on && gpuDown) for (let k = 0; k < gpu; k++) { const u = gpuDown(); if (!u) break; u.gpu = true; W.stack.push(u); S.steps++; } count(); }
const cpuDown = () => S.tier < 4 ? (S.tier++, () => { S.tier--; }) : null;
export function tick(ms, js, gpuDown, onBattery) {
  if (!S.on || ms > 400) return;   // (a tab that was away)
  W.f.push(ms); W.t += ms; W.js += js; if (W.t < 600 || W.f.length < 8) return;
  const n = W.f.length, f = W.t / n, j = W.js / n, a = W.f.sort((x, y) => x - y), p10 = a[Math.floor(n * 0.1)], p90 = a[Math.floor(n * 0.9)]; S.fps = Math.round(1000 / f); S.js = +j.toFixed(1); const late = S.late = a.filter(x => x > 25).length / n; W.f = []; W.t = W.js = 0;
  if (W.wait > 0) { W.wait--; return; }
  hz = Math.max(6.5, Math.min(20, Math.min(hz + 0.02, a[n >> 1])));
  const steady30 = p10 > 30.5 && p90 < 36.5 && j < 15;   // 30 pictures a second on the dot: the battery saver of the browser or the phone, nothing here can change that
  if (steady30 && (onBattery || W.cap)) { W.cap = Math.max(W.cap, 1); W.good = 0; return; }
  const now = performance.now();
  if (f > Math.max(20.8, hz * 1.25)) { W.meh = 0; W.soft = null;
    if (f < 34 && ++W.bad < 2) { W.good = 0; return; }   // one hitch is not a weak computer: it has to last
    W.good = 0; if (now - W.undoneAt < 7000) { W.need = Math.min(120, W.need * 2); W.undoneAt = -1e9; }   // that was too early: wait longer before the next try
    const cpuFirst = j > f * 0.45, helped = !W.last || W.last.f - f > W.last.f * 0.05; let cpu = W.last && !helped ? !W.last.cpu : cpuFirst;
    if (steady30) { if (++W.flat > 2) { W.cap = 1; for (let k = 0; k < 2 && W.stack.length; k++) W.stack.pop()(); return; } } else W.flat = 0;
    for (let k = f > 34 ? 2 : 1; k > 0; k--) { let u = cpu ? cpuDown() : gpuDown(); if (!u) { cpu = !cpu; u = cpu ? cpuDown() : gpuDown(); } if (!u) break; u.gpu = !cpu; W.stack.push(u); S.steps++; } count();
    W.last = { cpu, f }; W.wait = 1;
  } else { W.last = null; W.bad = 0; W.cap = 0; W.flat = 0;
    if (soft(f, j, late, now, gpuDown)) return;
    if (f < Math.max(17.9, hz * 1.07) && late < 0.04 && j < 8.5 && W.stack.length && S.pressure !== 'serious' && S.pressure !== 'critical') { if ((W.good += j < 5 ? 1.2 : 0.6) >= W.need) { W.good = 0; W.undoneAt = now; W.stack.pop()(); count(); W.wait = 1; } } else W.good = 0; }
}
// (SM7) A LIGHT stutter: 55 instead of 60 pictures a second, or one in ten late. The rule above starts at 48, so a phone that got hot (measured: 60, after ten races 55) or is just too weak kept
// its full load for good, stayed hot and went on stuttering. After about 4 seconds of it one thing less, the graphics chip first: on phones the number of pixels is what costs.
function soft(f, j, late, now, gpuDown) {
  if (softOff || f > 34) return false;
  if (W.soft && W.soft.wait > 0) { W.soft.wait--; return true; }
  if (W.soft) {   // did the last step help? Twice not at all: this is how fast the screen shows pictures (50 a second), or something else is slow. Everything back, and left alone from now on
    const s = W.soft; W.soft = null; if (s.f - f > s.f * 0.015 || s.late - late > 0.03) W.dull = 0; else if ((W.dull = (W.dull || 0) + 1) >= 2) { softOff = true; for (let k = 0; k < 2 && W.stack.length; k++) W.stack.pop()(); W.dull = 0; count(); W.wait = 1; return true; }
  }
  W.meh = f > 17.6 && f > hz * 1.03 || late > 0.07 ? W.meh + 1 : Math.max(0, W.meh - 1); if (W.meh < 6) return false;
  W.meh = 0; W.good = 0; if (now - W.undoneAt < 9000) { W.need = Math.min(120, W.need * 2); W.undoneAt = -1e9; }
  let cpu = j > 11, u = cpu ? cpuDown() : gpuDown(); if (!u) { cpu = !cpu; u = cpu ? cpuDown() : gpuDown(); } if (!u) return false;
  u.gpu = !cpu; W.stack.push(u); S.steps++; count(); W.soft = { f, late, wait: 2 }; return true;
}
