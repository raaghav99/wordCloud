// Preview 39: rain on the roof sound: on while it rains and a race is on, off in clear weather, off while paused.
import test from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame } from './helpers.mjs';

test('rain sound follows the weather and the pause menu', async () => {
  const env = await startEnv();
  const rain = g => g.ev(async () => (await import('/audio.js?v=147')).rainPlaying());
  const wet = await openGame(env, { track: 1, query: 'weather=rain', size: { width: 640, height: 340 } });
  await wet.page.mouse.click(5, 5); await wet.race(); await wet.tick(3);
  assert.equal(await rain(wet), true, 'rain sound in the rain');
  await wet.page.keyboard.press('KeyP'); await wet.tick(3);
  assert.equal(await rain(wet), false, 'quiet while paused');
  await wet.page.keyboard.press('KeyP'); await wet.tick(3);
  assert.equal(await rain(wet), true, 'back after resume');
  await wet.close();
  const dry = await openGame(env, { track: 1, query: 'weather=clear', size: { width: 640, height: 340 } });
  await dry.page.mouse.click(5, 5); await dry.race(); await dry.tick(3);
  assert.equal(await rain(dry), false, 'no rain sound in clear weather');
  await dry.close(); await env.close();
});
