// Preview 59: the results lap list marks the fastest lap with a star (only when there are 2+ laps).
import test from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame } from './helpers.mjs';

test('lapList stars the fastest lap', async () => {
  const env = await startEnv();
  const g = await openGame(env, { track: 1, size: { width: 640, height: 340 } }); await g.race();
  const t = await g.ev(sr => { sr.player.laps = [{ t: 80, clean: true }, { t: 70.5, clean: false }, { t: 75, clean: true }]; return sr.lapList(); });
  assert.equal((t.match(/⭐/g) || []).length, 1);
  assert.match(t, /1:10\.500 ⭐/);
  const one = await g.ev(sr => { sr.player.laps = [{ t: 80, clean: true }]; return sr.lapList(); });
  assert.ok(!one.includes('⭐'), 'no star with a single lap');
  await g.close(); await env.close();
});
