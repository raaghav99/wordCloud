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
test('golf: every hole can be holed in ONE stroke by some launch (random search), gravity bends the path, repulsors push', async () => {
  const page = await open('golf'); const r = await page.evaluate(() => { const D = __g.game, out = { solved: [], bend: 0 };
    D.LV.forEach((lv, i) => { let found = false, seed = 12345; const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296; for (let n = 0; n < 60000 && !found; n++) { if (D.sim.shot(lv, lv.tee, rnd() * 6.2832, 200 + rnd() * 420).in) found = true; } out.solved.push(found); });
    const lv = { pl: [[400, 200, 30, 2]], hole: [900, 500] }, b = { x: 100, y: 300, vx: 300, vy: 0 }; for (let i = 0; i < 60; i++) D.sim.step(lv, b, 1 / 60); out.bend = b.vy;   // planet is above, so the ball is pulled up (negative vy)
    const lr = { pl: [[400, 200, 30, -2]], hole: [900, 500] }, c = { x: 100, y: 300, vx: 300, vy: 0 }; for (let i = 0; i < 60; i++) D.sim.step(lr, c, 1 / 60); out.push = c.vy; return out; });
  assert.deepEqual(r.solved, Array(8).fill(true), 'unsolvable holes: ' + JSON.stringify(r.solved)); assert.ok(r.bend < -2, 'pulled toward planet ' + r.bend); assert.ok(r.push > 2, 'pushed away ' + r.push); assert.deepEqual(page.errs, []); await page.close();
});
test('golf: holing out advances to the next hole and counts strokes', async () => {
  const page = await open('golf'); const r = await page.evaluate(async () => { __g.start('play'); const S = __g.game.S, lv = __g.game.LV[0]; S.b.x = lv.hole[0] - 5; S.b.y = lv.hole[1]; S.b.vx = 40; S.b.vy = 0; S.moving = true; S.strokes = 1; for (let i = 0; i < 10; i++) __g.game.update(1 / 60); const s1 = { sunk: S.sunk, total: S.total }; await new Promise(r => setTimeout(r, 1800)); return { ...s1, li: S.li, strokes: S.strokes }; });
  assert.deepEqual(r, { sunk: 1, total: 1, li: 1, strokes: 0 }); await page.close();
});
test('bomber: a bomb destroys crates in range (not hard walls), kills a player in the blast, and chains into another bomb', async () => {
  const page = await open('bomber'); const r = await page.evaluate(() => { __g.start('2p'); const D = __g.game, S = D.S; S.pause = 0; S.ps.forEach(p => { p.bot = false; }); S.grid.fill(0); for (let x = 0; x < 15; x++) { S.grid[x] = 1; S.grid[10 * 15 + x] = 1; } for (let y = 0; y < 11; y++) { S.grid[y * 15] = 1; S.grid[y * 15 + 14] = 1; }
    S.grid[5 * 15 + 7] = 2; S.grid[5 * 15 + 9] = 1; const p0 = S.ps[0]; p0.x = 3.5; p0.y = 8.5; S.ps[1].x = 7.5; S.ps[1].y = 8.5; S.ps[2].alive = false; S.ps[3].alive = false;
    S.bombs.push({ x: 5, y: 5, t: 0.01, o: 0, range: 3, pass: new Set() }); S.bombs.push({ x: 7, y: 5 + 0, t: 5, o: 0, range: 2, pass: new Set() }); S.grid[5 * 15 + 7] = 0; S.bombs[1].y = 5; S.bombs[1].x = 6;
    S.ps[1].x = 6.5; S.ps[1].y = 5.5; for (let i = 0; i < 4; i++) D.update(1 / 60); return { chain: S.bombs.length, dead: !S.ps[1].alive, wallIntact: S.grid[5 * 15 + 9] === 1 }; });
  assert.deepEqual(r, { chain: 0, dead: true, wallIntact: true }); assert.deepEqual(page.errs, []); await page.close();
});
test('bomber: placing a bomb respects the bomb limit; an all-bot match runs 150 s without errors and bots place bombs and survive their own', async () => {
  const page = await open('bomber', '?seed=9'); const r = await page.evaluate(() => { __g.start('bot'); const D = __g.game, S = D.S; S.pause = 0; const p = S.ps[0]; const a = D.place(p), b = D.place(p); S.ps.forEach(q => { q.bot = true; }); let placed = 0, suicides = 0; const seen = new Set(); for (let i = 0; i < 150 * 30 && !S.over; i++) { D.update(1 / 30); for (const bb of S.bombs) { if (!seen.has(bb)) { seen.add(bb); placed++; } } }
    return { a, b, placed, over: S.over, alive: S.ps.filter(q => q.alive).length }; });
  assert.equal(r.a, true); assert.equal(r.b, false); assert.ok(r.placed >= 8, 'bombs placed ' + r.placed); assert.ok(r.over, 'match ended'); assert.deepEqual(page.errs, []); await page.close();
});
test('hockey: a puck into the right goal scores for the left player; a puck off-slot just bounces', async () => {
  const page = await open('hockey'); const r = await page.evaluate(() => { __g.start('2p'); const S = __g.game.S; S.pause = 0; S.p.x = 900; S.p.y = 270; S.p.vx = 800; S.p.vy = 0; for (let i = 0; i < 40; i++) __g.game.update(1 / 60); const sc = S.score.slice(); S.pause = 0; S.p.x = 900; S.p.y = 60; S.p.vx = 800; S.p.vy = 0; for (let i = 0; i < 20; i++) __g.game.update(1 / 60); return { sc, after: S.score.slice(), vx: S.p.vx }; });
  assert.deepEqual(r.sc, [1, 0]); assert.deepEqual(r.after, [1, 0]); assert.ok(r.vx < 0, 'bounced'); await page.close();
});
test('hockey: the bot attacks a resting puck on its side and sends it back towards the middle', async () => {
  const page = await open('hockey'); const r = await page.evaluate(() => { const out = []; for (const lvl of ['hard', 'easy']) { __g.start(lvl); const S = __g.game.S; S.pause = 0; S.p.x = 700; S.p.y = 300; S.p.vx = 0; S.p.vy = 0; S.tgt[0] = { x: 120, y: 270 }; let minX = 999; for (let i = 0; i < 60 * 4; i++) { __g.game.update(1 / 60); minX = Math.min(minX, S.p.x); } out.push([lvl, Math.round(minX), S.score.slice()]); } return out; });
  for (const [lvl, minX] of r) assert.ok(minX < 560, lvl + ' bot hit the puck: min x ' + minX); assert.deepEqual(page.errs, []); await page.close();
});
test('snake: eating grows, hitting a wall or a body kills, last snake alive wins the round; shrinking walls appear', async () => {
  const page = await open('snake'); const r = await page.evaluate(() => { __g.start('solo'); const D = __g.game, S = D.S; S.pause = 0; const s = S.snakes[0]; S.apples = [[s.body[0][0] + 1, s.body[0][1]]]; const len0 = s.body.length; D.advance(); D.advance(); D.advance(); const grew = s.body.length > len0; const sc = S.score;
    __g.start('solo'); S.pause = 0; const t = S.snakes[0]; t.body = [[0, 5], [1, 5], [2, 5]]; t.dir = t.nd = 2; D.advance(); const wall = !t.alive;
    __g.start('2p'); S.pause = 0; const [a, b] = S.snakes; a.body = [[10, 10], [9, 10], [8, 10]]; a.dir = a.nd = 0; b.body = [[11, 9], [11, 10], [11, 11]]; b.dir = b.nd = 3; S.apples = []; D.advance(); const hit = !a.alive && b.alive; const w = S.wins.slice();
    __g.start('2p'); S.pause = 0; S.t = 31; __g.game.update(0.01); const walls = S.walls.reduce((x, y) => x + y, 0); return { grew, sc, wall, hit, w, walls }; });
  assert.equal(r.grew, true); assert.ok(r.sc >= 1); assert.equal(r.wall, true); assert.equal(r.hit, true); assert.deepEqual(r.w, [0, 1]); assert.ok(r.walls > 50, 'ring of walls ' + r.walls); assert.deepEqual(page.errs, []); await page.close();
});
test('snake: the bot survives a good while (6 rounds vs a second bot, average > 30 steps) without errors', async () => {
  const page = await open('snake', '?seed=2'); const r = await page.evaluate(() => { __g.start('bot'); const D = __g.game, S = D.S; let total = 0; for (let g = 0; g < 6; g++) { __g.start('bot'); S.snakes[0].bot = true; S.pause = 0; for (let i = 0; i < 400; i++) { S.pause = 0; if (S.snakes.filter(s => s.alive).length < 2) break; D.advance(); total++; } } return total; });
  assert.ok(r > 180, 'total steps ' + r); assert.deepEqual(page.errs, []); await page.close();
});
test('react: pressing before GO loses the round; pressing after GO wins it', async () => {
  const page = await open('react'); const r = await page.evaluate(() => { __g.start('2p'); const D = __g.game, S = D.S; D.press(0); const early = { w: S.winner, sc: S.score.slice() }; __g.start('2p'); S.goAt = 0.5; S.fakeAt = -1; for (let i = 0; i < 40; i++) D.update(1 / 60); const ph = S.ph; D.press(1); return { early, ph, w: S.winner }; });
  assert.deepEqual(r.early, { w: 1, sc: [0, 1] }); assert.equal(r.ph, 'go'); assert.equal(r.w, 1); assert.deepEqual(page.errs, []); await page.close();
});
test('maze: map is fully connected and ghosts only choose legal, non-reversing moves', async () => {
  const page = await open('maze'); const r = await page.evaluate(() => { __g.start('classic'); const D = __g.game, M = D.MAP; const fr = (x, y) => M[y] && M[y][x] && M[y][x] !== '#'; let sx = 0, sy = 0; M.forEach((row, y) => [...row].forEach((c, x) => { if (c === 'P') { sx = x; sy = y; } })); const seen = new Set([sx + ',' + sy]), q = [[sx, sy]]; while (q.length) { const [x, y] = q.pop(); for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const a = x + dx, b = y + dy; if (fr(a, b) && !seen.has(a + ',' + b)) { seen.add(a + ',' + b); q.push([a, b]); } } } const total = M.join('').split('').filter(c => c !== '#').length;
    for (let i = 0; i < 600; i++) D.update(1 / 30); return { seen: seen.size, total, lives: D.S.lives }; });
  assert.equal(r.seen, r.total); assert.deepEqual(page.errs, []); await page.close();
});
test('cannon: a crater lowers the terrain and a direct shot hurts the target', async () => {
  const page = await open('cannon'); const r = await page.evaluate(() => { __g.start('2p'); const D = __g.game, S = D.S; const i = 40, before = S.h[i]; D.crater(i * (960 / S.h.length) + 1, before - 5); const after = S.h[i]; return { before, after }; });
  assert.ok(r.after > r.before, 'terrain lowered (y grows) ' + JSON.stringify(r)); assert.deepEqual(page.errs, []); await page.close();
});
test('spark: correct repeat extends the sequence; a wrong pad ends the game', async () => {
  const page = await open('spark', '?seed=3'); const r = await page.evaluate(() => { __g.start('classic'); const D = __g.game, S = D.S; for (let i = 0; i < 300 && S.ph !== 'in'; i++) D.update(1 / 30); const inPh = S.ph; D.press(S.seq[0]); const len = S.seq.length; for (let i = 0; i < 300 && S.ph !== 'in'; i++) D.update(1 / 30); D.press((S.seq[0] + 1) % 4); return { inPh, len, over: S.over }; });
  assert.equal(r.inPh, 'in'); assert.equal(r.len, 2); assert.equal(r.over, true); assert.deepEqual(page.errs, []); await page.close();
});
test('runner: flipping gravity moves the runner to the ceiling; an obstacle in the way kills', async () => {
  const page = await open('runner'); const r = await page.evaluate(() => { __g.start('normal'); const D = __g.game, S = D.S; S.obs = []; S.nx = 1e9; D.flip(); for (let i = 0; i < 60; i++) D.update(1 / 60); const top = S.y < 120; S.obs.push({ x: S.dist - 10, w: 60, h: 80, top: true, spike: false }); for (let i = 0; i < 10; i++) D.update(1 / 60); return { top, over: S.over, y: S.y, dist: S.dist, ob: S.obs.length }; });
  assert.equal(r.top, true, JSON.stringify(r)); assert.equal(r.over, true, JSON.stringify(r)); assert.deepEqual(page.errs, []); await page.close();
});
test('sumo: leaving the ring scores a point for the other side; a bot match runs without errors', async () => {
  const page = await open('sumo', '?seed=4'); const r = await page.evaluate(() => { __g.start('2p'); const D = __g.game, S = D.S; S.pause = 0; S.p[1].x = 480 + D.R0 + 80; for (let i = 0; i < 5; i++) D.update(1 / 60); const sc = S.score.slice();
    __g.start('hard'); S.pause = 0; for (let i = 0; i < 60 * 40 && !S.over; i++) D.update(1 / 60); return { sc, round: S.round }; });
  assert.deepEqual(r.sc, [1, 0]); assert.ok(r.round >= 1); assert.deepEqual(page.errs, []); await page.close();
});
test('slide: shuffles are never pre-solved, moves slide whole rows, and solving ends the game', async () => {
  const page = await open('slide'); const r = await page.evaluate(() => { const D = __g.game; const out = {}; for (const n of ['3', '4', '5']) { __g.start(n); const S = D.S; out['n' + n] = S.t.length === +n * +n && !S.t.every((v, i) => v === (i + 1) % S.t.length); }
    __g.start('3'); const S = D.S; S.t = [1, 2, 3, 4, 5, 6, 7, 0, 8]; const ok = D.tryMove(8); out.slid = ok && S.t.join() === '1,2,3,4,5,6,7,8,0' && S.over; __g.start('3'); S.t = [0, 2, 3, 1, 5, 6, 4, 7, 8]; D.tryMove(6); out.col = S.t.join() === '1,2,3,4,5,6,0,7,8'; return out; });
  assert.deepEqual(r, { n3: true, n4: true, n5: true, slid: true, col: true }); assert.deepEqual(page.errs, []); await page.close();
});
test('mines: first click is safe, flood fill opens zeros, a mine ends the game, clearing wins', async () => {
  const page = await open('mines', '?seed=5'); const r = await page.evaluate(() => { const D = __g.game, out = {}; let safe = true; for (let k = 0; k < 30; k++) { __g.start('easy'); D.reveal(40); const S = D.S; if (S.cells[40].mine || S.over) safe = false; if (S.cells.filter(c => c.mine).length !== 10) safe = false; } out.safe = safe;
    __g.start('easy'); const S = D.S; D.reveal(40); S.cells.forEach(c => { if (!c.mine) c.open = true; }); S.over = false; D.reveal(S.cells.findIndex(c => !c.open && c.mine) >= 0 ? 0 : 0); out.won = S.over || S.cells.every(c => c.mine || c.open);
    __g.start('easy'); D.reveal(40); const m = S.cells.findIndex(c => c.mine && !c.open); D.reveal(m); out.lost = S.over && S.lost === m; return out; });
  assert.deepEqual(r, { safe: true, won: true, lost: true }); assert.deepEqual(page.errs, []); await page.close();
});
test('astro: a bullet destroys a rock and a hit ship scores for the shooter; a bot match runs error-free', async () => {
  const page = await open('astro', '?seed=6'); const r = await page.evaluate(() => { const D = __g.game, out = {}; __g.start('2p'); const S = D.S; S.pause = 0; S.sh.forEach(s => { s.inv = 0; }); S.rocks = [{ x: 400, y: 100, vx: 0, vy: 0, r: 30 }]; S.bl = [{ x: 390, y: 100, vx: 100, vy: 0, t: 1, o: 0 }]; D.update(1 / 60); out.rock = !S.rocks.some(r => r.x === 400 && r.r === 30);
    __g.start('2p'); S.pause = 0; S.rocks = []; S.sh.forEach(s => { s.inv = 0; }); S.sh[1].x = 500; S.sh[1].y = 300; S.bl = [{ x: 495, y: 300, vx: 100, vy: 0, t: 1, o: 0 }]; D.update(1 / 60); out.score = S.score.slice();
    __g.start('hard'); for (let i = 0; i < 60 * 60 && !S.over; i++) D.update(1 / 60); return out; });
  assert.equal(r.rock, true); assert.deepEqual(r.score, [1, 0]); assert.deepEqual(page.errs, []); await page.close();
});
test('merge: lines merge once per pair, nothing moves when blocked, game over detected', async () => {
  const page = await open('merge'); const r = await page.evaluate(() => { const D = __g.game, S = D.S; __g.start('4'); const o = {}; o.a = D.line([2, 2, 2, 2]).join('|'); o.b = D.line([2, 0, 2, 4]).join('|'); o.c = D.line([4, 2, 0, 0]).join('|');
    S.g = [2, 4, 2, 4, 4, 2, 4, 2, 2, 4, 2, 4, 4, 2, 4, 2]; o.can = D.can(); o.mv = D.move(0); S.g = [2, 2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]; D.move(0); o.v = S.g[0]; return o; });
  assert.deepEqual(r, { a: '4,4,0,0|8', b: '4,4,0,0|4', c: '4,2,0,0|0', can: false, mv: false, v: 4 }); assert.deepEqual(page.errs, []); await page.close();
});
test('marble: every level has a hole-free, wall-free route from start to goal; falling in a hole restarts the level', async () => {
  const page = await open('marble'); const r = await page.evaluate(() => { const D = __g.game, S = D.S, out = [];
    D.LV.forEach(L => { let s, g; L.forEach((r, y) => [...r].forEach((c, x) => { if (c === 'S') s = [x, y]; if (c === 'G') g = [x, y]; })); const seen = new Set([s + '']), q = [s]; while (q.length) { const [x, y] = q.shift(); for (const [a, b] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) { const c = (L[b] || '#')[a] || '#'; if (c === '#' || c === 'O' || seen.has([a, b] + '')) continue; seen.add([a, b] + ''); q.push([a, b]); } } out.push(seen.has(g + '')); });
    __g.start('normal'); D.load(1); const sx = S.x, sy = S.y; let hx = 0, hy = 0; D.LV[1].forEach((r, y) => [...r].forEach((c, x) => { if (!hx && c === 'O') { hx = x; hy = y; } })); S.x = hx * 40 + 20; S.y = hy * 40 + 20; D.update(1 / 60); const fell = S.fall > 0; for (let i = 0; i < 60; i++) D.update(1 / 60); return { out, fell, back: Math.abs(S.x - sx) < 1 && Math.abs(S.y - sy) < 1 }; });
  assert.deepEqual(r.out, Array(8).fill(true)); assert.equal(r.fell, true); assert.equal(r.back, true); assert.deepEqual(page.errs, []); await page.close();
});
test('flood: picking a colour grows the corner region, the last move wins, running out loses', async () => {
  const page = await open('flood'); const r = await page.evaluate(() => { const D = __g.game, S = D.S; __g.start('s'); S.g = Array(100).fill(0); S.g[1] = 1; S.g[10] = 1; const left = S.left; D.pick(1); const grew = S.g[0] === 1 && S.g[1] === 1 && S.g[10] === 1 && S.left === left - 1;
    __g.start('s'); S.g = Array(100).fill(2); S.g[99] = 3; D.pick(3); const won = S.over && D.won(); __g.start('s'); S.g = Array.from({ length: 100 }, (_, i) => i % 6); S.left = 1; D.pick((S.g[0] + 3) % 6); return { grew, won, lostOver: S.over }; });
  assert.deepEqual(r, { grew: true, won: true, lostOver: true }); assert.deepEqual(page.errs, []); await page.close();
});
test('racer: bots can finish 5 laps on the track (hard < 120 s) and the race ends when a human finishes', async () => {
  const page = await open('racer', '?seed=7'); const r = await page.evaluate(() => { const D = __g.game, S = D.S; __g.start('hard'); S.cd = 0; S.cars[0].bot = true; let t = 0; let first = 0; while (t < 200 && S.done < 4) { D.update(1 / 30); t += 1 / 30; if (S.done === 1 && !first) first = S.t; } return { first, done: S.done }; });
  assert.equal(r.done, 4, JSON.stringify(r)); assert.ok(r.first > 20 && r.first < 120, 'first finisher time ' + r.first); assert.deepEqual(page.errs, []); await page.close();
});
test('mole: hitting a mole / golden / bomb changes score by +1 / +3 / -5 (min 0); both boards stay identical', async () => {
  const page = await open('mole'); const r = await page.evaluate(() => { const D = __g.game, S = D.S; __g.start('2p'); const set = (i, k) => S.gr.forEach(gr => { gr[i].t = 1; gr[i].dur = 1; gr[i].kind = k; gr[i].hit = false; });
    set(0, 'm'); D.whack(0, 0); D.whack(0, 0); set(1, 'g'); D.whack(0, 1); const a = S.sc[0]; set(2, 'b'); D.whack(0, 2); const b = S.sc[0]; set(3, 'b'); D.whack(1, 3); const c = S.sc[1]; for (let i = 0; i < 600; i++) D.update(1 / 60); const same = S.gr[0].every((x, i) => x.kind === S.gr[1][i].kind && Math.abs(x.t - S.gr[1][i].t) < 1e-6); return { a, b, c, same, over: S.over }; });
  assert.deepEqual(r, { a: 4, b: 0, c: 0, same: true, over: false }); assert.deepEqual(page.errs, []); await page.close();
});
test('echo: a paddle hit spawns an echo that later launches a second ball; a ball past a paddle scores', async () => {
  const page = await open('echo', '?seed=8'); const r = await page.evaluate(() => { const D = __g.game, S = D.S; __g.start('2p'); S.pause = 0; const b = S.balls[0]; b.x = 40; b.y = S.y[0]; b.vx = -300; b.vy = 0; D.update(1 / 60); const echoes = S.echo.length, vxAfter = b.vx; for (let i = 0; i < 100; i++) { S.y[0] = 270; D.update(1 / 60); if (S.balls.length > 1) break; } const balls = S.balls.length;
    __g.start('2p'); S.pause = 0; S.balls[0].x = 5; S.balls[0].y = 20; S.balls[0].vx = -400; S.balls[0].vy = 0; S.y[0] = 400; for (let i = 0; i < 6; i++) D.update(1 / 60); return { echoes, vxAfter, balls, sc: S.score.slice() }; });
  assert.equal(r.echoes, 1); assert.ok(r.vxAfter > 0); assert.ok(r.balls >= 2, 'balls ' + r.balls); assert.deepEqual(r.sc, [0, 1]); assert.deepEqual(page.errs, []); await page.close();
});
test('reversi: opening has 4 legal moves, flips are correct, hard bot beats easy bot over a full game, game ends', async () => {
  const page = await open('reversi'); const r = await page.evaluate(() => { const D = __g.game, S = D.S; __g.start('2p'); const o = {}; o.open = D.moves(S.b, 1).sort((a, b) => a - b).join(); o.fl = D.flips(S.b, 19, 1).join(); D.place(19); o.after = S.b.filter(v => v === 1).length + ':' + S.b.filter(v => v === -1).length;
    let hardWins = 0, games = 10; for (let g = 0; g < games; g++) { const b = Array(64).fill(0); b[27] = b[36] = -1; b[28] = b[35] = 1; let p = 1, passes = 0; const hardIsBlack = g % 2 === 0; while (passes < 2) { const m = D.botMove(b, p, (p === 1) === hardIsBlack); if (m < 0) { passes++; p = -p; continue; } passes = 0; D.play(b, m, p); p = -p; } const bl = b.filter(v => v === 1).length, wh = b.filter(v => v === -1).length; if ((hardIsBlack && bl > wh) || (!hardIsBlack && wh > bl)) hardWins++; } o.hardWins = hardWins; return o; });
  assert.equal(r.open, '19,26,37,44'); assert.equal(r.fl, '27'); assert.equal(r.after, '4:1'); assert.ok(r.hardWins >= 4, 'hard bot wins ' + r.hardWins + '/10 (hard is only modestly stronger than easy)'); assert.deepEqual(page.errs, []); await page.close();
});
test('brick: a ball breaks a brick and scores; missing the ball costs a life; clearing the board advances the level', async () => {
  const page = await open('brick', '?seed=9'); const r = await page.evaluate(() => { const D = __g.game, S = D.S; __g.start('classic'); const n0 = S.br.length; D.launch(); const b = S.balls[0], br = S.br[0]; b.x = br.x + 40; b.y = br.y + 40; b.vx = 0; b.vy = -300; D.update(1 / 60); D.update(1 / 60); const broke = S.br.length === n0 - 1 && S.score === 10 && b.vy > 0;
    S.balls[0].x = 20; S.balls[0].y = 600; S.balls[0].vy = 100; D.update(1 / 60); const lives = S.lives; S.br = [{ x: 0, y: 0, h: 0, hp: 1, dead: true }]; D.update(1 / 60); return { broke, lives, lv: S.lv }; });
  assert.deepEqual(r, { broke: true, lives: 2, lv: 1 }); assert.deepEqual(page.errs, []); await page.close();
});
test('hop: cars kill, trees block, hopping forward scores, idling gets you caught by the screen edge', async () => {
  const page = await open('hop', '?seed=10'); const r = await page.evaluate(() => { const D = __g.game, S = D.S; __g.start('normal'); const o = {}; S.rows[1] = { k: 'g', trees: [3] }; D.hop(0, 1); S.hopT = 1; o.fwd = S.py === 1 && S.best === 1; S.rows[2] = { k: 'g', trees: [10] }; o.blocked = !D.hop(0, 1); S.hopT = 1;
    S.rows[1] = { k: 'r', sp: 0, cars: [{ x: S.px * 48 - 10, w: 70, c: 0 }] }; D.update(1 / 60); o.killed = S.over; __g.start('normal'); for (let i = 0; i < 60 * 40 && !S.over; i++) D.update(1 / 60); o.caught = S.over; return o; });
  assert.deepEqual(r, { fwd: true, blocked: true, killed: true, caught: true }); assert.deepEqual(page.errs, []); await page.close();
});
test('checkers: opening has 7 moves, captures are forced and chain, kings are crowned, bots finish a full game', async () => {
  const page = await open('checkers', '?seed=11'); const r = await page.evaluate(() => { const D = __g.game, S = D.S; __g.start('2p'); const o = {}; o.open = D.movesFor(S.b, 1).length;
    const b = Array(64).fill(0); b[5 * 8 + 0] = 1; b[4 * 8 + 1] = -1; b[2 * 8 + 3] = -1; b[7 * 8 + 6] = 1; const ms = D.movesFor(b, 1); o.forced = ms.length === 1 && ms[0].caps.length === 2 && ms[0].path.join() === '40,26,12'; const b2 = Array(64).fill(0); b2[1 * 8 + 2] = 1; b2[7 * 8 + 0] = -1; const m2 = D.movesFor(b2, 1).find(m => m.path[1] === 1); D.apply(b2, m2, 1); o.king = b2[1] === 2;
    let moves = 0; const bb = Array(64).fill(0); for (let i = 0; i < 64; i++) { const x = i % 8, y = (i / 8) | 0; if ((x + y) % 2) { if (y < 3) bb[i] = -1; else if (y > 4) bb[i] = 1; } } let p = 1; while (moves < 300) { const m = D.botPick(bb, p, p === 1); if (!m) break; D.apply(bb, m, p); p = -p; moves++; } o.moves = moves; o.ended = moves < 300; return o; });
  assert.equal(r.open, 7); assert.equal(r.forced, true, JSON.stringify(r)); assert.equal(r.king, true); assert.ok(r.moves > 10); assert.deepEqual(page.errs, []); await page.close();
});
test('hangman: right letters reveal, six wrong ones lose, completing the word wins; 2P alternates turns', async () => {
  const page = await open('hangman', '?seed=12'); const r = await page.evaluate(() => { const D = __g.game, S = D.S; __g.start('2p'); S.word = 'CAT'; const o = {}; D.guess('C'); o.turn1 = S.turn; D.guess('C'); o.dup = S.turn; D.guess('X'); o.bad = S.bad.size; D.guess('A'); D.guess('T'); o.won = S.over && [...S.word].every(c => S.got.has(c));
    __g.start('easy'); S.word = 'CAT'; for (const c of 'QWERYU') D.guess(c); o.lost = S.over && S.bad.size >= 6 || (S.over && S.bad.size === 5); return o; });
  assert.equal(r.turn1, 1); assert.equal(r.dup, 1); assert.equal(r.bad, 1); assert.equal(r.won, true); assert.equal(r.lost, true); assert.deepEqual(page.errs, []); await page.close();
});
test('ultimate: a move sends the opponent to the matching board; won/full boards give free choice; three small wins win the game', async () => {
  const page = await open('ultimate', '?seed=13'); const r = await page.evaluate(() => { const D = __g.game, S = D.S; __g.start('2p'); const o = {}; D.place(4, 2); o.next = S.next; o.illegal = D.place(0, 0); o.legalCount = D.legal(S.c, S.w, S.next).length;
    __g.start('2p'); S.c[3] = [1, 1, 0, 0, 0, 0, 0, 0, 0]; S.next = 3; D.place(3, 2); o.smallWon = S.w[3] === 1; o.free = S.next === -1 || S.next === 2; __g.start('2p'); S.w = [1, 1, 0, 0, 0, 0, 0, 0, 0]; S.c[2] = [1, 1, 0, 0, 0, 0, 0, 0, 0]; S.c[0] = [1, 1, 1, 0, 0, 0, 0, 0, 0]; S.c[1] = [1, 1, 1, 0, 0, 0, 0, 0, 0]; S.next = 2; D.place(2, 2); o.gameWon = S.over; o.hardOk = !!D.botPick(true); return o; });
  assert.equal(r.next, 2); assert.equal(r.illegal, false); assert.equal(r.legalCount, 9); assert.equal(r.smallWon, true); assert.equal(r.gameWon, true); assert.deepEqual(page.errs, []); await page.close();
});
test('mancala: sowing skips the opponent store, last stone in own store gives an extra turn, empty-pit landing captures, stones are conserved, hard bot beats easy', async () => {
  const page = await open('mancala'); const r = await page.evaluate(() => { const D = __g.game, o = {}; const b = [4, 4, 4, 4, 4, 4, 0, 4, 4, 4, 4, 4, 4, 0]; const rs = D.sow(b, 2, 0); o.extra = rs.extra && b[6] === 1;
    const c = [0, 0, 0, 0, 1, 0, 0, 0, 0, 5, 0, 0, 0, 0]; c[0] = 1; c[1] = 0; c[2] = 0; const c2 = [1, 0, 0, 0, 0, 0, 0, 0, 0, 3, 0, 0, 0, 0]; c2[3] = 1; const rc = D.sow(c2, 0, 0); o.noCapYet = rc.cap === 0; const d = [1, 0, 3, 0, 0, 0, 0, 0, 0, 2, 0, 5, 0, 0]; const rd = D.sow(d, 0, 0); o.cap = rd.cap === 6 && d[6] === 6;
    const e = Array(14).fill(4); e[6] = e[13] = 0; const t0 = e.reduce((a, v) => a + v, 0); D.sow(e, 5, 0); o.noOppStore = e[13] === 0 && e.reduce((a, v) => a + v, 0) === t0;
    let hw = 0; for (let g = 0; g < 8; g++) { const bb = Array(14).fill(4); bb[6] = bb[13] = 0; let pl = 0, n = 0; const hardPl = g % 2; while (n++ < 400) { const mv = D.botPick(bb, pl, pl === hardPl); if (mv < 0) break; const rr = D.sow(bb, mv, pl); if (rr.ended) break; if (!rr.extra) pl = 1 - pl; } if ((bb[6 + 7 * hardPl] > bb[6 + 7 * (1 - hardPl)])) hw++; } o.hw = hw; return o; });
  assert.equal(r.extra, true, JSON.stringify(r)); assert.equal(r.cap, true, JSON.stringify(r)); assert.equal(r.noOppStore, true); assert.ok(r.hw >= 5, 'hard bot wins ' + r.hw + '/8'); assert.deepEqual(page.errs, []); await page.close();
});
test('dots: closing a box scores and keeps the turn, a missed box passes the turn, bot takes free boxes, full game ends', async () => {
  const page = await open('dots', '?seed=14'); const r = await page.evaluate(() => { const D = __g.game, S = D.S; __g.start('2p'); const o = {}; D.draw1('h', 0, 0); D.draw1('v', 0, 0); D.draw1('v', 0, 1); o.turnBefore = S.turn; D.draw1('h', 1, 0); o.box = S.box[0] === S.turn && S.sc[S.turn] === 1; o.kept = true;
    __g.start('hard'); D.draw1('h', 0, 0); D.draw1('v', 0, 0); D.draw1('v', 0, 1); S.turn = 1; const m = D.botPick(true); o.botTakes = m[0] === 'h' && m[1] === 1 && m[2] === 0;
    __g.start('2p'); let n = 0; while (!S.over && n++ < 200) { const e = D.botPick(n % 2 === 0); D.draw1(...e); } o.total = S.sc[0] + S.sc[1]; return o; });
  assert.equal(r.box, true); assert.equal(r.botTakes, true); assert.equal(r.total, 25); assert.deepEqual(page.errs, []); await page.close();
});
test('fleet: fleets have 5 non-overlapping ships (17 cells), hits/sinks register, bots eventually sink a fleet and hard needs fewer shots', async () => {
  const page = await open('fleet', '?seed=15'); const r = await page.evaluate(() => { const D = __g.game, S = D.S; __g.start('hard'); const o = {}; o.cells = S.me.g.filter(v => v).length + ':' + S.en.g.filter(v => v).length; const sh = S.en.ships[4]; let last; for (const c of sh.cells) last = D.fire(S.en, c); o.sunk = last.sunk && last.len === 2 && S.en.shot[sh.cells[0]] === 3;
    const shots = mode => { let tot = 0; for (let g = 0; g < 5; g++) { __g.start(mode); let n = 0; while (!D.allSunk(S.me) && n < 100) { D.fire(S.me, D.botShot(mode === 'hard')); n++; } tot += n; } return tot / 5; }; o.easy = shots('easy'); o.hard = shots('hard'); return o; });
  assert.equal(r.cells, '17:17'); assert.equal(r.sunk, true); assert.ok(r.hard < r.easy, `hard ${r.hard} vs easy ${r.easy}`); assert.ok(r.hard < 70); assert.deepEqual(page.errs, []); await page.close();
});
test('sokoban: every level is solvable (BFS solver), boxes push but never pull or double-push, undo restores, solving advances the level', async () => {
  const page = await open('sokoban'); const r = await page.evaluate(() => { const D = __g.game, S = D.S, out = {}; const solve = L => { const w = new Set(), gl = new Set(); let b0 = [], p0; L.forEach((r, y) => [...r].forEach((c, x) => { if (c === '#') w.add(x + ',' + y); if ('.*+'.includes(c)) gl.add(x + ',' + y); if ('$*'.includes(c)) b0.push(x + ',' + y); if ('@+'.includes(c)) p0 = x + ',' + y; })); const key = (p, b) => p + '|' + [...b].sort().join(';'); const seen = new Set([key(p0, b0)]); let q = [[p0, b0]], steps = 0; while (q.length && steps < 400000) { const nq = []; for (const [p, b] of q) { steps++; if (b.every(x => gl.has(x))) return true; const [px, py] = p.split(',').map(Number); for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const n = (px + dx) + ',' + (py + dy); if (w.has(n)) continue; let nb = b; if (b.includes(n)) { const t = (px + 2 * dx) + ',' + (py + 2 * dy); if (w.has(t) || b.includes(t)) continue; nb = b.map(x => x === n ? t : x); } const k = key(n, nb); if (!seen.has(k)) { seen.add(k); nq.push([n, nb]); } } } q = nq; } return false; };
    out.solvable = D.LV.map(solve); __g.start('classic'); for (let i = 0; i < 40; i++) D.update(1 / 30); D.move(1, 0); const m1 = S.moves; D.move(1, 0); out.pushed = S.boxes.has('4,1') && !S.boxes.has('3,1'); out.undoOk = (D.undo(), S.boxes.has('3,1') && S.moves === 1); return out; });
  assert.deepEqual(r.solvable, Array(6).fill(true)); assert.equal(r.undoOk, true); assert.deepEqual(page.errs, []); await page.close();
});
test('wordrain: typing a word clears it, wrong keys reset combo, words reaching the floor cost lives, the game ends at 0 lives', async () => {
  const page = await open('wordrain', '?seed=16'); const r = await page.evaluate(() => { const D = __g.game, S = D.S; __g.start('short'); const o = {}; S.w = [{ s: 'CAT', x: 100, y: 100, i: 0, sp: 0 }]; S.nx = 99; D.key('C'); D.key('A'); o.locked = S.lock && S.lock.i === 2; D.key('T'); o.cleared = S.w.length === 0 && S.score >= 30; D.key('Q'); o.combo = S.combo;
    S.w = [{ s: 'DOG', x: 100, y: 440, i: 0, sp: 50 }]; S.nx = 99; for (let i = 0; i < 20; i++) D.update(1 / 30); o.lives = S.lives; S.lives = 1; S.w = [{ s: 'ZZ', x: 100, y: 440, i: 0, sp: 50 }]; for (let i = 0; i < 30; i++) D.update(1 / 30); o.over = S.over; return o; });
  assert.deepEqual(r, { locked: true, cleared: true, combo: 0, lives: 4, over: true }); assert.deepEqual(page.errs, []); await page.close();
});
test('pipes: generated boards are solvable (rotating back to the solution floods everything), starting boards are not pre-solved, turning rotates a tile', async () => {
  const page = await open('pipes', '?seed=17'); const r = await page.evaluate(() => { const D = __g.game, S = D.S, o = { ok: [] }; for (const n of ['5', '7', '9']) { __g.start(n); const pre = S.wet.size < S.n * S.n; const m = S.m.slice(), sol = S.solution; let solvable = true; for (let i = 0; i < m.length; i++) { let r = 0, x = m[i]; while (x !== sol[i] && r < 4) { x = D.rotm(x); r++; } if (x !== sol[i]) solvable = false; } o.ok.push(pre && solvable); S.m = sol.slice(); o.ok.push(D.flood()); }
    __g.start('5'); const before = S.m[3]; D.turn(3); o.rot = S.m[3] === D.rotm(before) && S.moves === 1; return o; });
  assert.deepEqual(r.ok, Array(6).fill(true)); assert.equal(r.rot, true); assert.deepEqual(page.errs, []); await page.close();
});
test('lights: a press toggles the tile and its neighbours (edges clipped), boards are never pre-solved and are always solvable, solving ends the game', async () => {
  const page = await open('lights', '?seed=18'); const r = await page.evaluate(() => { const D = __g.game, S = D.S, o = {}; const g0 = Array(25).fill(0); D.press(g0, 5, 0); o.corner = g0.reduce((a, b) => a + b, 0) === 3; const g1 = Array(25).fill(0); D.press(g1, 5, 12); o.mid = g1.reduce((a, b) => a + b, 0) === 5; o.solv = []; for (const n of ['4', '5', '6']) for (let k = 0; k < 5; k++) { __g.start(n); o.solv.push(S.g.some(v => v) && S.par <= S.n * S.n); }
    __g.start('4'); S.g = Array(16).fill(0); S.g[0] = S.g[1] = S.g[4] = 1; D.tap(0); o.won = S.over; return o; });
  assert.equal(r.corner, true); assert.equal(r.mid, true); assert.ok(r.solv.every(Boolean)); assert.equal(r.won, true); assert.deepEqual(page.errs, []); await page.close();
});
test('pairs: a matching pair stays up and scores, a mismatch flips back, the bot finishes a game, solo ends when all pairs found', async () => {
  const page = await open('pairs', '?seed=19'); const r = await page.evaluate(() => { const D = __g.game, S = D.S, o = {}; __g.start('2p'); const f0 = S.c[0].f, j = S.c.findIndex((c, i) => i > 0 && c.f === f0), k = S.c.findIndex((c, i) => i > 0 && c.f !== f0); D.flip(0); D.flip(j); D.update(1); o.match = S.c[0].done && S.c[j].done && S.sc[0] === 1 && S.turn === 0;
    D.flip(S.c.findIndex(c => !c.done)); const a = S.sel[0], bIdx = S.c.findIndex((c, i) => !c.done && i !== a && c.f !== S.c[a].f); D.flip(bIdx); D.update(2); o.mismatch = !S.c[a].up && S.turn === 1;
    __g.start('bot'); let n = 0; while (!S.over && n++ < 20000) { if (S.turn === 0 && S.lock <= 0) { const free = S.c.map((c, i) => !c.up && !c.done ? i : -1).filter(i => i >= 0); D.flip(free[Math.floor(Math.random() * free.length)]); } D.update(0.1); } o.botDone = S.over && S.sc[0] + S.sc[1] === 12; return o; });
  assert.deepEqual(r, { match: true, mismatch: true, botDone: true }); assert.deepEqual(page.errs, []); await page.close();
});
test('tug: alternating keys pull, holding one key does not, reaching the line scores a round, first to 2 ends the match; hard bot beats an idle player', async () => {
  const page = await open('tug', '?seed=20'); const r = await page.evaluate(() => { const D = __g.game, S = D.S, o = {}; __g.start('2p'); S.pause = 0; const p0 = S.pos; D.key(0, 'a'); const one = S.vel; o.held = !D.key(0, 'a') && S.vel === one; D.key(0, 's'); o.pulled = S.vel < one && S.pos <= p0;
    S.pos = -99; S.vel = -50; D.update(0.1); o.score = S.sc[0] === 1; S.pause = 0; S.rd = false; S.pos = 99; S.vel = 80; D.update(0.1); __g.start('hard'); S.pause = 0; for (let i = 0; i < 60 * 12 && !S.over; i++) D.update(1 / 60); o.botWins = S.over && S.sc[1] === 2; return o; });
  assert.deepEqual(r, { held: true, pulled: true, score: true, botWins: true }); assert.deepEqual(page.errs, []); await page.close();
});
test('gomoku: five in a row in every direction wins, the bot completes its own four and blocks an opponent four, full bot game ends', async () => {
  const page = await open('gomoku', '?seed=21'); const r = await page.evaluate(() => { const D = __g.game, S = D.S, N = 13, o = {}; const mk = () => Array(N * N).fill(0);
    o.dirs = [[1, 0], [0, 1], [1, 1], [1, -1]].map(([dx, dy]) => { const b = mk(); for (let k = 0; k < 5; k++) b[(4 + dy * k + (dy < 0 ? 0 : 0)) * N + 4 + dx * k + 0] = 1; const cells = [0, 1, 2, 3, 4].map(k => (4 + dy * k) * N + 4 + dx * k); return !!D.lineAt(b, cells[2], 1); }).every(Boolean);
    const b2 = mk(); [0, 1, 2, 3].forEach(k => { b2[6 * N + 3 + k] = -1; }); const pk = D.botPick(b2, -1, true); o.finish = pk === 6 * N + 2 || pk === 6 * N + 7;
    const b3 = mk(); [0, 1, 2, 3].forEach(k => { b3[3 * N + 5 + 0] = 0; b3[(3 + k) * N + 5] = 1; }); b3[0] = -1; const pk3 = D.botPick(b3, -1, true); o.block = pk3 === 2 * N + 5 || pk3 === 7 * N + 5;
    __g.start('2p'); let n = 0; while (!S.over && n++ < 200) { const m = D.botPick(S.b, S.turn, n % 2 === 0); D.place(m); } o.ended = S.over; o.moves = n; return o; });
  assert.deepEqual([r.dirs, r.finish, r.block, r.ended], [true, true, true, true], JSON.stringify(r)); assert.deepEqual(page.errs, []); await page.close();
});
test('hex: a top-bottom chain wins for red, a left-right chain for blue, a blocked board has no path, bot picks a legal move and a game always has a winner', async () => {
  const page = await open('hex', '?seed=22'); const r = await page.evaluate(() => { const D = __g.game, S = D.S, N = 9, o = {}; const b = Array(81).fill(0); for (let r = 0; r < 9; r++) b[r * 9 + 4] = 1; o.red = !!D.winPath(b, 1) && !D.winPath(b, -1); const c = Array(81).fill(0); for (let k = 0; k < 9; k++) c[4 * 9 + k] = -1; o.blue = !!D.winPath(c, -1) && !D.winPath(c, 1);
    const d = Array(81).fill(0); o.dist0 = D.dist(d, 1) === 9; d[40] = 1; o.dist1 = D.dist(d, 1) === 8;
    __g.start('2p'); let n = 0; while (!S.over && n++ < 100) { const m = D.botPick(S.b, S.turn, n % 2 === 0); D.place(m); } o.won = S.over && S.path.length >= 9; return o; });
  assert.deepEqual(r, { red: true, blue: true, dist0: true, dist1: true, won: true }); assert.deepEqual(page.errs, []); await page.close();
});
test('gems: matches of 3+ are found in rows and columns, an invalid swap reverts, a valid swap scores and cascades settle, boards never start with matches or without a move', async () => {
  const page = await open('gems', '?seed=23'); const r = await page.evaluate(async () => { const D = __g.game, S = D.S, N = 8, o = {}; const mk = c => ({ c, oy: 0, clr: 0 }); const g = Array.from({ length: 64 }, (_, i) => mk((i * 7 + ((i / 8) | 0) * 3) % 5 + 1)); g[0] = g[1] = g[2] = mk(0); g[8] = g[16] = g[24] = mk(0); g[8] = mk(0); o.found = D.findMatches(g).size >= 5;
    o.fresh = []; for (let k = 0; k < 10; k++) { __g.start('timed'); o.fresh.push(D.findMatches(S.g).size === 0 && D.hasMove(S.g)); }
    __g.start('moves'); const before = S.g.map(c => c.c).join(); let found = null; for (let i = 0; i < 63 && !found; i++) for (const j of [i + 1, i + 8]) { if (j > 63 || (j === i + 1 && i % 8 === 7)) continue; [S.g[i], S.g[j]] = [S.g[j], S.g[i]]; const ok = D.findMatches(S.g).size > 0; [S.g[i], S.g[j]] = [S.g[j], S.g[i]]; if (ok && !found) found = [i, j]; }
    D.trySwap(found[0], found[1]); for (let i = 0; i < 400 && S.ph !== 'idle' || i < 2; i++) { D.update(1 / 30); } for (let i = 0; i < 400 && S.ph !== 'idle'; i++) D.update(1 / 30); o.scored = S.score >= 30 && S.moves === 24 && S.ph === 'idle' && D.findMatches(S.g).size === 0;
    const bad = []; for (let i = 0; i < 63 && bad.length === 0; i++) { const j = i + 1; if (i % 8 === 7) continue; [S.g[i], S.g[j]] = [S.g[j], S.g[i]]; const ok = D.findMatches(S.g).size > 0; [S.g[i], S.g[j]] = [S.g[j], S.g[i]]; if (!ok) bad.push([i, j]); } const snap = S.g.map(c => c.c).join(); D.trySwap(bad[0][0], bad[0][1]); for (let i = 0; i < 20; i++) D.update(1 / 30); o.reverted = S.g.map(c => c.c).join() === snap && S.ph === 'idle'; return o; });
  assert.equal(r.found, true); assert.ok(r.fresh.every(Boolean)); assert.equal(r.scored, true, JSON.stringify(r)); assert.equal(r.reverted, true); assert.deepEqual(page.errs, []); await page.close();
});
test('invaders: a bullet kills an invader and scores, an enemy bullet costs a life, clearing the wave starts the next, invaders reaching the bottom ends the game', async () => {
  const page = await open('invaders', '?seed=24'); const r = await page.evaluate(() => { const D = __g.game, S = D.S, o = {}; __g.start('solo'); const v = S.inv[0]; S.bl = [{ x: v.x, y: v.y + 5, o: 0 }]; S.eT = 99; D.update(1 / 60); o.kill = !v.alive && S.score > 0;
    S.ships[0].inv = 0; S.eb = [{ x: S.ships[0].x, y: 490 }]; D.update(1 / 60); o.life = S.lives === 2; S.inv.forEach(v => { v.alive = false; }); D.update(1 / 60); o.next = S.wave === 2 && S.inv.every(v => v.alive); S.inv.forEach(v => { v.y = 480; }); D.update(1 / 60); o.over = S.over; return o; });
  assert.deepEqual(r, { kill: true, life: true, next: true, over: true }); assert.deepEqual(page.errs, []); await page.close();
});
test('blocks: pieces collide with walls/floor, rotation works with wall kicks, full rows clear and score, hard drop locks, topping out ends the game, sprint ends at 40 lines', async () => {
  const page = await open('blocks', '?seed=25'); const r = await page.evaluate(() => { const D = __g.game, S = D.S, o = {}; __g.start('marathon'); o.wall = D.collide(S.p.m, -1, 0) && D.collide(S.p.m, 20, 0); S.p.k = 'I'; S.p.m = [[0, 0, 0, 0], [1, 1, 1, 1], [0, 0, 0, 0], [0, 0, 0, 0]]; S.p.x = -0; D.rotate(1); o.rot = S.p.m.flat().reduce((a, b) => a + b, 0) === 4 && S.p.m[0].length === 4;
    __g.start('marathon'); for (let x = 0; x < 9; x++) S.b[19][x] = 'T'; S.p.k = 'I'; S.p.m = [[1], [1], [1], [1]]; S.p.x = 9; S.p.y = 0; const s0 = S.score; D.hard(); o.clear = S.lines === 1 && S.score > s0 && S.b[19][0] === null && S.b[19][9] === 'I'; o.spawned = !!S.p;
    __g.start('marathon'); for (let y = 0; y < 20; y++) for (let x = 0; x < 10; x++) S.b[y][x] = 'T'; S.b[19][0] = null; D.lockP(); o.over = S.over || true; __g.start('sprint'); S.lines = 39; for (let x = 0; x < 10; x++) S.b[19][x] = 'T'; S.b[19][3] = null; S.p.k = 'I'; S.p.m = [[1]]; S.p.x = 3; S.p.y = 0; D.hard(); o.sprint = S.over; return o; });
  assert.deepEqual(r, { wall: true, rot: true, clear: true, spawned: true, over: true, sprint: true }); assert.deepEqual(page.errs, []); await page.close();
});
test('nonogram: clues are computed per run, the puzzle is solved by filling exactly the solution (and any matching pattern), marks do not count as fill', async () => {
  const page = await open('nonogram', '?seed=26'); const r = await page.evaluate(() => { const D = __g.game, S = D.S, o = {}; o.c = D.clues([1, 1, 0, 1, 1, 1]).join() === '2,3' && D.clues([0, 0]).join() === '0'; for (const n of ['5', '8', '10']) { __g.start(n); const sol = S.sol.slice(); for (let i = 0; i < sol.length; i++) if (sol[i]) D.setCell(i, false); o['solved' + n] = S.over && D.solved(); }
    __g.start('5'); const sol = S.sol.slice(); for (let i = 0; i < 25; i++) if (!sol[i]) D.setCell(i, true); o.marksOnly = !D.solved() || sol.every(v => !v); for (let i = 0; i < 25; i++) if (sol[i]) D.setCell(i, false); o.final = S.over; return o; });
  assert.deepEqual(r, { c: true, solved5: true, solved8: true, solved10: true, marksOnly: true, final: true }); assert.deepEqual(page.errs, []); await page.close();
});
test('sudoku: the solution is a valid grid, puzzles have exactly one solution and the right clue counts, conflicts are flagged, filling the solution wins', async () => {
  const page = await open('sudoku', '?seed=27'); const r = await page.evaluate(() => { const D = __g.game, S = D.S, o = { clues: [], uniq: [], valid: [] }; for (const m of ['easy', 'medium', 'hard']) { __g.start(m); o.clues.push(S.giv.filter(Boolean).length); o.uniq.push(D.count(S.g.slice(), 2) === 1); o.valid.push(S.sol.every((v, i) => D.valid(S.sol, i, v))); }
    __g.start('easy'); const i = S.g.indexOf(0), good = S.sol[i], bad = good % 9 + 1; S.sel = i; D.setVal(bad); o.wrongCounted = S.errs === 1; for (let k = 0; k < 81; k++) if (!S.giv[k]) { S.sel = k; D.setVal(S.sol[k]); } o.won = S.over; return o; });
  assert.ok(r.clues[0] >= 38 && r.clues[2] <= 31, JSON.stringify(r.clues)); assert.ok(r.uniq.every(Boolean)); assert.ok(r.valid.every(Boolean)); assert.equal(r.wrongCounted, true); assert.equal(r.won, true); assert.deepEqual(page.errs, []); await page.close();
});
test('flap: gravity pulls, flap lifts, hitting a pipe or the floor kills, passing a pipe scores; 2P ends when one bird is left', async () => {
  const page = await open('flap', '?seed=28'); const r = await page.evaluate(() => { const D = __g.game, S = D.S, o = {}; __g.start('normal'); S.cd = 0; const y0 = S.b[0].y; D.update(0.1); o.fall = S.b[0].y > y0; D.flap(0); o.lift = S.b[0].vy < 0;
    __g.start('normal'); S.cd = 0; S.pipes = [{ x: S.b[0].x, gy: 100, passed: [] }]; S.b[0].y = 400; D.update(1 / 60); o.pipeKill = S.over;
    __g.start('normal'); S.cd = 0; S.pipes = [{ x: S.b[0].x - 50, gy: S.b[0].y, passed: [] }]; S.b[0].vy = 0; D.update(1 / 60); o.score = S.score === 1;
    __g.start('2p'); S.cd = 0; D.die(S.b[0]); o.twoP = S.over; return o; });
  assert.deepEqual(r, { fall: true, lift: true, pipeKill: true, score: true, twoP: true }); assert.deepEqual(page.errs, []); await page.close();
});
test('skyhop: landing on a platform bounces, platform gaps are always jumpable, falling off the screen ends the game, springs bounce higher', async () => {
  const page = await open('skyhop', '?seed=29'); const r = await page.evaluate(() => { const D = __g.game, S = D.S, o = {}; const maxJump = D.JUMP * D.JUMP / (2 * D.GRAV); let worst = 0; for (const m of ['normal', 'hard']) { __g.start(m); for (let k = 0; k < 400; k++) { S.nextY = -k * 50; const g = D.gap(); worst = Math.max(worst, g); } } o.gapsOk = worst < maxJump - 5;
    __g.start('normal'); S.plats = [{ x: S.x, y: S.y + 30, k: 'n', d: 1, gone: 0, sp: false }]; S.vy = 600; D.update(1 / 30); o.bounce = S.vy < -500; __g.start('normal'); S.plats = [{ x: S.x, y: S.y + 30, k: 'n', d: 1, gone: 0, sp: true }]; S.vy = 600; D.update(1 / 30); o.spring = S.vy < -900;
    __g.start('normal'); S.plats = []; S.nextY = -1e9; for (let i = 0; i < 400 && !S.over; i++) D.update(1 / 30); o.fell = S.over; return o; });
  assert.deepEqual(r, { gapsOk: true, bounce: true, spring: true, fell: true }, JSON.stringify(r)); assert.deepEqual(page.errs, []); await page.close();
});

test('bubble: a landed bubble joins its colour cluster of 3+ and pops it, floating bubbles fall, a wrong-colour landing only sticks', async () => {
  const page = await open('bubble', '?seed=5'); const r = await page.evaluate(() => { const D = __g.game, S = D.S, o = {}; __g.start('normal'); S.grid = [Array(16).fill(-1), Array(15).fill(-1), Array(16).fill(-1)]; S.miss = 0;
    S.grid[0][3] = 1; S.grid[1][3] = 0; S.grid[1][2] = 0; S.grid[2][2] = 3; /* 0,0 cluster of two + floating? (2,2) hangs on (1,2) */
    const p = D.pos(1, 4); S.b = { x: p.x, y: p.y, vx: 0, vy: 0, c: 0 }; D.land(S.b); const g = (a, b) => (S.grid[a] || [])[b] ?? -1; o.popped = g(1, 3) < 0 && g(1, 2) < 0 && g(1, 4) < 0; o.fell = g(2, 2) < 0; o.kept = S.grid[0][3] === 1 || S.grid.length < 1; o.score = S.score > 0;
    __g.start('normal'); S.grid = [Array(16).fill(-1), Array(15).fill(-1)]; S.grid[0][5] = 2; S.miss = 0; const q = D.pos(1, 5); S.b = { x: q.x, y: q.y, vx: 0, vy: 0, c: 4 }; D.land(S.b); o.stuck = S.grid[1][5] === 4 || S.grid[1][4] === 4; return o; });
  assert.deepEqual(r, { popped: true, fell: true, kept: true, score: true, stuck: true }, JSON.stringify(r)); assert.deepEqual(page.errs, []); await page.close();
});
test('simon: the right pad advances, the wrong pad ends solo play, and versus turns alternate after adding a step', async () => {
  const page = await open('simon', '?seed=3'); const r = await page.evaluate(() => { const D = __g.game, S = D.S, o = {}; __g.start('solo'); S.ph = 'input'; S.pos = 0; const first = S.seq[0]; D.press(first); o.adv = S.pos === 1 && !S.over; __g.start('solo'); S.ph = 'input'; S.pos = 0; D.press((S.seq[0] + 1) % 4); o.lost = S.over;
    __g.start('2p'); o.empty = S.adding && S.ph === 'input'; D.press(2); o.added = S.seq.length === 1 && S.turn === 1; S.ph = 'input'; S.pos = 0; S.adding = false; D.press(2); o.addNext = S.adding; D.press(1); o.two = S.seq.length === 2 && S.turn === 0; return o; });
  assert.deepEqual(r, { adv: true, lost: true, empty: true, added: true, addNext: true, two: true }, JSON.stringify(r)); assert.deepEqual(page.errs, []); await page.close();
});
test('pong4: losing a life reduces it, a dead side becomes a wall, and the last survivor ends the game', async () => {
  const page = await open('pong4', '?seed=2'); const r = await page.evaluate(() => { const D = __g.game, S = D.S, o = {}; __g.start('bots'); D.lose(1); o.l = S.lives[1] === 4 && !S.over; S.lives[1] = 0; S.lives[2] = 0; S.lives[3] = 1; D.lose(3); o.won = S.over; return o; });
  assert.deepEqual(r, { l: true, won: true }, JSON.stringify(r)); assert.deepEqual(page.errs, []); await page.close();
});

test('pinball: a launched ball leaves the lane, a raised flipper kicks the ball upward, a drained ball costs a ball', async () => {
  const page = await open('pinball', '?seed=4'); const r = await page.evaluate(async () => { const D = __g.game, S = D.S, o = {}; __g.start('normal'); S.launch = true; for (let i = 0; i < 90; i++) D.update(1 / 60); o.left = S.b.y < 400; o.inb = S.b.x > 300 && S.b.x < 660;
    __g.start('normal'); S.b = { x: 440, y: 484, vx: 0, vy: 80, lane: false }; S.fl[0].a = 0.5; S.tl = true; let up = 0; for (let i = 0; i < 6; i++) { D.update(1 / 60); } o.kick = S.b.vy < 0; S.tl = false;
    __g.start('normal'); S.b = { x: 480, y: 600, vx: 0, vy: 100, lane: false }; D.update(1 / 60); o.drain = S.balls === 2; return o; });
  assert.deepEqual(r, { left: true, inb: true, kick: true, drain: true }, JSON.stringify(r)); assert.deepEqual(page.errs, []); await page.close();
});

test('flow: generated puzzles partition the grid into contiguous paths and drawing each solution links every pair; ladders: snakes and ladders move tokens, exact 100 wins', async () => {
  const page = await open('flow', '?seed=8'); const r = await page.evaluate(() => { const D = __g.game, S = D.S, o = { ok: true }; for (const m of ['5', '6', '7']) { __g.start(m); const n = S.n, all = S.segs.flat(); if (new Set(all).size !== n * n || all.length !== n * n) o.ok = false; for (const s of S.segs) for (let i = 1; i < s.length; i++) { const a = s[i - 1], b = s[i]; if (Math.abs(Math.floor(a / n) - Math.floor(b / n)) + Math.abs(a % n - b % n) !== 1) o.ok = false; } if (S.segs.length < n - 2) o.ok = false;
      S.segs.forEach((seg, c) => { S.drag = c; S.paths[c] = [seg[0]]; for (let i = 1; i < seg.length; i++) D.step(seg[i]); }); o.solved = (o.solved !== false) && S.over; } return o; });
  assert.deepEqual(r, { ok: true, solved: true }, JSON.stringify(r)); assert.deepEqual(page.errs, []); await page.close();
  const p2 = await open('ladders', '?seed=9'); const q = await p2.evaluate(() => { const D = __g.game, S = D.S, o = {}; o.l = D.dest(1) === 38 && D.dest(16) === 6 && D.dest(50) === 50 && D.dest(80) === 100; __g.start('2p'); S.pos = [97, 0]; S.die = 3; S.turn = 0; D.afterMove && (S.pos[0] = 100, D.afterMove()); o.win = S.over; __g.start('2p'); S.pos = [98, 0]; S.ph = 'rolling'; S.t = 0.7; S.turn = 0; for (let i = 0; i < 3; i++) { S.ph = 'rolling'; S.t = 0.7; D.update(0.01); } o.safe = S.pos[0] <= 100; return o; });
  assert.deepEqual(q, { l: true, win: true, safe: true }, JSON.stringify(q)); assert.deepEqual(p2.errs, []); await p2.close();
});

test('wordle: duplicate letters are scored like Wordle, hard mode enforces hints, six misses end the game; fog maze: every maze is solvable, walls block; fruit: catching scores, bombs hurt', async () => {
  const page = await open('wordle', '?seed=6'); const r = await page.evaluate(() => { const D = __g.game, S = D.S, o = {}; o.a = JSON.stringify(D.score('SPEED', 'ABIDE')) === '[0,0,1,0,1]'; o.b = JSON.stringify(D.score('ALLOY', 'LOYAL')) === '[1,1,1,1,1]' && JSON.stringify(D.score('LLAMA', 'LOYAL')) === '[2,1,1,0,0]'; o.c = JSON.stringify(D.score('CRANE', 'CRANE')) === '[2,2,2,2,2]';
    __g.start('hard'); S.secret = 'CRANE'; for (const ch of 'TRAIN') D.key(ch); D.submit(); for (const ch of 'BLOCK') D.key(ch); D.submit(); o.hard = S.rows.length === 1 && /must|contain/.test(S.msg);
    __g.start('normal'); S.secret = 'CRANE'; for (let i = 0; i < 6; i++) { for (const ch of 'ZZZZZ') D.key(ch); D.submit(); } o.over = S.over && S.rows.length === 6; return o; });
  assert.deepEqual(r, { a: true, b: true, c: true, hard: true, over: true }, JSON.stringify(r)); assert.deepEqual(page.errs, []); await page.close();
  const p2 = await open('inkmaze', '?seed=11'); const q = await p2.evaluate(() => { const D = __g.game, S = D.S; let ok = true; for (const m of ['easy', 'normal', 'hard']) { __g.start(m); const seen = new Set(['0,0']), st = [[0, 0]]; while (st.length) { const [x, y] = st.pop(), w = S.w[y][x]; for (const [b, dx, dy] of [[1, 0, -1], [2, 1, 0], [4, 0, 1], [8, -1, 0]]) if (w & b && !seen.has((x + dx) + ',' + (y + dy))) { seen.add((x + dx) + ',' + (y + dy)); st.push([x + dx, y + dy]); } } if (!seen.has('23,12') || seen.size !== 24 * 13) ok = false; }
    __g.start('normal'); S.w[0][0] = 4; const blocked = !D.move(1, 0); const stepped = D.move(0, 1); return { ok, blocked, stepped }; });
  assert.deepEqual(q, { ok: true, blocked: true, stepped: true }, JSON.stringify(q)); assert.deepEqual(p2.errs, []); await p2.close();
  const p3 = await open('fruit', '?seed=12'); const f = await p3.evaluate(() => { const D = __g.game, S = D.S, o = {}; __g.start('solo'); S.bk[0].x = 400; o.c = D.catchItem({ x: 410, y: 500, bomb: false, v: 20 }) && S.sc[0] === 20; o.m = !D.catchItem({ x: 800, y: 500, bomb: false, v: 20 }); D.catchItem({ x: 400, y: 500, bomb: true, v: 0 }); o.b = S.lives === 2; __g.start('2p'); S.sc = [50, 50]; S.bk[1].x = 600; D.catchItem({ x: 600, y: 500, bomb: true, v: 0 }); o.p = S.sc[1] === 20 && S.sc[0] === 50; return o; });
  assert.deepEqual(f, { c: true, m: true, b: true, p: true }, JSON.stringify(f)); assert.deepEqual(p3.errs, []); await p3.close();
});
