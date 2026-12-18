// Preview 103 (ideas 149, 159): the pause card says why the game paused itself (hidden tab / left fullscreen); first run with reduced motion tells you Calm cam is on.
import test from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame } from './helpers.mjs';

test('pause card explains an automatic pause, and the note goes away on resume', async () => {
  const env = await startEnv();
  const g = await openGame(env, { track: 1, size: { width: 1280, height: 720 } }); await g.race(); await g.sim(4);
  await g.ev(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); });
  assert.equal(await g.ev(() => window.__sr.isPaused()), true);
  assert.match(await g.ev(() => document.querySelector('#pinfo').textContent), /You switched away/);
  await g.ev(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => false }); window.__sr.togglePause(false); });
  assert.equal(await g.ev(() => window.__sr.pauseNoteOf()), '');
  await g.ev(() => window.__sr.togglePause(true));   // a manual pause has no note
  assert.doesNotMatch(await g.ev(() => document.querySelector('#pinfo').textContent), /switched away|fullscreen/);
  await g.close(); await env.close();
});

test('first run with prefers-reduced-motion: the menu tip names Calm camera', async () => {
  const env = await startEnv();
  const g = await openGame(env, { track: 1, menu: true, size: { width: 1280, height: 720 } });
  await g.page.emulateMedia({ reducedMotion: 'reduce' });
  await g.page.reload();
  for (let i = 0; i < 60 && (await g.ev(() => window.__sr && window.__sr.state.mode)) === 'loading'; i++) await g.tick(5);
  assert.match(await g.ev(() => document.getElementById('mtip').textContent), /Calm camera is on/);
  await g.close(); await env.close();
});
