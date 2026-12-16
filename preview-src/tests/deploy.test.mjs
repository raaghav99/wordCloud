// The PRODUCTION build, end to end: server/deploy.js (what runs on Cloudflare: the game files bundled into the Worker + the
// RaceRoom Durable Object with all the anti-cheat checks ON), started locally with `wrangler dev -c wrangler.deploy.jsonc`.
// Set LIVE_URL=https://<worker>.workers.dev to run the same checks against the live Cloudflare deploy instead.
// Added after a live check found the QR module served as application/octet-stream (no test ran the production entry), and
// because the other two-browser test teleports cars on a relaxed server: here both players really drive.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import net from 'node:net';
import { spawn, execFileSync } from 'node:child_process';
import { startEnv, openGame, ROOT, noErrors } from './helpers.mjs';

const WRANGLER = path.join(ROOT, 'node_modules', '.bin', 'wrangler');
const LIVE = process.env.LIVE_URL ? process.env.LIVE_URL.replace(/\/$/, '') : '';
const have = !!LIVE || fs.existsSync(WRANGLER);
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function until(fn, what, ms = 25000) { const t0 = Date.now(); for (;;) { const v = await fn(); if (v) return v; if (Date.now() - t0 > ms) throw new Error('timed out waiting for ' + what); await sleep(120); } }
const freePort = () => new Promise(r => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => r(p)); }); });
let srv, base, env;

before(async () => {
  if (!have) return;
  if (LIVE) base = LIVE;
  else {
    execFileSync(process.execPath, [path.join(ROOT, 'server/build-static.mjs')], { cwd: ROOT, stdio: 'ignore' });
    const port = await freePort();
    srv = spawn(WRANGLER, ['dev', '-c', 'wrangler.deploy.jsonc', '--ip', '127.0.0.1', '--port', String(port), '--inspector-port', '0', '--persist-to', path.join(ROOT, '.wrangler', 'test-deploy-' + port)],
      { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, WRANGLER_SEND_METRICS: 'false' } });
    base = `http://127.0.0.1:${port}`;
    await until(async () => { try { return (await fetch(base + '/')).ok; } catch { return false; } }, 'wrangler dev (deploy config)', 90000);
  }
  env = await startEnv(); env.base = base;
});
after(async () => { await env?.close(); srv?.kill(); });

test('every bundled game file is served, with a content type the browser accepts', { skip: !have && 'wrangler not installed' }, async () => {
  // the same list build-static bundles (the repo root minus .assetsignore)
  const ignore = new Set(fs.readFileSync(path.join(ROOT, '.assetsignore'), 'utf8').split('\n').map(s => s.trim()).filter(Boolean));
  const files = [];
  (function walk(dir, rel) { for (const e of fs.readdirSync(dir, { withFileTypes: true })) { const r = rel ? rel + '/' + e.name : e.name; if (ignore.has(e.name) || ignore.has(r)) continue; if (e.isDirectory()) walk(path.join(dir, e.name), r); else files.push('/' + r); } })(ROOT, '');
  const want = { js: /javascript/, mjs: /javascript/, html: /text\/html/, css: /text\/css/, json: /json/, png: /image\/png/, jpg: /image\/jpeg/, svg: /svg/, glb: /gltf/, mp3: /audio/ };
  const bad = [];
  for (const f of files.filter(f => !f.startsWith('/preview-sounds/'))) {
    const r = await fetch(base + f, { method: 'HEAD' }), ct = r.headers.get('content-type') || '', ext = f.split('.').pop();
    if (r.status !== 200) bad.push(`${f}: HTTP ${r.status}`);
    else if (want[ext] && !want[ext].test(ct)) bad.push(`${f}: ${ct}`);
  }
  assert.deepEqual(bad, [], 'files served wrong');
  assert.ok(files.includes('/vendor/qr/qrcode.mjs'), 'the QR module is bundled');
});

test('two players on the real server (anti-cheat ON): create + join, QR, start, both really drive and see each other', { skip: !have && 'wrangler not installed' }, async () => {
  const [A, B] = await Promise.all([openGame(env, { track: 1, size: { width: 900, height: 520 } }), openGame(env, { track: 1, size: { width: 900, height: 520 } })]);
  try {
    const joinAs = async (g, name, code) => { await g.page.click('#hamb'); await g.page.click('#onlinebtn'); await g.page.fill('#mpname', name);
      if (code) { await g.page.fill('#mpcode', code); await g.page.click('#mpjoinbtn'); } else await g.page.click('#mpcreate');
      await until(() => g.ev(sr => !!(sr.mp.on && sr.mp.lobby)), name + ' in the lobby'); };
    await joinAs(A, 'Ana'); const code = await A.ev(sr => sr.mp.code);
    await joinAs(B, 'Ben', code);
    await until(async () => (await A.ev(sr => sr.mp.lobby.players.length)) === 2 && (await B.ev(sr => sr.mp.lobby.players.length)) === 2, 'both see 2 players');
    // the QR code of the invite link is drawn (its module loads from the server) and shown
    const qr = await until(() => A.ev(() => { const c = document.getElementById('mpqr'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let k = 0; for (let i = 0; i < d.length; i += 4) if (d[i] < 50) k++;
      return k > 500 && getComputedStyle(document.getElementById('mpqrbox')).display !== 'none' && k; }), 'QR drawn');
    assert.ok(qr > 500);
    await A.page.selectOption('#mptrack', '0'); await A.page.click('#mpstart');
    for (const g of [A, B]) await until(() => g.ev(sr => sr.state.mode === 'countdown' && sr.remotes.size === 1), 'race start on both');
    for (const g of [A, B]) await g.sim(3.1);
    assert.deepEqual(await Promise.all([A, B].map(g => g.ev(sr => sr.state.mode))), ['racing', 'racing']);
    // both hold the throttle for ~4 s of game time, in real time steps so the reports really reach the server
    await A.down('ArrowUp'); await B.down('ArrowUp');
    for (let k = 0; k < 40; k++) { await A.tick(2, 50); await B.tick(2, 50); await sleep(90); }
    await A.up('ArrowUp'); await B.up('ArrowUp');
    for (let k = 0; k < 6; k++) { await A.tick(1, 50); await B.tick(1, 50); await sleep(150); }
    const me = g => g.ev(sr => [sr.player.x, sr.player.z, sr.player.vf]);
    const other = g => g.ev(sr => { const o = [...sr.remotes.values()][0]; return [o.mesh.position.x, o.mesh.position.z, o.mesh.visible]; });
    const [a, b, aSeen, bSeen] = [await me(A), await me(B), await other(B), await other(A)];
    assert.ok(a[2] > 8 && b[2] > 8, 'both cars drove (they may bump each other off the grid): ' + a[2] + ' ' + b[2]);
    assert.ok(aSeen[2] && Math.hypot(aSeen[0] - a[0], aSeen[1] - a[1]) < 15, `Ben sees Ana where she is: ${aSeen} vs ${a}`);
    assert.ok(bSeen[2] && Math.hypot(bSeen[0] - b[0], bSeen[1] - b[1]) < 15, `Ana sees Ben where he is: ${bSeen} vs ${b}`);
    assert.match(await A.ev(() => document.getElementById('info').textContent), /(1st|2nd) of 2/, 'the online ranking shows');
    // (preview 29) back on track (T) online: same place on the road, so the anti-cheat accepts it and the other player keeps seeing the car
    await A.ev(() => dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyT' })));
    for (let k = 0; k < 20; k++) { await A.tick(2, 50); await B.tick(2, 50); await sleep(90); }
    const [a2, aSeen2] = [await me(A), await other(B)];
    assert.ok(aSeen2[2] && Math.hypot(aSeen2[0] - a2[0], aSeen2[1] - a2[1]) < 15, `after T, Ben still sees Ana: ${aSeen2} vs ${a2}`);
    assert.equal(await A.ev(sr => sr.mp.on), true, 'still in the room after T');
    noErrors(A, assert); noErrors(B, assert);
  } finally { for (const g of [A, B]) await g.ev(sr => sr.mp.ws && sr.mp.ws.close()).catch(() => {}); await A.close(); await B.close(); }
});
