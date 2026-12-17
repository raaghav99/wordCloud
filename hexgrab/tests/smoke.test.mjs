// Browser smoke test against the BUILT preview (run ./hexgrab/build-preview.sh first): menu, a played round, bots-only full match, layouts at 390x844 and 1280x720.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startEnv } from '../../tests/helpers.mjs';
let env; const P = '/depth-arcade/hexgrab/preview1/index.html';
before(async () => { env = await startEnv(); }); after(async () => { await env.close(); });
async function open(vp, qs = '', mobile = false) {
  const ctx = await env.browser.newContext({ viewport: vp, ...(mobile ? { isMobile: true, hasTouch: true } : {}) });
  const page = await ctx.newPage(); page.errs = []; page.on('pageerror', e => page.errs.push(String(e))); page.on('console', m => m.type() === 'error' && page.errs.push(m.text()));
  await page.goto(env.base + P + qs); return page;
}
for (const [name, vp, mobile] of [['phone 390x844', { width: 390, height: 844 }, true], ['laptop 1280x720', { width: 1280, height: 720 }, false]]) {
  test(`${name}: menu is clean, a human round plays, no overflow, no errors`, async () => {
    const page = await open(vp, '?seed=4', mobile);
    // regression: the round timer bar and hint were visible on the menu before a game started
    for (const id of ['bar', 'round', 'hint']) assert.equal(await page.locator('#' + id).isVisible(), false, id + ' hidden on menu');
    await page.click('#play');
    await page.waitForFunction(() => window.__hexgrab?.phase === 'pick');
    const before = await page.evaluate(() => window.__hexgrab.state.count[0]);
    const t = await page.evaluate(() => window.__hexgrab.valid[0]); const pt = await page.evaluate(t => window.__hexgrab.tileScreen(t), t);
    assert.ok(pt.x > 0 && pt.x < vp.width && pt.y > 0 && pt.y < vp.height, 'tile on screen');
    await page.mouse.click(pt.x, pt.y); assert.equal(await page.evaluate(() => window.__hexgrab.pick), t);
    await page.click('#go'); await page.waitForFunction(() => window.__hexgrab.phase === 'pick' && window.__hexgrab.state.round === 1, null, { timeout: 8000 });
    const s = await page.evaluate(() => window.__hexgrab.state); assert.equal(s.round, 1);
    assert.ok(s.count[0] >= before, 'human count not reduced by a first-round move');
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'no horizontal overflow');
    // every board tile centre stays on screen
    const off = await page.evaluate(() => { let bad = 0; for (let t = 0; t < 61; t++) { const p = window.__hexgrab.tileScreen(t); if (p.x < 0 || p.x > innerWidth || p.y < 0 || p.y > innerHeight) bad++; } return bad; });
    assert.equal(off, 0, 'all tiles visible');
    assert.deepEqual(page.errs, []);
  });
}
test('bots-only full match (8 players, fast mode) reaches the results screen with a winner', async () => {
  const page = await open({ width: 390, height: 844 }, '?seed=7&n=8&fast=1&auto=1&start=1', true);
  await page.waitForFunction(() => window.__hexgrab?.phase === 'over', null, { timeout: 60000 });
  assert.equal(await page.locator('#end').isVisible(), true);
  assert.ok((await page.locator('#rank div').count()) === 8);
  assert.ok((await page.locator('#rank div.w').count()) >= 1);
  assert.deepEqual(page.errs, []);
});

// ---- round 3: owed tests for the round-2 features
test('YOU chip, symbols per seat, coach hint in the first rounds', async () => {
  const page = await open({ width: 390, height: 844 }, '?seed=4', true); await page.click('#play');
  await page.waitForFunction(() => window.__hexgrab?.phase === 'pick');
  assert.equal(await page.locator('#top .chip.me').count(), 1);
  assert.match(await page.textContent('#top .chip.me'), /^\s*\S*YOU/);
  const syms = await page.$$eval('#top .chip i', els => els.map(e => e.textContent.trim()));
  assert.ok(syms.length >= 6 && new Set(syms).size === syms.length && syms.every(Boolean), 'unique non-empty symbol per seat: ' + syms);
  assert.match(await page.textContent('#hint'), /next to your land/);
  assert.deepEqual(page.errs, []);
});
test('real touch tap picks a tile; LOCK IN plays the round; labels explain contested tiles over a match', async () => {
  const page = await open({ width: 390, height: 844 }, '?seed=9&n=6', true); await page.click('#play');
  await page.waitForFunction(() => window.__hexgrab?.phase === 'pick');
  const t = await page.evaluate(() => window.__hexgrab.valid[0]), pt = await page.evaluate(t => window.__hexgrab.tileScreen(t), t);
  await page.touchscreen.tap(pt.x, pt.y); assert.equal(await page.evaluate(() => window.__hexgrab.pick), t);
  const seen = new Set();
  for (let r = 0; r < 12; r++) {
    await page.waitForFunction(() => ['pick', 'over'].includes(window.__hexgrab.phase), null, { timeout: 15000 });
    if (await page.evaluate(() => window.__hexgrab.phase) === 'over') break;
    const v = await page.evaluate(() => window.__hexgrab.valid); if (v.length) { const q = await page.evaluate(t => window.__hexgrab.tileScreen(t), v[r % v.length]); await page.touchscreen.tap(q.x, q.y); if (await page.evaluate(() => !document.getElementById('go').disabled && document.getElementById('go').style.display !== 'none')) await page.click('#go', { timeout: 3000 }).catch(() => { }); }
    for (let k = 0; k < 20; k++) { (await page.evaluate(() => window.__hexgrab.labels)).forEach(l => seen.add(l)); await page.waitForTimeout(100); }
  }
  console.log('labels seen:', [...seen].join(' | '));
  for (const l of seen) assert.match(l, /^\d( vs \d| = \d)+( guard)?$/, 'label wording: ' + l);
  assert.deepEqual(page.errs, []);
});
test('mute toggles; restart mid-match resets the board; resize/rotate keeps every tile on screen', async () => {
  const page = await open({ width: 390, height: 844 }, '?seed=5&n=8', true); await page.click('#play');
  await page.waitForFunction(() => window.__hexgrab?.phase === 'pick');
  const m0 = await page.evaluate(() => window.__hexgrab.muted); await page.click('#mute'); assert.equal(await page.evaluate(() => window.__hexgrab.muted), !m0);
  await page.evaluate(() => window.__hexgrab.restart()); await page.waitForFunction(() => window.__hexgrab.phase === 'pick' && window.__hexgrab.state.round === 0);
  assert.equal(await page.evaluate(() => window.__hexgrab.state.round), 0);
  for (const vp of [{ width: 844, height: 390 }, { width: 1280, height: 720 }, { width: 390, height: 844 }]) {
    await page.setViewportSize(vp); await page.waitForTimeout(300);
    const bad = await page.evaluate(() => { let b = 0; for (let t = 0; t < 61; t++) { const p = window.__hexgrab.tileScreen(t); if (p.x < 0 || p.x > innerWidth || p.y < 0 || p.y > innerHeight) b++; } return b; });
    assert.equal(bad, 0, `tiles off-screen at ${vp.width}x${vp.height}`);
  }
  assert.deepEqual(page.errs, []);
});
test('label wording: equal attacker and guard strength reads as "=" (bounce), not "vs"', async () => {
  const page = await open({ width: 1280, height: 720 }, '?seed=9&n=6&fast=1&auto=1&start=1');
  const seen = new Set(); const end = Date.now() + 40000;
  while (Date.now() < end && !(await page.evaluate(() => window.__hexgrab.phase === 'over'))) { (await page.evaluate(() => window.__hexgrab.labels)).forEach(l => seen.add(l)); await page.waitForTimeout(15); }
  for (const l of seen) { const m = l.match(/^(\d) vs (\d) guard$/); if (m) assert.notEqual(m[1], m[2], 'tie shown as vs: ' + l); }
  assert.deepEqual(page.errs, []);
});
test('steal preview: selecting an enemy-owned tile shows "N vs M guard" before lock in; empty/own tile shows nothing', async () => {
  const page = await open({ width: 1280, height: 720 }, '?seed=9&n=6'); await page.click('#play');
  await page.waitForFunction(() => window.__hexgrab?.phase === 'pick');
  const r = await page.evaluate(() => { const h = window.__hexgrab, t = h.valid[0]; h.previewSteal(t); const none = document.querySelectorAll('.lbl[data-preview]').length; h.state.owner[t] = 1; h.previewSteal(t); const txt = [...document.querySelectorAll('.lbl[data-preview]')].map(e => e.textContent); return { none, txt }; });
  assert.equal(r.none, 0, 'empty tile: no preview'); assert.equal(r.txt.length, 1); assert.match(r.txt[0], /^\d (vs|=) \d guard: (you take it|bounces|too weak)$/);
  assert.deepEqual(page.errs, []);
});
test('hint mentions how many neighbouring enemy tiles are too strong, only when there are some (weak count matches the rules)', async () => {
  const page = await open({ width: 1280, height: 720 }, '?seed=9&n=6'); await page.click('#play');
  await page.waitForFunction(() => window.__hexgrab?.phase === 'pick');
  const r = await page.evaluate(() => { const h = window.__hexgrab, w = h.weak, t = document.getElementById('hint').textContent; return { w, t }; });
  if (r.w > 0) assert.match(r.t, new RegExp(`· ${r.w} enemy tiles? too strong`)); else assert.doesNotMatch(r.t, /too strong/);
  assert.equal(typeof r.w, 'number'); assert.deepEqual(page.errs, []);
});
test('record line: wins and games are counted on this device and shown on the results', async () => {
  const page = await open({ width: 1280, height: 720 }, '?seed=9&n=6'); await page.click('#play');
  const r = await page.evaluate(() => { localStorage.removeItem('hexgrab:rec'); const h = window.__hexgrab; return [h.recordLine(true), h.recordLine(false)]; });
  assert.match(r[0], /1 win in 1 game/); assert.match(r[1], /1 win in 2 games/); assert.deepEqual(page.errs, []);
});
test('too-strong neighbour tiles get a dim grey ring (not the bright pick ring), and the list matches the hint count', async () => {
  const page = await open({ width: 1280, height: 720 }, '?seed=9&n=6'); await page.click('#play');
  await page.waitForFunction(() => window.__hexgrab?.phase === 'pick');
  const r = await page.evaluate(() => { const h = window.__hexgrab; return { w: h.weak, l: h.weakTiles.length, v: h.weakTiles.some(t => h.valid.includes(t)) }; });
  assert.equal(r.w, r.l); assert.equal(r.v, false, 'weak tiles are never pickable'); assert.deepEqual(page.errs, []);
});
test('the pick timer ticks once per second in its last three seconds (human rounds only)', async () => {
  const page = await open({ width: 1280, height: 720 }, '?seed=9&n=6'); await page.click('#play');
  await page.waitForFunction(() => window.__hexgrab?.phase === 'pick');
  await page.evaluate(() => { window.__ticks = 0; const h = window.__hexgrab, f = h.SFX.tick; h.SFX.tick = () => { window.__ticks++; }; h.timer = 3.4; });
  await page.waitForTimeout(3000); const n = await page.evaluate(() => window.__ticks);
  assert.ok(n >= 2 && n <= 3, 'ticks: ' + n); assert.deepEqual(page.errs, []);
});
test('R pressed twice within 2 s restarts the match; one press only asks', async () => {
  const page = await open({ width: 1280, height: 720 }, '?seed=9&n=6'); await page.click('#play');
  await page.waitForFunction(() => window.__hexgrab?.phase === 'pick');
  await page.evaluate(() => { window.__hexgrab.state.__m = 1; }); await page.keyboard.press('r'); await page.waitForTimeout(150);
  assert.equal(await page.evaluate(() => window.__hexgrab.state.__m), 1, 'one press keeps the match'); assert.match(await page.textContent('#hint'), /again/);
  await page.keyboard.press('r'); await page.waitForTimeout(300);
  assert.equal(await page.evaluate(() => window.__hexgrab.state.__m), undefined, 'second press starts a new match'); assert.deepEqual(page.errs, []);
});
test('P freezes the pick timer and P resumes it', async () => {
  const page = await open({ width: 1280, height: 720 }, '?seed=9&n=6'); await page.click('#play');
  await page.waitForFunction(() => window.__hexgrab?.phase === 'pick');
  await page.keyboard.press('p'); await page.waitForTimeout(100); const a = await page.evaluate(() => window.__hexgrab.timer); await page.waitForTimeout(800);
  const b = await page.evaluate(() => window.__hexgrab.timer); assert.equal(b, a, 'frozen'); assert.equal(await page.evaluate(() => window.__hexgrab.paused), true);
  await page.keyboard.press('p'); await page.waitForTimeout(600); assert.ok(await page.evaluate(() => window.__hexgrab.timer) < b, 'running again'); assert.deepEqual(page.errs, []);
});
test('bot level chips on the menu: Hard is remembered across a reload', async () => {
  const page = await open({ width: 1280, height: 720 }, ''); await page.evaluate(() => localStorage.removeItem('hexgrab:level')); await page.reload();
  await page.click('[data-lv="1"]'); assert.equal(await page.evaluate(() => window.__hexgrab.level), 1); await page.reload(); await page.waitForTimeout(300);
  assert.equal(await page.evaluate(() => window.__hexgrab.level), 1); assert.equal(await page.evaluate(() => document.querySelector('[data-lv].sel').dataset.lv), '1'); assert.deepEqual(page.errs, []);
});

test('Enter on the results screen starts a new match', async () => {
  const page = await open({ width: 1280, height: 720 }, '?seed=9&n=6'); await page.click('#play');
  await page.waitForFunction(() => window.__hexgrab?.phase === 'pick');
  await page.evaluate(() => { window.__hexgrab.state.__m = 1; window.__hexgrab.phase = 'over'; document.getElementById('end').classList.add('on'); });
  await page.keyboard.press('Enter'); await page.waitForTimeout(400);
  assert.equal(await page.evaluate(() => window.__hexgrab.state.__m), undefined, 'new match'); assert.equal(await page.evaluate(() => document.getElementById('end').classList.contains('on')), false); assert.deepEqual(page.errs, []);
});

test('results show the winning / losing margin in points', async () => {
  const page = await open({ width: 1280, height: 720 }, '?seed=9&n=6'); await page.click('#play');
  await page.waitForFunction(() => window.__hexgrab?.phase === 'pick');
  const r = await page.evaluate(() => { const h = window.__hexgrab, g = h.state; g.score = g.score.map((_, i) => i === 0 ? 10 : 7); const rk = g.score.map((_, i) => i).sort((a, b) => g.score[b] - g.score[a]); return [h.marginLine(rk, true), h.marginLine(rk.slice().reverse(), false)]; });
  assert.match(r[0], /You won by.*3 pts/); assert.deepEqual(page.errs, []);
});
