// Generic smoke for every games/<name>: loads clean, each mode starts and plays a few seconds with random input, no errors. SHOTS=dir saves screenshots. Needs `sh games/build.sh` first.
import test from 'node:test'; import assert from 'node:assert/strict';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
import { createRequire } from 'node:module'; import { execSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const { chromium } = createRequire(path.join(execSync('npm root -g', { encoding: 'utf8' }).trim(), 'x.js'))('playwright');
const server = http.createServer((q, r) => { let f = path.join(ROOT, 'depth-arcade', decodeURIComponent(new URL(q.url, 'http://x').pathname)); if (f.endsWith('/')) f += 'index.html'; fs.readFile(f, (e, b) => e ? r.writeHead(404).end() : r.writeHead(200, { 'content-type': f.endsWith('.html') ? 'text/html' : 'text/javascript' }).end(b)); });
await new Promise(r => server.listen(0, '127.0.0.1', r)); const base = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch(); test.after(async () => { await browser.close(); server.close(); });
const SHOTS = process.env.SHOTS, ONLY = (process.env.ONLY || '').split(',').filter(Boolean);
const games = fs.readdirSync(path.join(ROOT, 'games')).filter(n => fs.existsSync(path.join(ROOT, 'games', n, 'meta.json')) && (!ONLY.length || ONLY.includes(n)));
const KEYS = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space', 'KeyA', 'KeyD', 'KeyW', 'KeyS', 'KeyF', 'KeyJ', 'KeyK', 'KeyD', 'KeyG', 'KeyH'];
for (const n of games) {
  const modes = JSON.parse(fs.readFileSync(path.join(ROOT, 'games', n, 'meta.json'), 'utf8')).modes;
  for (const m of modes) test(`${n}: mode "${m.id}" starts, plays 3 s with random input, no errors`, async () => {
    const page = await browser.newPage({ viewport: { width: 1100, height: 640 } }); const errs = []; page.on('pageerror', e => errs.push(String(e))); page.on('console', x => x.type() === 'error' && errs.push(x.text()));
    await page.goto(`${base}/${n}/preview1/?seed=5`); await page.waitForFunction(() => window.__g);
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/${n}-menu.png` });
    await page.evaluate(id => window.__g.start(id), m.id); assert.equal(await page.evaluate(() => window.__g.running), true);
    for (let i = 0; i < 30; i++) { const k = KEYS[(i * 7 + 3) % KEYS.length]; await page.keyboard.down(k); await page.mouse.click(300 + (i * 53) % 400, 200 + (i * 31) % 200); await page.waitForTimeout(60); await page.keyboard.up(k); await page.waitForTimeout(40); }
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/${n}-${m.id}.png` });
    await page.evaluate(() => window.__g.setSpeed(30)); await page.waitForTimeout(1500);
    assert.deepEqual(errs, []); await page.close();
  });
}
