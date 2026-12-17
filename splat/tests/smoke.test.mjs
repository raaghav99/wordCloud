// Smoke: build exists, page boots clean, 1P and 2P matches run and end with results. Needs `sh splat/build-preview.sh` first.
import test from 'node:test'; import assert from 'node:assert/strict';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
import { createRequire } from 'node:module'; import { execSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const { chromium } = createRequire(path.join(execSync('npm root -g', { encoding: 'utf8' }).trim(), 'x.js'))('playwright');
const MIME = { '.html': 'text/html', '.js': 'text/javascript' };
const server = http.createServer((q, r) => { let f = path.join(ROOT, 'depth-arcade', decodeURIComponent(new URL(q.url, 'http://x').pathname)); if (f.endsWith('/')) f += 'index.html'; fs.readFile(f, (e, b) => e ? r.writeHead(404).end() : r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }).end(b)); });
await new Promise(r => server.listen(0, '127.0.0.1', r)); const base = `http://127.0.0.1:${server.address().port}/splat/preview1/`;
const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
test.after(async () => { await browser.close(); server.close(); });
const SHOTS = process.env.SHOTS;
const open = async (vp, q = '', touch = false) => { const page = await browser.newPage({ viewport: vp, hasTouch: touch, isMobile: touch }); page.errs = []; page.on('pageerror', e => page.errs.push(String(e))); page.on('console', m => m.type() === 'error' && page.errs.push(m.text())); await page.goto(base + q); await page.waitForFunction(() => window.__splat); return page; };
for (const [name, vp, touch] of [['laptop', { width: 1280, height: 720 }, false], ['phone', { width: 390, height: 844 }, true]]) {
  test(`${name}: 1 player match runs to the end with a result and a saved best, no errors`, async () => {
    const page = await open(vp, '?seed=4&speed=12&nocount=1', touch); await page.click('#p1'); await page.waitForFunction(() => window.__splat.running);
    await page.keyboard.down('KeyD'); await page.waitForTimeout(900); await page.keyboard.up('KeyD');
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}-play.png` });
    await page.waitForSelector('#end.on', { timeout: 30000 }); const t = await page.textContent('#rank'); assert.match(t, /%/); assert.match(await page.textContent('#recl'), /best/i);
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}-end.png` });
    assert.deepEqual(page.errs, []); await page.close();
  });
}
test('Space fires a blob, ink drops; Enter on results plays again; R twice restarts; P pauses', async () => {
  const page = await open({ width: 1280, height: 720 }, '?seed=4&nocount=1'); await page.click('#p1'); await page.waitForFunction(() => window.__splat.running);
  const ink0 = await page.evaluate(() => __splat.st.ps[0].ink); await page.keyboard.down('Space'); await page.waitForTimeout(150); await page.keyboard.up('Space');
  assert.ok(await page.evaluate(() => __splat.st.ps[0].ink) < ink0 - 10, 'ink spent');
  await page.keyboard.press('p'); const t0 = await page.evaluate(() => __splat.st.t); await page.waitForTimeout(400); assert.equal(await page.evaluate(() => __splat.st.t), t0, 'paused'); await page.keyboard.press('p');
  await page.evaluate(() => { __splat.st.__m = 1; }); await page.keyboard.press('r'); await page.waitForTimeout(100); assert.equal(await page.evaluate(() => __splat.st.__m), 1); await page.keyboard.press('r'); await page.waitForTimeout(200); assert.equal(await page.evaluate(() => __splat.st.__m), undefined, 'restarted');
  await page.evaluate(() => { __splat.setSpeed(40); }); await page.waitForSelector('#end.on', { timeout: 30000 }); await page.keyboard.press('Enter'); await page.waitForTimeout(300);
  assert.equal(await page.evaluate(() => document.getElementById('end').classList.contains('on')), false); assert.deepEqual(page.errs, []); await page.close();
});
test('2 players on one keyboard: P1 (WASD) and P2 (arrows) both move and shoot', async () => {
  const page = await open({ width: 1280, height: 720 }, '?seed=4&nocount=1'); await page.click('#p2'); await page.waitForFunction(() => window.__splat.running);
  const p0 = await page.evaluate(() => ({ ...__splat.st.ps.map(p => ({ x: p.x, z: p.z, ink: p.ink }))[0], q: __splat.st.ps.map(p => ({ x: p.x, z: p.z, ink: p.ink }))[1] }));
  await page.keyboard.down('KeyD'); await page.keyboard.down('ArrowLeft'); await page.keyboard.down('Space'); await page.keyboard.down('Enter'); await page.waitForTimeout(500); for (const k of ['KeyD', 'ArrowLeft', 'Space', 'Enter']) await page.keyboard.up(k);
  const now = await page.evaluate(() => __splat.st.ps.map(p => ({ x: p.x, z: p.z, ink: p.ink })));
  assert.ok(now[0].x > p0.x + 1, 'P1 moved right'); assert.ok(now[1].x < p0.q.x - 1, 'P2 moved left'); assert.ok(now[0].ink < 100 && now[1].ink < 100, 'both spent ink'); assert.equal(await page.evaluate(() => __splat.st.ps.filter(p => !p.bot).length), 2); assert.deepEqual(page.errs, []); await page.close();
});
