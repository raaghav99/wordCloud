// Preview 110 (idea 173): the ☰ track buttons show the saved best lap
import test from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame } from './helpers.mjs';

test('track buttons show best lap only where one is saved', async () => {
  const env = await startEnv();
  const g = await openGame(env, { track: 1, seed: { 'sr:best:0': 63.2 } });
  await g.page.click('#hamb');
  const r = await g.ev(() => [...document.querySelectorAll('#tracks button[data-i]')].map(b => ({ i: b.dataset.i, best: b.dataset.best || null, after: getComputedStyle(b, '::after').content, txt: b.textContent })));
  const v = r.find(x => x.i === '0'), n = r.find(x => x.i === '3');
  assert.equal(v.best, '1:03.200'); assert.match(v.after, /1:03\.200/); assert.equal(v.txt, '☀️ Valley');
  assert.equal(n.best, null);
  await g.close(); await env.close();
});
