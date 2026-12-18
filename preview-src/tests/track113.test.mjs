// Preview 113 (idea 176): the ☰ button pulses after the first race ever, until opened
import test from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame } from './helpers.mjs';

const fin = g => g.page.evaluate(() => { window.__sr.resultsWith(0, 0); return document.getElementById('hamb').classList.contains('hint'); });

test('first race ever: hint on, cleared by opening ☰', async () => {
  const env = await startEnv();
  const g = await openGame(env, { track: 1 });
  await g.race();
  assert.equal(await g.ev(() => document.getElementById('hamb').classList.contains('hint')), false);
  assert.equal(await fin(g), true, 'hint after first race');
  await g.page.click('#hamb');
  assert.equal(await g.ev(() => document.getElementById('hamb').classList.contains('hint')), false, 'cleared');
  await g.close();
  const g2 = await openGame(env, { track: 1, seed: { 'sr:profile': { races: 4, wins: 1, podiums: 2 } } });
  await g2.race();
  assert.equal(await fin(g2), false, 'no hint for a returning player');
  await g2.close(); await env.close();
});
