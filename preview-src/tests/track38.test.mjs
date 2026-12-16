// Preview 38: restart during a race needs R held 0.8 s (single player); a tap only shows the hint; online it does nothing.
import test from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame } from './helpers.mjs';

const key = (g, type, repeat) => g.ev((sr, a) => dispatchEvent(new KeyboardEvent(a.type, { code: 'KeyR', repeat: a.repeat })), { type, repeat });

test('R tap = hint only; R held 0.8 s = fresh countdown', async () => {
  const env = await startEnv();
  const g = await openGame(env, { track: 1, size: { width: 640, height: 340 } }); await g.race(); await g.sim(2);
  const t0 = await g.ev(sr => sr.state.raceTime);
  await key(g, 'keydown', false); await key(g, 'keyup', false); await g.tick(2);
  assert.equal(await g.ev(sr => sr.state.mode), 'racing', 'a tap does not restart');
  assert.match(await g.ev(() => document.getElementById('warn').textContent), /Hold R/);
  await key(g, 'keydown', false); await key(g, 'keydown', true);   // repeat too early
  assert.equal(await g.ev(sr => sr.state.mode), 'racing');
  await g.sim(0.9);                                                // the fake clock drives performance.now()
  await key(g, 'keydown', true); await g.tick(2);
  assert.equal(await g.ev(sr => sr.state.mode), 'countdown', 'held long enough: restarted');
  assert.ok((await g.ev(sr => sr.state.raceTime)) < t0);
  await g.close(); await env.close();
});
