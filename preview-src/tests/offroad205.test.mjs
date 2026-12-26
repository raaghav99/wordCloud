// Preview 205: what grass costs. Rule DR14 in ACCEPTANCE.md; the owner's numbers of 2026-12-27.
import { it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame, noErrors } from './helpers.mjs';
let env, g; before(async () => { env = await startEnv(); g = await openGame(env, { query: 'detail=low' }); }); after(() => env.close());
const race = async (drive = 'normal', nolimit = false) => { await g.ev((sr, [drive, nolimit]) => { Object.assign(sr.settings, { drive, nolimit, laps: 20, auto: false }); sr.resetRace(5); }, [drive, nolimit]); for (let i = 0; i < 200 && await g.ev(sr => sr.state.mode) !== 'racing'; i++) await g.sim(0.25); };
// held on the straight, 13 m from the middle (grass) or on the road; speed in km/h after each of the asked seconds
const hold = o => g.ev((sr, o) => {
  const { player: p, track: T, ais } = sr, i = 20, c = T.pts[i], d = T.tans[i], n = T.nors[i], ms = o.ms || 50, out = [], key = (k, on) => dispatchEvent(new KeyboardEvent(on ? 'keydown' : 'keyup', { code: k, key: k }));
  const pin = lat => { Object.assign(p, { x: c.x + n.x * lat, z: c.z + n.z * lat, idx: i, prog: i }); ais.forEach((a, k) => { if (!o.rival) a.prog = i + 300 + 20 * k; }); };
  Object.assign(p, { h: Math.atan2(-d.z, d.x), vx: d.x * o.v / 3.6, vz: d.z * o.v / 3.6, steer: 0, driftAmt: 0, nitro: o.nitro ? 1 : 0, heat: 0, damage: 0, flowTop: (o.top || 0) / 3.6, flowN: o.top ? 60 : 0, off: !o.road, started: true, flip: null });
  for (const k of o.keys) key(k, true); const last = Math.max(...o.at) * 1000 / ms;
  for (let k = 1; k <= last + 1e-6; k++) { pin(o.back && k * ms / 1000 > o.back ? 0 : o.road ? 0 : 13); if (o.nitro) p.nitro = 1; window.__tick(1, ms); if (o.at.some(s => Math.abs(s * 1000 / ms - k) < 0.5)) out.push(Math.round(Math.hypot(p.vx, p.vz) * 3.6)); }
  for (const k of o.keys) key(k, false); return { v: out, top: Math.round(p.flowTop * 3.6), off: p.off };
}, o);
const GAS = ['ArrowUp'], near = (a, b, d, s) => a.forEach((x, i) => assert.ok(Math.abs(x - b[i]) <= d, s + ' ' + JSON.stringify(a) + ' wanted ' + b));
it('DR14: 200, 174, 151, 132 and never under 120; the same at 20, 60 and 144 pictures a second; from standing up to 120', async t => {
  await race(); for (const ms of [50, 1000 / 60, 1000 / 144]) { const r = await hold({ v: 200, top: 200, keys: GAS, at: [1, 2, 3], ms }); t.diagnostic(JSON.stringify(r)); assert.ok(r.off); near(r.v, [174, 151, 132], 3, ms + ' ms'); }
  near((await hold({ v: 200, keys: GAS, at: [5, 8] })).v, [120, 120], 2, 'floor'); near((await hold({ v: 300, top: 300, keys: GAS, at: [1, 2] })).v, [261, 227], 4, 'fast'); const s = await hold({ v: 0, keys: GAS, at: [2, 8] }); t.diagnostic('from standing ' + s.v); assert.ok(s.v[0] > 50, 'gets going'); near([s.v[1]], [120], 4, 'from standing');
});
it('DR14: a short slip costs little and the earned top speed stays with you; the longer, the more', async t => {
  await race(); const short = await hold({ v: 300, top: 300, keys: GAS, at: [0.5, 4], back: 0.5 }), long = await hold({ v: 300, top: 300, keys: GAS, at: [2, 6], back: 2 }); t.diagnostic(JSON.stringify([short, long]));
  near([short.top, short.v[1]], [280, 280], 6, 'half a second'); near([long.top, long.v[1]], [228, 228], 10, 'two seconds'); assert.ok(!short.off && !long.off);
});
it('DR14: always slower than the road, nitro or not; the brake brakes; letting go is never faster than the gas; a low car the same', async t => {
  await race(); for (const v of [130, 200, 300]) for (const nitro of [false, true]) { const keys = nitro ? [...GAS, 'KeyZ'] : GAS, a = await hold({ v, keys, nitro, at: [1, 3] }), b = await hold({ v, keys, nitro, at: [1, 3], road: true }); assert.ok(a.v[0] < b.v[0] && a.v[1] < b.v[1], v + ' nitro ' + nitro + JSON.stringify([a, b])); if (nitro) { const c = await hold({ v, keys: GAS, at: [1, 3] }); assert.ok(a.v[0] >= c.v[0] - 1 && a.v[1] >= c.v[1] - 1, 'nitro is never slower'); } }
  const brake = await hold({ v: 200, keys: ['ArrowDown'], at: [0.5, 1] }), none = await hold({ v: 200, keys: [], at: [1, 2] }); t.diagnostic(JSON.stringify([brake, none])); assert.ok(brake.v[1] < 60, 'brake ' + brake.v); assert.ok(none.v[0] <= 175 && none.v[1] <= 152, 'rolling ' + none.v);
  const ride = await g.ev(sr => sr.build.ride); await g.ev(sr => { sr.build.ride = 0; }); near((await hold({ v: 200, top: 200, keys: GAS, at: [1, 2, 3] })).v, [174, 151, 132], 3, 'low car'); await g.ev((sr, r) => { sr.build.ride = r; }, ride);
});
it('DR14: a rival on the grass loses the same; Realistic and No limit as before', async t => {
  await race(); const r = await g.ev(sr => { const a = sr.ais[0]; Object.assign(a, { speed: 200 / 3.6, stun: 0, vlat: 0, mistake: 0, prog: 30 }); const v = []; for (let k = 1; k <= 60; k++) { a.lat = 13; window.__tick(1, 50); if (k % 20 === 0) v.push(Math.round(a.speed * 3.6)); } return v; }); t.diagnostic('rival ' + r); near(r, [174, 151, 132], 4, 'rival');
  await race('real'); near((await hold({ v: 300, keys: GAS, at: [1, 2] })).v, [91, 60], 5, 'Realistic'); await race('normal', true); near((await hold({ v: 300, top: 300, keys: GAS, at: [1, 3] })).v, [290, 270], 4, 'No limit'); noErrors(g, assert);
});
