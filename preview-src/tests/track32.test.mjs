// Preview 32: clean-lap badge and the lap list on the results card.
import test from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame } from './helpers.mjs';

test('laps are listed with a clean mark; a wall hit or going off the road makes the lap not clean; a new race starts fresh', async () => {
  const env = await startEnv();
  const g = await openGame(env, { track: 1, size: { width: 640, height: 340 } }); await g.race();
  const r = await g.ev(sr => {
    const p = sr.player; p.laps = [{ t: 61.5, clean: true }, { t: 63.2, clean: false }];
    return sr.lapList();
  });
  assert.match(r, /Laps .* ✓( ⭐)? · .*$/); assert.equal((r.match(/✓/g) || []).length, 1);
  // really crossing the line: put the car just before the end of lap 1
  await g.ev(sr => { const p = sr.player; p.laps = []; p.dirty = true; p.started = true; p.prog = sr.track.pts.length - 1; });
  await g.down('ArrowUp'); await g.sim(2); await g.up('ArrowUp');
  const a = await g.ev(sr => ({ laps: sr.player.laps.length, first: sr.player.laps[0] && sr.player.laps[0].clean, dirty: sr.player.dirty }));
  assert.ok(a.laps >= 1, 'a lap was recorded'); assert.equal(a.first, false, 'the dirty lap is not clean'); assert.equal(a.dirty, false, 'the next lap starts clean');
  await g.close(); await env.close();
});
