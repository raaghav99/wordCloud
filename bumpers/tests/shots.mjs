// Screenshot playtest: node bumpers/tests/shots.mjs [preview] -> /tmp scratch dir given by OUT env (default scratchpad)
import { serve, launch, BUILT } from './helpers.mjs';
import fs from 'node:fs';
const N = process.argv[2] || '1', OUT = process.env.OUT || '/tmp/claude-0/s/314735094230/scratchpad/bumpers-shots'; fs.mkdirSync(OUT, { recursive: true });
const srv = await serve(BUILT(N)), br = await launch(), errs = [];
for (const [name, vp, touch] of [['phone', { width: 390, height: 844 }, true], ['laptop', { width: 1280, height: 720 }, false]]) {
  const ctx = await br.newContext({ viewport: vp, hasTouch: touch, isMobile: touch, deviceScaleFactor: 1 }), page = await ctx.newPage();
  page.on('console', m => { if (m.type() === 'error') errs.push(name + ' ' + m.text()); }); page.on('pageerror', e => errs.push(name + ' PAGEERR ' + e.message));
  await page.goto(srv.base + '/'); await page.waitForTimeout(800); await page.screenshot({ path: `${OUT}/${name}-menu.png` });
  await page.goto(srv.base + '/?start=1&seed=5'); await page.waitForTimeout(1500); await page.screenshot({ path: `${OUT}/${name}-countdown.png` });
  await page.waitForTimeout(3300);
  if (touch) { await page.touchscreen.tap(300, 400); }
  else await page.keyboard.down('ArrowRight');
  await page.waitForTimeout(2500); await page.screenshot({ path: `${OUT}/${name}-race1.png` });
  await page.waitForTimeout(6000); await page.screenshot({ path: `${OUT}/${name}-race2.png` });
  await page.goto(srv.base + '/?start=1&bots=1&speed=8&seed=5'); await page.waitForFunction(() => window.__st && window.__st.phase === 'race' && window.__st.t > 20, null, { timeout: 60000 });
  await page.screenshot({ path: `${OUT}/${name}-pack.png` });
  await page.waitForSelector('#res', { state: 'visible', timeout: 120000 }); await page.waitForTimeout(500); await page.screenshot({ path: `${OUT}/${name}-results.png` });
  await ctx.close();
}
await br.close(); await srv.close(); console.log('errors:', errs.length ? errs : 'none'); console.log('shots in', OUT);
