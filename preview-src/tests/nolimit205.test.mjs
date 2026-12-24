// Preview 205: "No limit": the top speed you earned never stops rising, comes back quickly after a drift, and a mistake costs only a part of it.
import { it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame, noErrors } from './helpers.mjs';
let env, g; before(async () => { env = await startEnv(); g = await openGame(env, { quick: 20 }); }); after(() => env.close());
const go = async (on, k = 0, laps = 20) => { await g.ev((sr, [on, k, laps]) => { Object.assign(sr.settings, { nolimit: on, laps, auto: false }); sr.resetRace(k); }, [on, k, laps]); for (let i = 0; i < 200 && await g.ev(sr => sr.state.mode) !== 'racing'; i++) await g.sim(0.25); return g.ev(sr => [sr.state.mode, sr.NOLIM]); };
// a tidy driver: looks ahead, brakes for the bends, nitro on the straights. Returns the top it earned after every lap
const drive = (laps, secs) => g.ev((sr, [laps, secs]) => { const { player: p, track: T, N } = sr, held = {}, out = [], key = (code, on) => { if (!!held[code] !== on) { held[code] = on; dispatchEvent(new KeyboardEvent(on ? 'keydown' : 'keyup', { code, key: code })); } }; let lh = p.h, lap = 0, off = 0, n = 0;
  const head = i => { const a = T.tans[((i % N) + N) % N]; return Math.atan2(a.z, a.x); }, dif = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
  for (; n < secs * 20 && lap < laps; n++) { const v = Math.hypot(p.vx, p.vz), a = T.pts[(p.idx + Math.round((6 + v * 0.42) / T.spacing)) % N]; let e = Math.atan2(-(a.z - p.z), a.x - p.x) - p.h; e = Math.atan2(Math.sin(e), Math.cos(e)) - dif(p.h, lh) * 3; lh = p.h;
    let slow = false; for (let d = 2; d * T.spacing < 12 + v * v / 80; d += 2) { const c = Math.abs(dif(head(p.idx + d + 4), head(p.idx + d - 4))) / (8 * T.spacing), lim = c > 1e-4 ? 0.95 / c : 1e9; if (v * v > lim * lim + 2 * 36 * Math.max(0, d * T.spacing - 5)) slow = true; }
    key('ArrowUp', !slow); key('ArrowDown', slow); key('ArrowLeft', e > 0.05); key('ArrowRight', e < -0.05); key('KeyZ', !slow && Math.abs(e) < 0.05 && p.nitro > 0.3 && p.heat < 0.7); window.__tick(1, 50); if (p.off) off++;
    if (p.lap > lap) { lap = p.lap; out.push([Math.round(p.flowTop * 3.6), Math.round(p.topSpd * 3.6)]); } }
  for (const c of Object.keys(held)) key(c, false); return { laps: out, off: +(off / n).toFixed(3), hits: p.hits, damage: +p.damage.toFixed(2), secs: n / 20 }; }, [laps, secs]);

for (const k of [0, 6]) it(`ten tidy laps: the top rises every few laps, far over the normal top speed (track ${k})`, async t => {
  await go(true, k); const r = await drive(10, 900); t.diagnostic(JSON.stringify(r)); const L = r.laps.map(x => x[0]);
  assert.equal(L.length, 10, JSON.stringify(r)); assert.ok(L[9] > L[4] && L[4] > L[1] && L[9] > 280, JSON.stringify(r)); assert.ok(r.off < 0.1, JSON.stringify(r));
});
it('NL1: +1 km/h about every 2 s at any speed; 300 to 400 in about 5 s; nitro pushes as hard at 600 as at 300; nothing takes your top away', async t => {
  await go(true, 6); const r = await g.ev(sr => { const { player: p, track: T } = sr, i = 20, key = (c, on) => dispatchEvent(new KeyboardEvent(on ? 'keydown' : 'keyup', { code: c, key: c })), o = {};
    const pin = v => { const c = T.pts[i], d = T.tans[i]; Object.assign(p, { x: c.x, z: c.z, h: Math.atan2(-d.z, d.x), vx: d.x * v, vz: d.z * v, idx: i, steer: 0 }); }, sp = () => Math.hypot(p.vx, p.vz) * 3.6;
    const run = (s, from, stop = 1e9) => { let v = from / 3.6, n = 0; for (; n < s * 20 && v * 3.6 < stop; n++) { pin(v); window.__tick(1, 50); v = Math.hypot(p.vx, p.vz); } return [v * 3.6, n / 20]; }, top = x => { p.flowTop = x / 3.6; };
    key('ArrowUp', true); for (const x of [300, 600]) { top(x); run(20, x); o['rise' + x] = p.flowTop * 3.6 - x; }
    top(400); o.back = run(12, 300, 398)[1];
    for (const x of [300, 600]) { top(x); p.nitro = 1; p.heat = 0; key('KeyZ', true); o['nitro' + x] = run(2, x)[0] - x; key('KeyZ', false); o['kept' + x] = p.flowTop * 3.6 - x; p.heat = 0; o['settled' + x] = run(8, x + o['nitro' + x])[0] - x; }
    top(400); const c = T.pts[i], nn = T.nors[i]; Object.assign(p, { x: c.x + nn.x * 6, z: c.z + nn.z * 6, idx: i, h: Math.atan2(-nn.z, nn.x), vx: nn.x * 40, vz: nn.z * 40, steer: 0 }); window.__tick(30, 50); o.crash = p.flowTop * 3.6; o.hits = p.hits; key('ArrowUp', false); return o; });
  const s = JSON.stringify(r); t.diagnostic(s); assert.ok(Math.abs(r.rise300 - r.rise600) < 1.5 && r.rise300 > 6 && r.rise300 < 14, s); assert.ok(r.back > 3 && r.back < 7, s); assert.ok(r.nitro300 > 33 && r.nitro600 > 0.85 * r.nitro300, s); for (const x of [300, 600]) assert.ok(Math.abs(r['kept' + x] - 0.75 * r['nitro' + x]) < 2 && Math.abs(r['settled' + x] - r['kept' + x]) < 8, s); assert.ok(r.hits > 0 && r.crash >= 400, s);
});
it('NL2: a drift costs 10 to 30 km/h, not your speed; a rail or the brake still does', async t => {
  await go(true, 6); const r = await g.ev(sr => { const { player: p, track: T } = sr, o = {}, key = (c, on) => dispatchEvent(new KeyboardEvent(on ? 'keydown' : 'keyup', { code: c, key: c })), sp = () => Math.round(Math.hypot(p.vx, p.vz) * 3.6);
    const c = T.pts[20], d = T.tans[20], hold = () => { Object.assign(p, { x: c.x, z: c.z, idx: 20 }); for (const a of sr.ais) { a.prog = p.prog + 200; a.speed = 0; } },   // (the rivals far away: one of them bumping the car is not a drift)
      set = v => { Object.assign(p, { h: Math.atan2(-d.z, d.x), vx: d.x * v / 3.6, vz: d.z * v / 3.6, steer: 0, driftAmt: 0, nitro: 0, damage: 0, heat: 0, flowTop: v / 3.6 }); hold(); };
    const run = s => { let low = 1e9; for (let n = 0; n < s * 20; n++) { hold(); window.__tick(1, 50); low = Math.min(low, sp()); } return low; };
    for (const v of [250, 400, 700]) { for (const [name, s] of [['short', 1], ['long', 4]]) { set(v); key('ArrowUp', true); run(0.5); set(v); key('ShiftLeft', true); key('ArrowLeft', true); o[name + v] = v - run(s); o.slid = Math.max(o.slid || 0, p.slip); key('ShiftLeft', false); key('ArrowLeft', false); run(3); o['back' + name + v] = v - sp(); } }
    set(400); key('ShiftLeft', true); for (let k = 0; k < 6; k++) { key(k % 2 ? 'ArrowLeft' : 'ArrowRight', true); run(0.6); key(k % 2 ? 'ArrowLeft' : 'ArrowRight', false); } o.zigzag = 400 - sp(); key('ShiftLeft', false); run(1);
    set(400); key('ArrowLeft', true); o.corner = 400 - run(3); key('ArrowLeft', false);
    set(400); key('ShiftLeft', true); key('ArrowLeft', true); run(0.5); p.vx *= 0.5; p.vz *= 0.5; run(0.5); o.hit = sp(); key('ArrowDown', true); run(1); o.brake = sp(); for (const k of ['ShiftLeft', 'ArrowLeft', 'ArrowDown', 'ArrowUp']) key(k, false); return o; });
  const s = JSON.stringify(r); t.diagnostic(s); for (const v of [250, 400, 700]) { assert.ok(r['short' + v] >= 3 && r['short' + v] <= 30 && r['long' + v] >= 10 && r['long' + v] <= 31, s); assert.ok(r['backshort' + v] < 4 && r['backlong' + v] < 4, s); } assert.ok(r.slid > 4.5 && r.zigzag <= 31 && r.corner <= 31, s); assert.ok(r.hit < 215 && r.brake < r.hit - 60, s);
});
it('NL3 DR3: after a crash the turns do not brake the car, and damage costs top speed, not acceleration', async t => {
  await go(true, 6); const r = await g.ev(sr => { const { player: p, track: T } = sr, o = {}, key = (c, on) => dispatchEvent(new KeyboardEvent(on ? 'keydown' : 'keyup', { code: c, key: c })), sp = () => Math.round(Math.hypot(p.vx, p.vz) * 3.6);
    const c = T.pts[20], d = T.tans[20], run = s => { for (let n = 0; n < s * 20; n++) { Object.assign(p, { x: c.x, z: c.z, idx: 20 }); for (const a of sr.ais) { a.prog = p.prog + 200; a.speed = 0; } window.__tick(1, 50); } };
    const set = (v, dmg) => { p.mesh.wheelsOff = dmg ? 1 : 0; Object.assign(p, { h: Math.atan2(-d.z, d.x), vx: d.x * v / 3.6, vz: d.z * v / 3.6, steer: 0, driftAmt: 0, driftV: 0, nitro: 0, damage: dmg, heat: 0, flowTop: 400 / 3.6 }); };
    key('ArrowUp', true); for (const [n, dmg] of [['whole', 0], ['hurt', 0.4]]) { for (const k of ['ArrowLeft', 'ArrowRight']) { set(340, dmg); key(k, true); run(1.5); o[n + k] = sp(); key(k, false); } set(340, dmg); run(1.5); o[n + 'Straight'] = sp(); set(400, dmg); run(6); o[n + 'Rise'] = +(p.flowTop * 3.6 - 400).toFixed(1); }
    key('ArrowUp', false); p.mesh.wheelsOff = 0; p.damage = 0; return o; });
  const s = JSON.stringify(r); t.diagnostic(s); for (const n of ['whole', 'hurt']) for (const k of ['ArrowLeft', 'ArrowRight']) assert.ok(r[n + k] > 330, s); assert.ok(Math.abs(r.wholeStraight - r.hurtStraight) <= 3 && r.hurtStraight > 360, s); assert.ok(r.hurtRise < 0.9 * r.wholeRise && r.hurtRise > 1, s);
});
it('the rivals grow with you on the straights, only in no limit', async t => {
  const fast = async on => { await go(on, 6); return g.ev(sr => { const { player: p, ais } = sr; let m = 0; for (let n = 0; n < 1200; n++) { p.flowTop = 420 / 3.6; p.prog = ais[0].prog; window.__tick(1, 50); m = Math.max(m, ...ais.map(a => a.speed * 3.6)); } return Math.round(m); }); };
  const on = await fast(true), off = await fast(false); t.diagnostic(JSON.stringify({ on, off })); assert.ok(on > 300 && on < 440 && off < 290, on + ' ' + off);
});
it('switched off nothing changes: own lap times, off by default, never online', async () => {
  assert.deepEqual(await go(false), ['racing', false]); const best = await g.ev(() => Object.keys(localStorage).filter(k => /best/.test(k)).sort().join()); assert.ok(/bestx:0/.test(best) && !/best:0/.test(best), best);
  assert.equal(await g.ev(sr => sr.OPT_DEFAULTS.nolimit), false); assert.equal(await g.ev(sr => { sr.settings.nolimit = true; const o = sr.mp.on; sr.mp.on = true; try { sr.resetRace(0); return sr.NOLIM; } finally { sr.mp.on = o; sr.settings.nolimit = false; } }), false); noErrors(g, assert);
});
