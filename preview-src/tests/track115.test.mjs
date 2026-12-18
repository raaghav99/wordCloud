// Preview 115 (idea 162): results lap list shows each slower lap's gap to the best lap
import test from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame } from './helpers.mjs';

test('lap list: ⭐ on best, (+gap) on the others, nothing extra for one lap', async () => {
  const env = await startEnv();
  const g = await openGame(env, { track: 1 });
  await g.race();
  const f = ts => g.page.evaluate(ts => { window.__sr.player.laps = ts.map(t => ({ t })); return window.__sr.lapList(); }, ts);
  const r = await f([61.5, 60, 60.25]);
  assert.match(r, /1:01\.500 \(\+1\.50\) · 1:00\.000 ⭐ · 1:00\.250 \(\+0\.25\)/);
  assert.ok(!/\+/.test(await f([60])), 'single lap: no gap');
  assert.ok(!/\(\+/.test(await f([60, 60])), 'equal laps: no gap');
  await g.close(); await env.close();
});
