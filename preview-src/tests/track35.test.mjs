// Preview 35: gap in seconds to the car ahead / behind on the HUD.
import test from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame } from './helpers.mjs';

test('gaps: none before the start, ahead/behind seconds while racing, sane numbers', async () => {
  const env = await startEnv();
  const g = await openGame(env, { track: 1, size: { width: 640, height: 340 } });
  assert.equal(await g.ev(sr => sr.raceGaps()), '');
  await g.race(); await g.down('ArrowUp'); await g.sim(6); await g.up('ArrowUp');
  await g.ev(sr => { sr.player.started = true; sr.ais[0].prog = sr.player.prog + 30; sr.ais[1].prog = sr.player.prog - 12; sr.ais[2].prog = sr.player.prog - 40; sr.player.vx = 20 * Math.cos(sr.player.h); sr.player.vz = -20 * Math.sin(sr.player.h); });
  const t = await g.ev(sr => sr.raceGaps());
  const up = +/▲ ([\d.]+)s/.exec(t)[1], dn = +/▼ ([\d.]+)s/.exec(t)[1];
  assert.ok(up > 0 && up < 30, t); assert.ok(dn > 0 && dn < up + 5, t);
  await g.tick(2);
  assert.match(await g.ev(() => document.getElementById('hG').textContent), /▲/);
  await g.close(); await env.close();
});
