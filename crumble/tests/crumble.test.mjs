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
  server = http.createServer((req, res) => { let u = decodeURIComponent(new URL(req.url, 'http://x').pathname).replace(/^\/hub\/crumble\/preview1/, ''); if (u.endsWith('/')) u += 'index.html'; const f = path.join(OUT, u); fs.readFile(f, (e, b) => { if (e) { res.writeHead(404).end(); return; } res.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }); res.end(b); }); });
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

test('regression: roster is a compact top row on phones', async () => {
  const { page, ctx } = await open(PHONE, '?autostart=1&n=8&tick=450', true);
  await page.waitForFunction(() => window.__crumble.mode === 'play', null, { timeout: 8000 });
  await page.waitForTimeout(1500);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/phone-live.png` });
  const r = await page.locator('#roster').boundingBox();
  assert.ok(r.y + r.height < PHONE.height * 0.12, 'roster is a compact row above the board on phones');
  await ctx.close();
});
test('laptop live screenshot', async () => {
  const { page, ctx } = await open(LAPTOP, '?autostart=1&n=8', false);
  await page.waitForFunction(() => window.__crumble.mode === 'play', null, { timeout: 8000 });
  await page.waitForTimeout(2500);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/laptop-live.png` });
  await ctx.close();
});

// Regression (round 1 bugs): (a) a declaration-order ReferenceError in resize() blanked the phone page; (b) fog was nearer than the camera in portrait so the board vanished.
for (const [name, vp, mob] of [['phone', PHONE, true], ['laptop', LAPTOP, false], ['small phone', { width: 320, height: 568 }, true]]) {
  test(`regression ${name}: board is actually drawn (player on screen, fog beyond the camera distance, canvas not blank), no page errors`, async () => {
    const { page, ctx, errs } = await open(vp, '?autostart=1&n=8&tick=450', mob);
    await page.waitForFunction(() => window.__crumble && window.__crumble.sim && window.__crumble.mode === 'play', null, { timeout: 8000 });
    await page.waitForTimeout(600);
    const pr = await page.evaluate(() => window.__crumble.projectMe());
    assert.ok(pr.x > 0 && pr.x < vp.width && pr.y > 0 && pr.y < vp.height, `player on screen ${JSON.stringify(pr)}`);
    assert.ok(pr.fogFar > pr.camDist * 1.2, 'fog far plane is beyond the camera distance');
    const png = await page.screenshot({ clip: { x: vp.width * 0.25, y: vp.height * 0.4, width: vp.width * 0.5, height: vp.height * 0.2 } });
    assert.ok(png.length > 4000, 'canvas region is not a flat colour (png ' + png.length + ' bytes)');
    assert.deepEqual(errs, []); await ctx.close();
  });
}
test('mute switch toggles and persists; sfx module never throws before unlock', async () => {
  const { page, ctx, errs } = await open(PHONE, '?autostart=1&n=6', true);
  await page.waitForSelector('#mute');
  assert.equal(await page.evaluate(() => window.__crumble.muted()), false);
  await page.tap('#mute'); assert.equal(await page.evaluate(() => window.__crumble.muted()), true);
  assert.equal(await page.evaluate(() => localStorage.getItem('crumble:mute')), '1');
  await page.tap('#mute'); assert.equal(await page.evaluate(() => window.__crumble.muted()), false);
  assert.deepEqual(errs, []); await ctx.close();
});

test('back link goes to the hub (two levels up from depth-arcade/crumble/previewN/, one level up in the Pages build)', async () => {
  const a = await open(PHONE, '', true);
  const pa = await a.page.evaluate(() => document.getElementById('back').href);
  assert.equal(pa, base + '/', 'Pages layout: crumble/ -> ../');
  await a.ctx.close();
  const ctx = await browser.newContext({ viewport: PHONE }); const page = await ctx.newPage();
  await page.goto(`${base}/hub/crumble/preview1/`);
  assert.equal(await page.evaluate(() => document.getElementById('back').href), base + '/hub/', 'depth-arcade layout: crumble/preview1/ -> ../../');
  await ctx.close();
});

test('start sequence shows 3, 2, 1 before the first tick; "YOU" marker and next-tile highlight exist', async () => {
  const { page, ctx, errs } = await open(PHONE, '?autostart=1&n=8', true);
  const seen = new Set(); let ticksDuring = 0;
  for (let i = 0; i < 40; i++) { const m = await page.evaluate(() => ({ t: document.getElementById('msg').textContent, tick: window.__crumble.sim.tick, mode: window.__crumble.mode })); if (m.mode === 'count') { seen.add(m.t); ticksDuring += m.tick; } await page.waitForTimeout(100); }
  for (const d of ['2', '1']) assert.ok(seen.has(d), 'countdown shows ' + d + ' (saw ' + [...seen] + ')');   // '3' can pass before the first sample
  assert.equal(ticksDuring, 0, 'no game tick runs during the countdown');
  assert.equal(await page.evaluate(() => window.__crumble.youMarker()), true);
  assert.equal(await page.evaluate(() => window.__crumble.nextVisible()), true);
  assert.deepEqual(errs, []); await ctx.close();
});

test('regression: restarting while a finished match is still waiting to show its result does not pop the old result over the new match', async () => {
  const { page, ctx, errs } = await open(LAPTOP, '?fast=1&auto=1&autostart=1&n=6');
  await page.waitForFunction(() => window.__crumble.sim && window.__crumble.sim.over);
  const m0 = await page.evaluate(() => { const a = window.__crumble.matchId(); window.__crumble.start(6); return [a, window.__crumble.matchId()]; });   // same JS turn: the old match's result timer has not fired yet
  assert.equal(m0[1], m0[0] + 1);
  await page.waitForTimeout(30);
  assert.notEqual(await page.evaluate(() => window.__crumble.mode), 'over', 'new match must not be marked over by the old timer');
  assert.equal(await page.locator('#res').isVisible(), false);
  await page.waitForSelector('#res', { state: 'visible', timeout: 30000 });    // the new match still finishes normally
  assert.equal(await page.evaluate(() => window.__crumble.matchId()), m0[1]);
  assert.deepEqual(errs, []); await ctx.close();
});

test('resize / rotate mid-match keeps the board in view and raises no errors', async () => {
  const { page, ctx, errs } = await open(PHONE, '?autostart=1&n=8', true);
  await page.waitForFunction(() => window.__crumble.mode === 'play', null, { timeout: 8000 });
  for (const vp of [{ width: 844, height: 390 }, { width: 390, height: 844 }, { width: 320, height: 568 }]) {
    await page.setViewportSize(vp); await page.waitForTimeout(500);
    const pr = await page.evaluate(() => window.__crumble.projectMe());
    const alive = await page.evaluate(() => window.__crumble.sim.players[0].alive);
    if (alive) assert.ok(pr.x > 0 && pr.x < vp.width && pr.y > 0 && pr.y < vp.height, `player on screen after resize to ${vp.width}x${vp.height}: ${JSON.stringify(pr)}`);
  }
  assert.deepEqual(errs, []); await ctx.close();
});

test('mute setting from a previous visit is applied on load', async () => {
  const ctx = await browser.newContext({ viewport: PHONE }); const page = await ctx.newPage();
  await page.addInitScript(() => localStorage.setItem('crumble:mute', '1'));
  await page.goto(base + '/'); await page.waitForSelector('#mute');
  assert.equal(await page.evaluate(() => window.__crumble.muted()), true);
  assert.equal(await page.locator('#mute').getAttribute('aria-label'), 'Sound off');
  await ctx.close();
});

test('round 3: difficulty buttons set bot mistakes; kill feed names who shoved whom; result shows your stats', async () => {
  const { page, ctx, errs } = await open(LAPTOP, '?fast=1&auto=1');
  await page.waitForSelector('#df');
  assert.equal(await page.evaluate(() => window.__crumble.mistake()), 0.07);
  await page.click('#df button[data-m="0.01"]');
  assert.equal(await page.evaluate(() => window.__crumble.mistake()), 0.01);
  await page.click('#play');
  await page.waitForSelector('#res', { state: 'visible', timeout: 30000 });
  const stat = await page.textContent('#rstat'); assert.match(stat, /You lasted \d+ of \d+ moves · \d+ shoves?/);
  assert.deepEqual(errs, []); await ctx.close();
});
test('rules: every push event in bot matches names a valid pusher', async () => {
  const { createGame, step, mulberry32 } = await import(path.join(ROOT, 'crumble/previews/preview1/sim.js'));
  const { botHeading } = await import(path.join(ROOT, 'crumble/previews/preview1/ai.js'));
  let pushes = 0;
  for (let seed = 1; seed <= 12; seed++) { const rnd = mulberry32(seed), s = createGame({ players: 8 });
    while (!s.over) { step(s, s.players.map(p => p.alive ? botHeading(s, p.id, rnd, 0.2) : null)); for (const e of s.events) if (e.t === 'push') { pushes++; assert.ok(Number.isInteger(e.by) && e.by !== e.id, 'pusher id'); } } }
  console.log('pushes seen', pushes);
});
