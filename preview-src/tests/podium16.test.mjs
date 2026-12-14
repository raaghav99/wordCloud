// Preview 16: podium on the results card, braking boards before the corners.
import test, { describe, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame, noErrors } from './helpers.mjs';

let env, g;
before(async () => { env = await startEnv(); g = await openGame(env, { track: 1 }); });
after(async () => { await g.close(); await env.close(); });
beforeEach(() => g.reset());

const finishAs = (myT, others) => g.ev((sr, a) => { sr.ais.forEach((x, k) => { x.finished = a.others[k] != null; x.finishT = a.others[k]; }); sr.player.finished = true; sr.player.finishT = a.myT; sr.state.mode = 'finished'; sr.showLocalResults(); }, { myT, others });
const podium = () => g.ev(() => [...document.querySelectorAll('#msg .podium .pd')].map(p => p.className.replace('pd ', '') + '|' + p.querySelector('b').textContent + '|' + p.querySelector('small').textContent));

describe('podium', () => {
  test('the top three stand on the steps (2nd, 1st, 3rd); your step is marked; a car still racing says so', async () => {
    await g.race(); await finishAs(91.2, [90, null, 95]);
    const p = await podium();
    assert.equal(p.length, 3);
    assert.match(p[0], /^p2 me\|You\|1:31\.200/); assert.match(p[1], /^p1\|.+\|1:30\.000/); assert.match(p[2], /^p3\|.+\|1:35\.000/);
    assert.equal(await g.ev(() => document.querySelectorAll('#msg .rtable tr').length), 4, 'the full table is still there');
  });
  test('it rises in once per race (not again when the table updates); confetti only when you win', async () => {
    await g.race(); await finishAs(85, [90, null, null]);
    assert.equal(await g.ev(() => document.querySelector('#msg .podium').classList.contains('rise')), true);
    assert.equal(await g.ev(() => !!document.querySelector('#msg .podium .confetti')), true, 'you won: confetti');
    await finishAs(85, [90, 92, null]);   // a rival finishes: the card is redrawn
    assert.equal(await g.ev(() => document.querySelector('#msg .podium').classList.contains('rise')), false);
    await g.reset(); await g.race(); await finishAs(99, [90, 92, 95]);
    assert.equal(await g.ev(() => document.querySelector('#msg .podium').classList.contains('rise')), true, 'a new race: it rises again');
    assert.equal(await g.ev(() => !!document.querySelector('#msg .podium .confetti')), false, '4th: no confetti');
  });
});

describe('braking boards', () => {
  test('150 / 100 / 50 boards stand outside the guard rail before the corners, facing the oncoming cars', async () => {
    const r = await g.ev(sr => { const { track, BARRIER } = sr, m = new sr.camera.matrix.constructor(), out = { n: {}, bad: [] };
      sr.scene.traverse(o => { const k = /^brakeboard(\d+)$/.exec(o.name); if (!o.isInstancedMesh || !k) return; out.n[k[1]] = o.count;
        for (let j = 0; j < o.count; j++) { o.getMatrixAt(j, m); const e = m.elements, x = e[12], z = e[14], fx = e[8], fz = e[10];   // the panel's normal (+z of the instance)
          let i = 0, bd = 1e9; track.pts.forEach((p, q) => { const d = Math.hypot(p.x - x, p.z - z); if (d < bd) { bd = d; i = q; } });
          const t = track.tans[i], facing = fx * t.x + fz * t.z;
          if (bd < BARRIER + 0.5 || bd > BARRIER + 4 || facing > -0.8) out.bad.push({ k: k[1], d: bd.toFixed(1), facing: facing.toFixed(2) }); } });
      return out; });
    assert.ok((r.n['150'] || 0) + (r.n['100'] || 0) + (r.n['50'] || 0) >= 6, JSON.stringify(r.n));
    assert.deepEqual(r.bad, []);
  });
  test('they are rebuilt with the track (no duplicates after a weather change)', async () => {
    const count = () => g.ev(sr => { let n = 0; sr.scene.traverse(o => { if (o.name === 'brakeposts') n++; }); return n; });
    assert.equal(await count(), 1);
    await g.ev(() => document.querySelector('#tracks button[data-w="rain"]').click()); await g.tick(3);
    await g.ev(() => document.querySelector('#tracks button[data-w="clear"]').click()); await g.tick(3);
    assert.equal(await count(), 1);
  });
  test('no errors', () => noErrors(g, assert));
});
