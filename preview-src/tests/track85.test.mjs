// Preview 85: a one-time "New here?" hint on the first launch; gone after the first race starts.
import test from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame } from './helpers.mjs';

const settle = async g => { for (let k = 0; k < 80 && (await g.ev(sr => sr.state.mode)) === 'loading'; k++) { await g.tick(5); await g.page.waitForTimeout(100); } };

test('first-run hint shows once', async () => {
  const env = await startEnv();
  const g = await openGame(env, { track: 1, size: { width: 800, height: 400 }, menu: true });
  await g.ev(() => localStorage.clear()); await g.page.reload(); await g.page.waitForFunction(() => window.__sr); await settle(g);
  assert.match(await g.ev(() => document.getElementById('mtip').textContent), /Keys: P pause.*New here\?/);
  await g.ev(() => { document.getElementById('mlocal').click(); document.getElementById('mplay').click(); });
  await g.sim(4);
  assert.equal(await g.ev(sr => sr.store.get('seen', false)), true, 'remembered after GO');
  await g.page.reload(); await g.page.waitForFunction(() => window.__sr); await settle(g);
  assert.doesNotMatch(await g.ev(() => document.getElementById('mtip').textContent), /New here\?/);
  await g.close(); await env.close();
});
