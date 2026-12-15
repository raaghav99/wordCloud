// Preview 19: laptops on built-in graphics get the light scene budget; the resolution governor no longer flips back and forth; ?fps.
import test, { describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame, noErrors } from './helpers.mjs';

let env;
before(async () => { env = await startEnv(); });
after(async () => { await env.close(); });

const probe = g => g.ev(sr => { sr.renderer.info.autoReset = true; sr.renderer.render(sr.scene, sr.camera);
  let grass = 0; sr.scene.traverse(o => { if (o.isInstancedMesh && /^gr_/.test(o.name)) grass += o.count; });
  return { lite: sr.lite, shadow: sr.sun.shadow.mapSize.x, pr: sr.renderer.getPixelRatio(), grass }; });

describe('light budget on built-in graphics', () => {
  test('?lite=1 on a desktop: phone scene budget (fewer grass tufts, 1024 shadow map), desktop controls kept', async () => {
    const full = await openGame(env, { track: 1, size: { width: 960, height: 540 } }), lt = await openGame(env, { track: 1, size: { width: 960, height: 540 }, query: 'lite=1' });
    try {
      await full.race(); await lt.race();
      const a = await probe(full), b = await probe(lt);
      assert.equal(a.lite, false, 'test browser (software GPU) keeps the full budget'); assert.equal(b.lite, true);
      assert.equal(a.shadow, 2048); assert.equal(b.shadow, 1024);
      assert.ok(b.grass > 0 && b.grass < a.grass / 3, `grass tufts ${a.grass} → ${b.grass}`);
      assert.equal(await lt.ev(() => document.body.classList.contains('touch') || matchMedia('(pointer: coarse)').matches), false, 'still the keyboard UI');
      noErrors(full, assert); noErrors(lt, assert);
    } finally { await full.close(); await lt.close(); }
  });
  test('a built-in-graphics laptop renders at most 1.25x pixels', async () => {
    const ctx = await env.browser.newContext({ viewport: { width: 400, height: 240 }, deviceScaleFactor: 2 });
    const page = await ctx.newPage();
    try {
      await page.goto(`${env.base}/index.html?track=1&lite=1#debug`); await page.waitForFunction(() => window.__sr && window.__sr.state.mode !== 'loading', null, { timeout: 30000 });
      assert.equal(await page.evaluate(() => window.__sr.renderer.getPixelRatio()), 1.25);
    } finally { await ctx.close(); }
  });
});

describe('frame-rate governor', () => {
  test('it lowers the resolution when slow, raises it only after ~6 s of good frames, and after one failed raise it stays down', async () => {
    const g = await openGame(env, { track: 1, query: 'lite=1' });
    try {
      await g.race();
      const pr = () => g.ev(sr => sr.renderer.getPixelRatio());
      const align = async () => { const n = await g.ev(sr => sr.fpsWin()); if (n) await g.tick(90 - n, 16); };   // start on a fresh 90-frame window
      await align(); const p0 = await pr();
      await g.tick(90, 40); const p1 = await pr(); await align(); assert.ok(p1 < p0, `slow: ${p0} → ${p1}`);
      await g.tick(90 * 3, 16); assert.equal(await pr(), p1, 'three good windows: not yet');
      await g.tick(90, 16); const p2 = await pr(); assert.ok(p2 > p1, 'four good windows: back up a step');
      await g.tick(90, 40); const p3 = await pr(); await align(); assert.ok(p3 < p2, 'slow again: down');
      await g.tick(90 * 10, 16); assert.equal(await pr(), p3, 'that raise failed: it stays down (no flip-flop)');
      assert.equal(await g.ev(sr => sr.gov.locked), true);
      noErrors(g, assert);
    } finally { await g.close(); }
  });
});

describe('diagnostics (F3 / ` / ?diag)', () => {
  test('?fps opens it: fps, frame times, CPU split, render scale, scene budget, GPU; it can be copied', async () => {
    const g = await openGame(env, { track: 1, query: 'fps' });
    try {
      await g.race(); await g.tick(60, 16); await g.tick(1, 600);   // (the panel refreshes twice a second)
      const t = await g.ev(() => document.querySelector('#fpsbox pre').textContent);
      assert.match(t, /^\d+ fps {3}frame [\d.]+ ms \(median [\d.]+, worst 1% [\d.]+\)/);
      assert.match(t, /CPU per frame: physics [\d.]+ \+ world [\d.]+ \+ render [\d.]+ = [\d.]+ ms/);
      assert.match(t, /render scale \d+%/); assert.match(t, /scene (full|light)/); assert.match(t, /\d+k triangles {3}\d+ draw calls/); assert.match(t, /GPU: /);
      assert.equal(await g.ev(sr => sr.DIAG.txt.length > 100), true, 'the copy text is kept');
      noErrors(g, assert);
    } finally { await g.close(); }
  });
  test('closed by default; F3 and the ` key toggle it while racing', async () => {
    const g = await openGame(env, { track: 1 });
    try {
      await g.race();
      assert.equal(await g.ev(() => !!document.getElementById('fpsbox')), false);
      await g.page.keyboard.press('F3'); await g.tick(1, 16);
      assert.equal(await g.ev(() => getComputedStyle(document.getElementById('fpsbox')).display), 'block');
      await g.page.keyboard.press('Backquote');
      assert.equal(await g.ev(() => getComputedStyle(document.getElementById('fpsbox')).display), 'none');
      noErrors(g, assert);
    } finally { await g.close(); }
  });
});
