// Sky Brawl regression tests. Run: NODE_PATH=$(npm root -g) node --test skybrawl/tests/skybrawl.test.mjs  (needs `python3 skybrawl/build.py` first)
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
import http from 'node:http'; import fs from 'node:fs';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'depth-arcade', 'skybrawl', 'preview1');
const MIME = { '.html': 'text/html', '.js': 'text/javascript' };
const server = http.createServer((q, r) => { let f = path.join(ROOT, decodeURIComponent(new URL(q.url, 'http://x').pathname)); if (f.endsWith(path.sep)) f += 'index.html'; fs.readFile(f, (e, b) => e ? r.writeHead(404).end() : r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }).end(b)); });
await new Promise(r => server.listen(0, '127.0.0.1', r));
const URL0 = `http://127.0.0.1:${server.address().port}/`;
let browser;
test.before(async () => { browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }); });
test.after(async () => { await browser.close(); server.close(); });
async function page(q, opts = {}) { const p = await browser.newPage(Object.assign({ viewport: { width: 480, height: 270 } }, opts)); p.errs = []; p.on('pageerror', e => p.errs.push(e.message)); await p.goto(URL0 + q); await p.waitForTimeout(300); return p; }

test('menu boots with no errors and 4 fighter cards', async () => {
  const p = await page(''); assert.equal(await p.locator('.cc').count(), 4); assert.deepEqual(p.errs, []); await p.close();
});
test('fighters land, jump ~200px, double jump reaches the top platform', async () => {
  const p = await page('?auto=1&bots=1&skip=1&n=2&seed=3');
  const r = await p.evaluate(() => {
    const S = __sb, G = S.G; G.mode = 'paused'; const [a, v] = G.fighters; a.ai.t = v.ai.t = 1e9; a.x = -100; a.y = -300; a.vx = a.vy = 0; v.x = 380; v.y = -50; a.state = v.state = 'free'; a.grounded = false; S.step(240);
    const landed = a.y === 0 && a.grounded; a.x = 0; a.y = 0; a.vx = a.vy = 0; a.state = 'free'; a.buf.jump = .1; let top = 0; for (let i = 0; i < 160; i++) { a.inp.jump = true; S.step(1); top = Math.min(top, a.y); }
    a.x = 0; a.y = 0; a.vx = a.vy = 0; a.state = 'free'; a.grounded = true; a.jumpsLeft = 1; a.buf.jump = .1; let top2 = 0; for (let i = 0; i < 200; i++) { a.inp.jump = true; if (i === 62) a.buf.jump = .1; S.step(1); top2 = Math.min(top2, a.y); }
    return { landed, jump: -top, dj: -top2 };
  });
  assert.ok(r.landed); assert.ok(r.jump > 170 && r.jump < 240, 'jump ' + r.jump); assert.ok(r.dj > 340, 'double jump ' + r.dj); assert.deepEqual(p.errs, []); await p.close();
});
test('attacks hurt, damage scales knockback, high % launches off stage', async () => {
  const p = await page('?auto=1&bots=1&skip=1&n=2&seed=3');
  const r = await p.evaluate(() => {
    const S = __sb, G = S.G; G.mode = 'paused'; const [a, v] = G.fighters; a.ai.t = v.ai.t = 1e9; const out = {};
    const hit = d => { G.fighters.forEach(f => { f.alive = true; f.stocks = 3; f.state = 'free'; f.inv = 0; f.hitImm = 0; f.hitlag = 0; f.mv = null; f.jumpsLeft = 1; f.buf = { jump: 0, atk: 0, heavy: 0, dodge: 0 }; });
      a.x = 0; a.y = 0; a.vx = a.vy = 0; a.face = 1; v.x = 40; v.y = 0; v.vx = v.vy = 0; v.dmg = d; v.grounded = true; a.state = 'atk'; a.mv = a.ch.moves.heavyS; a.at = a.mv.su; a.hitSet = new Set(); a.lunged = true; a.atkId = 9;
      for (let i = 0; i < 4 && v.state !== 'hurt'; i++) S.step(1); let mx = 0, dead = false; for (let i = 0; i < 720; i++) { S.step(1); mx = Math.max(mx, Math.abs(v.x)); if (!v.alive) { dead = true; break; } if (v.y > 700) break; } return { hurt: v.dmg > d, mx, dead }; };
    out.lo = hit(0); out.mid = hit(90); out.hi = hit(220); return out;
  });
  assert.ok(r.lo.hurt && r.mid.hurt); assert.ok(r.lo.mx < r.mid.mx && r.mid.mx < r.hi.mx, JSON.stringify(r)); assert.ok(!r.lo.dead && r.hi.dead, JSON.stringify(r)); assert.deepEqual(p.errs, []); await p.close();
});
for (const [stage, n, lvl, seed] of [[0, 4, 1, 11], [1, 3, 2, 12]]) test(`bot match completes on stage ${stage} (${n} fighters, level ${lvl})`, async () => {
  const p = await page(`?auto=1&bots=1&skip=1&n=${n}&stage=${stage}&lvl=${lvl}&seed=${seed}`);
  const r = await p.evaluate(() => { const S = __sb, G = S.G; let steps = 0, nan = false; while (G.mode !== 'over' && G.endT < 2.2 && steps < 120 * 400) { S.step(30); steps += 30; for (const f of G.fighters) if (!isFinite(f.x + f.y + f.vx + f.vy)) nan = true; } return { done: G.mode === 'over' || G.endT >= 2.2, secs: steps / 120, nan, alive: G.fighters.filter(f => f.stocks > 0).length, dealt: G.fighters.reduce((s, f) => s + f.dealt, 0) }; });
  assert.ok(r.done && !r.nan, JSON.stringify(r)); assert.ok(r.alive <= 1, JSON.stringify(r)); assert.ok(r.dealt > 100); assert.ok(r.secs > 15, 'match too short ' + r.secs); assert.deepEqual(p.errs, []); await p.close();
});
test('keyboard: P1 can run, jump and land a hit on a bot', async () => {
  const p = await page('?auto=1&n=2&seed=9&lvl=0'); await p.evaluate(() => { __sb.G.fighters[1].ai.t = 1e9; }); await p.evaluate(() => { const G = __sb.G; G.mode = 'fight'; G.count = 0; for (const f of G.fighters) f.state = 'free'; }); await p.waitForTimeout(300);
  const st = () => p.evaluate(() => { const f = __sb.G.fighters; return { mode: __sb.G.mode, x: f[0].x, y: f[0].y, dealt: f[0].dealt }; });
  const s0 = await st(); assert.equal(s0.mode, 'fight');
  await p.keyboard.down('KeyD'); await p.waitForTimeout(500); await p.keyboard.up('KeyD'); const s1 = await st(); assert.ok(s1.x > s0.x + 80, 'ran right');
  await p.keyboard.press('Space'); await p.waitForTimeout(160); const s2 = await st(); assert.ok(s2.y < -20, 'jumped');
  await p.waitForTimeout(900); await p.evaluate(() => { __sb.G.fighters[1].ai.t = 0; });
  for (let i = 0; i < 60 && (await st()).dealt === 0; i++) { const d = await p.evaluate(() => { const f = __sb.G.fighters; return f[1].x - f[0].x; }); await p.keyboard.up(d > 0 ? 'KeyA' : 'KeyD'); await p.keyboard.down(d > 0 ? 'KeyD' : 'KeyA'); if (Math.abs(d) < 120) await p.keyboard.press('KeyJ'); await p.waitForTimeout(130); }
  await p.keyboard.up('KeyA'); await p.keyboard.up('KeyD'); assert.ok((await st()).dealt > 0, 'landed a hit'); assert.deepEqual(p.errs, []); await p.close();
});
test('touch: floating stick moves P1 and buttons jump/attack', async () => {
  const p = await page('?auto=1&n=2&seed=9&lvl=0', { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true }); await p.evaluate(() => { __sb.G.fighters[1].ai.t = 1e9; }); await p.evaluate(() => { const G = __sb.G; G.mode = 'fight'; G.count = 0; for (const f of G.fighters) f.state = 'free'; }); await p.waitForTimeout(300);
  assert.ok(await p.locator('#touch').isVisible());
  const x0 = await p.evaluate(() => __sb.G.fighters[0].x);
  await p.evaluate(() => { const z = document.getElementById('zone'); const ev = (t, x, y) => z.dispatchEvent(new PointerEvent(t, { pointerId: 7, clientX: x, clientY: y, bubbles: true, isPrimary: true, pointerType: 'touch' })); ev('pointerdown', 120, 300); ev('pointermove', 190, 300); window.__ev = ev; });
  await p.waitForTimeout(500); const x1 = await p.evaluate(() => __sb.G.fighters[0].x); await p.evaluate(() => __ev('pointerup', 190, 300)); assert.ok(x1 > x0 + 60, `stick moved ${x0}->${x1}`);
  await p.evaluate(() => { const b = document.querySelector('.tb.jump'); b.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 8, bubbles: true })); setTimeout(() => b.dispatchEvent(new PointerEvent('pointerup', { pointerId: 8, bubbles: true })), 80); });
  await p.waitForTimeout(160); assert.ok((await p.evaluate(() => __sb.G.fighters[0].y)) < -20, 'jump button'); assert.deepEqual(p.errs, []); await p.close();
});
test('2 players: both humans can be controlled and menu start works', async () => {
  const p = await page(''); await p.click('#o-mode button:nth-child(2)'); await p.click('#go'); await p.evaluate(() => { const G = __sb.G; G.mode = 'fight'; G.count = 0; for (const f of G.fighters) f.state = 'free'; }); await p.waitForTimeout(300);
  const hum = await p.evaluate(() => __sb.G.fighters.map(f => f.human)); assert.deepEqual(hum.slice(0, 2), [0, 1]);
  const x0 = await p.evaluate(() => __sb.G.fighters[1].x); await p.keyboard.down('ArrowLeft'); await p.waitForTimeout(400); await p.keyboard.up('ArrowLeft'); const x1 = await p.evaluate(() => __sb.G.fighters[1].x); assert.ok(x1 < x0 - 40, 'P2 moved'); assert.deepEqual(p.errs, []); await p.close();
});
test('combos: 3-hit light chain, heavy-up launcher + jump juggle, special spends the meter', async () => {
  const p = await page('?auto=1&bots=1&skip=1&n=2&seed=3&char=0');
  const r = await p.evaluate(() => {
    const S = __sb, G = S.G; G.mode = 'fight'; const [a, b] = G.fighters; a.human = 0; b.human = 1;
    const reset = () => { for (const f of [a, b]) { f.alive = true; f.stocks = 3; f.x = 0; f.y = 0; f.vx = f.vy = 0; f.state = 'free'; f.grounded = true; f.dmg = 0; f.stun = 0; f.hitlag = 0; f.hitImm = 0; f.comboN = 0; f.comboT = 0; f.meter = 0; f.inv = 0; f.mv = null; f.chain = 0; f.buf.jump = f.buf.atk = f.buf.heavy = f.buf.special = 0; f.hitConfirm = false; } b.x = 62; a.face = 1; a.inp.x = a.inp.y = b.inp.x = b.inp.y = 0; };
    const until = (fn, max = 400) => { let i = 0; while (!fn() && i++ < max) S.step(1); return i < max; };
    reset(); const keys = []; a.buf.atk = .13; until(() => a.hitConfirm && a.mv && a.mv.key.startsWith('light'));
    for (let k = 0; k < 2; k++) { a.buf.atk = .13; const ok = until(() => a.mv && a.mv.key !== (keys[keys.length - 1] || a.mv.key + 'x') && a.hitConfirm && a.state === 'atk' && a.chain === k + 2); keys.push(a.mv && a.mv.key); if (!ok) break; }
    const chain = { keys, combo: b.comboN, dmg: b.dmg, c: a.chain };
    reset(); b.x = 30; a.inp.y = -1; a.buf.heavy = .13; until(() => a.hitConfirm && a.mv && a.mv.key === 'heavyU'); const vyL = b.vy; a.buf.jump = .13; until(() => a.state === 'free' && !a.grounded); a.inp.y = 0; const airborne = !a.grounded;
    until(() => !a.grounded && a.y < b.y + 60, 200); a.buf.atk = .13; until(() => b.comboN >= 2, 160); const jug = { vyL, airborne, combo: b.comboN, bAir: !b.grounded };
    reset(); a.meter = 100; a.buf.special = .13; until(() => a.state === 'atk' && a.mv && a.mv.special, 20); const used = a.meter === 0; until(() => b.dmg > 0, 200);
    return { chain, jug, used, spDmg: b.dmg };
  });
  assert.equal(r.chain.keys.length, 2, JSON.stringify(r)); assert.ok(r.chain.keys[1].startsWith('fin'), JSON.stringify(r)); assert.ok(r.chain.combo >= 3, JSON.stringify(r));
  assert.ok(r.jug.vyL < -500 && r.jug.airborne && r.jug.combo >= 2, JSON.stringify(r)); assert.ok(r.used && r.spDmg >= 15, JSON.stringify(r)); assert.deepEqual(p.errs, []); await p.close();
});
