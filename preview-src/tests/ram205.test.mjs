// CR5 in ACCEPTANCE.md: driving into a rival from behind is a crash at every speed, a little to the side, and on slow computers. (2026-12-24: above about 200 km/h of difference at 20 pictures
// a second the cars overlapped so deeply within one picture that the game took it for a touch from the side: no crash at all.)
import { it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame, noErrors } from './helpers.mjs';
let env, g; before(async () => { env = await startEnv(); g = await openGame(env, { query: 'detail=low', quick: 20 }); }); after(() => env.close());
const table = on => g.ev((sr, on) => { const { player: p, track: T, ais } = sr, i = 146, c = T.pts[i], d = T.tans[i], n = T.nors[i], a = ais[0], out = [];
  for (const ms of [16, 33, 50]) for (const own of on ? [45, 70, 109] : [45, 70]) for (const diff of [15, 30, 45, 65, 100]) for (const off of [0, 0.8, -0.8]) for (const gap of [4.7, 5.6]) { if (diff > own) continue; const rival = own - diff;
    ais.forEach((q, k) => { if (k) Object.assign(q, { prog: i + 250 + 20 * k, speed: 30 }); });
    Object.assign(p, { x: c.x, z: c.z, h: Math.atan2(-d.z, d.x), vx: d.x * own, vz: d.z * own, idx: i, prog: i, lat: 0, damage: 0, hitT: 0, loose: 0, lockT: 0, flowTop: sr.NOLIM ? own : 0, started: true, steer: 0, flip: null });
    Object.assign(a, { prog: i + gap / T.spacing, lat: off, side: off, speed: rival, stun: 0, vlat: 0, yaw: 0, spin: 0, touch: 0, out: false, fly: null }); a.mesh.hits = 0; a.mesh.wheelsOff = 0; a.mesh.hurt = 0; const v0 = own;
    let back = 0, last = null; for (let k = 0; k < Math.ceil((gap / Math.max(diff, 1) + 0.12) * 1000 / ms); k++) { window.__tick(1, ms); const along = (p.x - c.x) * d.x + (p.z - c.z) * d.z; if (last != null) back = Math.max(back, last - along); last = along; }
    out.push({ at: `${ms} ms, ${Math.round(own * 3.6)} km/h, ${Math.round(diff * 3.6)} faster, ${off} m aside, ${gap} m away`, hit: a.mesh.hits > 0 || !!a.out, lost: v0 - Math.hypot(p.vx, p.vz), back, fin: [p.x, p.z, a.x, a.z].every(Number.isFinite), side: Math.abs((p.x - c.x) * n.x + (p.z - c.z) * n.z) }); }
  return out; }, on);
for (const on of [false, true]) it('CR5: a ram is a crash: ' + (on ? 'No limit' : 'normal race'), async t => {
  await g.ev((sr, on) => { Object.assign(sr.settings, { nolimit: on, laps: 3, auto: false }); sr.resetRace(5); }, on); for (let i = 0; i < 200 && await g.ev(sr => sr.state.mode) !== 'racing'; i++) await g.sim(0.25);
  const r = await table(on), miss = r.filter(x => !x.hit), odd = r.filter(x => !x.fin || x.back > 2.5 || x.side > 4); t.diagnostic(`${r.length} rams, ${miss.length} without a crash, ${odd.length} odd`); for (const x of miss.slice(0, 6)) t.diagnostic('missed: ' + x.at); for (const x of odd.slice(0, 6)) t.diagnostic('odd: ' + JSON.stringify(x)); assert.equal(miss.length, 0); assert.equal(odd.length, 0); noErrors(g, assert);
});
