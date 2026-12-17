// Round 4: shoves are a regular part of a match (sim stat), dash rules, and the browser shove effect + toast.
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
const P1 = path.join(ROOT, 'crumble/previews/preview1');
const { createGame, step, hash, mulberry32, key, DASH_CD, CRACK } = await import(path.join(P1, 'sim.js'));
const { botAction } = await import(path.join(P1, 'ai.js'));

test('sim stat: 8-bot matches average >= 1 push and >= 70% have at least one', () => {
  let tot = 0, hit = 0; const N = 40;
  for (let seed = 1; seed <= N; seed++) {
    const s = createGame({ players: 8 }), rnd = mulberry32(seed * 7919); let n = 0;
    while (!s.over) { step(s, s.players.map(p => p.alive ? botAction(s, p.id, rnd, 0.07) : null)); for (const e of s.events) if (e.t === 'push') { n++; assert.ok(e.by !== e.id); } }
    tot += n; if (n) hit++;
  }
  console.log(`pushes/match ${(tot / N).toFixed(2)}, matches with a push ${hit}/${N}`);
  assert.ok(tot / N >= 1, 'avg pushes'); assert.ok(hit / N >= 0.7, 'share of matches');
});

test('dash: pushes a rival on the second tile off the edge, moves 2 tiles otherwise, respects cooldown', () => {
  const s = createGame({ players: 2 }); const [a, b] = s.players;
  a.q = 4; a.r = -1; a.dir = 0; b.q = 5; b.r = -1; b.dir = 0;   // b steps E onto the rim (6,-1); a's normal step takes (5,-1), the dash lands on (6,-1)
  s.tiles.get('4,-1').life = CRACK;
  step(s, [6, 0]);
  assert.ok(s.events.some(e => e.t === 'push' && e.id === 1 && e.by === 0), 'dash push event');
  assert.ok(s.events.some(e => e.t === 'fall' && e.id === 1), 'victim shoved off the rim falls');
  assert.equal(a.cd, DASH_CD);
  const u = createGame({ players: 2 }); u.players[0].q = -3; u.players[0].r = 0; u.players[0].dir = 0; u.players[1].q = 3; u.players[1].r = 0; u.players[1].dir = 3;
  step(u, [6, 3]); assert.equal(u.players[0].q, -1, 'dash covers 2 tiles');
  step(u, [6, 3]); assert.equal(u.players[0].q, 0, 'dash on cooldown acts as a normal step');
  const h = hash(u); const w = structuredClone(u); w.tiles = new Map(u.tiles); assert.equal(hash(w), h);
});

let server, base, browser, OUT;
before(async () => {
  OUT = fs.mkdtempSync(path.join(os.tmpdir(), 'crumble-shove-'));
  execSync(`sh "${ROOT}/crumble/build-preview.sh" "${OUT}"`, { stdio: 'ignore' });
  const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.txt': 'text/plain' };
  server = http.createServer((req, res) => { let u = decodeURIComponent(new URL(req.url, 'http://x').pathname); if (u.endsWith('/')) u += 'index.html'; const f = path.join(OUT, u); fs.readFile(f, (e, b) => { if (e) { res.writeHead(404).end(); return; } res.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }); res.end(b); }); });
  await new Promise(r => server.listen(0, '127.0.0.1', r)); base = `http://127.0.0.1:${server.address().port}`;
  const roots = [process.env.NODE_PATH, execSync('npm root -g', { encoding: 'utf8' }).trim()].filter(Boolean);
  let pw; for (const r of roots) { try { pw = createRequire(path.join(r, 'x.js'))('playwright'); break; } catch { } } pw ??= createRequire(import.meta.url)('playwright');
  browser = await pw.chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
});
after(async () => { await browser?.close(); server?.close(); if (OUT) fs.rmSync(OUT, { recursive: true, force: true }); });

test('browser: shoving shows a puff ring and a SHOVE! toast, dash button works, no console errors', async () => {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } }); const page = await ctx.newPage(); const errs = [];
  page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await page.goto(base + '/?tick=200&autostart=1&n=8');
  await page.waitForFunction(() => window.__crumble.mode === 'play', null, { timeout: 10000 });
  assert.equal(await page.locator('#dash').isVisible(), true);
  await page.evaluate(() => window.__crumble.fx({ id: 1, by: 0 }));
  assert.equal(await page.evaluate(() => window.__crumble.puffCount() > 0), true, 'puff ring');
  assert.equal(await page.evaluate(() => window.__crumble.toastText()), 'SHOVE!');
  assert.equal(await page.isVisible('#toast'), true);
  await page.evaluate(() => { const c = window.__crumble; c.sim.players[0].cd = 0; c.dash(); });
  await page.waitForTimeout(600);
  assert.ok(await page.evaluate(() => window.__crumble.sim.players[0].cd > 0 || !window.__crumble.sim.players[0].alive), 'dash was used');
    assert.deepEqual(errs, []); await ctx.close();
});

test('sfx: a dash sound exists and is safe to call before audio is unlocked', async () => {
  const { sfx } = await import(path.join(P1, 'sfx.js'));
  assert.equal(typeof sfx.dash, 'function'); assert.doesNotThrow(() => sfx.dash());
});

test('browser: the last player count and bot level are remembered after a reload', async () => {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } }); const page = await ctx.newPage(); const errs = [];
  page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await page.goto(base + '/'); await page.click('#np button[data-n="6"]'); await page.click('#df button[data-m="0.01"]');
  await page.reload(); await page.waitForTimeout(400);
  assert.equal(await page.evaluate(() => document.querySelector('#np button.sel').dataset.n), '6'); assert.equal(await page.evaluate(() => document.querySelector('#df button.sel').dataset.m), '0.01');
  assert.deepEqual(errs, []); await ctx.close();
});

test('browser: the result remembers your longest survival (first run silent, lower says best N, higher says new best)', async () => {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } }); const page = await ctx.newPage(); const errs = [];
  page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await page.goto(base + '/'); const r = await page.evaluate(() => { localStorage.removeItem('crumble:bestlast'); const c = window.__crumble; return [c.bestLasted(10), c.bestLasted(4), c.bestLasted(15)]; });
  assert.equal(r[0], ''); assert.equal(r[1], ' · best 10'); assert.equal(r[2], ' · new best! (was 10)'); assert.deepEqual(errs, []); await ctx.close();
});

test('browser: one R press only asks, a second R within 2 s restarts the match', async () => {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } }); const page = await ctx.newPage(); const errs = [];
  page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await page.goto(base + '/?tick=200&autostart=1&n=8'); await page.waitForFunction(() => window.__crumble.mode === 'play', null, { timeout: 10000 });
  const id0 = await page.evaluate(() => window.__crumble.matchId()); await page.keyboard.press('r'); await page.waitForTimeout(150);
  assert.equal(await page.evaluate(() => window.__crumble.matchId()), id0, 'one press does not restart'); assert.match(await page.evaluate(() => window.__crumble.toastText()), /again/);
  await page.keyboard.press('r'); await page.waitForTimeout(300); assert.ok(await page.evaluate(() => window.__crumble.matchId()) > id0, 'second press restarts');
  assert.deepEqual(errs, []); await ctx.close();
});

test('browser: P pauses the match (the tick counter stands still) and P resumes it', async () => {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } }); const page = await ctx.newPage(); const errs = [];
  page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await page.goto(base + '/?tick=150&autostart=1&n=8'); await page.waitForFunction(() => window.__crumble.mode === 'play' && window.__crumble.sim.tick > 1, null, { timeout: 10000 });
  await page.keyboard.press('p'); await page.waitForTimeout(100); const t1 = await page.evaluate(() => window.__crumble.sim.tick); await page.waitForTimeout(900);
  const t2 = await page.evaluate(() => window.__crumble.sim.tick); assert.equal(t2, t1, 'frozen while paused'); assert.equal(await page.evaluate(() => window.__crumble.paused), true);
  await page.keyboard.press('p'); await page.waitForTimeout(900); assert.ok(await page.evaluate(() => window.__crumble.sim.tick) > t2, 'running again'); assert.deepEqual(errs, []); await ctx.close();
});

test('browser: the match record counts wins and matches on this device', async () => {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } }); const page = await ctx.newPage(); const errs = [];
  page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await page.goto(base + '/'); const t = await page.evaluate(() => { localStorage.removeItem('crumble:rec'); const c = window.__crumble; return [c.recordText(false), c.recordText(true), c.recordText(true)]; });
  assert.equal(t[0], 'Matches: 0 wins in 1'); assert.equal(t[1], 'Matches: 1 win in 2'); assert.equal(t[2], 'Matches: 2 wins in 3'); assert.deepEqual(errs, []); await ctx.close();
});

test('browser: the result names who shoved you off (only when a push was in your last 3 moves)', async () => {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } }); const page = await ctx.newPage(); const errs = [];
  page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await page.goto(base + '/?tick=200&autostart=1&n=8'); await page.waitForFunction(() => window.__crumble.mode === 'play', null, { timeout: 10000 });
  const r = await page.evaluate(() => { const c = window.__crumble, lp = c.lastPush(), fake = { alive: false, out: 10 }; for (const k of Object.keys(lp)) delete lp[k];
    const none = c.shovedBy(fake); lp[0] = { by: 3, tick: 9 }; const yes = c.shovedBy(fake); lp[0] = { by: 3, tick: 2 }; const old = c.shovedBy(fake); lp[0] = { by: -1, tick: 9 }; const fall = c.shovedBy(fake); return { none, yes, old, fall }; });
  assert.equal(r.none, ''); assert.match(r.yes, /shoved off by \w+/); assert.equal(r.old, ''); assert.equal(r.fall, ''); assert.deepEqual(errs, []); await ctx.close();
});
test('browser: Enter on the result screen starts another match', async () => {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } }); const page = await ctx.newPage(); const errs = [];
  page.on('pageerror', e => errs.push(e.message));
  await page.goto(base + '/?tick=200&autostart=1&n=8'); await page.waitForFunction(() => window.__crumble.mode === 'play', null, { timeout: 10000 });
  await page.evaluate(() => { document.getElementById('res').style.display = 'flex'; }); await page.keyboard.press('Enter'); await page.waitForTimeout(400);
  assert.equal(await page.evaluate(() => document.getElementById('res').style.display), 'none'); assert.deepEqual(errs, []); await ctx.close();
});
