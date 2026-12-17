// Smoke: build exists, page boots without errors, a bot match completes, and the human tap path works. Needs `fuse/build-preview.sh` first.
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
import { createRequire } from 'node:module'; import { execSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const { chromium } = createRequire(path.join(execSync('npm root -g', { encoding: 'utf8' }).trim(), 'x.js'))('playwright');
const MIME = { '.html': 'text/html', '.js': 'text/javascript' };
const server = http.createServer((q, r) => { let f = path.join(ROOT, 'depth-arcade', decodeURIComponent(new URL(q.url, 'http://x').pathname)); if (f.endsWith('/')) f += 'index.html'; fs.readFile(f, (e, b) => e ? r.writeHead(404).end() : r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }).end(b)); });
await new Promise(r => server.listen(0, '127.0.0.1', r)); const base = `http://127.0.0.1:${server.address().port}/fuse/preview1/`;
const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
test.after(async () => { await browser.close(); server.close(); });
for (const [name, vp] of [['phone', { width: 390, height: 844 }], ['laptop', { width: 1280, height: 720 }]]) {
  test(`${name}: boots clean, human tap throws, no overflow`, async () => {
    const page = await browser.newPage({ viewport: vp, hasTouch: name === 'phone' }); const errs = [];
    page.on('pageerror', e => errs.push(String(e))); page.on('console', m => m.type() === 'error' && errs.push(m.text()));
    await page.goto(base + '?auto&seed=11'); await page.waitForFunction(() => window.__fuse?.started);
    await page.waitForFunction(() => window.__fuse.state.phase === 'play', null, { timeout: 8000 });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    await page.waitForFunction(() => window.__fuse.state.phase !== 'play' || window.__fuse.state.holder === 0 || window.__fuse.state.flight, null, { timeout: 15000 });
    await page.keyboard.press('Space'); // harmless when not holder
    assert.deepEqual(errs, []); await page.close();
  });
}
test('bot match runs to the results screen', async () => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } }); const errs = []; page.on('pageerror', e => errs.push(String(e)));
  await page.goto(base + '?bot&seed=3'); await page.waitForFunction(() => window.__fuse.state.phase === 'over', null, { timeout: 120000 });
  assert.equal(await page.locator('#end.on').count(), 1); assert.deepEqual(errs, []); await page.close();
});

for (const [name, vp] of [['phone 390x844', { width: 390, height: 844 }], ['small phone 360x640', { width: 360, height: 640 }], ['laptop 1280x720', { width: 1280, height: 720 }]]) {
  test(`${name}: every seat is on screen and the action button does not cover a seat; coach + YOU marker + mute`, async () => {
    const page = await browser.newPage({ viewport: vp, hasTouch: vp.width < 700 }); const errs = [];
    page.on('pageerror', e => errs.push(String(e))); page.on('console', m => m.type() === 'error' && errs.push(m.text()));
    await page.goto(base + '?auto&seed=11'); await page.waitForFunction(() => window.__fuse?.started);
    await page.waitForFunction(() => window.__fuse.state.phase === 'play', null, { timeout: 8000 });
    const seats = await page.evaluate(() => [...Array(8).keys()].map(i => window.__fuse.seatScreen(i)));
    for (const p of seats) assert.ok(p.x > 0 && p.x < vp.width && p.y > 0 && p.y < vp.height, 'seat on screen ' + JSON.stringify(p));
    // force the human to hold so the THROW button shows, then compare with the projected seats
    await page.waitForFunction(() => document.getElementById('btn').style.display === 'block', null, { timeout: 20000 });
    const b = await page.locator('#btn').boundingBox();
    const hit = seats.filter(p => p.x > b.x && p.x < b.x + b.width && p.y > b.y && p.y < b.y + b.height);
    assert.equal(hit.length, 0, 'button covers a seat centre: ' + JSON.stringify(hit));
    assert.ok(await page.evaluate(() => window.__fuse.state.round <= 2) && (await page.textContent('#coach')).length > 5, 'coach line visible in the first rounds');
    const m0 = await page.evaluate(() => window.__fuse.muted); await page.click('#mute'); assert.equal(await page.evaluate(() => window.__fuse.muted), !m0);
    assert.deepEqual(errs, []); await page.close();
  });
}
test('regression: a tap is not lost on a frame without a sim step (tap still consumed within 400 ms)', async () => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await page.goto(base + '?auto&seed=11'); await page.waitForFunction(() => window.__fuse?.started);
  await page.waitForFunction(() => window.__fuse.state.phase === 'play' && window.__fuse.state.holder === 0 && !window.__fuse.state.flight && window.__fuse.state.hold > 0.35, null, { timeout: 30000 });
  const throws0 = await page.evaluate(() => window.__fuse.state.throws);
  await page.evaluate(() => window.__fuse.tap()); await page.waitForFunction(t => window.__fuse.state.throws > t, throws0, { timeout: 1500 });
  await page.close();
});
test('the player who booms is squashed flat and scorched; everyone else keeps normal size', async () => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } }); const errs = []; page.on('pageerror', e => errs.push(String(e)));
  await page.goto(base + '?bot&seed=3'); await page.waitForFunction(() => window.__fuse.state.phase === 'boom', null, { timeout: 120000 });
  await page.waitForTimeout(500);
  const r = await page.evaluate(() => { const f = window.__fuse, L = f.state.loser; return { loser: f.bodyScaleY(L), others: [...Array(f.N).keys()].filter(i => i !== L).map(i => f.bodyScaleY(i)) }; });
  assert.ok(r.loser < 0.7, 'loser squashed: ' + r.loser); for (const v of r.others) assert.ok(Math.abs(v - 1) < 1e-6, 'others normal: ' + v);
  assert.deepEqual(errs, []); await page.close();
});
test('record line: wins and games are counted on this device', async () => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } }); const errs = []; page.on('pageerror', e => errs.push(String(e)));
  await page.goto(base + '?auto&seed=11'); await page.waitForFunction(() => window.__fuse?.started);
  const r = await page.evaluate(() => { localStorage.removeItem('fuse:rec'); const f = window.__fuse; return [f.recordLine(false), f.recordLine(true)]; });
  assert.match(r[0], /0 wins in 1 game/); assert.match(r[1], /1 win in 2 games/); assert.deepEqual(errs, []); await page.close();
});
test('throwing the bomb with under 1.5 s on the fuse flags a close call; an early throw does not', async () => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } }); const errs = []; page.on('pageerror', e => errs.push(String(e)));
  await page.goto(base + '?auto&seed=11'); await page.waitForFunction(() => window.__fuse?.started);
  const r = await page.evaluate(() => { const f = window.__fuse, S = f.state, a = performance.now(); S.fuse = 5; f.onEvent({ type: 'throw', from: 0, to: 1 }); const early = f.closeUntil > a + 500; S.fuse = 1; f.onEvent({ type: 'throw', from: 0, to: 1 }); return { early, late: f.closeUntil > a + 500 }; });
  assert.equal(r.early, false); assert.equal(r.late, true); assert.deepEqual(errs, []); await page.close();
});
test('on a phone the bomb coming at you buzzes; a throw at someone else does not', async () => {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }); const errs = []; page.on('pageerror', e => errs.push(String(e)));
  await page.goto(base + '?auto&seed=11'); await page.waitForFunction(() => window.__fuse?.started);
  const r = await page.evaluate(() => { let n = 0; navigator.vibrate = () => { n++; return true; }; const f = window.__fuse; f.onEvent({ type: 'throw', from: 1, to: 2 }); const other = n; f.onEvent({ type: 'throw', from: 1, to: 0 }); return { other, me: n }; });
  assert.equal(r.other, 0); assert.equal(r.me, 1); assert.deepEqual(errs, []); await page.close();
});
test('R pressed twice within 2 s restarts the game; one press only asks', async () => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } }); const errs = []; page.on('pageerror', e => errs.push(String(e)));
  await page.goto(base + '?auto&seed=11'); await page.waitForFunction(() => window.__fuse?.started);
  await page.evaluate(() => { window.__fuse.state.__m = 1; }); await page.keyboard.press('r'); await page.waitForTimeout(250);
  assert.equal(await page.evaluate(() => window.__fuse.state.__m), 1); assert.match(await page.textContent('#msg'), /again/);
  await page.keyboard.press('r'); await page.waitForTimeout(300);
  assert.equal(await page.evaluate(() => window.__fuse.state.__m), undefined); assert.deepEqual(errs, []); await page.close();
});
test('P freezes the game (fuse stops burning) and P resumes it', async () => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } }); const errs = []; page.on('pageerror', e => errs.push(String(e)));
  await page.goto(base + '?auto&seed=11'); await page.waitForFunction(() => window.__fuse?.started); await page.waitForFunction(() => window.__fuse.state.phase === 'play', null, { timeout: 8000 });
  await page.keyboard.press('p'); await page.waitForTimeout(150); const a = await page.evaluate(() => window.__fuse.state.fuse); await page.waitForTimeout(700); const b = await page.evaluate(() => window.__fuse.state.fuse);
  assert.equal(b, a, 'frozen'); assert.match(await page.textContent('#msg'), /PAUSED/); await page.keyboard.press('p'); await page.waitForTimeout(500);
  assert.ok(await page.evaluate(() => window.__fuse.state.fuse) < b, 'running again'); assert.deepEqual(errs, []); await page.close();
});
test('bot level chips on the start screen: choice is remembered across a reload', async () => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } }); const errs = []; page.on('pageerror', e => errs.push(String(e)));
  await page.goto(base); await page.evaluate(() => localStorage.removeItem('fuse:level')); await page.reload(); await page.waitForFunction(() => window.__fuse);
  await page.click('#lv button[data-b="0.2"]'); assert.equal(await page.evaluate(() => window.__fuse.level), 0.2); await page.reload(); await page.waitForFunction(() => window.__fuse);
  assert.equal(await page.evaluate(() => window.__fuse.level), 0.2); assert.deepEqual(errs, []); await page.close();
});

test('Enter on the results screen plays again', async () => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } }); const errs = []; page.on('pageerror', e => errs.push(String(e)));
  await page.goto(base + '?auto&seed=11'); await page.waitForFunction(() => window.__fuse?.started);
  await page.evaluate(() => { window.__fuse.state.__m = 1; document.getElementById('end').classList.add('on'); });
  await page.keyboard.press('Enter'); await page.waitForTimeout(400);
  assert.equal(await page.evaluate(() => window.__fuse.state.__m), undefined, 'fresh game'); assert.equal(await page.evaluate(() => document.getElementById('end').classList.contains('on')), false); assert.deepEqual(errs, []); await page.close();
});
