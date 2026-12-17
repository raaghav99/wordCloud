// Preview 69: menu / panel buttons click softly; driving (touch) buttons do not.
import test from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame } from './helpers.mjs';

test('click sound on panel buttons only', async () => {
  const env = await startEnv();
  const g = await openGame(env, { track: 1, mobile: true, size: { width: 740, height: 360 } }); await g.race();
  const c0 = await g.ev(sr => sr.clickCount());
  await g.page.click('#hamb');
  assert.equal(await g.ev(sr => sr.clickCount()), c0 + 1, '☰ clicked');
  await g.page.click('#hamb');
  const c1 = await g.ev(sr => sr.clickCount());
  await g.page.dispatchEvent('#touch button[data-k=gas]', 'click');
  assert.equal(await g.ev(sr => sr.clickCount()), c1, 'driving button: no click sound');
  await g.close(); await env.close();
});
