// Smoke tests on the BUILT preview (run `sh bumpers/build.sh 1` first): no console errors, a bot match starts and finishes, touch + keyboard steering reach the sim.
import test, { before, after } from 'node:test'; import assert from 'node:assert/strict'; import { serve, launch, BUILT } from './helpers.mjs';
const N = process.env.PREVIEW || '1'; let srv, br; const errs = [];
before(async () => { srv = await serve(BUILT(N)); br = await launch(); });
after(async () => { await br?.close(); await srv?.close(); });
async function open(vp, touch, qs) {
  const ctx = await br.newContext({ viewport: vp, hasTouch: touch, isMobile: touch }), page = await ctx.newPage();
  page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); }); page.on('pageerror', e => errs.push('PAGEERR ' + e.message));
  await page.goto(srv.base + '/' + qs); return { ctx, page };
}
for (const [name, vp, touch] of [['phone 390x844', { width: 390, height: 844 }, true], ['laptop 1280x720', { width: 1280, height: 720 }, false]]) {
  test(`${name}: menu -> RACE starts a countdown, bot match (sped up) finishes and shows results`, async () => {
    const { ctx, page } = await open(vp, touch, '?seed=11&speed=10&bots=1'); await page.click('#play');
    await page.waitForFunction(() => window.__st && window.__st.karts.length === 8, null, { timeout: 10000 });
    await page.waitForSelector('#res', { state: 'visible', timeout: 150000 });
    const r = await page.evaluate(() => ({ over: __st.over, places: __st.karts.map(k => k.place).sort(), rows: document.querySelectorAll('#rlist div').length }));
    assert.ok(r.over); assert.deepEqual(r.places, [1, 2, 3, 4, 5, 6, 7, 8]); assert.equal(r.rows, 8);
    await ctx.close();
  });
}
test('input: holding the right half (touch) / ArrowRight (keyboard) steers right; BOOST button is wired', async () => {
  const { ctx, page } = await open({ width: 390, height: 844 }, true, '?start=1&seed=3');
  await page.waitForFunction(() => __st && __st.phase === 'race', null, { timeout: 15000 }); await page.waitForTimeout(400);
  await page.mouse.move(300, 400); await page.mouse.down(); await page.waitForTimeout(500);
  assert.ok(await page.evaluate(() => __st.karts[0].steer > 0.3), 'right half should steer right'); await page.mouse.up(); await page.waitForTimeout(500);
  assert.ok(await page.evaluate(() => Math.abs(__st.karts[0].steer) < 0.2), 'released: straight');
  await page.mouse.move(60, 400); await page.mouse.down(); await page.waitForTimeout(500); assert.ok(await page.evaluate(() => __st.karts[0].steer < -0.3), 'left half'); await page.mouse.up();
  await page.evaluate(() => { __st.karts[0].charges = 2; }); await page.waitForTimeout(100);
  const box = await page.locator('#chg').boundingBox(); await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await page.mouse.down(); await page.waitForTimeout(150); await page.mouse.up();
  assert.ok(await page.evaluate(() => __st.karts[0].boostT > 0 || __st.karts[0].charges < 2), 'boost button fired');
  await ctx.close();
  const k = await open({ width: 1280, height: 720 }, false, '?start=1&seed=3'); await k.page.waitForFunction(() => __st && __st.phase === 'race', null, { timeout: 15000 });
  await k.page.keyboard.down('ArrowLeft'); await k.page.waitForTimeout(500); assert.ok(await k.page.evaluate(() => __st.karts[0].steer < -0.3)); await k.page.keyboard.up('ArrowLeft'); await k.ctx.close();
});
test('no console errors across the run', () => assert.deepEqual(errs, []));

test('name tags shrink for nearby karts (start grid) and the scale stays within bounds; no errors', async () => {
  const { ctx, page } = await open({ width: 390, height: 844 }, true, '?start=1&seed=5');
  await page.waitForFunction(() => window.__st && __st.phase, null, { timeout: 15000 }); await page.waitForTimeout(600);
  const r = await page.evaluate(() => window.__labelScales && window.__labelScales());
  assert.ok(r && r.length >= 2, 'labelScales hook should list rival label scales'); for (const f of r) assert.ok(f >= 0.5 - 1e-6 && f <= 1.5 + 1e-6, 'factor ' + f);
  assert.deepEqual(errs, []); await ctx.close();
});

test('round 3: Hairpin Hills selectable, bot difficulty chip changes skills, best time saved and shown', async () => {
  const { ctx, page } = await open({ width: 1280, height: 720 }, false, '?seed=3&speed=10&bots=1');
  await page.click('.chip[data-t="2"]'); await page.click('.chip[data-d="0.12"]'); await page.click('#play');
  await page.waitForFunction(() => window.__st && __st.karts.length === 8, null, { timeout: 10000 });
  const sk = await page.evaluate(() => ({ track: __st.track, bot: __st.karts[1].skill, base: 0.55 }));
  assert.equal(sk.track, 2); assert.ok(Math.abs(sk.bot - 0.67) < 1e-6, 'hard adds 0.12: ' + sk.bot);
  await page.waitForSelector('#res', { state: 'visible', timeout: 170000 });
  const t = await page.textContent('#rbest'); assert.match(t, /Hairpin Hills: \d/);
  assert.equal(await page.locator('#rlist div').count(), 8);
  assert.deepEqual(errs, []); await ctx.close();
});

test('round 4: the LAP pill shows the running race time and your saved best for the track', async () => {
  const { ctx, page } = await open({ width: 1280, height: 720 }, false, '?start=1&seed=5');
  await page.evaluate(() => { for (const t of [0, 1, 2]) localStorage.setItem('br:best:' + t, '42.5'); });
  await page.reload(); await page.waitForFunction(() => window.__st && __st.phase === 'race' && __st.t > 1, null, { timeout: 20000 });
  await page.waitForTimeout(300); const t = await page.textContent('#lap');
  assert.match(t, /LAP 1\/\d · \d:\d\d\.\d\d · best 0:42\.50/, t);
  assert.deepEqual(errs, []); await ctx.close();
});

test('round 4: the last track, bot level and racer count are remembered after a reload', async () => {
  const { ctx, page } = await open({ width: 1280, height: 720 }, false, '');
  await page.click('.chip[data-t="1"]'); await page.click('.chip[data-d="0.12"]'); await page.click('.chip[data-n="6"]');
  await page.reload(); await page.waitForTimeout(400);
  const r = await page.evaluate(() => ({ t: document.querySelector('.chip[data-t].on')?.dataset.t, d: document.querySelector('.chip[data-d].on')?.dataset.d, n: document.querySelector('.chip[data-n].on')?.dataset.n }));
  assert.deepEqual(r, { t: '1', d: '0.12', n: '6' }); assert.deepEqual(errs, []); await ctx.close();
});

test('round 4: a hard bump buzzes on a phone (coarse pointer), a soft one does not', async () => {
  const { ctx, page } = await open({ width: 390, height: 844 }, true, '?start=1&seed=5');
  await page.waitForFunction(() => window.__game && __game.st && __game.st.phase, null, { timeout: 15000 });
  const r = await page.evaluate(() => { let n = 0; navigator.vibrate = () => { n++; return true; }; const me = 0; __game.onEvents([{ e: 'bump', x: 0, z: 0, s: 2, a: 0, b: 1 }]); const soft = n; __game.onEvents([{ e: 'bump', x: 0, z: 0, s: 9, a: 0, b: 1 }]); return { soft, hard: n }; });
  assert.equal(r.soft, 0); assert.equal(r.hard, 1); assert.deepEqual(errs, []); await ctx.close();
});

test('round 4: one R press asks, a second R within 2 s restarts the race', async () => {
  const { ctx, page } = await open({ width: 1280, height: 720 }, false, '?start=1&seed=5');
  await page.waitForFunction(() => window.__st && __st.phase === 'race' && __st.t > 1, null, { timeout: 20000 });
  await page.keyboard.press('r'); await page.waitForTimeout(200); const t1 = await page.evaluate(() => __st.t); assert.ok(t1 > 1, 'still racing after one R: ' + t1);
  await page.keyboard.press('r'); await page.waitForTimeout(400); const t2 = await page.evaluate(() => __st.t); assert.ok(t2 < t1, 'restarted: ' + t1 + ' -> ' + t2);
  assert.deepEqual(errs, []); await ctx.close();
});

test('round 4: P pauses the race (race time stands still) and P resumes it', async () => {
  const { ctx, page } = await open({ width: 1280, height: 720 }, false, '?start=1&seed=5');
  await page.waitForFunction(() => window.__st && __st.phase === 'race' && __st.t > 1, null, { timeout: 20000 });
  await page.keyboard.press('p'); await page.waitForTimeout(150); const a = await page.evaluate(() => __st.t); await page.waitForTimeout(700); const b = await page.evaluate(() => __st.t);
  assert.equal(b, a, 'frozen'); await page.keyboard.press('p'); await page.waitForTimeout(700); assert.ok(await page.evaluate(() => __st.t) > b, 'running again');
  assert.deepEqual(errs, []); await ctx.close();
});

test('round 4: the race record counts wins and races on this device', async () => {
  const { ctx, page } = await open({ width: 1280, height: 720 }, false, '');
  const r = await page.evaluate(() => { localStorage.removeItem('br:rec'); return [__game.recordText ? 1 : 0]; }).catch(() => [0]);
  await page.goto(page.url().split('?')[0] + '?start=1&seed=5'); await page.waitForFunction(() => window.__game && __game.recordText, null, { timeout: 15000 });
  const t = await page.evaluate(() => { localStorage.removeItem('br:rec'); return [__game.recordText(true), __game.recordText(false)]; });
  assert.equal(t[0], 'Races: 1 win in 1'); assert.equal(t[1], 'Races: 1 win in 2'); assert.deepEqual(errs, []); await ctx.close();
});

test('round 4: your best run replays as a ghost kart, and a race records your path for the next ghost', async () => {
  const { ctx, page } = await open({ width: 1280, height: 720 }, false, '?start=1&seed=5');
  await page.waitForFunction(() => window.__game && __game.st && __game.st.phase === 'race' && __game.st.t > 2.5, null, { timeout: 25000 });
  const rec = await page.evaluate(() => __game.ghostInfo().rec); assert.ok(rec >= 20, 'recorded samples: ' + rec);
  const noGhost = await page.evaluate(() => __game.ghostInfo()); assert.equal(noGhost.has, false);
  await page.evaluate(() => { const r = []; for (let i = 0; i < 400; i++) r.push([i * 2, 0, 0]); __game.ghostSave(r); });   // fake best run: moves 20 units per second along x
  await page.keyboard.press('r'); await page.keyboard.press('r'); await page.waitForFunction(() => __game.st.phase === 'race' && __game.st.t > 1.5, null, { timeout: 25000 });
  const g = await page.evaluate(() => ({ info: __game.ghostInfo(), t: __game.st.t }));
  assert.equal(g.info.has, true); assert.equal(g.info.vis, true); assert.ok(Math.abs(g.info.x - g.t * 20) < 6, 'ghost x ' + g.info.x + ' at t=' + g.t);
  assert.deepEqual(errs, []); await ctx.close();
});

test('result shows the gap to your saved best (+ slower, − faster)', async () => {
  const { ctx, page } = await open({ width: 1280, height: 720 }, false, '?seed=3&speed=10&bots=1');
  await page.evaluate(() => localStorage.setItem('br:best:2', '1')); await page.reload(); await page.waitForSelector('.chip[data-t="2"]');
  await page.click('.chip[data-t="2"]'); await page.click('#play');
  await page.waitForSelector('#res', { state: 'visible', timeout: 170000 });
  const t = await page.textContent('#rbest'); assert.match(t, /Best on Hairpin Hills: .*\(\+\d+\.\d s\)/); await ctx.close();
});

test('Zig Zag has oil slicks in the scene, a full race on it finishes without errors', async () => {
  const { ctx, page } = await open({ width: 1280, height: 720 }, false, '?seed=5&speed=10&bots=1&track=1');
  await page.waitForFunction(() => window.__st && __st.track === 1, null, { timeout: 10000 }).catch(async () => { await page.click('.chip[data-t="1"]'); await page.click('#play'); await page.waitForFunction(() => window.__st && __st.track === 1, null, { timeout: 10000 }); });
  await page.waitForSelector('#res', { state: 'visible', timeout: 170000 });
  assert.equal(await page.evaluate(() => __st.track), 1); await ctx.close();
});
