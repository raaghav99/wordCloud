// Preview 74: reduced-motion systems start with Calm cam; Esc closes the ☰ panel before pausing; no wake-lock timer without the API.
import test from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame } from './helpers.mjs';

test('prefers-reduced-motion turns Calm cam on at first run only', async () => {
  const env = await startEnv();
  const g = await openGame(env, { track: 1, size: { width: 640, height: 340 }, menu: true });
  assert.equal(await g.ev(sr => sr.settings.calm), false, 'normal system: off');
  await g.page.emulateMedia({ reducedMotion: 'reduce' });
  await g.ev(() => localStorage.clear()); await g.page.reload();
  await g.page.waitForFunction(() => window.__sr);
  assert.equal(await g.ev(sr => sr.settings.calm), true, 'reduced motion: on');
  await g.ev(sr => { sr.settings.calm = false; localStorage.setItem('sr:settings', JSON.stringify({ calm: false })); }); await g.page.reload();
  await g.page.waitForFunction(() => window.__sr);
  assert.equal(await g.ev(sr => sr.settings.calm), false, 'a saved choice wins');
  await g.close(); await env.close();
});

test('Escape closes the ☰ panel first, then pauses', async () => {
  const env = await startEnv();
  const g = await openGame(env, { track: 1, size: { width: 740, height: 360 } }); await g.race();
  await g.page.click('#hamb');
  assert.equal(await g.ev(() => document.getElementById('tracks').classList.contains('open')), true);
  await g.page.keyboard.press('Escape');
  assert.equal(await g.ev(() => document.getElementById('tracks').classList.contains('open')), false);
  assert.equal(await g.ev(sr => sr.isPaused()), false, 'first Esc only closed the panel');
  await g.page.keyboard.press('Escape');
  assert.equal(await g.ev(sr => sr.isPaused()), true, 'second Esc pauses');
  await g.close(); await env.close();
});
