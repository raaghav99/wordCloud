// preview 115 UX: while the ☰ menu pauses an offline race, a "Race paused" note explains it; it goes away when the menu closes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame } from './helpers.mjs';
const t = process.env.PREVIEW === 'preview115' ? test : test.skip;
t('☰ pause note shows while paused and hides again (phone 740x360)', async () => {
  const env = await startEnv();
  const g = await openGame(env, { track: 1, size: { width: 740, height: 360 }, mobile: true });
  try {
    await g.race(); await g.ev(sr => sr.resetRace(0)); await g.sim(3);
    const note = () => g.ev(() => { const e = document.getElementById('hambnote'); const b = e.getBoundingClientRect(); return { shown: getComputedStyle(e).display !== 'none', text: e.textContent, inside: b.left >= 0 && b.right <= innerWidth && b.top >= 0 && b.bottom <= innerHeight }; });
    assert.equal((await note()).shown, false, 'hidden while racing');
    await g.page.tap('#hamb'); await g.tick(2);
    const n = await note(); assert.equal(n.shown, true); assert.match(n.text, /paused/i); assert.equal(n.inside, true, 'inside the screen');
    await g.page.tap('#hamb'); await g.tick(2);
    assert.equal((await note()).shown, false, 'hidden after closing');
  } finally { await g.close(); await env.close(); }
});
