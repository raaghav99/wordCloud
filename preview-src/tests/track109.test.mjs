// Preview 109 (idea 166): the Local race subtitle names the weather when it is not clear
import test from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame } from './helpers.mjs';

test('Local race subtitle names rain / sunset, nothing for clear', async () => {
  const env = await startEnv();
  const g = await openGame(env, { track: 1, menu: true });
  const sub = () => g.ev(() => document.querySelector('#mlocal small').textContent);
  assert.equal(await sub(), 'vs AI · Medium');
  await g.close();
  const g2 = await openGame(env, { track: 1, menu: true, seed: { 'sr:settings': { weather: 'rain' } } });
  assert.match(await g2.ev(() => document.querySelector('#mlocal small').textContent), /vs AI · Medium · 🌧 Rain/);
  await g2.close(); await env.close();
});
