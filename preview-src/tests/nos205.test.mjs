// NL12 in ACCEPTANCE.md, No limit: nitro brings you back to your last top speed in about half a second.
import { it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame, noErrors } from './helpers.mjs';
let env, g; before(async () => { env = await startEnv(); g = await openGame(env, { query: 'detail=low', quick: 20 }); }); after(() => env.close());
const race = async on => { await g.ev((sr, on) => { Object.assign(sr.settings, { nolimit: on, laps: 20, auto: false }); sr.resetRace(6); }, on); for (let i = 0; i < 200 && await g.ev(sr => sr.state.mode) !== 'racing'; i++) await g.sim(0.25); };
// held on one spot of the track (it can turn, but never reach a wall); returns the seconds until the top is reached, the highest speed and what the top gained
const run = o => g.ev((sr, o) => { const { player: p, track: T, ais } = sr, i = 20, c = T.pts[i], n = T.nors[i], d = T.tans[i], ms = o.ms || 50, lat = o.dirt ? 13.4 : 0, key = (k, on) => dispatchEvent(new KeyboardEvent(on ? 'keydown' : 'keyup', { code: k, key: k }));
  Object.assign(p, { x: c.x, z: c.z, idx: i, prog: i, lap: 0, h: Math.atan2(-d.z, d.x), vx: d.x * o.v / 3.6, vz: d.z * o.v / 3.6, steer: 0, damage: o.damage || 0, nitro: o.tank ?? 1, heat: 0, lockT: 0, loose: 0, flip: null, started: true, flowTop: sr.NOLIM ? o.top / 3.6 : 0, nosBase: 0, driftV: 0, driftAmt: 0 });
  for (const k of o.keys) key(k, true); let at = null, hi = 0, low = 1e9; const tops = []; for (let k = 1; k <= (o.secs || 1.5) * 1000 / ms; k++) { Object.assign(p, { x: c.x + n.x * lat, z: c.z + n.z * lat, idx: i }); for (const a of ais) { a.prog = i + 350; a.speed = 0; } window.__tick(1, ms); const v = Math.hypot(p.vx, p.vz) * 3.6; hi = Math.max(hi, v); low = Math.min(low, v); if (at == null && v >= o.top - 4) at = k * ms / 1000; if (k * ms === 500 * Math.round(k * ms / 500)) tops.push(+(p.flowTop * 3.6).toFixed(1)); }
  for (const k of o.keys) key(k, false); window.__tick(4, 50); return { at, hi: Math.round(hi), end: Math.round(Math.hypot(p.vx, p.vz) * 3.6), low: Math.round(low), top: tops, fin: [p.vx, p.vz, p.x, p.h].every(Number.isFinite) }; }, o);
const N = ['ArrowUp', 'KeyZ'];
it('NL12: nitro is back at your last top within 0.8 s: any speed, straight, turn, dirt, damaged, slow and fast computer', async t => {
  await race(true); const bad = [];
  for (const top of [330, 450, 700]) for (const v of [5, 100, 250, 320]) for (const [name, x] of [['straight', {}], ['left', { keys: [...N, 'ArrowLeft'] }], ['right', { keys: [...N, 'ArrowRight'] }], ['nitro without gas', { keys: ['KeyZ'] }], ['dirt', { dirt: 1 }], ['engine 10 %', { damage: 0.9 }], ['60 pictures a second', { ms: 16 }]]) { const r = await run({ top, v, keys: N, secs: 1, ...x }); if (r.at == null || r.at > 0.8 || !r.fin) bad.push(`${v} to ${top}, ${name}: ${JSON.stringify(r)}`); }
  t.diagnostic(`84 cases, ${bad.length} bad`); for (const b of bad.slice(0, 8)) t.diagnostic(b); assert.equal(bad.length, 0); noErrors(g, assert);
});
it('NL12: it stops at your top: slowing down first never earns more top speed than staying there', async t => {
  await race(true); const stay = await run({ top: 450, v: 450, keys: N, secs: 2 }), from = await run({ top: 450, v: 100, keys: N, secs: 2 }); t.diagnostic(JSON.stringify([stay, from])); assert.ok(from.top.at(-1) <= stay.top.at(-1) + 0.5 && from.hi <= stay.hi + 1, JSON.stringify([stay, from])); assert.ok(from.top[0] < 460, 'no jump of the top');
});
it('NL12: no jump with an empty tank, with the brake held or without nitro; a normal race is unchanged', async t => {
  await race(true); const empty = await run({ top: 450, v: 150, keys: N, tank: 0, secs: 0.5 }), brake = await run({ top: 450, v: 150, keys: [...N, 'ArrowDown'], secs: 1 }), gas = await run({ top: 450, v: 150, keys: ['ArrowUp'], secs: 0.5 });
  await race(false); const normal = await run({ top: 450, v: 150, keys: N, secs: 1 }); t.diagnostic(JSON.stringify({ empty, brake, gas, normal })); assert.ok(empty.hi < 260 && gas.hi < 260 && brake.end < 150 && normal.hi < 300, JSON.stringify({ empty, brake, gas, normal })); noErrors(g, assert);
});
