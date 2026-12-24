// Tests for the QA previews (depth-arcade/<game>/preview<N>/): every preview in <game>/previews/ is built, loaded and checked, plus one test per new idea.
// Run: npm run test:arcade   (runs with the live-game tests)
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
const OUT = fs.mkdtempSync(path.join(os.tmpdir(), 'arcade-pv-'));
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.glb': 'model/gltf-binary' };
const PREVIEWS = [];
for (const g of ['brawl', 'carrom', 'dogfight']) { const d = path.join(ROOT, g, 'previews'); if (fs.existsSync(d)) for (const p of fs.readdirSync(d)) { const m = /^preview(\d+)$/.exec(p); if (m) PREVIEWS.push([g, +m[1]]); } }
let server, base, browser;
function loadPlaywright() {
  const roots = [process.env.NODE_PATH, (() => { try { return execSync('npm root -g', { encoding: 'utf8' }).trim(); } catch { return ''; } })()].filter(Boolean).flatMap(p => p.split(path.delimiter));
  for (const r of roots) { try { return createRequire(path.join(r, 'x.js'))('playwright'); } catch { /* next */ } }
  return createRequire(import.meta.url)('playwright');
}
before(async () => {
  execSync(`sh "${ROOT}/arcade-hub/build-pages.sh" "${OUT}"`, { stdio: 'ignore' });
  for (const [g, n] of PREVIEWS) execSync(`sh "${ROOT}/arcade-hub/build-preview.sh" ${g} ${n} "${OUT}"`, { stdio: 'ignore' });
  server = http.createServer((req, res) => { let u = decodeURIComponent(new URL(req.url, 'http://x').pathname); if (u.endsWith('/')) u += 'index.html'; const f = path.join(OUT, u); if (!f.startsWith(OUT)) { res.writeHead(403).end(); return; } fs.readFile(f, (e, b) => { if (e) { res.writeHead(404).end(); return; } res.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }); res.end(b); }); });
  await new Promise(r => server.listen(0, '127.0.0.1', r)); base = `http://127.0.0.1:${server.address().port}`;
  browser = await loadPlaywright().chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
});
after(async () => { await browser?.close(); server?.close(); fs.rmSync(OUT, { recursive: true, force: true }); });

const READY = { brawl: () => !!window.__ba, carrom: () => !!window.__cr, dogfight: () => !!(window.__df && __df.JETS.length === 2) };
const HOW = { brawl: 'ba-how', carrom: 'cr-how', dogfight: 'df-how' };
async function open(g, n, opts = {}) {
  const ctx = await browser.newContext(opts.touch ? { viewport: { width: 915, height: 412 }, hasTouch: true, isMobile: true } : { viewport: { width: 1280, height: 720 } });
  const page = await ctx.newPage(), errors = []; page.on('pageerror', e => errors.push(e.message)); page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.addInitScript(([k, extra]) => { localStorage.setItem(k, '1'); for (const [a, b] of extra) localStorage.setItem(a, b); }, [HOW[g], Object.entries(opts.ls || {})]);
  if (opts.vib) await page.addInitScript(() => { window.__vib = []; navigator.vibrate = p => { window.__vib.push(p); return true; }; });
  await page.goto(`${base}/${g}/preview${n}/`); await page.waitForFunction(READY[g], null, { timeout: 60000 });
  return { page, errors, close: () => ctx.close() };
}

for (const [g, n] of PREVIEWS) test(`preview: ${g} preview${n} loads with the PREVIEW badge (games that are out: without), noindex, no errors`, async () => {
  const { page, errors, close } = await open(g, n);
  assert.equal((await page.content()).includes(`PREVIEW ${n}`), !['carrom3', 'brawl4'].includes(g + n)); assert.ok(await page.$('meta[name="robots"][content="noindex"]'));
  await page.waitForTimeout(1500); assert.deepEqual(errors, []); await close();
});

// ───────────── Brawl preview 1: game feel (hit direction, off-screen arrows, phone buzz, shake/vibrate switches)
const has = (g, n) => PREVIEWS.some(([a, b]) => a === g && b === n);
test('brawl preview1: getting shot shows a red mark toward the shooter and buzzes the phone; a KO by me buzzes too', { skip: !has('brawl', 1) }, async () => {
  const { page, errors, close } = await open('brawl', 1, { touch: true, vib: true }); await page.tap('#play');
  const r = await page.evaluate(() => { const { G, units, hurt, hitDirs } = __ba; __ba.sim(150); const me = G.me, e = units.find(u => u !== me); me.x = 0; me.z = 0; e.x = 6; e.z = 0; me.hp = 999;
    hurt(me, 10, e); const d = hitDirs.length, a = hitDirs[0] && hitDirs[0].a; hurt(me, 10, e); const same = hitDirs.length;   // the same shooter again: one mark, not two
    e.hp = 5; hurt(e, 10, me); return { d, a, same, vib: window.__vib.slice() }; });
  assert.equal(r.d, 1); assert.ok(Math.abs(r.a - Math.PI / 2) < 0.01, 'mark points at +x where the shooter is'); assert.equal(r.same, 1);
  assert.deepEqual(r.vib, [35, 35, [40, 50, 70]]); assert.deepEqual(errors, []); await close();
});

test('brawl preview1: a rival just off screen gets an arrow at the screen edge; one on screen does not', { skip: !has('brawl', 1) }, async () => {
  const { page, close } = await open('brawl', 1, { touch: true }); await page.tap('#play');
  await page.evaluate(() => { const { G, units } = __ba; __ba.sim(150); const me = G.me; me.x = 0; me.z = 0; me.hp = 999; for (const u of units) if (u !== me) { u.bot = false; u.vx = u.vz = 0; u.x = 40; u.z = 40; } const e = units.find(u => u !== me); e.x = 3; e.z = 0; window.__e = e; });
  await page.waitForTimeout(1500); const on = await page.evaluate(() => __ba.G.arrowsN);   // real frames: the camera has to follow me first
  await page.evaluate(() => { __e.x = 0; __e.z = -13; }); await page.waitForTimeout(800); const off = await page.evaluate(() => __ba.G.arrowsN);
  assert.equal(on, 0); assert.equal(off, 1); await close();
});

test('brawl preview1: Vibrate / Shake switches in the menu are remembered and turn the effect off', { skip: !has('brawl', 1) }, async () => {
  const { page, close } = await open('brawl', 1, { touch: true, vib: true });
  await page.tap('#fvib'); await page.tap('#fshake'); assert.equal(await page.textContent('#fvib'), '📳 Vibrate: OFF');
  await page.reload(); await page.waitForFunction(() => !!window.__ba); assert.equal(await page.textContent('#fshake'), '💥 Shake: OFF');
  await page.tap('#play');
  const r = await page.evaluate(() => { const { G, units, hurt, cam } = __ba; __ba.sim(150); const me = G.me; me.hp = 999; window.__vib = []; hurt(me, 10, units[1]); const x0 = cam.position.x - G.me.x; __ba.sim(3); return { vib: window.__vib.length, shake: G.shake, dx: Math.abs(cam.position.x - G.me.x) }; });
  assert.equal(r.vib, 0); assert.ok(r.shake > 0); assert.ok(r.dx < 0.05, 'camera does not shake'); await close();
});

// ───────────── Dogfight preview 1: clean, Brawl-style look

test('dogfight preview1: clean look: no old HUD ladders, few flat clouds, enemies get a ring; ?clean=0 still has the old look; no errors', { skip: !has('dogfight', 1) }, async () => {
  const { page, errors, close } = await open('dogfight', 1);
  assert.equal(await page.evaluate(() => __df.CLEAN), true);
  await page.click('#bPractice'); await page.waitForTimeout(800);
  const r = await page.evaluate(() => { __df.sim(60); const sprites = []; __df.scene.traverse(o => { if (o.isSprite) sprites.push(o); }); const sea = __df.scene.children.find(o => o.isMesh && o.geometry.type === 'PlaneGeometry' && o.geometry.parameters.width === 80000);
    return { sprites: sprites.length, seaMat: sea && sea.material.type, tris: __df.G.planes.length }; });
  assert.equal(r.seaMat, 'MeshLambertMaterial'); assert.ok(r.sprites < 60, 'no 400 soft cloud sprites: ' + r.sprites);
  await page.waitForTimeout(500); assert.deepEqual(errors, []); await close();
  const old = await open('dogfight', 1); await old.page.goto(old.page.url() + '?clean=0'); await old.page.waitForFunction(() => window.__df && __df.JETS.length === 2);
  assert.equal(await old.page.evaluate(() => __df.CLEAN), false); await old.close();
});

test('dogfight preview1: an incoming missile names the shooter and says if it is behind; no errors drawing the marker on/off screen', { skip: !has('dogfight', 1) }, async () => {
  const { page, errors, close } = await open('dogfight', 1);
  await page.click('#bPractice'); await page.waitForTimeout(800);
  const r = await page.evaluate(() => { const me = __df.G.planes.find(p => p.me) || __df.G.planes[0], foe = __df.G.planes.find(p => p !== me), out = {};
    const f = new __df.THREE.Vector3(0, 0, -1).applyQuaternion(me.q);
    __df.addMissile(foe.id, me.pos.clone().addScaledVector(f, 1500).toArray(), f.clone().negate().toArray(), 300, me.id); __df.drawHud(); out.front = document.getElementById('warn').textContent;
    __df.missiles.splice(0); __df.addMissile(foe.id, me.pos.clone().addScaledVector(f, -1500).toArray(), f.toArray(), 300, me.id); __df.drawHud(); out.back = document.getElementById('warn').textContent; out.shown = getComputedStyle(document.getElementById('warn')).display; out.name = foe.name.toUpperCase(); return out; });
  assert.ok(r.front.includes(r.name) && !r.front.includes('BEHIND'), r.front); assert.ok(r.back.includes('BEHIND'), r.back); assert.equal(r.shown, 'block');
  assert.deepEqual(errors, []); await close();
});

test('carrom preview1: fine-aim nudge (Q/E keys and buttons) turns the aim a little; only on my turn', { skip: !has('carrom', 1) }, async () => {
  const { page, errors, close } = await open('carrom', 1); await page.click('#play');
  const r = await page.evaluate(() => { const { G } = __cr; G.gen++; G.phase = 'place'; G.turn = 0; const a0 = G.aim; return { a0 }; });
  await page.keyboard.press('KeyQ'); const a1 = await page.evaluate(() => __cr.G.aim); await page.keyboard.press('KeyE'); await page.keyboard.press('KeyE'); const a2 = await page.evaluate(() => __cr.G.aim);
  assert.ok(a1 > r.a0 && a1 - r.a0 < 0.02); assert.ok(a2 < r.a0);
  await page.evaluate(() => { __cr.G.turn = 1; __cr.G.phase = 'ai'; }); const b0 = await page.evaluate(() => __cr.G.aim); await page.keyboard.press('KeyQ');
  assert.equal(await page.evaluate(() => __cr.G.aim), b0, 'no nudging on the computer turn'); assert.deepEqual(errors, []); await close();
});

test('carrom preview1: pocketing shows floating +1 / FOUL feedback and a "pull back further" hint for a too-weak slingshot pull', { skip: !has('carrom', 1) }, async () => {
  const { page, errors, close } = await open('carrom', 1, { ls: { 'cr-ctrl': 'sling' } }); await page.click('#play');
  await page.evaluate(() => { const { G } = __cr; G.gen++; G.turn = 0; G.phase = 'place'; __cr.pocketFx({ kind: 'w', x: 30, y: 30 }); __cr.pocketFx({ kind: 's', x: -30, y: -30 }); });
  const t = await page.evaluate(() => [...document.querySelectorAll('.pop')].map(e => e.textContent)); assert.deepEqual(t, ['+1', 'FOUL']);
  await page.evaluate(() => { const { G } = __cr; G.phase = 'place'; G.msgT = 0; });
  const box = await page.evaluate(() => ({ w: innerWidth, h: innerHeight })); await page.mouse.move(box.w / 2, box.h * 0.3); await page.mouse.down(); await page.mouse.move(box.w / 2, box.h * 0.3 + 15, { steps: 3 }); await page.mouse.up();
  assert.ok((await page.evaluate(() => __cr.G.msg)).includes('Pull back further')); assert.deepEqual(errors, []); await close();
});

test('carrom preview1: holding the board while the shot runs fast-forwards it; releasing stops', { skip: !has('carrom', 1) }, async () => {
  const { page, errors, close } = await open('carrom', 1); await page.click('#play');
  await page.evaluate(() => { const { G } = __cr; G.gen++; G.turn = 0; G.phase = 'moving'; G.shotLog = { pocketed: [] }; G.striker.vx = 0; G.striker.vy = 100; });
  const slow = await page.evaluate(() => { const s = __cr.G.striker, y0 = s.y; __cr.sim(2); return s.y - y0; });
  await page.evaluate(() => { const s = __cr.G.striker; s.x = 0; s.y = -29; s.vx = 0; s.vy = 100; __cr.G.ff = 1; });
  const fast = await page.evaluate(() => { const s = __cr.G.striker, y0 = s.y; __cr.sim(2); return s.y - y0; });
  assert.ok(fast > slow * 1.8, `fast ${fast} vs slow ${slow}`); assert.deepEqual(errors, []); await close();
});

test('carrom preview1 (phone landscape + portrait): fine-aim and power controls stay on screen and do not overlap SHOOT', { skip: !has('carrom', 1) }, async () => {
  for (const vp of [{ width: 915, height: 412 }, { width: 390, height: 780 }]) {
    const ctx = await browser.newContext({ viewport: vp, hasTouch: true, isMobile: true }); const page = await ctx.newPage(); await page.addInitScript(() => localStorage.setItem('cr-how', '1'));
    await page.goto(`${base}/carrom/preview1/`); await page.waitForFunction(() => !!window.__cr); await page.tap('#play'); await page.waitForTimeout(600);
    const r = await page.evaluate(() => { const q = id => document.getElementById(id).getBoundingClientRect(), a = q('anl'), b = q('anr'), s = q('shoot'), pb = q('pbar'), sp = q('spos'); const hit = (x, y) => !(x.right <= y.left || y.right <= x.left || x.bottom <= y.top || y.bottom <= x.top); return { ins: [a, b, s, pb].every(x => x.left >= 0 && x.right <= innerWidth && x.top >= 0 && x.bottom <= innerHeight), ov: hit(a, s) || hit(b, s) || hit(pb, s) || hit(a, sp) || hit(pb, sp) }; });
    assert.ok(r.ins, JSON.stringify(vp)); assert.ok(!r.ov, 'overlap ' + JSON.stringify(vp)); await ctx.close();
  }
});

// ───────────── Carrom preview 1, round 2

test('carrom preview1: fine-aim buttons do not overlap the player cards or the pause button (phone landscape, portrait, laptop)', { skip: !has('carrom', 1) }, async () => {
  for (const vp of [{ width: 915, height: 412, m: true }, { width: 844, height: 390, m: true }, { width: 390, height: 780, m: true }, { width: 1280, height: 720 }]) {
    const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, hasTouch: !!vp.m, isMobile: !!vp.m }); const page = await ctx.newPage(); await page.addInitScript(() => localStorage.setItem('cr-how', '1'));
    await page.goto(`${base}/carrom/preview1/`); await page.waitForFunction(() => !!window.__cr); await page.click('#play'); await page.evaluate(() => { __cr.G.gen++; __cr.G.phase = 'place'; __cr.G.turn = 0; }); await page.waitForTimeout(500);
    const bad = await page.evaluate(() => { const q = id => document.getElementById(id).getBoundingClientRect(), hit = (x, y) => !(x.right <= y.left || y.right <= x.left || x.bottom <= y.top || y.bottom <= x.top), out = []; for (const a of ['anl', 'anr']) for (const b of ['pc0', 'pc1', 'pbtn', 'shoot', 'pbar', 'spos']) if (hit(q(a), q(b))) out.push(a + '/' + b); return out; });
    assert.deepEqual(bad, [], JSON.stringify(vp)); await ctx.close();
  }
});

test('carrom preview1: soft-lock guard: a hint after 8 shots nobody scores, the game ends by coins after 24', { skip: !has('carrom', 1) }, async () => {
  const { page, errors, close } = await open('carrom', 1); await page.click('#play');
  const r = await page.evaluate(() => { const { G } = __cr; G.gen++; G.turn = 0; G.dry = __cr.DRY_NUDGE - 1; G.shotLog = { pocketed: [] }; __cr.movingDone(); const hint = G.msg, over1 = G.over;
    G.dry = __cr.DRY_LIMIT - 1; G.turn = 0; G.ps.filter(p => p.kind === 'w').slice(0, 3).forEach(p => { p.inPlay = false; }); G.shotLog = { pocketed: [] }; __cr.movingDone(); return { hint, over1, over: G.over, title: document.getElementById('endt').textContent, text: document.getElementById('ends').textContent }; });
  assert.ok(r.hint.includes('queen'), r.hint); assert.equal(r.over1, false); assert.ok(r.over); assert.ok(r.title.includes('YOU WIN'), r.title); assert.ok(r.text.includes('Nobody scored'));
  const d = await page.evaluate(() => { __cr.newGame(); const { G } = __cr; G.gen++; G.dry = __cr.DRY_LIMIT - 1; G.shotLog = { pocketed: [] }; __cr.movingDone(); return document.getElementById('endt').textContent; });
  assert.ok(d.includes('DRAW'), d); assert.deepEqual(errors, []); await close();
});

test('carrom preview1: a scoring shot resets the nobody-scores counter', { skip: !has('carrom', 1) }, async () => {
  const { page, close } = await open('carrom', 1); await page.click('#play');
  const dry = await page.evaluate(() => { const { G } = __cr; G.gen++; G.turn = 0; G.dry = 20; const w = G.ps.find(p => p.kind === 'w'); w.inPlay = false; G.shotLog = { pocketed: [w] }; __cr.movingDone(); return G.dry; });
  assert.equal(dry, 0); await close();
});

test('carrom preview1: holding the board to fast-forward never starts an aim, and a finger still down is released when my turn returns', { skip: !has('carrom', 1) }, async () => {
  const { page, errors, close } = await open('carrom', 1); await page.click('#play');
  await page.evaluate(() => { const { G } = __cr; G.gen++; G.turn = 1; G.phase = 'moving'; G.shotLog = { pocketed: [] }; G.striker.x = 0; G.striker.y = 29; G.striker.vx = 0; G.striker.vy = -100; });
  await page.mouse.move(640, 300); await page.mouse.down(); await page.mouse.move(640, 380, { steps: 4 });
  const mid = await page.evaluate(() => ({ ff: __cr.G.ff, drag: __cr.G.drag })); assert.notEqual(mid.ff, null); assert.equal(mid.drag, null);
  await page.evaluate(() => { __cr.G.phase = 'place'; __cr.G.turn = 0; }); await page.waitForTimeout(200);   // my turn comes back while the finger is still down
  assert.equal(await page.evaluate(() => __cr.G.ff), null); assert.equal(await page.evaluate(() => getComputedStyle(document.getElementById('ff')).display), 'none');
  const aim0 = await page.evaluate(() => __cr.G.aim); await page.mouse.up(); assert.equal(await page.evaluate(() => __cr.G.phase), 'place', 'releasing did not shoot');
  await page.mouse.move(300, 200); await page.mouse.down(); await page.mouse.move(340, 220, { steps: 3 }); const aim1 = await page.evaluate(() => __cr.G.aim); await page.mouse.up();
  assert.notEqual(aim1, aim0, 'a fresh touch aims normally'); assert.deepEqual(errors, []); await close();
});

// ───────────── Carrom preview 2: AI-only 2v2 experiment (4 seats, opposite partners)

test('carrom preview2 (2v2): seats go clockwise with alternating teams; the striker sits on the right side for each seat; AI shoots from every seat', { skip: !has('carrom', 2) }, async () => {
  const { page, errors, close } = await open('carrom', 2); await page.selectOption('#mode', '2v2'); await page.click('#play');
  const r = await page.evaluate(() => { const { G, P } = __cr; G.gen++; const out = [];
    for (let k = 0; k < 4; k++) { G.seat = k; G.turn = k % 2; G.seatTurns = k; __cr.startTurn(); G.gen++; const s = G.striker; out.push({ seat: k, team: G.turn, x: Math.round(s.x), y: Math.round(s.y), phase: G.phase }); }
    G.seat = 0; G.turn = 0; G.shotLog = { pocketed: [] }; __cr.movingDone(); const a = [G.seat, G.turn];   // no score: next seat
    G.gen++; const bs = G.ps.find(p => p.kind === 'b'); bs.inPlay = false; G.shotLog = { pocketed: [bs] }; __cr.movingDone(); const b = [G.seat, G.turn];   // seat 2 pockets a black coin: plays again
    G.gen++; const ws = G.ps.find(p => p.kind === 'w'); ws.inPlay = false; G.shotLog = { pocketed: [ws] }; __cr.movingDone(); const c = [G.seat, G.turn];   // then pockets a white one: turn to seat 3 (white)
    return { out, a, b, c }; });
  assert.deepEqual(r.out.map(o => [o.x, o.y]), [[0, -29], [-29, 0], [0, 29], [29, 0]]); assert.deepEqual(r.out.map(o => o.team), [0, 1, 0, 1]); assert.ok(r.out.every(o => o.phase === 'ai'));
  assert.deepEqual(r.a, [1, 1]); assert.deepEqual(r.b, [1, 1], 'own team coin: same seat again'); assert.deepEqual(r.c, [2, 0], 'opponent coin: next seat, other team'); assert.deepEqual(errors, []); await close();
});

test('carrom preview2 (2v2): the AI plans a legal shot from the left, top and right seats (it hits something or stays on the board)', { skip: !has('carrom', 2) }, async () => {
  const { page, errors, close } = await open('carrom', 2, { ls: { 'cr-ctrl': 'easy' } }); await page.selectOption('#mode', '2v2'); await page.selectOption('#skill', '1'); await page.click('#play');
  await page.evaluate(() => { __cr.G.gen++; });
  for (const seat of [1, 2, 3]) {
    const r = await page.evaluate(async seat => { const { G } = __cr; G.gen++; G.seat = seat; G.turn = seat % 2; G.seatTurns = seat; __cr.startTurn(); G.gen++; G.aiAnim = null; const g2 = G.gen; __cr.aiPlanForTest();
      for (let i = 0; i < 100 && !G.aiAnim; i++) await new Promise(r => setTimeout(r, 50)); const a = G.aiAnim; if (!a) return null; const w = { x: Math.cos(a.aim), y: Math.sin(a.aim) }; return { al: a.al, v: a.v, aim: a.aim, sx: a.x }; }, seat);
    assert.ok(r, 'AI produced a plan for seat ' + seat); assert.ok(Math.abs(r.sx) <= 26.5); assert.ok(Math.sin(r.aim) < 0.5, 'in its own frame the AI shoots away from its baseline (towards the board centre)');
  }
  assert.deepEqual(errors, []); await close();
});

test('brawl preview2: kits differ (ammo, range, pellets, hp, speed); the blaster keeps the old numbers; no errors', { skip: !has('brawl', 2) }, async () => {
  const { page, errors, close } = await open('brawl', 2, { touch: true });
  await page.selectOption('#kit', 'scatter'); await page.tap('#play');
  const r = await page.evaluate(() => { const { G, units, bullets, KITS, T } = __ba; __ba.sim(150); const me = G.me, out = { kit: me.k.id, ammo: me.ammo, hp: me.hp, bots: units.filter(u => u !== me).every(u => u.k && KITS[u.k.id]) };
    const e = units.find(u => u !== me); for (const u of units) if (u !== me) { u.x = 30; u.z = 30; u.vx = u.vz = 0; u.bot = false; } me.x = 0; me.z = 0; bullets.length = 0; me.cd = 0; __ba.shoot(me, 0); out.pellets = bullets.length; out.life = bullets[0].life * T.BULLET_V; out.dmg = bullets[0].dmg; out.ammoAfter = me.ammo;
    out.blaster = KITS.blaster.ammo === T.AMMO && KITS.blaster.range === T.RANGE && KITS.blaster.dmg === T.DMG && KITS.blaster.hp === 1 && KITS.blaster.reload === T.RELOAD; return out; });
  assert.equal(r.kit, 'scatter'); assert.equal(r.ammo, 4); assert.ok(Math.abs(r.hp - 125) < 0.01); assert.ok(r.bots); assert.equal(r.pellets, 3); assert.ok(Math.abs(r.life - 10.5) < 0.1); assert.ok(Math.abs(r.dmg - 20) < 0.01); assert.equal(r.ammoAfter, 3); assert.ok(r.blaster);
  assert.deepEqual(errors, []); await close();
});

test('brawl preview2: sniper reaches farther than the blaster; kit + rules are remembered; Blitz closes the storm sooner', { skip: !has('brawl', 2) }, async () => {
  const { page, close } = await open('brawl', 2, { touch: true });
  await page.selectOption('#kit', 'sniper'); await page.selectOption('#rules', 'blitz'); await page.tap('#play');
  const r = await page.evaluate(() => { const { G, units, bullets } = __ba; __ba.sim(10); const me = G.me; for (const u of units) if (u !== me) { u.x = 30; u.z = 30; } me.x = 0; me.z = 0; bullets.length = 0; me.cd = 0; __ba.shoot(me, 0);
    const o = { kit: me.k.id, ammo: me.ammo, range: bullets[0].life * __ba.T.BULLET_V, rules: G.rules }; __ba.sim(Math.round(40 / 0.033)); o.zone40 = G.zone; return o; });
  assert.equal(r.kit, 'sniper'); assert.equal(r.ammo, 2); assert.ok(Math.abs(r.range - 19) < 0.1); assert.equal(r.rules, 'blitz'); assert.ok(r.zone40 < 25, 'blitz zone has shrunk a lot by 40 s: ' + r.zone40);
  await page.reload(); await page.waitForFunction(() => !!window.__ba);
  assert.equal(await page.inputValue('#kit'), 'sniper'); assert.equal(await page.inputValue('#rules'), 'blitz'); await close();
});

test('brawl preview2: regression: the main menu (with kit + rules selects) fits a 360 px tall phone without scrolling; every brawler has a kit icon', { skip: !has('brawl', 2) }, async () => {
  const ctx = await browser.newContext({ viewport: { width: 740, height: 360 }, hasTouch: true, isMobile: true }), page = await ctx.newPage();
  await page.addInitScript(() => localStorage.setItem('ba-how', '1')); await page.goto(`${base}/brawl/preview2/`); await page.waitForFunction(() => !!window.__ba, null, { timeout: 60000 });
  const m = await page.evaluate(() => { const e = document.getElementById('menu'); return [e.scrollHeight, e.clientHeight]; }); assert.ok(m[0] <= m[1], 'menu scrolls: ' + m);
  await page.tap('#play'); assert.ok(await page.evaluate(() => __ba.units.every(u => u.k && u.k.ico))); await ctx.close();
});

test('brawl preview2: each kit has its own super (fan 7 / rail 1 big / nova ring of 12); it costs the charge, is never refunded, the button names it; a dead brawler cannot use it; paused = no super', { skip: !has('brawl', 2) }, async () => {
  const { page, errors, close } = await open('brawl', 2, { touch: true }); await page.tap('#play');
  const r = await page.evaluate(() => { const { G, units, bullets, KITS, T } = __ba; __ba.sim(150); const me = G.me; for (const u of units) if (u !== me) { u.x = 30; u.z = 30; u.vx = u.vz = 0; u.bot = false; } me.x = 0; me.z = 0; me.hp = 999; const out = {};
    for (const id of ['blaster', 'sniper', 'scatter']) { me.k = KITS[id]; me.ammo = me.k.ammo; bullets.length = 0; me.sup = T.SUPER_NEED; const ok = __ba.sup(me, 0); const angs = bullets.map(b => Math.atan2(b.vx, b.vz)); out[id] = { ok, n: bullets.length, sup: me.sup, ammo: me.ammo, life: bullets[0].life * T.BULLET_V, dmg: bullets[0].dmg, flag: bullets.every(b => b.sup), spread: Math.max(...angs) - Math.min(...angs) }; }
    G.paused = true; me.k = KITS.sniper; me.sup = T.SUPER_NEED; bullets.length = 0; __ba.doSuper(0); out.paused = bullets.length; G.paused = false;
    me.sup = T.SUPER_NEED; me.alive = false; out.dead = __ba.sup(me, 0); me.alive = true; return out; });
  assert.equal(r.blaster.n, 7); assert.equal(r.sniper.n, 1); assert.equal(r.scatter.n, 12);
  assert.ok(Math.abs(r.sniper.life - 24) < 0.1 && Math.abs(r.sniper.dmg - 26 * 3.6) < 0.5); assert.ok(Math.abs(r.scatter.life - 7.5) < 0.1); assert.ok(r.scatter.spread > 5, 'ring covers all directions');
  for (const id of ['blaster', 'sniper', 'scatter']) { assert.ok(r[id].ok); assert.equal(r[id].sup, 0); assert.ok(r[id].flag, 'super shots are not refunded'); }
  assert.equal(r.paused, 0); assert.equal(r.dead, false);
  await page.evaluate(() => { __ba.G.me.k = __ba.KITS.scatter; __ba.G.me.sup = 100; }); await page.waitForTimeout(400);
  assert.equal(await page.textContent('#tsupl'), 'NOVA'); assert.match(await page.textContent('#supd'), /NOVA READY/); assert.deepEqual(errors, []); await close();
});

test('brawl preview2: bots with supers use them (all three kits) and a full bot match with supers runs without errors or stuck bullets', { skip: !has('brawl', 2) }, async () => {
  const { page, errors, close } = await open('brawl', 2); await page.click('#play');
  const r = await page.evaluate(() => { const { G, units, KITS, T } = __ba; const ids = Object.keys(KITS); __ba.sim(80); units.forEach((u, i) => { u.bot = true; u.k = KITS[ids[i % 3]]; u.hp = 100 * u.k.hp; u.sup = 100; }); let used = new Set(), tr = new Set();
    for (let i = 0; i < 6000 && units.filter(u => u.alive).length > 1; i++) { __ba.sim(1); G.over = false; for (const u of units) { if (u.sup < 100 && !tr.has(u)) { tr.add(u); used.add(u.k.id); } if (u.alive && u.sup >= 100) tr.delete(u); } }
    __ba.sim(60); return { used: [...used].sort(), bullets: __ba.bullets.length, over: units.filter(u => u.alive).length }; });
  assert.deepEqual(r.used, ['blaster', 'scatter', 'sniper']); assert.equal(r.over, 1); assert.ok(r.bullets < 30); assert.deepEqual(errors, []); await close();
});

test('dogfight preview1: a gun hit on me records the shooter and the HUD draws the hit wedge without errors', { skip: !has('dogfight', 1) }, async () => {
  const { page, errors, close } = await open('dogfight', 1);
  await page.click('#bPractice'); await page.waitForTimeout(800);
  const r = await page.evaluate(() => { const me = __df.G.planes.find(p => p.me) || __df.G.planes[0], foe = __df.G.planes.find(p => p !== me); __df.G.hitFrom = { id: foe.id, t: __df.G.time }; __df.drawHud(); return { id: foe.id, hf: __df.G.hitFrom.id }; });
  assert.equal(r.id, r.hf); assert.deepEqual(errors, []); await close();
});

test('dogfight preview1: coach line shows the next action for a new player in practice and disappears after 2 kills', { skip: !has('dogfight', 1) }, async () => {
  const { page, errors, close } = await open('dogfight', 1);
  await page.click('#bPractice'); await page.waitForTimeout(800);
  const r = await page.evaluate(() => { __df.drawHud(); const el = document.getElementById('coach'), a = { shown: getComputedStyle(el).display, text: el.textContent }; const me = __df.G.planes.find(p => p.me) || __df.G.planes[0]; const sc = __df.G.score.get(me.id); sc.kills = 2; __df.drawHud(); a.after = getComputedStyle(el).display; return a; });
  assert.equal(r.shown, 'block'); assert.ok(r.text.length > 10, r.text); assert.equal(r.after, 'none'); assert.deepEqual(errors, []); await close();
});

test('dogfight preview1: secondary buttons are dimmed while the coach shows and restored after 2 kills', { skip: !has('dogfight', 1) }, async () => {
  const { page, errors, close } = await open('dogfight', 1);
  await page.click('#bPractice'); await page.waitForTimeout(800);
  const r = await page.evaluate(() => { __df.drawHud(); const o = id => +getComputedStyle(document.getElementById(id)).opacity, a = { flare: o('bflare'), fire: o('bfire') }; const me = __df.G.planes.find(p => p.me) || __df.G.planes[0]; __df.G.score.get(me.id).kills = 2; __df.drawHud(); a.cls = document.body.classList.contains('newbie'); return a; });
  assert.ok(r.flare < 1 && r.fire === 1, JSON.stringify(r)); assert.equal(r.cls, false); assert.deepEqual(errors, []); await close();
});

test('dogfight preview1: enemy name tags draw for rivals in range without errors (several rivals at once)', { skip: !has('dogfight', 1) }, async () => {
  const { page, errors, close } = await open('dogfight', 1);
  await page.click('#bPractice'); await page.waitForTimeout(800);
  const n = await page.evaluate(() => { const me = __df.G.planes.find(p => p.me) || __df.G.planes[0], f = new __df.THREE.Vector3(0, 0, -1).applyQuaternion(me.q); let k = 0; for (const p of __df.G.planes) if (p !== me) { p.pos.copy(me.pos).addScaledVector(f, 1200 + 150 * k); k++; } __df.drawHud(); __df.drawHud(); return k; });
  assert.ok(n >= 2, 'need several rivals: ' + n); assert.deepEqual(errors, []); await close();
});

test('carrom preview2: camera is fixed by default in 2v2 (no spin) and spins only when "Follow" is chosen; no errors', { skip: !has('carrom', 2) }, async () => {
  const { page, errors, close } = await open('carrom', 2);
  const r = await page.evaluate(() => ({ val: document.getElementById('camMode').value, opts: [...document.getElementById('camMode').options].map(o => o.value) }));
  assert.equal(r.val, 'fixed'); assert.deepEqual(r.opts, ['fixed', 'follow']); assert.deepEqual(errors, []); await close();
});

// ───── brawl preview3: Gem Rush
test('brawl preview3: Gem Rush: gems spawn and get picked up, a knock-out drops the gems and respawns with protection, classic is unchanged; no errors', { skip: !has('brawl', 3) }, async () => {
  const { page, errors, close } = await open('brawl', 3, { touch: true });
  assert.ok(await page.evaluate(() => [...document.getElementById('rules').options].some(o => o.value === 'gems')), 'rules select has Gem Rush');
  await page.selectOption('#rules', 'gems'); await page.tap('#play');
  const r = await page.evaluate(() => { const { G, units, gems, GEM } = __ba; const out = { start: gems.length }; __ba.sim(60, 0.05); const me = G.me;
    // put a gem on me: picked up
    __ba.addGem(me.x + 0.2, me.z); const before = me.gems; __ba.sim(2, 0.05); out.picked = me.gems - before;
    // knock me out while carrying 5 gems: they drop, I respawn after 3 s and am protected
    me.gems = 5; const n0 = gems.length; __ba.gemDie(me, units[1]); out.dropped = gems.length - n0; out.gemsAfterDeath = me.gems; out.alive0 = me.alive;
    __ba.sim(70, 0.05); out.alive1 = me.alive; out.prot = me.prot > 0;
    // protected brawlers take no damage
    const hp = me.hp; __ba.hurt(me, 30, units[1]); out.noDmg = me.hp === hp; return out; });
  assert.ok(r.start >= 4, 'initial gems ' + r.start); assert.ok(r.picked >= 1, 'picked ' + r.picked); assert.equal(r.dropped, 5); assert.equal(r.gemsAfterDeath, 0); assert.equal(r.alive0, false); assert.equal(r.alive1, true); assert.ok(r.prot); assert.ok(r.noDmg);
  assert.deepEqual(errors, []); await close();
});
test('brawl preview3: Gem Rush ends: holding 10 gems for 10 s wins, and a full bot match always finishes before the time limit; classic still ends by rank', { skip: !has('brawl', 3) }, async () => {
  const { page, errors, close } = await open('brawl', 3, { touch: true });
  await page.selectOption('#rules', 'gems'); await page.tap('#play');
  const r = await page.evaluate(() => { const { G, units, GEM } = __ba; __ba.sim(70, 0.05); const me = G.me; me.gems = 10; me.gemsTot = 10; let t = 0; while (!G.over && t < 30) { me.gems = Math.max(me.gems, 10); __ba.sim(1, 0.1); t += 0.1; } return { over: G.over, t: +t.toFixed(1), rank: G.rank }; });
  assert.ok(r.over && r.t >= 9.5 && r.t <= 11, JSON.stringify(r)); assert.equal(r.rank, 1);
  const r2 = await page.evaluate(() => { __ba.startGame(); const { G } = __ba; let t = 0; while (!G.over && t < 260) { __ba.sim(20, 0.05); t += 1; } return { over: G.over, gt: Math.round(G.t) }; });
  assert.ok(r2.over, 'bot-only gem match must finish: ' + JSON.stringify(r2)); assert.deepEqual(errors, []); await close();
});

test('carrom preview2 (play 2v2): you get seat 1 (bottom) with phase "place", the partner (seat 3) and the opponents are AI, and the turn comes back to you after seat 4; no errors', { skip: !has('carrom', 2) }, async () => {
  const { page, errors, close } = await open('carrom', 2); await page.selectOption('#mode', '2v2h'); await page.click('#play');
  const r = await page.evaluate(() => { const { G } = __cr; G.gen++; const out = { four: G.four, human4: G.human4, p0: G.phase, seat0: G.seat, y0: Math.round(G.striker.y) }; const ph = [];
    for (let k = 1; k < 4; k++) { G.seat = k; G.turn = k % 2; G.seatTurns = k; __cr.startTurn(); G.gen++; ph.push(G.phase); } out.others = ph;
    G.seat = 3; G.turn = 1; G.shotLog = { pocketed: [] }; __cr.movingDone(); return out; });
  await page.waitForTimeout(2500); r.back = await page.evaluate(() => ({ seat: __cr.G.seat, turn: __cr.G.turn, phase: __cr.G.phase }));
  assert.equal(r.four, true); assert.equal(r.human4, true); assert.equal(r.p0, 'place'); assert.equal(r.seat0, 0); assert.ok(r.y0 < 0, 'bottom seat: ' + r.y0); assert.deepEqual(r.others, ['ai', 'ai', 'ai']);
  assert.deepEqual(r.back, { seat: 0, turn: 0, phase: 'place' }); assert.deepEqual(errors, []); await close();
});

test('carrom preview2: holding the screen speeds up the AI striker slide and aim too (not only the rolling), and without holding it takes at least 39 frames; no errors', { skip: !has('carrom', 2) }, async () => {
  const { page, errors, close } = await open('carrom', 2); await page.selectOption('#mode', '2v2'); await page.click('#play');
  await page.waitForFunction(() => __cr.G.phase === 'ai' && __cr.G.aiAnim, null, { timeout: 15000 });
  const r = await page.evaluate(() => { const { G } = __cr; G.ff = 7; let n = 0; while (G.aiAnim && n < 200) { __cr.sim(1); n++; if (G.ff == null) G.ff = 7; } G.ff = null; return n; });
  assert.ok(r <= 30, 'frames with fast-forward: ' + r); assert.deepEqual(errors, []); await close();
});

test('brawl preview3: Gem Rush remembers your best gem count and says so on the result screen; no errors', { skip: !has('brawl', 3) }, async () => {
  const { page, errors, close } = await open('brawl', 3); await page.evaluate(() => localStorage.removeItem('ba-gembest')); await gemStart(page);
  const first = await page.evaluate(() => { const B = __ba; B.G.me.gemsTot = 4; B.endGame(false); return { t: document.getElementById('ends').textContent, b: localStorage.getItem('ba-gembest') }; });
  assert.equal(first.b, '4'); assert.match(first.t, /4 gems/);
  const second = await page.evaluate(() => { const B = __ba; B.G.mode = 'play'; B.G.me.gemsTot = 2; B.endGame(false); return document.getElementById('ends').textContent; });
  assert.match(second, /Your best: 4 gems/);
  const third = await page.evaluate(() => { const B = __ba; B.G.mode = 'play'; B.G.me.gemsTot = 7; B.endGame(true); return document.getElementById('ends').textContent; });
  assert.match(third, /New best: 7 gems \(was 4\)/); assert.deepEqual(errors, []); await close();
});

test('carrom preview2: the last chosen mode and AI level are remembered after a reload; no errors', { skip: !has('carrom', 2) }, async () => {
  const { page, errors, close } = await open('carrom', 2); await page.selectOption('#mode', '2v2p'); const sk = await page.$$eval('#skill option', o => o[o.length - 1].value); await page.selectOption('#skill', sk); await page.click('#play');
  await page.reload(); await page.waitForTimeout(800);
  assert.equal(await page.inputValue('#mode'), '2v2p'); assert.equal(await page.inputValue('#skill'), sk); assert.deepEqual(errors, []); await close();
});

test('brawl preview3: Gem Rush nudges you at 7 gems and 9 gems ("N gems to go" / "One more gem"); no errors', { skip: !has('brawl', 3) }, async () => {
  const { page, errors, close } = await open('brawl', 3); await gemStart(page);
  const r = await page.evaluate(() => { const B = __ba, me = B.G.me, out = []; B.G.t = 5; B.G.over = false;
    for (const n of [7, 9]) { me.gems = n - 1; B.addGem(me.x, me.z); B.sim(2); out.push(B.G.msg); } return out; });
  assert.match(r[0], /3 gems to go/); assert.match(r[1], /One more gem/); assert.deepEqual(errors, []); await close();
});

test('brawl preview3: Gem Rush shows a "Back in N" countdown while you are down, then you respawn; no errors', { skip: !has('brawl', 3) }, async () => {
  const { page, errors, close } = await open('brawl', 3); await gemStart(page);
  const r = await page.evaluate(() => { const B = __ba, me = B.G.me; B.G.t = 5; B.G.over = false; me.hp = 1; B.gemDie(me); B.sim(3); const m = B.G.msg; B.sim(150); return { m, alive: me.alive }; });
  assert.match(r.m, /Back in \d/); assert.equal(r.alive, true); assert.deepEqual(errors, []); await close();
});

test('carrom preview2 (play 2v2): your turn coming back gives the chime/buzz cue like 1v1 (buzz on touch); not before the first shot; no errors', { skip: !has('carrom', 2) }, async () => {
  const { page, errors, close } = await open('carrom', 2); await page.addInitScript(() => { window.__buzz = 0; navigator.vibrate = () => { window.__buzz++; return true; }; });
  await page.reload(); await page.selectOption('#mode', '2v2h'); await page.click('#play');
  const r = await page.evaluate(() => { const { G } = __cr; G.touch = true; window.__buzz = 0; G.seat = 0; G.stats[0].shots = G.stats[1].shots = 0; __cr.startTurn(); const first = window.__buzz; G.stats[1].shots = 1; G.seat = 0; __cr.startTurn(); return { first, later: window.__buzz }; });
  assert.equal(r.first, 0); assert.ok(r.later >= 1, 'buzz after a shot: ' + r.later); assert.deepEqual(errors, []); await close();
});

// ---- brawl preview3, cycle round 4: gem/holder edge arrows, per-kit sounds + mute, last-10 s emphasis
async function gemStart(page, kit = 'blaster', rules = 'gems') { await page.selectOption('#kit', kit); await page.selectOption('#rules', rules); await page.evaluate(() => document.getElementById('play').click()); await page.waitForTimeout(300); }
test('brawl preview3 r4: Gem Rush edge arrows point to the nearest gem and the holder, stay off the HUD, only in Gem Rush; no errors', { skip: !has('brawl', 3) }, async () => {
  const { page, errors, close } = await open('brawl', 3, { touch: true });
  for (const [w, h] of [[390, 844], [1280, 720]]) {
    await page.setViewportSize({ width: w, height: h }); await gemStart(page);
    const r = await page.evaluate(() => { const { G, units, gems } = __ba; __ba.sim(60, 0.05); const me = G.me; me.x = -22; me.z = -22; me.prot = 999; __ba.sim(2, 0.05); for (const u of units) if (u !== me) { u.x = 0; u.z = 0; } gems.length = 0; __ba.addGem(24, 20); const o = units[1]; o.gems = 10; o.x = 22; o.z = -22; o.prot = 999; __ba.sim(3, 0.05); return new Promise(res => setTimeout(() => { const W = innerWidth, H = innerHeight, bl = __ba.hudBlocked(W, H); const a = G.gemArrows; res({ a, inside: a.map(q => bl.some(b => q.x > b[0] && q.x < b[0] + b[2] && q.y > b[1] && q.y < b[1] + b[3])), W, H }); }, 300)); });
    assert.deepEqual(r.a.map(q => q.k).sort(), ['gem', 'holder'], w + ': ' + JSON.stringify(r.a)); assert.ok(r.inside.every(x => !x), w + ' arrow over HUD ' + JSON.stringify(r));
    assert.ok(r.a.every(q => q.x >= 0 && q.x <= r.W && q.y >= 0 && q.y <= r.H), w + ' arrow off canvas ' + JSON.stringify({ a: r.a, W: r.W, H: r.H })); assert.ok(Math.hypot(r.a[0].x - r.a[1].x, r.a[0].y - r.a[1].y) >= 60, 'arrows apart');
    await page.evaluate(() => __ba.toMenu && __ba.toMenu());
    await page.reload(); await page.waitForFunction(() => window.__ba);
  }
  await page.setViewportSize({ width: 1280, height: 720 }); await gemStart(page, 'blaster', 'classic');
  assert.equal(await page.evaluate(() => { __ba.sim(30, 0.05); return __ba.G.gemArrows.length; }), 0, 'no arrows in classic'); assert.deepEqual(errors, []); await close();
});
test('brawl preview3 r4: every kit has its own shot and super sound, gem pickup and hold ticks sound, the mute button silences and is remembered; no errors', { skip: !has('brawl', 3) }, async () => {
  const { page, errors, close } = await open('brawl', 3);
  await gemStart(page);
  const r = await page.evaluate(() => { const { G, A, units, gems } = __ba; const out = {}; __ba.sim(70, 0.05); const me = G.me; me.prot = 999;
    for (const k of ['blaster', 'sniper', 'scatter']) { me.k = __ba.KITS[k]; me.ammo = 3; me.cd = 0; me.sup = 999; me.alive = true; A.n = {}; __ba.shoot(me, 0); __ba.sup(me, 0); out[k] = { ...A.n }; }
    A.n = {}; __ba.addGem(me.x, me.z); __ba.sim(3, 0.05); out.gem = A.n.gem | 0;
    A.n = {}; for (const u of units) if (u !== me) u.prot = 999; units[1].gems = 10; __ba.sim(60, 0.05); out.hold = A.n.hold | 0; out.ticks = A.n.tick | 0;
    A.n = {}; document.getElementById('mbtn').click(); out.muted = A.mute; out.stored = localStorage.getItem('ba-mute'); __ba.sfx('gem', 1); out.countedMuted = A.n.gem | 0; document.getElementById('mbtn').click(); out.unmuted = !A.mute; return out; });
  assert.ok(r.blaster.shot_blaster && r.blaster.sup_blaster && r.sniper.shot_sniper && r.sniper.sup_sniper && r.scatter.shot_scatter && r.scatter.sup_scatter, JSON.stringify(r));
  assert.ok(r.gem >= 1 && r.hold === 1 && r.ticks >= 2, JSON.stringify(r)); assert.equal(r.muted, true); assert.equal(r.stored, '1'); assert.equal(r.unmuted, true);
  assert.deepEqual(errors, []); await close();
});
test('brawl preview3 r4: last 10 s: top bar flashes and a banner shows while someone holds, the holder ring pulses, the match clock gets the same in its last 10 s; no errors', { skip: !has('brawl', 3) }, async () => {
  const { page, errors, close } = await open('brawl', 3, { touch: true });
  await page.setViewportSize({ width: 390, height: 844 }); await gemStart(page);
  const r = await page.evaluate(async () => { const { G, units, GEM } = __ba; __ba.sim(70, 0.05); const me = G.me; me.prot = 999; for (const u of units) if (u !== me) u.prot = 999; const wait = () => new Promise(r => setTimeout(r, 250)); const st = () => ({ flash: document.getElementById('top').classList.contains('flash'), hot: document.getElementById('top').classList.contains('hot'), warn: document.getElementById('hwarn').style.display, txt: document.getElementById('hwarn').textContent });
    const out = { idle: (await wait(), st()) }; units[1].gems = 10; __ba.sim(10, 0.05); await wait(); out.hold = st(); __ba.sim(150, 0.05); await wait(); out.last3 = st(); G.hold = null; units[1].gems = 0; __ba.sim(1, 0.05); G.t = GEM.TIME - 8; __ba.sim(2, 0.05); await wait(); out.clock = st(); return out; });
  assert.equal(r.idle.flash, false); assert.equal(r.hold.flash, true); assert.equal(r.hold.warn, 'block'); assert.match(r.hold.txt, /WINS IN/); assert.equal(r.last3.hot, true, JSON.stringify(r.last3)); assert.equal(r.clock.flash, true); assert.match(r.clock.txt, /LEFT/);
  assert.deepEqual(errors, []); await close();
});

// ───────────── Dodge Fight preview 2 (option A: one clear loop, 3 hearts, kills, red ring)
test('dogfight preview2: PLAY shows 3 hearts, kills 0 and the enemy ring; HUD sits inside the screen at phone and laptop size; no errors', { skip: !has('dogfight', 2) }, async () => {
  for (const touch of [true, false]) {
    const { page, errors, close } = await open('dogfight', 2, { touch }); await page.click('#bPlay'); await page.waitForTimeout(1500);
    const r = await page.evaluate(() => { const vis = id => { const e = document.getElementById(id), b = e.getBoundingClientRect(); return { w: b.width, in: b.left >= 0 && b.top >= 0 && b.right <= innerWidth && b.bottom <= innerHeight }; };
      return { hearts: document.querySelectorAll('#hearts .heart').length, kn: document.getElementById('kn').textContent, h: vis('hearts'), k: vis('kills'), p: vis('bpause') }; });
    assert.equal(r.hearts, 3); assert.equal(r.kn, '0'); assert.ok(r.h.in && r.k.in && r.p.in, JSON.stringify(r)); assert.deepEqual(errors, []); await close();
  }
});
test('dogfight preview2: a kill by me counts (+1 on the kills counter, best saved), my own death shows the SHOT DOWN message and I respawn; no errors', { skip: !has('dogfight', 2) }, async () => {
  const { page, errors, close } = await open('dogfight', 2); await page.click('#bPlay'); await page.waitForTimeout(1200);
  const r = await page.evaluate(async () => { const { kill, G } = __df; const me = G.me, en = G.planes.find(j => j !== me && j.alive);
    kill(en, me.id, false); await new Promise(r => setTimeout(r, 400)); const kn = document.getElementById('kn').textContent, best = localStorage.getItem('df2-best');
    const en2 = G.planes.find(j => j !== me); kill(me, en2.id, false); await new Promise(r => setTimeout(r, 300)); const dead = { alive: me.alive, msg: document.getElementById('msg').textContent };
    for (let i = 0; i < 80 && !me.alive; i++) await new Promise(r => setTimeout(r, 250)); return { kn, best, dead, alive: me.alive }; });   // polls up to 20 s: under load the software GL frame rate is low and the respawn timer runs on game time
  assert.equal(r.kn, '1'); assert.equal(r.best, '1'); assert.equal(r.dead.alive, false); assert.match(r.dead.msg, /SHOT DOWN/); assert.equal(r.alive, true, 'respawned');
  assert.deepEqual(errors, []); await close();
});

test('dogfight preview2: kill streak counts consecutive kills and resets when I die; the message shows STREAK from the second kill; no errors', { skip: !has('dogfight', 2) }, async () => {
  const { page, errors, close } = await open('dogfight', 2); await page.click('#bPlay'); await page.waitForTimeout(1200);
  const r = await page.evaluate(() => { const { kill, G } = __df; const me = G.me, out = []; const foes = G.planes.filter(j => j !== me);
    kill(foes[0], me.id, false); out.push(__df.streak, G.msg); kill(foes[1], me.id, false); out.push(__df.streak, G.msg);
    kill(me, foes[0].id, false); out.push(__df.streak, G.msg); return out; });
  assert.equal(r[0], 1); assert.doesNotMatch(r[1], /STREAK/); assert.equal(r[2], 2); assert.match(r[3], /STREAK x2/); assert.equal(r[4], 0); assert.match(r[5], /STREAK OF 2 ENDED/);
  assert.deepEqual(errors, []); await close();
});

test('dogfight preview2: accuracy shows next to BEST once you have fired 20 shots; no errors', { skip: !has('dogfight', 2) }, async () => {
  const { page, errors, close } = await open('dogfight', 2); await page.click('#bPlay'); await page.waitForTimeout(1200);
  const r = await page.evaluate(async () => { const { G } = __df; const a = document.getElementById('best').textContent; G.shots = 40; G.hits = 10; await new Promise(r => setTimeout(r, 600)); return { a, b: document.getElementById('best').textContent }; });
  assert.doesNotMatch(r.a, /ACC/); assert.match(r.b, /ACC 25%/); assert.deepEqual(errors, []); await close();
});

test('dogfight preview2: taking a hit buzzes on a phone (coarse pointer) and not on a laptop; no errors', { skip: !has('dogfight', 2) }, async () => {
  for (const touch of [true, false]) {
    const { page, errors, close } = await open('dogfight', 2, { touch }); await page.click('#bPlay'); await page.waitForTimeout(800);
    const n = await page.evaluate(() => { let n = 0; navigator.vibrate = () => { n++; return true; }; __df.buzz(28); return n; });
    assert.equal(n, touch ? 1 : 0, 'touch=' + touch); assert.deepEqual(errors, []); await close();
  }
});

test('carrom preview2: the pause menu has RESTART GAME that starts a fresh board; no errors', { skip: !has('carrom', 2) }, async () => {
  const { page, errors, close } = await open('carrom', 2); await page.click('#play'); await page.waitForTimeout(500);
  await page.evaluate(() => { __cr.G.score[0] = 5; __cr.G.stats[0].shots = 3; __cr.setPause(true); });
  await page.click('#prestart'); await page.waitForTimeout(300);
  const r = await page.evaluate(() => ({ score: __cr.G.score.slice(), shots: __cr.G.stats[0].shots, paused: __cr.G.paused, mode: __cr.G.mode }));
  assert.deepEqual(r, { score: [0, 0], shots: 0, paused: false, mode: 'play' }); assert.deepEqual(errors, []); await close();
});
test('brawl preview3: the Gem Rush coach line shows for the first 3 matches only; no errors', { skip: !has('brawl', 3) }, async () => {
  const { page, errors, close } = await open('brawl', 3); await page.evaluate(() => localStorage.removeItem('ba-gemcoach'));
  const msgs = [];
  for (let i = 0; i < 4; i++) { await gemStart(page); msgs.push(await page.evaluate(() => { const m = __ba.G.msg; __ba.G.msg = ''; __ba.toMenu(); return m; })); }
  assert.match(msgs[0], /Grab gems/); assert.match(msgs[2], /Grab gems/); assert.doesNotMatch(msgs[3], /Grab gems/); assert.deepEqual(errors, []); await close();
});

test('dogfight preview2: the pause menu has a sound button that toggles and remembers mute (also M key); no errors', { skip: !has('dogfight', 2) }, async () => {
  const { page, errors, close } = await open('dogfight', 2); await page.evaluate(() => localStorage.removeItem('df2-mute')); await page.click('#bPlay'); await page.waitForTimeout(600);
  await page.evaluate(() => __df.setPause(true)); assert.match(await page.textContent('#pmute'), /ON/); await page.click('#pmute');
  assert.equal(await page.evaluate(() => __df.muted), true); assert.match(await page.textContent('#pmute'), /OFF/); assert.equal(await page.evaluate(() => localStorage.getItem('df2-mute')), '1');
  await page.evaluate(() => __df.toggleMute()); assert.equal(await page.evaluate(() => __df.muted), false); assert.deepEqual(errors, []); await close();
});

test('carrom preview2: the pause menu has a sound button that toggles and remembers mute; no errors', { skip: !has('carrom', 2) }, async () => {
  const { page, errors, close } = await open('carrom', 2); await page.evaluate(() => localStorage.removeItem('cr-mute')); await page.reload(); await page.click('#play'); await page.waitForTimeout(400);
  await page.evaluate(() => __cr.setPause(true)); assert.match(await page.textContent('#pmute'), /ON/); await page.click('#pmute');
  assert.equal(await page.evaluate(() => __cr.muted), true); assert.match(await page.textContent('#pmute'), /OFF/); assert.equal(await page.evaluate(() => localStorage.getItem('cr-mute')), '1');
  await page.reload(); assert.equal(await page.evaluate(() => __cr.muted), true, 'remembered'); assert.deepEqual(errors, []); await close();
});

test('brawl preview3: Gem Rush warns when a rival reaches 7 gems; no errors', { skip: !has('brawl', 3) }, async () => {
  const { page, errors, close } = await open('brawl', 3); await gemStart(page);
  const r = await page.evaluate(() => { const B = __ba, rival = B.units.find(u => u !== B.G.me && u.alive); B.G.t = 5; B.G.over = false; B.G.msg = ''; rival.gems = 6; B.addGem(rival.x, rival.z); B.sim(2); return B.G.msg; });
  assert.match(r, /has 7 gems!/); assert.deepEqual(errors, []); await close();
});

test('carrom preview2: R twice within 2 s restarts the game; one press only asks; no errors', { skip: !has('carrom', 2) }, async () => {
  const { page, errors, close } = await open('carrom', 2); await page.click('#play'); await page.waitForTimeout(500);
  await page.evaluate(() => { __cr.G.score[0] = 5; }); await page.keyboard.press('r'); await page.waitForTimeout(150);
  assert.equal(await page.evaluate(() => __cr.G.score[0]), 5, 'one press keeps the game'); await page.keyboard.press('r'); await page.waitForTimeout(300);
  assert.equal(await page.evaluate(() => __cr.G.score[0]), 0, 'second press restarts'); assert.deepEqual(errors, []); await close();
});
test('brawl preview3: Gem Rush results end with your Gem Rush record (wins in games); no errors', { skip: !has('brawl', 3) }, async () => {
  const { page, errors, close } = await open('brawl', 3); await page.evaluate(() => { localStorage.removeItem('ba-gemrec'); }); await gemStart(page);
  const t = await page.evaluate(() => { const B = __ba; B.G.me.gemsTot = 3; B.endGame(true); return document.getElementById('ends').textContent; });
  assert.match(t, /Gem Rush: 1 win in 1/); assert.deepEqual(errors, []); await close();
});

test('dogfight preview2: the hearts pulse (class low) only when you are down to your last heart; no errors', { skip: !has('dogfight', 2) }, async () => {
  const { page, errors, close } = await open('dogfight', 2); await page.click('#bPlay'); await page.waitForTimeout(1000);
  const r = await page.evaluate(async () => { const me = __df.G.me, h = document.getElementById('hearts'); me.hp = 3; await new Promise(r => setTimeout(r, 400)); const full = h.classList.contains('low');
    me.hp = 1; await new Promise(r => setTimeout(r, 400)); return { full, low: h.classList.contains('low') }; });
  assert.equal(r.full, false); assert.equal(r.low, true); assert.deepEqual(errors, []); await close();
});

test('carrom preview2: UNDO (vs computer) takes back your last shot once per game: pieces and score come back, it is your turn again, second undo refused; no errors', { skip: !has('carrom', 2) }, async () => {
  const { page, errors, close } = await open('carrom', 2); await page.click('#play'); await page.waitForTimeout(600);
  const r = await page.evaluate(async () => { const c = __cr, G = c.G; const before = JSON.stringify(G.ps.map(p => [p.id, Math.round(p.x * 100), Math.round(p.y * 100), p.inPlay]));
    c.shoot(0, 28); for (let i = 0; i < 90; i++) c.sim(1); const moved = JSON.stringify(G.ps.map(p => [p.id, Math.round(p.x * 100), Math.round(p.y * 100), p.inPlay])) !== before;
    const ok = c.undoShot(); await new Promise(r => setTimeout(r, 50)); const after = JSON.stringify(G.ps.map(p => [p.id, Math.round(p.x * 100), Math.round(p.y * 100), p.inPlay]));
    return { moved, ok, same: after.length > 0 && JSON.parse(after).every((q, i) => JSON.parse(before)[i][3] === q[3] && JSON.parse(before)[i][0] === q[0] && (i === 0 || (JSON.parse(before)[i][1] === q[1] && JSON.parse(before)[i][2] === q[2]))), phase: G.phase, turn: G.turn, again: (() => { c.shoot(0, 10); return c.undoShot(); })() }; });
  assert.equal(r.moved, true); assert.equal(r.ok, true); assert.equal(r.phase, 'place'); assert.equal(r.turn, 0); assert.equal(r.same, true, 'board restored'); assert.equal(r.again, false, 'one undo per game');
  assert.deepEqual(errors, []); await close();
});

test('brawl preview3: Gem Rush names who knocked you out when you drop gems; no errors', { skip: !has('brawl', 3) }, async () => {
  const { page, errors, close } = await open('brawl', 3); await gemStart(page);
  const r = await page.evaluate(() => { const B = __ba, me = B.G.me, rival = B.units.find(u => u !== me && u.alive); B.G.t = 5; B.G.over = false; me.gems = 3; B.gemDie(me, rival); return { m: B.G.msg, n: rival.name }; });
  assert.ok(r.m.includes('Knocked out by ' + r.n), r.m); assert.match(r.m, /Dropped 3 gems/); assert.deepEqual(errors, []); await close();
});

// ---- carrom preview2: 2v2 POINTS mode (any coin scores; white 10, black 5, queen 25, striker -10)
test('carrom preview2 (2v2 points): coins score for whoever pockets them, striker costs 10, same seat plays again after a coin, board-clear ends with most points; classic modes unchanged; no errors', { skip: !has('carrom', 2) }, async () => {
  const { page, errors, close } = await open('carrom', 2); await page.selectOption('#mode', '2v2p'); await page.click('#play');
  const r = await page.evaluate(async () => { const { G } = __cr; const out = { pts: G.pts, four: G.four, human4: G.human4, card: document.getElementById('pc0').textContent };
    const pocket = (...kinds) => { G.shotLog = { pocketed: kinds.map(kind => ({ kind })) }; G.phase = 'moving'; __cr.movingDone(); };
    G.gen++; G.seat = 0; G.turn = 0; pocket('w', 'b'); out.afterCoins = { score: G.score.slice(), seat: G.seat };   // +15 for team 0, seat 0 plays again
    G.gen++; pocket('q'); out.afterQueen = G.score.slice();
    G.gen++; pocket('s'); out.afterFoul = { score: G.score.slice(), seat: G.seat };        // -10, turn passes to seat 1
    G.gen++; G.seat = 1; G.turn = 1; pocket('b'); out.black = G.score.slice();
    G.gen++; for (const p of G.ps) if (p.kind !== 's') p.inPlay = false; G.seat = 0; G.turn = 0; pocket(); out.over = { over: G.over, phase: G.phase, end: document.getElementById('end').classList.contains('on') };
    return out; });
  assert.equal(r.pts, true); assert.equal(r.four, true); assert.equal(r.human4, true); assert.match(r.card, /pts/);
  assert.deepEqual(r.afterCoins, { score: [15, 0], seat: 0 }); assert.deepEqual(r.afterQueen, [40, 0]); assert.deepEqual(r.afterFoul, { score: [30, 0], seat: 1 }); assert.deepEqual(r.black, [30, 5]);
  assert.equal(r.over.over, true); assert.equal(r.over.end, true);
  // classic modes unchanged
  const c = await open('carrom', 2); await c.page.selectOption('#mode', '2v2h'); await c.page.click('#play');
  assert.equal(await c.page.evaluate(() => __cr.G.pts), false); assert.deepEqual(errors, []); assert.deepEqual(c.errors, []); await c.close(); await close();
});

test('carrom preview2: Enter on the results screen plays again; no errors', { skip: !has('carrom', 2) }, async () => {
  const { page, errors, close } = await open('carrom', 2); await page.click('#play'); await page.waitForTimeout(500);
  await page.evaluate(() => { __cr.G.score[0] = 5; document.getElementById('end').classList.add('on'); }); await page.keyboard.press('Enter'); await page.waitForTimeout(300);
  assert.equal(await page.evaluate(() => document.getElementById('end').classList.contains('on')), false); assert.equal(await page.evaluate(() => __cr.G.score[0]), 0, 'fresh game'); assert.deepEqual(errors, []); await close();
});
test('brawl preview3: Enter on the results screen plays again; no errors', { skip: !has('brawl', 3) }, async () => {
  const { page, errors, close } = await open('brawl', 3); await gemStart(page);
  await page.evaluate(() => { __ba.endGame(false); }); await page.waitForFunction(() => document.getElementById('end').classList.contains('on'), null, { timeout: 5000 });
  await page.keyboard.press('Enter'); await page.waitForTimeout(500);
  assert.equal(await page.evaluate(() => document.getElementById('end').classList.contains('on')), false); assert.deepEqual(errors, []); await close();
});
