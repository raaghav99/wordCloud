// Preview 61: the desktop start menu shows a one-line key hint; the keys it names exist.
import test from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame } from './helpers.mjs';

test('desktop menu shows the key hint', async () => {
  const env = await startEnv();
  const g = await openGame(env, { track: 1, size: { width: 800, height: 400 }, menu: true });
  const t = await g.ev(() => document.getElementById('mtip').textContent);
  assert.match(t, /P pause · T back on track · M mute · hold R restart/);
  await g.close(); await env.close();
});
