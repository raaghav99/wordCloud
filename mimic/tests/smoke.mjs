// Playwright smoke + screenshot playtest against the BUILT preview (depth-arcade/mimic/preview1). Usage: node mimic/tests/smoke.mjs
import { createRequire } from 'node:module'; import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import assert from 'node:assert/strict';
const { chromium } = createRequire('/opt/node-tools/node_modules/')('playwright');
const root = path.resolve(new URL('../../depth-arcade/mimic/preview1', import.meta.url).pathname), shots = process.env.SHOTS || '/tmp/claude-0/s/314735094230/scratchpad/shots';
fs.mkdirSync(shots, { recursive: true });
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript' };
const srv = http.createServer((q, r) => { const f = path.join(root, q.url.split('?')[0] === '/' ? 'index.html' : q.url.split('?')[0]); fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end(); } else { r.writeHead(200, { 'content-type': mime[path.extname(f)] || 'application/octet-stream' }); r.end(d); } }); }).listen(0);
const url = `http://localhost:${srv.address().port}/`;
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] });
let fails = 0; const errs = [];
for (const [name, vp, touch] of [['phone', { width: 390, height: 844 }, true], ['laptop', { width: 1280, height: 720 }, false]]) {
  const ctx = await browser.newContext({ viewport: vp, hasTouch: touch, isMobile: touch }); const pg = await ctx.newPage();
  pg.on('pageerror', e => errs.push(name + ': ' + e.message)); pg.on('console', m => { if (m.type() === 'error') errs.push(name + ' console: ' + m.text()); });
  await pg.goto(url); await pg.waitForTimeout(500); await pg.screenshot({ path: `${shots}/${name}-menu.png` });
  for (const role of ['hider', 'hunter']) {
    await pg.evaluate(r => window.__mimic.start(r), role); await pg.waitForTimeout(2500);
    await pg.evaluate(() => window.__mimic.setSpeed(150)); await pg.waitForTimeout(300);
    await pg.screenshot({ path: `${shots}/${name}-${role}.png` });
    const st = await pg.evaluate(() => ({ t: window.__mimic.state.t, n: window.__mimic.state.players.length + window.__mimic.state.npcs.length }));
    assert.ok(st.t > 4 && st.n === 28, JSON.stringify(st));
  }
  // real pointer shot: as hunter, click/tap the screen position of a live hider; expect a 'hit' (hider dead)
  await pg.evaluate(() => window.__mimic.start('hunter')); await pg.waitForTimeout(1800);
  const tgt = await pg.evaluate(() => { const s = window.__mimic.state, p = s.players.find(q => !q.hunter && q.alive); const sc = window.__mimic.screenOf(p.x, p.z); return { id: p.id, ...sc }; });
  if (touch) await pg.touchscreen.tap(tgt.x, tgt.y); else await pg.mouse.click(tgt.x, tgt.y);
  await pg.waitForTimeout(400);
  const dead = await pg.evaluate(id => !window.__mimic.state.players[id].alive, tgt.id);
  if (!dead) { console.log('FAIL real pointer shot did not hit', name, tgt); fails++; } else console.log('ok pointer shot', name);
  // regression: a tap in the bottom-left (outside the stick circle) must shoot as hunter, not be swallowed by the stick
  if (touch) { await pg.evaluate(() => window.__mimic.start('hunter')); await pg.waitForTimeout(300); await pg.evaluate(() => { window.__mimic.queued = 0; document.getElementById('c').dispatchEvent(new PointerEvent('pointerdown', { clientX: 60, clientY: 560, pointerId: 7, bubbles: true })); });
    const q = await pg.evaluate(() => window.__mimic.queued); if (!q) { console.log('FAIL bottom-left tap swallowed by stick'); fails++; } else console.log('ok bottom-left tap shoots'); }
  // hunter shot via real tap/click on a figure position projected to the screen is covered by the rules tests; here: run a full round and see the result card
  await pg.evaluate(() => { window.__mimic.start('hider'); window.__mimic.setSpeed(4000); }); await pg.waitForTimeout(1500);
  assert.equal(await pg.evaluate(() => getComputedStyle(document.getElementById('over')).display), 'flex'); await pg.screenshot({ path: `${shots}/${name}-over.png` });
  await ctx.close();
}
await browser.close(); srv.close();
if (errs.length) { console.log('PAGE ERRORS', errs); fails++; }
console.log(fails ? 'SMOKE FAIL' : 'SMOKE OK'); process.exit(fails ? 1 : 0);
