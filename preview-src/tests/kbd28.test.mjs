// Preview 28: the on-screen buttons never show on a laptop / desktop (mouse or touchpad), and hide once a driving key is pressed.
import test from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame } from './helpers.mjs';

test('laptop: no touch buttons; phone: buttons, hidden by the keyboard, back on a touch', async () => {
  const env = await startEnv();
  const lap = await openGame(env, { track: 1, size: { width: 1000, height: 560 } }); await lap.race();
  assert.equal(await lap.ev(() => getComputedStyle(document.getElementById('touch')).display), 'none', 'laptop: hidden');
  await lap.close();
  const ph = await openGame(env, { track: 1, mobile: true, size: { width: 720, height: 340 } }); await ph.race();
  const disp = () => ph.ev(() => getComputedStyle(document.getElementById('touch')).display);
  assert.equal(await disp(), 'flex', 'phone: shown');
  await ph.down('ArrowUp'); await ph.tick(2); await ph.up('ArrowUp');
  assert.equal(await disp(), 'none', 'a keyboard key hides them');
  assert.ok((await ph.ev(sr => sr.player.vf)) >= 0);
  await ph.ev(() => window.dispatchEvent(new Event('touchstart')));
  assert.equal(await disp(), 'flex', 'a touch brings them back');
  await ph.close(); await env.close();
});
