// Preview 66: results show the difficulty; leaving the page mid-race (single player) asks first.
import test from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame } from './helpers.mjs';

test('results card names the difficulty', async () => {
  const env = await startEnv();
  const g = await openGame(env, { track: 1, size: { width: 640, height: 300 } }); await g.race();
  await g.ev(sr => { sr.player.finishT = 150; sr.player.best = 50; sr.player.laps = [{ t: 50, clean: true }]; sr.showLocalResults(); });
  const t = await g.ev(() => document.getElementById('msg').textContent);
  assert.match(t, /Drift \d+ · (Easy|Medium|Hard)/);
  await g.close(); await env.close();
});

test('leave guard is on only during a started single-player race', async () => {
  const env = await startEnv();
  const g = await openGame(env, { track: 1, size: { width: 640, height: 300 } });
  assert.equal(await g.ev(sr => sr.leaveGuard()), false, 'countdown: nothing to lose');
  await g.race();
  await g.ev(sr => { sr.player.started = true; });
  assert.equal(await g.ev(sr => sr.leaveGuard()), true);
  const prevented = await g.ev(() => { const e = new Event('beforeunload', { cancelable: true }); window.dispatchEvent(e); return e.defaultPrevented; });
  assert.equal(prevented, true);
  await g.ev(sr => { sr.state.mode = 'finished'; });
  assert.equal(await g.ev(sr => sr.leaveGuard()), false);
  await g.close(); await env.close();
});
