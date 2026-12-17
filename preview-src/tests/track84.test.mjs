// Preview 84: an FPS on/off option for phones (same box as F3), not saved.
import test from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame } from './helpers.mjs';

test('FPS option toggles the diagnostics box', async () => {
  const env = await startEnv();
  const g = await openGame(env, { track: 1, mobile: true, size: { width: 740, height: 360 } }); await g.race();
  const box = () => g.ev(() => { const e = document.getElementById('fpsbox'); return !!e && e.style.display !== 'none'; });
  assert.equal(await box(), false);
  await g.page.click('#hamb'); await g.page.click('#morebtn'); await g.page.click('#fpsbtn'); await g.tick(2);
  assert.equal(await box(), true, 'on');
  assert.equal(await g.ev(() => document.getElementById('fpsbtn').textContent), '📈 FPS: on');
  assert.equal((await g.ev(() => JSON.parse(localStorage.getItem('sr:settings') || '{}'))).fps, undefined, 'not saved');
  await g.page.keyboard.press('F3'); await g.tick(2);
  assert.equal(await box(), false, 'F3 turns it off and the button follows');
  assert.equal(await g.ev(() => document.getElementById('fpsbtn').textContent), '📈 FPS: off');
  await g.close(); await env.close();
});
