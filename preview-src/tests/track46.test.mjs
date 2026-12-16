// Preview 46: the running lap time is green/red against your best lap's pace at this point of the lap.
import test from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame } from './helpers.mjs';

test('lap pace colour', async () => {
  const env = await startEnv();
  const g = await openGame(env, { track: 1, size: { width: 640, height: 340 }, seed: { 'sr:best:0': 60 } }); await g.race();
  const r = await g.ev(sr => {
    const p = sr.player; p.started = true; p.prog = sr.track.pts.length * 0.5;   // half a lap
    return [sr.lapPace(20, 60), sr.lapPace(40, 60), sr.lapPace(40, null), sr.lapPace(0.5, 60)];
  });
  assert.deepEqual(r, ['good', 'bad', '', ''], 'ahead of pace, behind pace, no best yet, too early');
  assert.deepEqual(await g.ev(sr => { sr.player.prog = 2; return sr.lapPace(20, 60); }), '', 'just after the line: no verdict');
  await g.close(); await env.close();
});
