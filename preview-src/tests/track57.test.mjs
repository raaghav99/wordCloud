// Preview 57: touch buttons have aria-labels; keyboard focus ring exists.
import test from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame } from './helpers.mjs';

test('every touch button has an accessible name and focus ring', async () => {
  const env = await startEnv();
  const g = await openGame(env, { track: 1, mobile: true, size: { width: 740, height: 360 } });
  const r = await g.ev(() => [...document.querySelectorAll('#touch button')].map(b => b.getAttribute('aria-label') || b.textContent.trim()));
  assert.ok(r.length >= 8 && r.every(x => x && x.length > 1), JSON.stringify(r));
  const keys = await g.ev(() => [...document.querySelectorAll('#touch button[data-k]')].map(b => b.getAttribute('aria-label')));
  assert.ok(keys.every(Boolean), 'all data-k buttons labelled: ' + keys);
  const css = await g.ev(() => [...document.styleSheets].flatMap(s => [...s.cssRules]).some(x => /focus-visible/.test(x.cssText) && /outline/.test(x.cssText)));
  assert.ok(css, 'focus-visible rule');
  await g.close(); await env.close();
});
