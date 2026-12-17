// Preview 94 (idea 76): keyboard Tab order in the ☰ panel follows the visual order (top to bottom).
import test from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame } from './helpers.mjs';

test('☰ panel: every visible button is focusable and the DOM order is the visual order', async () => {
  const env = await startEnv();
  const g = await openGame(env, { track: 1, size: { width: 1280, height: 720 } }); await g.race();
  await g.page.click('#hamb'); await g.page.click('#morebtn'); await g.tick(2);
  const r = await g.ev(() => { const bs = [...document.querySelectorAll('#tracks button')].filter(b => b.offsetParent !== null); return bs.map(b => ({ id: b.id || b.dataset.k || b.textContent.slice(0, 12), ti: b.tabIndex, top: Math.round(b.getBoundingClientRect().top), left: Math.round(b.getBoundingClientRect().left) })); });
  assert.ok(r.length > 8, 'panel has buttons');
  for (const b of r) assert.ok(b.ti >= 0, `${b.id} is focusable (tabIndex ${b.ti})`);
  // visual reading order: rows top to bottom, left to right inside a row (4 px tolerance)
  for (let i = 1; i < r.length; i++) { const a = r[i - 1], c = r[i]; assert.ok(c.top > a.top - 4 && (c.top > a.top + 4 || c.left >= a.left), `${c.id} (${c.left},${c.top}) comes after ${a.id} (${a.left},${a.top}) visually`); }
  await g.close(); await env.close();
});
