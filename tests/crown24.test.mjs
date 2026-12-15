// Preview 24: after the finish the camera circles your car; 1st / 2nd / 3rd get a gold / silver / bronze crown over the car
// (1st also fireworks), 4th and below only the orbit. No trophy picture over the screen (preview 23).
import test, { describe, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame } from './helpers.mjs';

let env, g;
before(async () => { env = await startEnv(); g = await openGame(env, { track: 1 }); });
after(async () => { await g.close(); await env.close(); });
beforeEach(() => g.reset());

const finishAt = async progs => { await g.race(); await g.ev((sr, progs) => {
  const { player, track, N, state, ais } = sr, i = N - 3, p = track.pts[i], t = track.tans[i];
  ais.forEach((a, k) => { a.prog = progs[k] ?? 100; });
  player.x = p.x; player.z = p.z; player.h = Math.atan2(-t.z, t.x); player.vx = t.x * 30; player.vz = t.z * 30; player.vf = 30;
  player.idx = i; player.prog = 2 * N + i; player.lap = 2; player.started = true;
  for (let k = 0; k < 20 && state.mode === 'racing'; k++) window.__tick(1, 50);
}, progs); await g.sim(1.0);
  return g.ev(sr => { const W = sr.WIN, c = W.crown, col = c && c.children[0].material.color.getHexString();
    return { mode: sr.state.mode, rank: sr.rank(), on: W.on, place: W.place, vis: !!c && c.visible, col, y: c && c.position.y, dx: c && Math.hypot(c.position.x - sr.player.x, c.position.z - sr.player.z),
      fw: sr.fwk.reduce((n, P) => n + Array.from(P.life).filter(l => l > 0).length, 0), bg: getComputedStyle(document.getElementById('msg')).backgroundImage }; }); };

describe('finish crowns', () => {
  test('1st: gold crown floating over the car, fireworks, no trophy picture', async () => {
    const r = await finishAt([100, 100, 100, 100, 100]);
    assert.equal(r.mode, 'finished'); assert.equal(r.rank, 1); assert.ok(r.on && r.vis && r.place === 1, JSON.stringify(r));
    assert.equal(r.col, 'ffc83a', 'gold'); assert.ok(r.y > 1.3 && r.y < 2.8 && r.dx < 0.6, 'over the car: ' + JSON.stringify(r));
    assert.ok(r.fw > 30, 'fireworks: ' + r.fw); assert.doesNotMatch(r.bg, /win-bg/);
  });
  test('2nd: silver crown, no fireworks', async () => {
    const r = await finishAt([2200]); assert.equal(r.rank, 2); assert.ok(r.vis && r.place === 2); assert.equal(r.col, 'dfe6ee'); assert.equal(r.fw, 0);
  });
  test('3rd: bronze crown', async () => {
    const r = await finishAt([2200, 2200]); assert.equal(r.rank, 3); assert.ok(r.vis && r.place === 3); assert.equal(r.col, 'c9773a');
  });
  test('4th and below: no crown, only the orbit camera', async () => {
    const r = await finishAt([2200, 2200, 2200, 2200, 2200]); assert.ok(r.rank >= 4); assert.equal(r.on, false); assert.equal(r.vis, false);
  });
  test('the crown is gone on the next race', async () => {
    await finishAt([100, 100, 100, 100, 100]); await g.reset();
    assert.deepEqual(await g.ev(sr => [sr.WIN.on, sr.WIN.crown.visible]), [false, false]);
  });
});
