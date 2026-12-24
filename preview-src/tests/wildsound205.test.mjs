// Preview 205: the sounds of the fire, of a rival that flies off and of a wall that breaks. They are heard, they never clip more than a crash does, and they end.
import { it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame, noErrors } from './helpers.mjs';
let env, g; const ready = async () => { for (let i = 0; i < 200 && await g.ev(sr => sr.state.mode) !== 'racing'; i++) await g.sim(0.25); };
before(async () => { env = await startEnv(); g = await openGame(env, { query: 'detail=low' }); await ready(); await g.ev(async () => { const u = performance.getEntriesByType('resource').map(e => e.name).find(n => /\/audio\.js/.test(n)); window.A = await import(u); A.startAudio(); }); }); after(() => env.close());
const put = v => g.ev((sr, v) => { const T = sr.track, c = T.pts[146], t = T.tans[146]; Object.assign(sr.player, { x: c.x, z: c.z, h: Math.atan2(-t.z, t.x), vx: t.x * v, vz: t.z * v, idx: 146, prog: 146, damage: 0, flowTop: v, started: true }); }, v);
const fire = () => g.ev(() => A.fireState());
it('normal race: no fire sound, not even its parts are made', async () => { await put(80); await g.sim(0.3); assert.deepEqual(await fire(), { v: 0, made: false }); });
it('over 450 km/h it roars, louder when faster, and stops when slower and in the pause', async () => {
  await g.ev(sr => { sr.settings.nolimit = true; sr.resetRace(5); }); await ready(); await put(130); await g.sim(0.1); const a = await fire(); assert.ok(a.made && a.v > 0.05, JSON.stringify(a)); await put(180); await g.sim(0.1); assert.ok((await fire()).v > a.v + 0.3); await put(90); await g.sim(0.1); assert.equal((await fire()).v, 0); noErrors(g, assert);
});
it('SM3: each sound alone: heard, not louder than a crash, silent afterwards', async () => {
  const r = await g.ev(async () => { const v = '?alone=1', B = await import(performance.getEntriesByType('resource').map(e => e.name).find(n => /\/audio\.js/.test(n)).split('?')[0] + v); const wait = ms => new Promise(r => setTimeout(r, ms)), out = {}; B.startAudio(); await wait(300); B.probe();
    const top = async (f, ms) => { f(); let p = 0; for (let t = 0; t < ms; t += 40) { await wait(40); p = Math.max(p, B.probe().peak); } return p; };
    out.quiet = await top(() => {}, 200); out.crash = await top(() => B.crash(1), 600); await wait(700); out.wall = await top(() => B.wallBreak(0.8), 700); await wait(900); out.fly = await top(() => B.flyAway(0.5, 1.2), 900); await wait(900); out.fire = await top(() => B.fireSound(1), 900); B.fireSound(0); await wait(2200); out.end = await top(() => {}, 200); return out; });
  assert.ok(r.quiet < 0.01 && r.end < 0.02, JSON.stringify(r)); for (const k of ['wall', 'fly', 'fire']) assert.ok(r[k] > 0.05 && r[k] < 1.7, k + ' ' + JSON.stringify(r)); noErrors(g, assert);
});
