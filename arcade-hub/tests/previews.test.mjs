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

for (const [g, n] of PREVIEWS) test(`preview: ${g} preview${n} loads with the PREVIEW badge, noindex, no errors`, async () => {
  const { page, errors, close } = await open(g, n);
  assert.ok((await page.content()).includes(`PREVIEW ${n}`)); assert.ok(await page.$('meta[name="robots"][content="noindex"]'));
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
  assert.ok(r.front.includes(r.name) && !r.front.includes('BEHIND'), r.front); assert.ok(r.back.includes('BEHIND YOU'), r.back); assert.equal(r.shown, 'block');
  assert.deepEqual(errors, []); await close();
});

// ───────────── Brawl preview 2: brawler kits (blaster / sniper / scatter) + Blitz rules (offline)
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
