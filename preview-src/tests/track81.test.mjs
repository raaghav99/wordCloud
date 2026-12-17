// Preview 81: results show how far behind the winner you finished.
import test from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame } from './helpers.mjs';

test('gap to the winner on the results', async () => {
  const env = await startEnv();
  const g = await openGame(env, { track: 1, size: { width: 640, height: 300 } }); await g.race();
  const none = await g.ev(sr => { sr.player.finishT = 150; sr.player.finished = true; return sr.gapToWinner(); });
  assert.equal(none, '', 'winner = you (or nobody finished): no gap');
  const gap = await g.ev(sr => { sr.ais[0].finished = true; sr.ais[0].finishT = 147.5; sr.player.finishT = 150; sr.player.finished = true; return sr.gapToWinner(); });
  assert.equal(gap, ' (+2.50 s)');
  await g.ev(sr => { sr.player.best = 50; sr.player.laps = [{ t: 50, clean: true }]; sr.showLocalResults(); });
  assert.match(await g.ev(() => document.getElementById('msg').textContent), /Race 2:30\.000 \(\+2\.50 s\)/);
  const box = await g.ev(() => { const c = document.querySelector('#msg .card').getBoundingClientRect(); return { top: c.top, bottom: c.bottom, vh: innerHeight }; });
  assert.ok(box.top >= 0 && box.bottom <= box.vh, 'card fits: ' + JSON.stringify(box));
  await g.close(); await env.close();
});
