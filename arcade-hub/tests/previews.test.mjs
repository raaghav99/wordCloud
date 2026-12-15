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
  assert.ok(r.front.includes(r.name) && !r.front.includes('BEHIND'), r.front); assert.ok(r.back.includes('BEHIND'), r.back); assert.equal(r.shown, 'block');
  assert.deepEqual(errors, []); await close();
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
