// Smoke: the page boots on every track with no errors, the car model loads, countdown -> racing.
import test, { describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame, noErrors } from './helpers.mjs';

let env;
before(async () => { env = await startEnv(); });
after(async () => { await env.close(); });

describe('boot on every track', () => {
  for (const t of [1, 2, 3]) {
    test(`?track=${t}: no console/page errors, GLB loaded, cars exist, countdown reaches racing`, async () => {
      const g = await openGame(env, { track: t, draw: true });
      try {
        const info = await g.ev(sr => {
          const m = sr.player.mesh, wheelNames = m.wheels.map(w => w.mesh.name);
          return {
            mode: sr.state.mode, trackIdx: sr.track.idx, themeName: sr.track.theme.name,
            wheels: m.wheels.length, front: m.wheels.filter(w => w.front).length,
            tyres: wheelNames.filter(n => /^w[1-4]$/.test(n)).length, rims: wheelNames.filter(n => /^r[1-4]$/.test(n)).length, discs: wheelNames.filter(n => /^d[1-4]$/.test(n)).length,
            tails: m.tails.length, heads: m.heads.length, paint: m.paint.length,
            ais: sr.ais.length, aiWheels: sr.ais.map(a => a.mesh.wheels.length), samples: sr.track.pts.length,
            countdown: sr.state.countdown,
          };
        });
        assert.equal(info.mode, 'countdown');
        assert.equal(info.trackIdx, 0, 'only Green Valley for now: ?track=2 / 3 fall back to it');
        assert.equal(info.tyres, 4, 'player needs 4 tyre pivots (w1..w4)');
        assert.equal(info.rims, 4, 'player needs 4 rim pivots (r1..r4)');
        assert.equal(info.discs, 4);
        assert.equal(info.front, 6, 'front = +x wheel parts: 2 tyres + 2 rims + 2 discs');
        assert.ok(info.tails >= 1 && info.heads >= 2 && info.paint >= 1, `lights/paint meshes: ${JSON.stringify(info)}`);
        assert.equal(info.ais, 3, '3 AI cars');
        assert.deepEqual(info.aiWheels, [12, 12, 12]);
        assert.equal(info.samples, 700);
        await g.sim(3.3);
        assert.equal(await g.ev(sr => sr.state.mode), 'racing', 'countdown did not reach racing');
        await g.sim(1);
        const r = await g.ev(sr => ({ rt: sr.state.raceTime, hud: document.getElementById('info').textContent }));
        assert.ok(r.rt > 0.9 && r.rt < 1.3, 'raceTime advances with game time, got ' + r.rt);
        assert.match(r.hud, /Lap 1\/3/);
        noErrors(g, assert);
      } finally { await g.close(); }
    });
  }
});

test('boots and advances with the browser\'s real requestAnimationFrame (no fake clock)', async () => {
  const g = await openGame(env, { track: 1, realRaf: true });
  try {
    await g.page.waitForFunction(() => window.__sr.state.countdown < 2.9, null, { polling: 100, timeout: 20000 });
    assert.equal(await g.ev(sr => sr.state.mode), 'countdown');
    noErrors(g, assert);
  } finally { await g.close(); }
});

test('a single render loop is running (one rAF callback pending per frame)', async () => {
  const g = await openGame(env, { track: 1 });
  try {
    await g.tick(2);
    const n = await g.page.evaluate(() => window.__rafQueueLen());
    assert.equal(n, 1, `expected exactly one pending frame callback, found ${n}`);
  } finally { await g.close(); }
});
