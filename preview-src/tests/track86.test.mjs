// Preview 86: F toggles fullscreen on desktop (not on phones, not while typing).
import test from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame } from './helpers.mjs';

test('F key calls fullscreen only when allowed', async () => {
  const env = await startEnv();
  const g = await openGame(env, { track: 1, size: { width: 800, height: 400 } }); await g.race();
  await g.page.keyboard.press('KeyF');
  assert.equal(await g.ev(sr => sr.fsCalls()), 1, 'desktop F');
  await g.ev(() => { const i = document.createElement('input'); i.id = 'tmpin'; document.body.appendChild(i); });
  await g.page.focus('#tmpin'); await g.page.keyboard.press('KeyF');
  assert.equal(await g.ev(sr => sr.fsCalls()), 1, 'typing in a field is ignored');
  await g.page.keyboard.press('Control+KeyF');
  await g.close();
  const g2 = await openGame(env, { track: 1, mobile: true, size: { width: 740, height: 360 } }); await g2.race();
  await g2.page.keyboard.press('KeyF');
  assert.equal(await g2.ev(sr => sr.fsCalls()), 0, 'phone: no fullscreen key');
  await g2.close(); await env.close();
});
