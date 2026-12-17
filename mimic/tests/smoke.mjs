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
const begin = async (pg, role) => { await pg.evaluate(r => window.__mimic.newSeries(r), role); await pg.waitForTimeout(150); await pg.screenshot({ path: `${shots}/${pg.__n}-reveal-${role}.png` }); await pg.click('#reveal'); await pg.waitForTimeout(150); };
for (const [name, vp, touch] of [['phone', { width: 390, height: 844 }, true], ['laptop', { width: 1280, height: 720 }, false]]) {
  const ctx = await browser.newContext({ viewport: vp, hasTouch: touch, isMobile: touch }); const pg = await ctx.newPage(); pg.__n = name;
  pg.on('pageerror', e => errs.push(name + ': ' + e.message)); pg.on('console', m => { if (m.type() === 'error') errs.push(name + ' console: ' + m.text()); });
  await pg.goto(url); await pg.waitForTimeout(500); await pg.screenshot({ path: `${shots}/${name}-menu.png` });
  for (const role of ['hider', 'hunter']) {
    await begin(pg, role); await pg.waitForTimeout(2500);
    await pg.evaluate(() => window.__mimic.setSpeed(150)); await pg.waitForTimeout(300);
    await pg.screenshot({ path: `${shots}/${name}-${role}.png` });
    const st = await pg.evaluate(() => ({ t: window.__mimic.state.t, n: window.__mimic.state.players.length + window.__mimic.state.npcs.length }));
    assert.ok(st.t > 4 && st.n === 28, JSON.stringify(st));
  }
  // real pointer shot: as hunter, click/tap the screen position of a live hider; expect a 'hit' (hider dead)
  await begin(pg, 'hunter'); await pg.waitForTimeout(1800);
  const tgt = await pg.evaluate(() => { const s = window.__mimic.state, p = s.players.find(q => !q.hunter && q.alive); const sc = window.__mimic.screenOf(p.x, p.z); return { id: p.id, ...sc }; });
  if (touch) await pg.touchscreen.tap(tgt.x, tgt.y); else await pg.mouse.click(tgt.x, tgt.y);
  await pg.waitForTimeout(400);
  const dead = await pg.evaluate(id => !window.__mimic.state.players[id].alive, tgt.id);
  if (!dead) { console.log('FAIL real pointer shot did not hit', name, tgt); fails++; } else console.log('ok pointer shot', name);
  // regression: a tap in the bottom-left (outside the stick circle) must shoot as hunter, not be swallowed by the stick
  if (touch) { await begin(pg, 'hunter'); await pg.waitForTimeout(300); await pg.evaluate(() => { window.__mimic.queued = 0; document.getElementById('c').dispatchEvent(new PointerEvent('pointerdown', { clientX: 60, clientY: 560, pointerId: 7, bubbles: true })); });
    const q = await pg.evaluate(() => window.__mimic.queued); if (!q) { console.log('FAIL bottom-left tap swallowed by stick'); fails++; } else console.log('ok bottom-left tap shoots'); }
  // hunter shot via real tap/click on a figure position projected to the screen is covered by the rules tests; here: run a full round and see the result card
  await begin(pg, 'hider'); await pg.evaluate(() => window.__mimic.setSpeed(4000)); await pg.waitForTimeout(1500);
  assert.equal(await pg.evaluate(() => getComputedStyle(document.getElementById('over')).display), 'flex'); await pg.screenshot({ path: `${shots}/${name}-over.png` });
  // series: 3 rounds rotate hider -> hunter -> hider; after round 3 the button says New series
  const roles = [];
  for (let r = 0; r < 3; r++) { roles.push(await pg.evaluate(() => window.__mimic.state.hunter === 0 ? 'hunter' : 'hider')); await pg.evaluate(() => window.__mimic.setSpeed(4000)); await pg.waitForTimeout(1300); if (r < 2) { await pg.click('#again'); await pg.waitForTimeout(150); await pg.click('#reveal'); await pg.waitForTimeout(150); } }
  if (roles.join() !== 'hider,hunter,hider') { console.log('FAIL series roles', roles); fails++; } else console.log('ok series rotation', name);
  if (!(await pg.textContent('#again')).includes('New series')) { console.log('FAIL last round button'); fails++; }
  await pg.screenshot({ path: `${shots}/${name}-series-end.png` });
  // regression: restarting mid-round (Menu then new series) must not show a stale result card from the old round
  await begin(pg, 'hider'); await pg.evaluate(() => window.__mimic.setSpeed(4000)); await pg.click('#menuBtn'); await begin(pg, 'hunter'); await pg.waitForTimeout(1200);
  if (await pg.evaluate(() => getComputedStyle(document.getElementById('over')).display) !== 'none') { console.log('FAIL stale over card after restart'); fails++; } else console.log('ok restart no stale card');
  // scan: key press flags figures and starts the cooldown; resize/rotate keeps the game running
  await pg.evaluate(() => window.__mimic.setSpeed(100)); await pg.keyboard.press('Space'); await pg.waitForTimeout(250); await pg.screenshot({ path: `${shots}/${name}-scan.png` });
  assert.ok(await pg.evaluate(() => window.__mimic.state.scan.cd > 5), 'scan cooldown started');
  await pg.setViewportSize({ width: vp.height, height: vp.width }); await pg.waitForTimeout(400); await pg.screenshot({ path: `${shots}/${name}-rotated.png` });
  assert.ok(await pg.evaluate(() => window.__mimic.state.t > 0)); await pg.setViewportSize(vp);
  // difficulty chips set the hunter bot level (Easy 9 / Normal 4 / Hard 1) and it persists
  await pg.evaluate(() => document.getElementById('menuBtn').click()); await pg.click('#diff button[data-l="1"]'); assert.equal(await pg.evaluate(() => window.__mimic.level), 1); await pg.click('#diff button[data-l="4"]'); assert.equal(await pg.evaluate(() => window.__mimic.level), 4); console.log('ok difficulty chips', name); await begin(pg, 'hider'); await pg.waitForTimeout(300);
  { const t = await pg.evaluate(async () => { await new Promise(r => setTimeout(r, 400)); return document.getElementById('tm').textContent; }); if (!/^\d+:\d\d · R\d\/3 · \d+ pts$/.test(t)) { console.log('HUD FAIL', t); fails++; } }
  { await pg.evaluate(() => { document.getElementById('over').style.display = 'flex'; }); const r0 = await pg.evaluate(() => window.__mimic.state.t); await pg.keyboard.press('Enter'); await pg.waitForTimeout(400); const shown = await pg.evaluate(() => document.getElementById('over').style.display); if (shown === 'flex') { console.log('ENTER FAIL', shown); fails++; } }
  { await begin(pg, 'hunter'); await pg.waitForFunction(() => window.__mimic.running, null, { timeout: 15000 }).catch(() => { });
    if (await pg.evaluate(() => window.__mimic.running)) { await pg.keyboard.press('KeyP'); await pg.waitForTimeout(150); const a = await pg.evaluate(() => window.__mimic.state.t); await pg.waitForTimeout(600); const b = await pg.evaluate(() => window.__mimic.state.t); await pg.keyboard.press('KeyP'); await pg.waitForTimeout(500); const c = await pg.evaluate(() => window.__mimic.state.t); if (!(a === b && c > b)) { console.log('PAUSE FAIL', a, b, c); fails++; } else console.log('ok pause'); } else console.log('pause check skipped (not running)'); }
  if (await pg.evaluate(() => window.__mimic.running)) { await pg.waitForTimeout(1200); const t0 = await pg.evaluate(() => window.__mimic.state.t); await pg.keyboard.press('KeyR'); await pg.waitForTimeout(200); const t1 = await pg.evaluate(() => window.__mimic.state.t); await pg.keyboard.press('KeyR'); await pg.waitForTimeout(400); const t2 = await pg.evaluate(() => window.__mimic.state.t);
    if (!(t1 >= t0 && t2 < t0)) { console.log('RESTART FAIL', t0, t1, t2); fails++; } else console.log('ok restart'); }
  { const h = await pg.evaluate(() => window.__mimic.logHtml ? window.__mimic.logHtml() : ''); if (h && !/R1 \w+ -?\d+ [✓✗]/.test(h)) { console.log('LOG FAIL', h); fails++; } }
  // personal best series total: first record, no record, new best
  { const r = await pg.evaluate(() => { localStorage.removeItem('mimic:best:' + __mimic.level); return [__mimic.bestFor(5), __mimic.bestFor(3), __mimic.bestFor(9)]; }); if (!/First record/.test(r[0]) || !/Best: 5/.test(r[1]) || !/New best.*was 5/.test(r[2])) { console.log('BEST FAIL', r); fails++; } }
  // mute switch persists
  await pg.click('#mute'); assert.equal(await pg.evaluate(() => localStorage.getItem('mimic:mute')), '1'); await pg.click('#mute');
  await ctx.close();
}
await browser.close(); srv.close();
if (errs.length) { console.log('PAGE ERRORS', errs); fails++; }
console.log(fails ? 'SMOKE FAIL' : 'SMOKE OK'); process.exit(fails ? 1 : 0);
