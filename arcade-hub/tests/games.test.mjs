// Depth Arcade regression tests: Brawl Arena + Carrom 3D + Dogfight. Builds the Pages copy into a temp folder, serves it, drives it in headless Chromium.
// Run: npm run test:arcade   (or: node --test arcade-hub/tests/*.test.mjs)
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
const OUT = fs.mkdtempSync(path.join(os.tmpdir(), 'arcade-'));
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.glb': 'model/gltf-binary' };
let server, base, browser;
function loadPlaywright() {
  const roots = [process.env.NODE_PATH, (() => { try { return execSync('npm root -g', { encoding: 'utf8' }).trim(); } catch { return ''; } })()].filter(Boolean).flatMap(p => p.split(path.delimiter));
  for (const r of roots) { try { return createRequire(path.join(r, 'x.js'))('playwright'); } catch { /* next */ } }
  return createRequire(import.meta.url)('playwright');
}
before(async () => {
  execSync(`sh "${ROOT}/arcade-hub/build-pages.sh" "${OUT}"`, { stdio: 'ignore' });
  server = http.createServer((req, res) => { let u = decodeURIComponent(new URL(req.url, 'http://x').pathname); if (u.endsWith('/')) u += 'index.html'; const f = path.join(OUT, u); if (!f.startsWith(OUT)) { res.writeHead(403).end(); return; } fs.readFile(f, (e, b) => { if (e) { res.writeHead(404).end(); return; } res.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }); res.end(b); }); });
  await new Promise(r => server.listen(0, '127.0.0.1', r)); base = `http://127.0.0.1:${server.address().port}`;
  browser = await loadPlaywright().chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
});
after(async () => { await browser?.close(); server?.close(); fs.rmSync(OUT, { recursive: true, force: true }); });

async function open(game, opts = {}) {
  const ctx = await browser.newContext(opts.touch ? { viewport: { width: 915, height: 412 }, hasTouch: true, isMobile: true } : { viewport: { width: 1280, height: 720 } });
  const page = await ctx.newPage(), errors = []; page.on('pageerror', e => errors.push(e.message)); page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  if (opts.seenHow) await page.addInitScript(k => localStorage.setItem(k, '1'), game === 'brawl' ? 'ba-how' : game === 'dogfight' ? 'df-how' : 'cr-how');
  await page.goto(`${base}/${game}/`); await page.waitForFunction(g => g === 'brawl' ? !!window.__ba : g === 'dogfight' ? !!(window.__df && __df.JETS.length === 2) : !!window.__cr, game, { timeout: 60000 });
  return { page, errors, close: () => ctx.close() };
}

// ───────────── Brawl Arena
test('brawl: first PLAY shows How to play, then the match starts; no errors', async () => {
  const { page, errors, close } = await open('brawl');
  await page.click('#play'); assert.ok(await page.isVisible('#how')); assert.ok((await page.textContent('#steps')).includes('6 shots'));
  await page.click('.lang button[data-l="hi"]'); assert.ok((await page.textContent('#steps')).includes('गोली'));
  await page.click('#howok'); assert.equal(await page.evaluate(() => __ba.G.mode), 'play');
  await page.evaluate(() => __ba.sim(120)); assert.deepEqual(errors, []); await close();
});
test('brawl: holding fire does not empty all 6 shots in one go (fire cooldown)', async () => {
  const { page, close } = await open('brawl', { seenHow: true }); await page.click('#play');
  const r = await page.evaluate(() => { __ba.sim(80); const me = __ba.G.me, n0 = __ba.bullets.filter(b => b.owner === me).length; __ba.shoot(me, 0); __ba.shoot(me, 0); __ba.shoot(me, 0); return { shots: __ba.bullets.filter(b => b.owner === me).length - n0, ammo: me.ammo }; });
  assert.equal(r.shots, 1); assert.equal(r.ammo, 5); await close();
});
test('brawl: a shot that misses everyone comes back; a hit does not; touch auto-aim snaps to a nearby enemy', async () => {
  const { page, close } = await open('brawl', { seenHow: true }); await page.click('#play');
  const r = await page.evaluate(() => { const me = __ba.G.me, e = __ba.units[1]; for (const u of __ba.units) if (u !== me) { u.bot = false; u.x = 30; u.z = -30; } __ba.sim(80); me.x = 0; me.z = 0; me.reload = 0; __ba.obs.length = 0;
    __ba.shoot(me, Math.PI); const a1 = me.ammo; __ba.sim(20); const miss = me.ammo;   // nobody there: refunded
    e.x = 0; e.z = 5; e.vx = e.vz = 0; e.hidden = false; me.cd = 0; me.reload = 0; __ba.shoot(me, 0); const a2 = me.ammo; __ba.sim(20);
    return { a1, miss, a2, hit: me.ammo, ehp: e.hp }; });
  assert.equal(r.a1, 5); assert.equal(r.miss, 6); assert.ok(r.ehp < 100, 'enemy hit'); assert.equal(r.hit, r.a2, 'a hit is not refunded'); await close();
});
test('brawl: the hang: standing at Shelly spawn (z -8.6) the storm circle must not project millions of px (dashes froze/crashed phones)', async () => {
  const { page, close } = await open('brawl', { seenHow: true, touch: true }); await page.tap('#play');
  const worst = await page.evaluate(async () => { const B = __ba, me = B.G.me, P = CanvasRenderingContext2D.prototype, raf = () => new Promise(r => requestAnimationFrame(r)); let mx = 0;
    const wrap = k => { const o = P[k]; P[k] = function (x, y) { mx = Math.max(mx, Math.abs(x), Math.abs(y)); return o.call(this, x, y); }; return o; }, oL = wrap('lineTo'), oM = wrap('moveTo');
    for (const z of [-8, -8.4, -8.6, -8.8, -9.5, -12, -20, -30]) { me.x = 27.7; me.z = z; me.hp = 1e9; B.G.t = 5; for (let i = 0; i < 25; i++) await raf(); }
    P.lineTo = oL; P.moveTo = oM; return mx; });
  assert.ok(worst < 5000, `HUD drew at ${worst} px`); await close();
});
test('brawl: tap auto-aim points at the nearest visible enemy', async () => {
  const { page, close } = await open('brawl', { seenHow: true }); await page.click('#play');
  const d = await page.evaluate(() => { const me = __ba.G.me, e = __ba.units[1]; for (const u of __ba.units) if (u !== me) { u.x = 30; u.z = 30; } me.x = 0; me.z = 0; e.x = 6; e.z = 0; e.vx = e.vz = 0; e.hidden = false; return __ba.autoAim(me); });
  assert.ok(Math.abs(d - Math.PI / 2) < 0.05, `aim ${d}`); await close();
});
test('brawl: HP heals after 3 s without hits or shots; pause freezes the game', async () => {
  const { page, close } = await open('brawl', { seenHow: true }); await page.click('#play');
  const r = await page.evaluate(() => { const me = __ba.G.me; for (const u of __ba.units) if (u !== me) u.bot = false; __ba.sim(90); me.x = me.z = 0; me.hp = 30; me.lastHurt = me.lastShot = -99; __ba.sim(30); const hp = me.hp; __ba.setPause(true); const t = __ba.G.t; return { hp, paused: __ba.G.paused, t }; });
  assert.ok(r.hp > 30, `hp ${r.hp}`); assert.ok(r.paused); assert.ok(await page.isVisible('#pause'));
  await page.waitForTimeout(300); assert.equal(await page.evaluate(() => __ba.G.t), r.t); await page.click('#resume'); assert.equal(await page.evaluate(() => __ba.G.paused), false); await close();
});
test('brawl: a death timer from a quit match does not end the next match', async () => {
  const { page, close } = await open('brawl', { seenHow: true }); await page.click('#play');
  await page.evaluate(() => { __ba.sim(90); const me = __ba.G.me; me.hp = 1; me.x = 999; __ba.sim(2); });   // dies in the storm -> endGame in 1.4 s
  await page.evaluate(() => { __ba.setPause(true); }); await page.click('#quit'); await page.click('#play');
  await page.waitForTimeout(1800); assert.equal(await page.evaluate(() => __ba.G.mode), 'play'); assert.equal(await page.isVisible('#end'), false); await close();
});
test('brawl: end screen shows rank and stats; PLAY AGAIN restarts', async () => {
  const { page, close } = await open('brawl', { seenHow: true }); await page.click('#play');
  await page.evaluate(() => { __ba.G.rank = 4; __ba.endGame(false); }); assert.ok(await page.isVisible('#end')); assert.ok((await page.textContent('#endt')).includes('#4'));
  await page.click('#again'); assert.equal(await page.evaluate(() => __ba.G.mode), 'play'); await close();
});
test('brawl: touch: fixed right joystick; inner ring only aims, outer FIRE ring keeps shooting until the 6 shots run out; lifting stops; touches elsewhere do nothing', async () => {
  const { page, errors, close } = await open('brawl', { seenHow: true, touch: true }); await page.tap('#play');
  await page.evaluate(() => { __ba.sim(80); for (const u of __ba.units) if (u !== __ba.G.me) { u.alive = false; } }); assert.ok(await page.isVisible('#sr')); assert.ok(await page.isVisible('#tsup'));
  const cdp = await page.context().newCDPSession(page), tp = async (type, x, y) => { await cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] }); await page.waitForTimeout(120); };
  const home = await page.evaluate(() => { const r = document.getElementById('sr').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; });
  const mine = () => page.evaluate(() => { const me = __ba.G.me; __ba.sim(20); return { n: me.fired || 0, face: me.face, ammo: me.ammo }; });
  await tp('touchStart', 460, 150); await tp('touchMove', 520, 150); assert.equal((await mine()).n, 0, 'a touch in the middle must not shoot'); await tp('touchEnd');
  await tp('touchStart', home[0], home[1]); await tp('touchMove', home[0] + 20, home[1]); await tp('touchMove', home[0] + 30, home[1]);
  assert.equal((await mine()).n, 0, 'inner ring = aim only'); assert.equal(await page.evaluate(() => document.getElementById('sr').classList.contains('fire')), false);
  const r0 = await page.evaluate(() => document.getElementById('sr').getBoundingClientRect().left);
  await tp('touchMove', home[0] + 90, home[1]); const a = await mine(); const b = await mine();
  assert.ok(a.n >= 1 && b.n >= a.n + 1, `keeps shooting at the edge: ${a.n} then ${b.n}`); assert.ok(Math.abs(b.face - Math.PI / 2) < 0.25, `face ${b.face}`); { const u = await page.evaluate(() => { const me = __ba.G.me; me.ammo = 2; me.cd = 0; __ba.sim(1); return me.ammo; }); assert.ok(u < 2, 'joystick fire uses the normal shots'); }   /* a miss comes back later, so check right after the shot */
  assert.ok(await page.evaluate(() => document.getElementById('sr').classList.contains('fire')));
  { const h = await page.evaluate(() => { const me = __ba.G.me; for (const b of __ba.bullets) b.hit = true; me.ammo = 0; me.reload = 0; const f0 = me.fired; __ba.sim(10); return me.fired - f0; }); assert.equal(h, 0, 'no shots once the 6 are used (until reload)'); }
  await tp('touchMove', home[0] + 25, home[1]); const c = await mine(), d = await mine(); assert.equal(d.n, c.n, 'pulling back in stops shooting');
  await tp('touchMove', home[0] + 90, home[1]); await page.evaluate(() => __ba.sim(1)); await tp('touchEnd'); const e = await mine(), f = await mine(); assert.equal(f.n, e.n, 'lifting the thumb stops; no extra shot');
  const left = await page.evaluate(() => document.getElementById('sr').getBoundingClientRect().left); assert.ok(Math.abs(left - r0) < 2, 'joystick stays in place');
  assert.deepEqual(errors, []); await close();
});
test('brawl: no leaks across matches: GPU geometries stay flat, smoke never recompiles its shader, HUD does not rewrite the DOM every frame', async () => {
  const { page, errors, close } = await open('brawl', { seenHow: true }); await page.click('#play'); await page.waitForTimeout(500);
  const r = await page.evaluate(async () => { const B = __ba, i = B.renderer.info, out = [], raf = () => new Promise(r => requestAnimationFrame(r));
    for (let m = 0; m < 6; m++) { B.startGame(); B.G.me.hp = 1e9; for (let k = 0; k < 8; k++) { B.sim(40); await raf(); } out.push({ geo: i.memory.geometries, prog: i.programs.length }); }
    const top = document.getElementById('top'); let muts = 0; const mo = new MutationObserver(l => muts += l.length); mo.observe(top, { childList: true, subtree: true, characterData: true });
    for (let k = 0; k < 20; k++) await raf(); mo.disconnect(); return { out, muts }; });
  const d = k => r.out[5][k] - r.out[0][k];   // a leak adds ~50 geometries per match; first-time items (a cube, a crate puff) may add one or two once
  assert.ok(d('geo') <= 3, 'geometries ' + JSON.stringify(r.out)); assert.ok(d('prog') <= 2, 'shaders ' + JSON.stringify(r.out));
  assert.ok(r.muts < 20, `#top rewritten ${r.muts} times in 20 frames`); assert.deepEqual(errors, []); await close();
});
test('brawl: a diagonal drag on screen shoots along that same diagonal on screen (tilted camera corrected)', async () => {
  const { page, close } = await open('brawl', { seenHow: true, touch: true }); await page.tap('#play');
  const r = await page.evaluate(() => { const B = __ba, me = B.G.me; B.sim(80); for (const u of B.units) if (u !== me) u.alive = false; const a = B.screenDir(me, 1, -1), cam = B.cam;
    const p0 = new B.THREE.Vector3(me.x, 1.2, me.z).project(cam), p1 = new B.THREE.Vector3(me.x + Math.sin(a) * 10, 1.2, me.z + Math.cos(a) * 10).project(cam);
    return Math.atan2((p1.y - p0.y) * innerHeight, (p1.x - p0.x) * innerWidth) * 180 / Math.PI; });
  assert.ok(Math.abs(r - 45) < 3, `on-screen angle ${r}`); await close();
});

// ───────────── Carrom 3D
const setup = fn => `(() => { const G = __cr.G; __cr.newGame(); G.gen++; ${fn} })()`;   // gen++ stops the opening turn's timers
test('carrom: first PLAY shows How to play (EN/HI); board fits the screen; no errors', async () => {
  for (const touch of [false, true]) {
    const { page, errors, close } = await open('carrom', { touch }); await page.click('#play'); assert.ok(await page.isVisible('#how'));
    await page.click('.lang button[data-l="hi"]'); assert.ok((await page.textContent('#steps')).includes('रानी')); await page.click('#howok');
    const out = await page.evaluate(() => { const c = __cr.cam, res = []; for (const x of [-45.5, 45.5]) for (const z of [-45.5, 45.5]) { const v = c.position.clone().set(x, 0, z).project(c); res.push(Math.max(Math.abs(v.x), Math.abs(v.y))); } return Math.max(...res); });
    assert.ok(out < 1, `board corner off screen (${out})`); assert.deepEqual(errors, []); await close();
  }
});
test('carrom: you win with all coins when the OPPONENT covered the queen', async () => {
  const { page, close } = await open('carrom', { seenHow: true }); await page.click('#play');
  const r = await page.evaluate(setup(`G.queenCovered = [false, true]; const q = G.ps.find(p => p.kind === 'q'); q.inPlay = false;
    const w = G.ps.filter(p => p.kind === 'w'); w.forEach(p => { p.inPlay = false; }); G.turn = 0; G.shotLog = { pocketed: [w[0]] }; __cr.movingDone(); return { over: G.over, phase: G.phase };`));
  assert.ok(r.over); assert.ok(await page.isVisible('#end')); assert.ok((await page.textContent('#endt')).includes('WIN')); await close();
});
test("carrom: sinking the opponent's last coin before the queen is gone returns it (no endless game)", async () => {
  const { page, close } = await open('carrom', { seenHow: true }); await page.click('#play');
  const r = await page.evaluate(setup(`const b = G.ps.filter(p => p.kind === 'b'); b.forEach(p => { p.inPlay = false; }); G.turn = 0; G.shotLog = { pocketed: [b[0]] }; __cr.movingDone(); return { left: __cr.coinsLeft(1), over: G.over, turn: G.turn };`));
  assert.equal(r.left, 1); assert.equal(r.over, false); assert.equal(r.turn, 1); await close();
});
test('carrom: striker in a pocket is a foul: a coin comes back and the turn passes', async () => {
  const { page, close } = await open('carrom', { seenHow: true }); await page.click('#play');
  const r = await page.evaluate(setup(`const w = G.ps.filter(p => p.kind === 'w'); w[0].inPlay = false; w[1].inPlay = false; G.striker.inPlay = false; G.turn = 0; G.shotLog = { pocketed: [w[1], G.striker] }; __cr.movingDone(); return { left: __cr.coinsLeft(0), turn: G.turn, fouls: G.stats[0].fouls };`));
  assert.equal(r.left, 8); assert.equal(r.turn, 1); assert.equal(r.fouls, 1); await close();
});
test('carrom: queen covered with own coin on the next shot; uncovered queen returns', async () => {
  const { page, close } = await open('carrom', { seenHow: true }); await page.click('#play');
  const r = await page.evaluate(setup(`const q = G.ps.find(p => p.kind === 'q'), w = G.ps.filter(p => p.kind === 'w');
    q.inPlay = false; G.turn = 0; G.shotLog = { pocketed: [q] }; __cr.movingDone(); const pend = G.queenPending[0], turn1 = G.turn;
    w[0].inPlay = false; G.shotLog = { pocketed: [w[0]] }; __cr.movingDone(); return { pend, turn1, covered: G.queenCovered[0] };`));
  assert.ok(r.pend); assert.equal(r.turn1, 0); assert.ok(r.covered); await close();
});
test('carrom: striker on top of a coin cannot shoot; aim guide finds the coin ahead', async () => {
  const { page, close } = await open('carrom', { seenHow: true }); await page.click('#play');
  const r = await page.evaluate(() => { const G = __cr.G; G.gen++; G.phase = 'place'; G.turn = 0; const s = G.striker, c = G.ps.find(p => p.kind === 'w'); c.x = 10; c.y = -10; s.x = 10; s.y = -29; const pr = __cr.predict(s.x, s.y, 0, 1, 60); c.x = s.x; c.y = s.y; __cr.easyShoot(); return { hit: pr.coin === c, phase: G.phase }; });
  assert.ok(r.hit); assert.equal(r.phase, 'place'); await close();
});
test('carrom EASY controls: touch the board aims at it, SHOOT fires with the power bar', async () => {
  const { page, close } = await open('carrom', { seenHow: true }); await page.click('#play');
  await page.waitForFunction(() => __cr.G.phase === 'place'); assert.ok(await page.isVisible('#shoot'));
  const p = await page.evaluate(() => { const s = __cr.G.striker, v = __cr.cam.position.clone().set(s.x, 1, -s.y).project(__cr.cam); return [(v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight]; });
  await page.mouse.move(p[0], p[1]); await page.mouse.down(); await page.mouse.move(p[0] + 60, p[1], { steps: 6 }); await page.mouse.up();
  assert.ok(await page.evaluate(() => __cr.G.striker.x) > 3);
  await page.$eval('#spos', el => { el.value = '-12'; el.dispatchEvent(new Event('input')); }); assert.equal(await page.evaluate(() => __cr.G.striker.x), -12);
  await page.mouse.click(p[0] + 200, p[1] - 200);
  const a = await page.evaluate(() => __cr.G.aim); assert.ok(a > 0.2 && a < 1.4, `aim ${a}`);
  await page.click('#shoot'); assert.equal(await page.evaluate(() => __cr.G.phase), 'moving'); await close();
});
test('carrom SLINGSHOT controls: pulling back shoots', async () => {
  const { page, close } = await open('carrom', { seenHow: true }); await page.selectOption('#ctrl', 'sling'); await page.click('#play');
  await page.waitForFunction(() => __cr.G.phase === 'place');
  const p = await page.evaluate(() => [innerWidth / 2 + 40, innerHeight * 0.3]);
  await page.mouse.move(p[0], p[1]); await page.mouse.down(); await page.mouse.move(p[0], p[1] + 140, { steps: 6 }); await page.mouse.up();
  assert.equal(await page.evaluate(() => __cr.G.phase), 'moving'); await close();
});
test('brawl: PRACTICE walks through all steps (move, crate, cube, dummy, super, bush) and ends on "ready"', async () => {
  const { page, errors, close } = await open('brawl', { seenHow: true }); await page.click('#practice');
  assert.ok(await page.isVisible('#tut')); assert.equal(await page.evaluate(() => __ba.units.length), 1);
  const steps = await page.evaluate(async () => {
    const B = __ba, me = B.G.me, seen = [], wait = () => new Promise(r => setTimeout(r, 1000));
    const go = async fn => { seen.push(B.G.tut.step); fn(); B.sim(2); await wait(); B.sim(2); };
    await go(() => { me.x = B.G.tut.goal.x; me.z = B.G.tut.goal.z; });
    await go(() => { const c = B.G.tut.crate; for (let i = 0; i < 3; i++) { me.cd = 0; me.ammo = 3; B.shoot(me, Math.atan2(c.x - me.x, c.z - me.z)); B.sim(30); } });
    await go(() => { const c = B.cubes[0]; me.x = c.x; me.z = c.z; });
    await go(() => { B.G.tut.dummy.hp = 0.5; me.cd = 0; me.ammo = 3; const d = B.G.tut.dummy; B.shoot(me, Math.atan2(d.x - me.x, d.z - me.z)); B.sim(40); });
    await go(() => { me.sup = 100; window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' })); });
    await go(() => { me.x = B.G.tut.bush.x; me.z = B.G.tut.bush.z; });
    return seen;
  });
  assert.deepEqual(steps, [0, 1, 2, 3, 4, 5]); assert.ok(await page.isVisible('#end')); assert.ok((await page.textContent('#endt')).includes('ready'));
  await page.click('#again'); assert.equal(await page.evaluate(() => __ba.units.length > 3), true); assert.deepEqual(errors, []); await close();
});
test('carrom: the computer does not clear the board in one turn (hand error grows with each extra turn)', async () => {
  const { page, close } = await open('carrom', { seenHow: true }); await page.click('#play');
  await page.evaluate(() => { __cr.G.gen++; });
  // run the AI planner headlessly many times from the opening layout and count pocketed black coins in a single uninterrupted turn
  const best = await page.evaluate(async () => {
    let maxRun = 0;
    for (let game = 0; game < 3; game++) {
      __cr.newGame(); const G = __cr.G; G.gen++; G.skill = 1; G.turn = 1; let run = 0;
      for (let shot = 0; shot < 12; shot++) {
        G.phase = 'ai'; G.aiAnim = null; const s = G.striker; s.inPlay = true; s.vx = s.vy = 0; s.y = __cr.P.BASE_Y; s.x = 0;
        const gen = G.gen; await new Promise(r => { const t = setInterval(() => { if (G.aiAnim) { clearInterval(t); r(); } }, 5); __cr.aiPlanForTest(); });
        const a = G.aiAnim; s.x = a.x; G.aiAnim = null; __cr.shoot(Math.cos(a.aim) * a.v, Math.sin(a.aim) * a.v);
        const before = __cr.coinsLeft(1); for (let k = 0; k < 40 && __cr.anyMoving(G.ps); k++) __cr.stepSim(G.ps, 240);
        const got = before - __cr.coinsLeft(1), foul = !G.striker.inPlay; G.aiStreak = got > 0 && !foul ? (G.aiStreak || 0) + 1 : 0;
        if (got > 0 && !foul) run += got; else break;
      }
      maxRun = Math.max(maxRun, run);
    }
    return maxRun;
  });
  assert.ok(best < 9, `AI cleared ${best} coins in one turn`); await close();
});

// ───────────── Dogfight
test('dogfight: both owner jets load, first PLAY shows How to fly, sky + sea only, flying runs without errors', async () => {
  const { page, errors, close } = await open('dogfight');
  await page.click('#bPractice'); await page.waitForSelector('#how', { state: 'visible' }); assert.ok((await page.textContent('#hsteps')).includes('LOCK-ON'));
  assert.equal(await page.evaluate(() => __df.G.paused), true); await page.click('#howok');
  const r = await page.evaluate(() => { __df.sim(600); return { mode: __df.G.mode, h: __df.heightAt(1234, -987), t: __df.G.matchT, me: __df.G.me.jet, bots: __df.G.planes.filter(p => p.isBot).map(p => p.jet) }; });
  assert.equal(r.mode, 'play'); assert.equal(r.h, 0); assert.ok(r.t < 300 - 9); assert.equal(r.me, 0); assert.ok(r.bots.every(j => j === 1));
  assert.deepEqual(errors, []); await close();
});
test('dogfight: on-screen buttons work by touch: FIRE, BOOST, FLARES (decoy), EVADE, TGT, CAM, PAUSE', async () => {
  const { page, errors, close } = await open('dogfight', { touch: true, seenHow: true });
  await page.tap('#bPractice'); await page.waitForTimeout(300);
  const box = async id => { const b = await page.locator(id).boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; };
  // hold FIRE + BOOST with two fingers through the real pointer handlers
  const cdp = await page.context().newCDPSession(page); const [fx, fy] = await box('#bfire'), [bx, by] = await box('#bboost');
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: fx, y: fy, id: 1 }, { x: bx, y: by, id: 2 }] });
  const held = await page.evaluate(() => { const G = __df.G, me = G.me; me.invuln = 0; const s0 = G.shots, b0 = me.boost; __df.sim(60); return { shots: G.shots - s0, boost: me.boost < b0 - 10, fireOn: document.getElementById('bfire').classList.contains('on') }; });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  assert.ok(held.shots >= 10, `shots ${held.shots}`); assert.ok(held.boost); assert.ok(held.fireOn);
  const m = await page.evaluate(() => { const G = __df.G, me = G.me, e = G.planes[1]; return (window.__tm = __df.addMissile(e.id, me.pos.clone().add(new __df.THREE.Vector3(0, 0, 400)).toArray(), [0, 0, -1], 200, me.id)) && __df.missiles.length; });
  assert.ok(m >= 1);
  await page.tap('#bflare');
  const f = await page.evaluate(() => ({ fl: __df.G.me.flares, decoyed: window.__tm.tid === __df.G.me.id ? 1 : 0 }));
  assert.equal(f.fl, 4); assert.equal(f.decoyed, 0);
  await page.tap('#bevade'); assert.ok(await page.evaluate(() => !!__df.G.me.mv));
  await page.tap('#btgt'); assert.ok(await page.evaluate(() => !!__df.G.pick));
  await page.tap('#bcam'); assert.equal(await page.evaluate(() => __df.G.cam), 1);
  await page.tap('#bpause'); assert.ok(await page.isVisible('#pause')); const t = await page.evaluate(() => __df.G.time > 0 && __df.G.matchT);
  await page.waitForTimeout(400); assert.equal(await page.evaluate(() => __df.G.matchT), t); await page.tap('#resume'); assert.equal(await page.evaluate(() => __df.G.paused), false);
  assert.deepEqual(errors, []); await close();
});
test('dogfight: locking takes time, then a missile homes in; 12 kills ends the mission with a score screen', async () => {
  const { page, close } = await open('dogfight', { seenHow: true }); await page.click('#bPractice');
  const r = await page.evaluate(() => {
    const { G, THREE } = __df, me = G.me, e = G.planes[1]; for (const p of G.planes) if (p.isBot) p.isBot = false;   // freeze AI
    const f = new THREE.Vector3(0, 0, -1).applyQuaternion(me.q); e.pos.copy(me.pos).addScaledVector(f, 900); e.q.copy(me.q); e.speed = 0; e.invuln = 0; e.hp = 100; e.skill = 0; e.flares = 0; e.mvCd = 99;
    let first = null; for (let i = 0; i < 120 && !first; i++) { e.pos.copy(me.pos).addScaledVector(new THREE.Vector3(0, 0, -1).applyQuaternion(me.q), 900); __df.sim(1); if (me.lock === e && me.lockT >= __df.T.LOCK_TIME * 1.4) first = i; }
    __df.action('bmiss'); for (let i = 0; i < 240 && e.alive; i++) { e.pos.copy(me.pos).addScaledVector(new THREE.Vector3(0, 0, -1).applyQuaternion(me.q), 900); __df.sim(1); }
    return { lockFrames: first, hp: e.hp, pts: G.pts };
  });
  assert.ok(r.lockFrames > 30, `lock after ${r.lockFrames} frames`); assert.ok(r.hp < 100, `missile hit: hp ${r.hp}`); assert.ok(r.pts >= 100);
  await page.evaluate(() => { const G = __df.G; G.score.get(G.me.id).kills = 12; __df.sim(1); });
  assert.ok(await page.isVisible('#end')); assert.equal(await page.textContent('#endt'), 'MISSION COMPLETE');
  await page.click('#again'); assert.equal(await page.evaluate(() => __df.G.over), false); await close();
});
