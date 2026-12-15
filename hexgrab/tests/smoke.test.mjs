// Browser smoke test against the BUILT preview (run ./hexgrab/build-preview.sh first): menu, a played round, bots-only full match, layouts at 390x844 and 1280x720.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startEnv } from '../../tests/helpers.mjs';
let env; const P = '/depth-arcade/hexgrab/preview1/index.html';
before(async () => { env = await startEnv(); }); after(async () => { await env.close(); });
async function open(vp, qs = '', mobile = false) {
  const ctx = await env.browser.newContext({ viewport: vp, ...(mobile ? { isMobile: true, hasTouch: true } : {}) });
  const page = await ctx.newPage(); page.errs = []; page.on('pageerror', e => page.errs.push(String(e))); page.on('console', m => m.type() === 'error' && page.errs.push(m.text()));
  await page.goto(env.base + P + qs); return page;
}
for (const [name, vp, mobile] of [['phone 390x844', { width: 390, height: 844 }, true], ['laptop 1280x720', { width: 1280, height: 720 }, false]]) {
  test(`${name}: menu is clean, a human round plays, no overflow, no errors`, async () => {
    const page = await open(vp, '?seed=4', mobile);
    // regression: the round timer bar and hint were visible on the menu before a game started
    for (const id of ['bar', 'round', 'hint']) assert.equal(await page.locator('#' + id).isVisible(), false, id + ' hidden on menu');
    await page.click('#play');
    await page.waitForFunction(() => window.__hexgrab?.phase === 'pick');
    const before = await page.evaluate(() => window.__hexgrab.state.count[0]);
    const t = await page.evaluate(() => window.__hexgrab.valid[0]); const pt = await page.evaluate(t => window.__hexgrab.tileScreen(t), t);
    assert.ok(pt.x > 0 && pt.x < vp.width && pt.y > 0 && pt.y < vp.height, 'tile on screen');
    await page.mouse.click(pt.x, pt.y); assert.equal(await page.evaluate(() => window.__hexgrab.pick), t);
    await page.click('#go'); await page.waitForFunction(() => window.__hexgrab.phase === 'pick' && window.__hexgrab.state.round === 1, null, { timeout: 8000 });
    const s = await page.evaluate(() => window.__hexgrab.state); assert.equal(s.round, 1);
    assert.ok(s.count[0] >= before, 'human count not reduced by a first-round move');
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'no horizontal overflow');
    // every board tile centre stays on screen
    const off = await page.evaluate(() => { let bad = 0; for (let t = 0; t < 61; t++) { const p = window.__hexgrab.tileScreen(t); if (p.x < 0 || p.x > innerWidth || p.y < 0 || p.y > innerHeight) bad++; } return bad; });
    assert.equal(off, 0, 'all tiles visible');
    assert.deepEqual(page.errs, []);
  });
}
test('bots-only full match (8 players, fast mode) reaches the results screen with a winner', async () => {
  const page = await open({ width: 390, height: 844 }, '?seed=7&n=8&fast=1&auto=1&start=1', true);
  await page.waitForFunction(() => window.__hexgrab?.phase === 'over', null, { timeout: 60000 });
  assert.equal(await page.locator('#end').isVisible(), true);
  assert.ok((await page.locator('#rank div').count()) === 8);
  assert.ok((await page.locator('#rank div.w').count()) >= 1);
  assert.deepEqual(page.errs, []);
});
