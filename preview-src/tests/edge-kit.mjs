// ON12, ON13: two real games on one made-up clock with a made-up network between them. On a perfect network whatever jumps is our own code.
// Every case: what both players do (a looks, b is looked at). Used by edge205 and bump205; edge.mjs in the owner's cache prints the same numbers for any network.
import { startEnv, openGame } from './helpers.mjs';
import { FAKE_SERVER, rng } from './mp-helpers.mjs';
export const NETS = { good: () => 40, mobile: (t, r) => 45 + 60 * r(), direct: () => 20 };
const INPAGE = () => {
  const ang = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b)), K = {};
  const set = (c, on) => { if (!!K[c] !== !!on) { K[c] = !!on; dispatchEvent(new KeyboardEvent(on ? 'keydown' : 'keyup', { key: c, code: c, bubbles: true })); } };
  window.__place = (i, off, v, back) => { const s = __sr, T = s.track, n = T.pts.length, k = ((i % n) + n) % n, t = T.tans[k], N = T.nors[k], h = Math.atan2(-t.z, t.x) + (back ? Math.PI : 0); Object.assign(s.player, { x: T.pts[k].x + N.x * off, z: T.pts[k].z + N.z * off, h, vx: Math.cos(h) * v, vz: -Math.sin(h) * v, vf: v, idx: k, prog: k, started: true, steer: 0 }); };
  const D = {   // o: { v speed wanted, off beside the middle, ... }; t: ms since the start of the case
    road(o, t) { const s = __sr, T = s.track, q = s.player, n = T.pts.length; let b = 0, bd = 1e9; for (let k = 0; k < n; k++) { const c = T.pts[k], d = (c.x - q.x) ** 2 + (c.z - q.z) ** 2; if (d < bd) { bd = d; b = k; } }
      const sp = Math.hypot(q.vx, q.vz), j = (b + Math.ceil((8 + sp * 0.45) / T.spacing)) % n, off = typeof o.off === 'function' ? o.off(t) : (o.off || 0), a = T.pts[j], N = T.nors[j], e = ang(Math.atan2(-(a.z + N.z * off - q.z), a.x + N.x * off - q.x), q.h);
      set('ArrowLeft', e > 0.04); set('ArrowRight', e < -0.04); set('ArrowUp', sp < o.v); set('ArrowDown', sp > o.v + 4); },
    weave(o, t) { D.road({ ...o, off: Math.floor(t / 900) % 2 ? 5 : -5 }, t); },
    hands() { for (const c in K) set(c, false); },
    chase(o, t) { const s = __sr, q = s.player, r = s.remotes.values().next().value, m = r && r.mesh.position; if (!m) return; const e = ang(Math.atan2(-(m.z - q.z), m.x - q.x), q.h); set('ArrowLeft', e > 0.04); set('ArrowRight', e < -0.04); set('ArrowUp', Math.hypot(q.vx, q.vz) < o.v); },
  };
  window.__case = null; window.__setK = set;
  window.__run = a => { const out = [], s = __sr, p = s.player, C = window.__case; let next = 0;
    if (a.go) window.__case = { ...a.go, t0: performance.now(), done: {} };
    for (;;) { const c = window.__case, t0 = performance.now(), t = t0 - c.t0; let dt = c.dt || 1000 / 60; for (const [at, len] of c.stall || []) if (!c.done['s' + at] && t >= at) { dt = len; if (t0 + dt <= a.T + 0.01) c.done['s' + at] = 1; }
      if (t0 + dt > a.T + 0.01) break;
      while (next < a.mail.length && a.mail[next].at <= t0 + dt) { __setNow(Math.max(t0, a.mail[next].at)); __fakeServer.deliver(a.mail[next++].msg); } __setNow(t0);
      let who = c.who, o = c; for (const [at, w, oo] of c.plan || []) if (t >= at) { who = w; o = { ...c, ...oo }; } D[who](o, t);
      for (const [at, code, on] of c.keys || []) if (!c.done['k' + at + code + on] && t >= at) { c.done['k' + at + code + on] = 1; set(code, on); }
      for (const [at, js] of c.does || []) if (!c.done['d' + at] && t >= at) { c.done['d' + at] = 1; (0, eval)(js); }
      if (c.hidden && t >= c.hidden[0] && t < c.hidden[1]) window.__timers(dt); else window.__tick(1, dt);
      const r = s.remotes.values().next().value, m = r && r.mesh; out.push([performance.now(), p.x, p.z, p.h, p.vx, p.vz, m ? m.position.x : null, m ? m.position.z : null, m ? m.rotation.y : null, m && m.visible ? 1 : 0, r && r.kicks ? r.kicks.length : 0, r && r.kicks ? +r.kicks.reduce((a, k) => a + Math.hypot(k.vx, k.vz), 0).toFixed(1) : 0, r ? +(r.stillT || 0).toFixed(2) : 0, r && r.snaps.length ? +r.snaps.at(-1).vf.toFixed(1) : 0, +p.vf.toFixed(1)]); }
    const all = __fakeServer.sent().filter(q => q.m.t === 'state' || q.m.t === 'sig'), sent = all.slice(window.__seen || 0).map(q => ({ at: q.at, m: q.m })); window.__seen = all.length; return { out, sent, left: a.mail.slice(next) }; };
};
export const CASES = {   // a and b: { at, off, v, who, ... }
  'straight': { secs: 5, a: { at: 40, off: -3, v: 40, who: 'road' }, b: { at: 60, off: 3, v: 45, who: 'road' } },
  'bends': { secs: 12, a: { at: 0, off: -3, v: 40, who: 'road' }, b: { at: 30, off: 2, v: 48, who: 'road' } },
  'the start reached the friend 0.15 s late': { secs: 9, a: { at: 0, off: -3, v: 40, who: 'road' }, b: { at: 30, off: 2, v: 48, who: 'road', late: 150 } },
  'left right left right': { secs: 8, a: { at: 20, off: 0, v: 40, who: 'road' }, b: { at: 60, off: 0, v: 42, who: 'weave' } },
  'nitro on, off': { secs: 7, a: { at: 20, off: -3, v: 40, who: 'road' }, b: { at: 50, off: 3, v: 90, who: 'road', keys: [[1500, 'KeyZ', 1], [3500, 'KeyZ', 0], [4500, 'KeyZ', 1], [5000, 'KeyZ', 0]] } },
  'hard braking to a stop, then off again': { secs: 9, a: { at: 0, off: -4, v: 15, who: 'road' }, b: { at: 50, off: 3, v: 50, who: 'road', plan: [[1500, 'hands', {}]], keys: [[1500, 'ArrowDown', 1], [3300, 'ArrowDown', 0], [4500, 'ArrowUp', 1]] } },
  'hits the wall': { secs: 6, a: { at: 20, off: -4, v: 40, who: 'road' }, b: { at: 50, off: 0, v: 45, who: 'road', plan: [[1200, 'hands', {}], [3000, 'road', {}]], keys: [[1200, 'ArrowLeft', 1], [1201, 'ArrowUp', 1]] } },
  'put back on the track': { secs: 7, a: { at: 20, off: -4, v: 40, who: 'road' }, b: { at: 50, off: 9, v: 40, who: 'road', does: [[2500, '__sr.player.x += __sr.track.nors[__sr.player.idx].x * 14; __sr.player.z += __sr.track.nors[__sr.player.idx].z * 14; __setK("KeyC", 0)'], [3000, 'dispatchEvent(new KeyboardEvent("keydown",{code:(__sr.binds.back||["KeyT"])[0],key:"x"}))']] } },
  'pushed from behind, both drive on': { secs: 7, bump: 1, a: { at: 60, off: 0, v: 30, who: 'road' }, b: { at: 45, off: 0, v: 48, who: 'chase', plan: [[3500, 'road', { v: 40, off: 4 }]] } },
  'keeps pushing the car in front': { secs: 7, bump: 1, a: { at: 60, off: 0, v: 32, who: 'road' }, b: { at: 52, off: 0, v: 60, who: 'chase' } },
  'hard crash into a slow car': { secs: 7, bump: 1, a: { at: 80, off: 0, v: 12, who: 'road' }, b: { at: 45, off: 0, v: 60, who: 'chase', plan: [[3500, 'road', { v: 40, off: 4 }]] } },
  'side by side, rubbing': { secs: 7, bump: 1, a: { at: 60, off: -2.5, v: 40, who: 'road', plan: [[800, 'road', { off: 1 }]] }, b: { at: 60, off: 2.5, v: 40, who: 'road', plan: [[800, 'road', { off: -1 }]] } },
  'head on': { secs: 5, bump: 1, a: { at: 60, off: 0, v: 30, who: 'chase' }, b: { at: 100, off: 0, v: 30, back: 1, who: 'chase' } },
  'into a standing car': { secs: 6, bump: 1, a: { at: 80, off: 0, v: 0, who: 'hands' }, b: { at: 55, off: 0, v: 40, who: 'chase', plan: [[2500, 'road', { v: 40, off: 4 }]] } },
  ...Object.fromEntries([['my', 'a', '__sr.player.ghostT += 0.3'], ['their', 'b', 'for (const o of __sr.remotes.values()) o.stillT += 0.3']].map(([n, w, js]) => ['a ghost already on ' + n + ' screen only', { secs: 1.6, bump: 1, a: { at: 80, off: 0, v: 0, who: 'hands', does: w === 'a' ? [[1000, js]] : [] }, b: { at: 49, off: 0, v: 42, who: 'chase', does: w === 'b' ? [[1000, js]] : [] } }])),
  'friend at 20 pictures a second': { secs: 7, a: { at: 20, off: -3, v: 40, who: 'road' }, b: { at: 50, off: 0, v: 45, who: 'weave', dt: 50 } },
  'friend at 8 pictures a second': { secs: 7, a: { at: 20, off: -3, v: 40, who: 'road' }, b: { at: 50, off: 0, v: 45, who: 'weave', dt: 125 } },
  'friend at 144 pictures a second': { secs: 6, a: { at: 20, off: -3, v: 40, who: 'road' }, b: { at: 50, off: 0, v: 45, who: 'weave', dt: 1000 / 144 } },
  'you at 144 pictures a second': { secs: 6, a: { at: 20, off: -3, v: 40, who: 'road', dt: 1000 / 144 }, b: { at: 50, off: 0, v: 45, who: 'weave' } },
  'friend hangs for 0.3 s': { secs: 6, a: { at: 20, off: -3, v: 40, who: 'road' }, b: { at: 50, off: 3, v: 45, who: 'road', stall: [[2500, 300]] } },
  'friend hangs for 0.7 s': { secs: 6, a: { at: 20, off: -3, v: 40, who: 'road' }, b: { at: 50, off: 3, v: 45, who: 'road', stall: [[2500, 700]] } },
  'you hang for 0.7 s': { secs: 6, a: { at: 20, off: -3, v: 40, who: 'road', stall: [[2500, 700]] }, b: { at: 50, off: 3, v: 45, who: 'road' } },
  'friend looks at another tab for 3 s': { secs: 8, a: { at: 20, off: -3, v: 40, who: 'road' }, b: { at: 50, off: 3, v: 45, who: 'road', hidden: [2000, 5000] } },
  'friend\'s game starts 2 s late': { secs: 7, a: { at: 20, off: -3, v: 40, who: 'road' }, b: { at: 50, off: 3, v: 45, who: 'road', stall: [[0, 2000]] } },
  'connection of the friend hangs for 2.5 s': { secs: 8, net: t => 40 + (t > 2000 && t < 4500 ? 4500 - t : 0), a: { at: 20, off: -3, v: 40, who: 'road' }, b: { at: 50, off: 3, v: 45, who: 'road' } },
  'crash while nothing comes through for 0.6 s': { secs: 7, bump: 1, net: t => 40 + (t > 1700 && t < 2300 ? 2300 - t : 0), a: { at: 80, off: 0, v: 12, who: 'road' }, b: { at: 45, off: 0, v: 60, who: 'chase', plan: [[3500, 'road', { v: 40, off: 4 }]] } },
  'two crashes in a row': { secs: 6, bump: 1, a: { at: 70, off: 0, v: 5, who: 'road' }, b: { at: 45, off: 0, v: 70, who: 'chase' } },
  'the crash throws one into the wall': { secs: 7, bump: 1, a: { at: 75, off: 7, v: 15, who: 'road' }, b: { at: 45, off: -4, v: 60, who: 'chase', plan: [[3000, 'road', { v: 40, off: -3 }]] } },
  'friend opens the menu, settings, P and G while driving': { secs: 8, a: { at: 20, off: -3, v: 40, who: 'road' }, b: { at: 50, off: 3, v: 45, who: 'road', does: [[1500, 'document.getElementById("hamb").click()'], [2500, 'document.getElementById("hamb").click()'], [3000, 'dispatchEvent(new KeyboardEvent("keydown",{code:"KeyP",key:"p"}))'], [3600, 'dispatchEvent(new KeyboardEvent("keydown",{code:"KeyG",key:"g"}))'], [4200, 'document.getElementById("hsettings").click()'], [5500, 'dispatchEvent(new KeyboardEvent("keydown",{code:"Escape",key:"Escape"}))']] } },
};
const q = (l, f) => { l = [...l].sort((a, b) => a - b); return l.length ? l[Math.min(l.length - 1, Math.floor(l.length * f))] : 0; };
export function look(V, R, from) {   // V: the frames of who looks, R: the frames of who is looked at
  const at = t => { let i = look.i || 1; while (i < R.length - 1 && R[i][0] < t) i++; while (i > 1 && R[i - 1][0] > t) i--; look.i = i; const a = R[i - 1], b = R[i], k = Math.max(0, Math.min(1, (t - a[0]) / (b[0] - a[0] || 1))); return [a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k, (b[1] - a[1]) / (b[0] - a[0]) * 1000, (b[2] - a[2]) / (b[0] - a[0]) * 1000]; };
  const at0 = at, tru = t => { const p = at0(t - 25), q = at0(t + 25); return [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (q[0] - p[0]) / 0.05, (q[1] - p[1]) / 0.05]; };
  const off = [], jump = []; let halt = 0, back = 0, n = 0; look.i = 1; let worst = [0, 0];
  for (let i = 1; i < V.length; i++) { const v = V[i], w = V[i - 1], dt = (v[0] - w[0]) / 1000; if (v[0] < from || v[0] > R.at(-1)[0] - 60 || v[6] === null || w[6] === null) continue; const p = tru(v[0]), vx = (v[6] - w[6]) / dt, vz = (v[7] - w[7]) / dt, sp = Math.hypot(p[2], p[3]), along = sp > 0.1 ? (vx * p[2] + vz * p[3]) / sp : 0;
    if (sp > 200) continue; n++; const e = Math.hypot(v[6] - p[0], v[7] - p[1]); off.push(e); if (e > worst[0]) worst = [e, v[0] - from]; jump.push(Math.hypot(vx - p[2], vz - p[3])); if (sp > 8 && along < 0.4 * sp) halt += dt; if (sp > 5 && along < -1) back++; }
  return { mid: q(off, .5), far: q(off, .95), max: q(off, 1), at: worst[1] / 1000, dv: q(jump, .95), dvMax: q(jump, 1), halt, back, n };
}
export const felt = (F, from) => { let dx = 0, dz = 0, n = 0, t0 = null; for (let i = 1; i < F.length; i++) { const x = F[i][4] - F[i - 1][4], z = F[i][5] - F[i - 1][5]; if (F[i][0] > from && Math.hypot(x, z) > 2.2) { n++; if (t0 === null) t0 = F[i][0]; if (F[i][0] - t0 < 500) { dx += x; dz += z; } } } return { n, dx, dz, t: t0 === null ? null : (t0 - from) / 1000 }; };

export async function twoGames() {
  const env = await startEnv(), G = {}; for (const w of ['a', 'b']) G[w] = openGame(env, { track: 1, quick: 6, initScripts: [[FAKE_SERVER, null], [INPAGE, null]] }); G.a = await G.a; G.b = await G.b;
  for (const w of ['a', 'b']) { const g = G[w]; await g.race(); await g.page.evaluate(() => window.__fakeTimers()); await g.page.evaluate(async () => { __sr.openMenu(); document.getElementById('monline').click(); for (let i = 0; i < 20; i++) await 0; document.getElementById('mpgocreate').click(); }); await g.page.fill('#mpname', w); await g.page.click('#mpcreate'); await g.page.waitForFunction(() => { __tick(1, 16); return window.__sockets.length && window.__sockets.at(-1).readyState === 1; }, null, { polling: 50 }); }
  let T = Math.max(await G.a.ev(() => performance.now()), await G.b.ev(() => performance.now())) + 10, race = 0; const P = [{ id: 'a', name: 'Ann', paint: 0, slot: 0 }, { id: 'b', name: 'Ben', paint: 1, slot: 1 }];
  for (const w of ['a', 'b']) await G[w].ev((s, [w, P, T]) => { __setNow(T); const S = __fakeServer; S.deliver({ t: 'welcome', id: w, slot: 0, max: 8 }); S.deliver({ t: 'lobby', phase: 'lobby', track: 0, host: 'a', raceId: 0, results: [], players: P }); }, [w, P, T]);
  const play = async (name, net = 'good') => { const c = CASES[name]; race++; const r = rng(7), delay = c.net || NETS[net], other = { a: 'b', b: 'a' }; let mail = { a: [], b: [] }; const last = { a: 0, b: 0 }, F = { a: [], b: [] };
    for (const w of ['a', 'b']) await G[w].ev((s, [P, race, T, c]) => { __setNow(T); __fakeServer.deliver({ t: 'start', track: 0, raceId: race, in: 100 + (c.late || 0), racers: P }); for (let i = 0; i < 12 + (c.late || 0) / 10; i++) __tick(1, 10); for (const k of ['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','KeyZ']) __setK(k, 0); __place(c.at, c.off || 0, c.v, c.back); s.player.ghostT = 0; }, [P, race, T, c[w]]);
    T = Math.max(await G.a.ev(() => performance.now()), await G.b.ev(() => performance.now())); const T0 = T, step = net === 'direct' ? 1 : 2; let first = true;
    for (const w of ['a', 'b']) await G[w].ev((s, T) => { __setNow(T); window.__seen = __fakeServer.sent().filter(q => q.m.t === 'state' || q.m.t === 'sig').length; }, T);
    while (T < T0 + c.secs * 1000 + 1200) { T += step * 1000 / 60; const R = await Promise.all(['a', 'b'].map(w => G[w].ev((s, a) => window.__run(a), { T, go: first ? c[w] : null, mail: mail[w].sort((x, y) => x.at - y.at) }))); first = false;
      ['a', 'b'].forEach((w, i) => { F[w].push(...R[i].out); mail[w] = R[i].left; }); ['a', 'b'].forEach((w, i) => { for (const s of R[i].sent) { const o = other[w], m = s.m, at = Math.max(last[o] + 0.5, s.at + delay(s.at - T0, r)); last[o] = at; mail[o].push({ at, msg: m.t === 'sig' ? { t: 'sig', from: w, d: m.d } : { t: 's', s: [[w, m.x, m.z, m.h, m.vf, m.st, m.pg, m.lap, m.n ? 1 : 0, m.f, m.vl, m.ts]] } }); } }); }
    const from = T0 + 1000; return { friend: look(F.a, F.b, from), you: look(F.b, F.a, from), felt: [felt(F.a, T0), felt(F.b, T0)] }; };
  return { play, close: () => env.close(), errors: [...G.a.errors, ...G.b.errors] };
}
export const say = r => JSON.stringify(r, (k, v) => typeof v === 'number' ? Math.round(v * 100) / 100 : v);
