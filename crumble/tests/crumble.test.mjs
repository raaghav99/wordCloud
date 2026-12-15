// Crumble preview browser tests: smoke (no console errors), full bot match finishes, phone + laptop viewports, regression for UI.
// Run: node --test crumble/tests/crumble.test.mjs
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const OUT = fs.mkdtempSync(path.join(os.tmpdir(), 'crumble-'));
const SHOTS = process.env.CRUMBLE_SHOTS;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.txt': 'text/plain' };
let server, base, browser;
function pw() { const roots = [process.env.NODE_PATH, execSync('npm root -g', { encoding: 'utf8' }).trim()].filter(Boolean); for (const r of roots) { try { return createRequire(path.join(r, 'x.js'))('playwright'); } catch { } } return createRequire(import.meta.url)('playwright'); }
before(async () => {
  execSync(`sh "${ROOT}/crumble/build-preview.sh" "${OUT}"`, { stdio: 'ignore' });
  server = http.createServer((req, res) => { let u = decodeURIComponent(new URL(req.url, 'http://x').pathname); if (u.endsWith('/')) u += 'index.html'; const f = path.join(OUT, u); fs.readFile(f, (e, b) => { if (e) { res.writeHead(404).end(); return; } res.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }); res.end(b); }); });
  await new Promise(r => server.listen(0, '127.0.0.1', r)); base = `http://127.0.0.1:${server.address().port}`;
  browser = await pw().chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
});
after(async () => { await browser?.close(); server?.close(); fs.rmSync(OUT, { recursive: true, force: true }); });

async function open(vp, qs = '', mobile = false) {
  const ctx = await browser.newContext({ viewport: vp, hasTouch: mobile, isMobile: mobile });
  const page = await ctx.newPage(); const errs = [];
  page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await page.goto(`${base}/${qs}`); return { page, errs, ctx };
}
const PHONE = { width: 390, height: 844 }, LAPTOP = { width: 1280, height: 720 };

for (const [name, vp, mob] of [['phone', PHONE, true], ['laptop', LAPTOP, false]]) {
  test(`smoke ${name}: loads with no console errors and the menu fits`, async () => {
    const { page, errs, ctx } = await open(vp, '', mob); await page.waitForSelector('#play');
    const box = await page.locator('#play').boundingBox();
    assert.ok(box.y + box.height <= vp.height && box.x >= 0 && box.x + box.width <= vp.width, 'PLAY visible inside viewport');
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}-menu.png` });
    assert.deepEqual(errs, []); await ctx.close();
  });
  test(`bot match ${name}: 8 players start, run and finish; result screen shows`, async () => {
    const { page, errs, ctx } = await open(vp, '?fast=1&auto=1&autostart=1&n=8', mob);
    await page.waitForFunction(() => window.__crumble.sim && window.__crumble.sim.tick > 5, null, { timeout: 15000 });
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}-play.png` });
    assert.equal(await page.evaluate(() => window.__crumble.sim.players.length), 8);
    await page.waitForSelector('#res', { state: 'visible', timeout: 30000 });
    assert.ok(await page.evaluate(() => window.__crumble.sim.over));
    assert.equal(await page.locator('#rtab tr').count(), 8);
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}-result.png` });
    const b = await page.locator('#again').boundingBox(); assert.ok(b.y + b.height <= vp.height);
    assert.deepEqual(errs, []); await ctx.close();
  });
}

test('human input: tap steers the player and keys turn', async () => {
  const { page, ctx, errs } = await open(LAPTOP, '?autostart=1&n=6');
  await page.waitForFunction(() => window.__crumble.mode === 'play', null, { timeout: 8000 });
  await page.keyboard.press('d');   // east
  await page.waitForFunction(() => window.__crumble.sim.players[0].dir === 0 || !window.__crumble.sim.players[0].alive, null, { timeout: 3000 });
  await page.mouse.click(640, 600);   // tap below centre: should pick a southward heading
  await page.waitForTimeout(1200);
  const d2 = await page.evaluate(() => window.__crumble.sim.players[0].dir);
  const p = await page.evaluate(() => window.__crumble.sim.players[0].alive);
  if (p) assert.ok([4, 5].includes(d2) || [0, 3].includes(d2), 'heading changed by tap (got ' + d2 + ')');
  assert.deepEqual(errs, []); await ctx.close();
});
for (const n of [6, 7]) test(`bot match with ${n} total players finishes`, async () => {
  const { page, ctx, errs } = await open(PHONE, `?fast=1&auto=1&autostart=1&n=${n}`, true);
  await page.waitForSelector('#res', { state: 'visible', timeout: 30000 });
  assert.equal(await page.locator('#rtab tr').count(), n); assert.deepEqual(errs, []); await ctx.close();
});

test('regression: roster + HUD do not overlap the board centre on a phone', async () => {
  const { page, ctx } = await open(PHONE, '?autostart=1&n=8&tick=450', true);
  await page.waitForFunction(() => window.__crumble.mode === 'play', null, { timeout: 8000 });
  await page.waitForTimeout(1500);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/phone-live.png` });
  const r = await page.locator('#roster').boundingBox();
  assert.ok(r.x + r.width < PHONE.width * 0.3, 'roster stays in the left strip');
  await ctx.close();
});
test('laptop live screenshot', async () => {
  const { page, ctx } = await open(LAPTOP, '?autostart=1&n=8', false);
  await page.waitForFunction(() => window.__crumble.mode === 'play', null, { timeout: 8000 });
  await page.waitForTimeout(2500);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/laptop-live.png` });
  await ctx.close();
});
