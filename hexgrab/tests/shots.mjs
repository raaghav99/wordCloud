// Screenshot playtest helper: node hexgrab/tests/shots.mjs <outdir>
import { startEnv } from '../../tests/helpers.mjs';
import fs from 'node:fs';
const out = process.argv[2] || '/tmp/hexshots'; fs.mkdirSync(out, { recursive: true });
const env = await startEnv();
const URL = env.base + '/depth-arcade/hexgrab/preview1/index.html';
for (const [name, vp, mobile] of [['phone', { width: 390, height: 844 }, true], ['laptop', { width: 1280, height: 720 }, false]]) {
  const ctx = await env.browser.newContext({ viewport: vp, ...(mobile ? { isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : {}) });
  const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(String(e))); page.on('console', m => m.type() === 'error' && errs.push(m.text()));
  await page.goto(URL + '?seed=3'); await page.waitForTimeout(500);
  await page.screenshot({ path: `${out}/${name}-menu.png` });
  await page.click('#play'); await page.waitForTimeout(600);
  await page.screenshot({ path: `${out}/${name}-pick.png` });
  for (let round = 0; round < 5; round++) {
    const t = await page.evaluate(() => window.__hexgrab.valid[0]); if (t === undefined) break;
    const p = await page.evaluate(t => window.__hexgrab.tileScreen(t), t);
    await page.mouse.click(p.x, p.y); await page.waitForTimeout(250);
    if (round === 4) await page.screenshot({ path: `${out}/${name}-selected.png` });
    await page.click('#go'); await page.waitForTimeout(500);
    if (round === 4) await page.screenshot({ path: `${out}/${name}-reveal.png` });
    await page.waitForFunction(() => window.__hexgrab.phase === 'pick', null, { timeout: 8000 });
  }
  await page.screenshot({ path: `${out}/${name}-later.png` });
  console.log(name, 'errors:', errs);
  await ctx.close();
}
await env.close();
