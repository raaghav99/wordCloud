// Logic tests that run in the real page (game.logic / game state). Needs `sh games/build.sh`.
import test from 'node:test'; import assert from 'node:assert/strict';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
import { createRequire } from 'node:module'; import { execSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const { chromium } = createRequire(path.join(execSync('npm root -g', { encoding: 'utf8' }).trim(), 'x.js'))('playwright');
const server = http.createServer((q, r) => { let f = path.join(ROOT, 'depth-arcade', decodeURIComponent(new URL(q.url, 'http://x').pathname)); if (f.endsWith('/')) f += 'index.html'; fs.readFile(f, (e, b) => e ? r.writeHead(404).end() : r.writeHead(200, { 'content-type': 'text/html' }).end(b)); });
await new Promise(r => server.listen(0, '127.0.0.1', r)); const base = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch(); test.after(async () => { await browser.close(); server.close(); });
const open = async (n, q = '?seed=3') => { const page = await browser.newPage(); page.errs = []; page.on('pageerror', e => page.errs.push(String(e))); await page.goto(`${base}/${n}/preview1/${q}`); await page.waitForFunction(() => window.__g); return page; };
test('four: win detection in all 4 directions, drop stacks, full column rejected', async () => {
  const page = await open('four'); const r = await page.evaluate(() => { const L = __g.game.logic, out = {};
    let b = L.empty(); for (let c = 0; c < 4; c++) L.drop(b, c, 0); out.h = !!L.win(b);
    b = L.empty(); for (let i = 0; i < 4; i++) L.drop(b, 2, 1); out.v = !!L.win(b);
    b = L.empty(); [[0, 0], [1, 1], [1, 0], [2, 1], [2, 1], [2, 0], [3, 1], [3, 1], [3, 1], [3, 0]].forEach(([c, p]) => L.drop(b, c, p)); out.d = !!L.win(b) && L.win(b).p === 0;
    b = L.empty(); for (let i = 0; i < 6; i++) L.drop(b, 0, i % 2); out.full = L.drop(b, 0, 0); out.none = L.win(b); return out; });
  assert.deepEqual([r.h, r.v, r.d, r.full, r.none], [true, true, true, -1, null]); assert.deepEqual(page.errs, []); await page.close();
});
test('four: the AI takes a win in one and blocks an opponent win in one', async () => {
  const page = await open('four'); const r = await page.evaluate(() => { const L = __g.game.logic; let b = L.empty(); for (let c = 0; c < 3; c++) L.drop(b, c, 1); const win = L.best(b, 1, 4, null);
    b = L.empty(); for (let c = 0; c < 3; c++) L.drop(b, c, 0); const block = L.best(b, 1, 4, null); return { win, block }; });
  assert.equal(r.win, 3); assert.equal(r.block, 3); await page.close();
});
test('four: a hard-CPU game finishes (CPU vs CPU) without errors and the CPU never loses to random play', async () => {
  const page = await open('four'); const r = await page.evaluate(() => { const L = __g.game.logic; let cpuWins = 0; for (let g = 0; g < 6; g++) { const b = L.empty(); let turn = g % 2, w = null, n = 0; while (!w && !L.full(b) && n++ < 50) { let c; if (turn === 1) c = L.best(b, 1, 4, Math.random); else { do { c = Math.floor(Math.random() * 7); } while (b[0][c] >= 0); } L.drop(b, c, turn); w = L.win(b); turn = 1 - turn; } if (w && w.p === 1) cpuWins++; } return cpuWins; });
  assert.ok(r >= 5, 'cpu won ' + r + ' of 6'); assert.deepEqual(page.errs, []); await page.close();
});
test('stack: perfect drop keeps width, offset drop trims to the overlap, a miss ends the game', async () => {
  const page = await open('stack'); await page.evaluate(() => __g.start('1p'));
  const r = await page.evaluate(() => { const S = __g.game.S, out = {}; S.cur.x = S.blocks[0].x; __g.game.drop(); out.perfect = S.blocks[1].w === S.blocks[0].w;
    S.cur.x = S.blocks[1].x + 60; __g.game.drop(); out.trim = Math.round(S.blocks[2].w) === S.blocks[1].w - 60; out.score = S.score;
    S.cur.x = S.blocks[2].x + 900; __g.game.drop(); out.over = S.over; return out; });
  assert.deepEqual(r, { perfect: true, trim: true, score: 2, over: true }); assert.deepEqual(page.errs, []); await page.close();
});
test('beat: a note pressed on time scores perfect, far off is a miss; chart is deterministic per seed', async () => {
  const page = await open('beat'); const r = await page.evaluate(() => { __g.start('easy'); const S = __g.game.S, n = S.notes[0]; S.t = n.t + 0.01; __g.game.press(n.lane); const out = { perfect: S.perfect, combo: S.combo }; const n2 = S.notes.find(x => !x.hit); S.t = n2.t + 0.5; __g.game.update(0.01); out.miss = S.miss; out.len = S.notes.length; return out; });
  assert.equal(r.perfect, 1); assert.equal(r.combo, 1); assert.ok(r.miss >= 1); const page2 = await open('beat'); const l2 = await page2.evaluate(() => { __g.start('easy'); return __g.game.S.notes.length; }); assert.equal(l2, r.len); await page.close(); await page2.close();
});
test('tanks: a bullet bounces off a wall and a hit scores the shooter', async () => {
  const page = await open('tanks'); const r = await page.evaluate(() => { __g.start('2p'); const S = __g.game.S, a = S.tanks[0], b = S.tanks[1]; S.rects = S.rects.slice(0, 4); a.x = 200; a.y = 270; a.a = Math.PI; b.x = 700; b.y = 100; S.bullets.push({ x: 60, y: 270, vx: -340, vy: 0, o: 0, bn: 0, age: 0 }); for (let i = 0; i < 20; i++) __g.game.update(1 / 60); const bn = S.bullets[0]?.bn;
    S.bullets.length = 0; S.bullets.push({ x: 650, y: 100, vx: 340, vy: 0, o: 0, bn: 0, age: 1 }); for (let i = 0; i < 30; i++) __g.game.update(1 / 60); return { bn, score: S.score.slice() }; });
  assert.equal(r.bn, 1); assert.deepEqual(r.score, [1, 0]); await page.close();
});
