// Shared test helpers: static server, Playwright launcher, deterministic game driver.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json',
  '.glb': 'model/gltf-binary', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.sculta': 'text/plain', '.wasm': 'application/wasm' };

/** Tiny static file server on a free port (only serves files below ROOT). Returns { base, close }. */
export function startServer() {
  const server = http.createServer((req, res) => {
    const u = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    const file = path.join(ROOT, u === '/' ? 'index.html' : u);
    if (!file.startsWith(ROOT + path.sep) && file !== ROOT) { res.writeHead(403).end(); return; }
    fs.readFile(file, (err, buf) => {
      if (err) { res.writeHead(404).end('not found'); return; }
      res.writeHead(200, { 'content-type': MIME[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' });
      res.end(buf);
    });
  });
  return new Promise(resolve => server.listen(0, '127.0.0.1', () => {
    const { port } = server.address();
    resolve({ base: `http://127.0.0.1:${port}`, close: () => new Promise(r => { server.closeAllConnections?.(); server.close(r); }) });
  }));
}

function loadPlaywright() {
  const roots = [process.env.NODE_PATH, (() => { try { return execSync('npm root -g', { encoding: 'utf8' }).trim(); } catch { return ''; } })()]
    .filter(Boolean).flatMap(p => p.split(path.delimiter));
  for (const r of roots) { try { return createRequire(path.join(r, 'x.js'))('playwright'); } catch { /* next */ } }
  try { return createRequire(import.meta.url)('playwright'); } catch { /* fallthrough */ }
  throw new Error('Cannot find the "playwright" package. Install it globally or set NODE_PATH=$(npm root -g).');
}

/** Start server + headless Chromium (software GL). Call env.close() in an after() hook. */
export async function startEnv() {
  const server = await startServer();
  const { chromium } = loadPlaywright();
  const browser = await chromium.launch({ executablePath: process.env.TEST_BROWSER || undefined, args: [...(process.env.GPU ? ['--use-angle=d3d11'] : process.platform === 'linux' ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : ['--use-gl=swiftshader', '--enable-unsafe-swiftshader']), '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
  return {
    devices: loadPlaywright().devices, base: process.env.LIVE_URL ? process.env.LIVE_URL.replace(/\/$/, '') : server.base, browser,   // LIVE_URL: run the suite against a deployed copy
    async close() { await browser.close().catch(() => {}); await server.close(); },
  };
}

// Injected before any page script: a manual clock so tests are deterministic and fast.
//  - performance.now() and requestAnimationFrame are fake; window.__tick(n, ms) runs n frames of ms each.
//  - Math.random is a seeded PRNG.
const INIT = (stubDraw) => {
  let t = 1000; const q = [];
  performance.now = () => t;
  window.requestAnimationFrame = cb => { q.push(cb); return q.length; };
  window.cancelAnimationFrame = () => {};
  window.__tick = (n = 1, ms = 50) => { for (let i = 0; i < n; i++) { t += ms; const cbs = q.splice(0); for (const cb of cbs) cb(t); } return t; };
  window.__setNow = v => { t = v; };
  window.__rafQueueLen = () => q.length;   // number of pending frame callbacks (should be 1: a single render loop)
  // Skip the actual GPU draw calls (software GL is very slow): game logic, scene graph and shader compilation still run.
  if (stubDraw) for (const C of [window.WebGL2RenderingContext, window.WebGLRenderingContext]) if (C) for (const f of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced', 'drawRangeElements', 'clear']) if (C.prototype[f]) C.prototype[f] = function () {};
  let s = 12345; Math.random = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
};

/**
 * Open the game in a fresh browser context (fresh localStorage). Returns a driver `g`.
 *   opts.track  1..3 (default 1)
 *   opts.seed   function(localStorage-ish) run BEFORE the game loads: { 'sr:build2': {...} } object of keys -> JSON values
 *   opts.draw  true: really issue GPU draw calls (default: stubbed for speed)
 *   opts.realRaf  true: keep the browser's real requestAnimationFrame / clock
 *   opts.initScripts  [[fn, arg], ...]: extra init scripts, run before the game loads (mp-helpers.mjs uses this)
 *   opts.size   viewport {width,height} (default tiny for speed)
 *   opts.menu   stay on the start menu (default: click Local race → Play)
 *   opts.mobile emulate a phone (touch, coarse pointer)
 */
export async function openGame(env, opts = {}) {
  const ctx = await env.browser.newContext({ viewport: opts.size || { width: 320, height: 200 }, ...(opts.mobile ? { isMobile: true, hasTouch: true } : {}), ...(opts.device ? env.devices[opts.device] : {}) });   // (device: a phone model Playwright knows, with its screen, touch and browser name)
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push('pageerror: ' + (e.stack || e.message)));
  page.on('console', m => { if (m.type() === 'error') errors.push('console.error: ' + m.text()); });
  page.on('requestfailed', r => errors.push('requestfailed: ' + r.url()));
  page.on('response', r => { if (r.status() >= 400) errors.push(`http ${r.status()}: ${r.url()}`); });
  if (!opts.realRaf) await page.addInitScript(INIT, !opts.draw);
  if (!opts.firstRace) await page.addInitScript(() => { if (!localStorage.getItem('sr:kbd')) localStorage.setItem('sr:kbd', '3'); });   // (205) the first race waits for a key: start205 tests that, the others skip it
  if (opts.seed) await page.addInitScript(seed => { for (const [k, v] of Object.entries(seed)) if (!localStorage.getItem(k)) localStorage.setItem(k, JSON.stringify(v)); }, opts.seed);
  for (const [fn, arg] of opts.initScripts || []) await page.addInitScript(fn, arg);
  await page.goto(`${env.base}/index.html?track=${opts.track || 1}${opts.query ? '&' + opts.query : ''}${opts.query && opts.query.includes('dice=') ? '' : '&dice=0'}${opts.query && opts.query.includes('isekai=') ? '' : '&isekai=0'}${opts.query && opts.query.includes('smooth=') ? '' : '&smooth=0'}${opts.query && opts.query.includes('mkt=') ? '' : '&mkt=0'}${opts.query && opts.query.includes('song=') ? '' : '&song=off'}${opts.query && opts.query.includes('phys=') ? '' : '&phys=off'}${opts.query && opts.query.includes('grav=') ? '' : '&grav=off'}${opts.query && opts.query.includes('storm=') ? '' : '&storm=off'}${opts.query && opts.query.includes('net=') ? '' : '&net=off'}${opts.query && opts.query.includes('bio=') ? '' : '&bio=off'}${opts.query && opts.query.includes('chem=') ? '' : '&chem=off'}${opts.query && opts.query.includes('geo=') ? '' : '&geo=off'}${opts.query && opts.query.includes('deal=') ? '' : '&deal=off'}${opts.query && opts.query.includes('lun=') ? '' : '&lun=off'}#debug`);
  await page.waitForFunction(() => window.__sr && window.__sr.state.mode !== 'loading', null, { polling: 100, timeout: 30000 });
  // the game opens on the start menu: Local race → Settings → Play (opts.menu: stay on the menu)
  if (!opts.menu) {
    if (await page.$('#mplay')) await page.evaluate(() => { document.getElementById('mlocal').click(); document.getElementById('mplay').click(); });
    else {   // preview 201 on: title screen → home → Play → garage → track
      await page.waitForSelector('#title.ready', { state: 'attached', timeout: 60000 });
      await page.waitForFunction(() => !window.__sr.carsLeft || window.__sr.carsLeft() === 0, null, { polling: 100, timeout: 60000 });   // the cars that load behind the menu
      await page.evaluate(() => {
        const $ = id => document.getElementById(id), idx = window.__sr.track.idx;
        $('title').click(); $('mlocal').click(); $('gdone').click();
        const list = document.querySelectorAll('#mtrklist button'); (list[idx === 3 ? 1 : 0] || list[0]).click(); if ($('mgo')) $('mgo').click();   // (205: choose, then start)
        window.__sr.resetRace(idx);   // the track the test asked for, also when the menu does not list it
      });
    }
  }
  // quick: N = the scene is only prepared for drawing in every Nth picture. That work was five sixths of the time of a driving test; the driving is the same to the last digit (prof2.cjs, 2026-12-25).
  // Only for suites that measure driving: those about looks, memory and screens draw every picture.
  if (opts.quick) await page.evaluate(N => { const R = window.__sr.renderer, real = R.render; let last = -1, n = 0; R.render = function (...a) { const t = performance.now(); if (t !== last) { last = t; n++; } if (n % N === 0) return real.apply(this, a); }; }, opts.quick);
  const held = new Set();
  const g = {
    page, ctx, errors, allErrors: [], base: env.base,   // allErrors: what reset() cleared (so a final 'no console errors' test sees the whole session)
    /** run fn(sr, arg) inside the page with window.__sr (fn must be self-contained: it is serialised) */
    ev: (fn, arg) => page.evaluate(([src, a]) => (new Function('sr', 'arg', `return (${src})(sr, arg)`))(window.__sr, a), [fn.toString(), arg]),
    tick: (n = 1, ms = 50) => page.evaluate(([n, ms]) => window.__tick(n, ms), [n, ms]),
    /** advance game time by `sec` seconds in 0.05 s frames */
    sim: (sec) => page.evaluate(s => window.__tick(Math.round(s / 0.05), 50), sec),
    /** advance until the race has started (countdown over) */
    async race() { await g.sim(3.2); let m = await g.ev(sr => sr.state.mode); for (let i = 0; m === 'countdown' && i < 60; i++) { await g.sim(0.25); m = await g.ev(sr => sr.state.mode); }   // (201 on: the countdown waits for the scene to load)
      if (m !== 'racing') throw new Error('expected racing, got ' + m); },
    /** keys: Playwright names such as 'ArrowUp', 'Space', 'Shift', 'KeyE' */
    down: async k => { held.add(k); await page.keyboard.down(k); },
    up: async k => { held.delete(k); await page.keyboard.up(k); },
    async releaseAll() { for (const k of [...held]) await g.up(k); },
    /** Back to a known state without reloading: no keys, empty localStorage, default build, fresh race on track idx (0-based). */
    async reset({ track = 0, build = {} } = {}) {
      await g.releaseAll();
      await g.ev((sr, a) => {
        if (sr.state.paused) sr.toggleGarage(false);
        localStorage.clear();
        for (const k of Object.keys(sr.build)) delete sr.build[k];
        Object.assign(sr.build, a.defaults, a.build);
        document.body.classList.toggle('manual', sr.build.gearbox === 'manual');
        sr.resetRace(a.track);
      }, { track, build, defaults: DEFAULT_BUILD });
      g.allErrors.push(...g.errors); g.errors.length = 0;
    },
    /** Teleport the player onto track sample i (lateral offset lat, forward speed), pointing along the road; AIs are moved far away. */
    place: (i, o = {}) => g.ev((sr, o) => {
      const { player, track, ais, N } = sr, i = o.i, p = track.pts[i], t = track.tans[i], n = track.nors[i], sp = o.speed || 0, lat = o.lat || 0;
      player.x = p.x + n.x * lat; player.z = p.z + n.z * lat; player.h = Math.atan2(-t.z, t.x);
      player.vx = t.x * sp; player.vz = t.z * sp; player.vf = sp; player.idx = i; player.prog = o.prog != null ? o.prog : i;
      ais.forEach((a, k) => { a.prog = (i + 300 + k * 20) % N; });
    }, { i, ...o }),
    /**
     * Run `sec` seconds of game time with the car kept on the centre line, pointing along the road (so walls/corners don't spoil
     * straight-line tests). Returns one sample of `fields` of player per second.
     */
    rail: (sec, fields = ['vf', 'gear']) => g.ev((sr, a) => {
      const { player: p, track } = sr, out = [];
      for (let k = 1; k <= Math.round(a.sec / 0.05); k++) {
        window.__tick(1, 50);
        const i = p.idx, t = track.tans[i], c = track.pts[i], vf = p.vf;
        p.x = c.x; p.z = c.z; p.h = Math.atan2(-t.z, t.x); p.vx = t.x * vf; p.vz = t.z * vf;
        if (k % 20 === 0) out.push(Object.fromEntries(a.fields.map(f => [f, p[f]])));
      }
      return out;
    }, { sec, fields }),
    async close() { await g.releaseAll().catch(() => {}); await ctx.close(); },
  };
  return g;
}

/** Assert no browser errors were collected (use at the end of a test). */
export function noErrors(g, assert) { const all = [...(g.allErrors || []), ...g.errors]; assert.deepEqual(all, [], 'browser errors:\n' + all.join('\n')); }

/** Parse a GLB file -> { json, binLength }. Throws on a malformed container. */
export function parseGlb(file) {
  const b = fs.readFileSync(file);
  if (b.readUInt32LE(0) !== 0x46546c67) throw new Error('bad GLB magic');
  const ver = b.readUInt32LE(4), total = b.readUInt32LE(8);
  if (total !== b.length) throw new Error(`GLB length header ${total} != file size ${b.length}`);
  const clen = b.readUInt32LE(12), ctype = b.readUInt32LE(16);
  if (ctype !== 0x4e4f534a) throw new Error('first chunk is not JSON');
  const json = JSON.parse(b.toString('utf8', 20, 20 + clen));
  return { version: ver, json };
}

/** Mirror of DEFAULT_BUILD in game.js (kept here so tests can restore it). */
export const DEFAULT_BUILD = { car: 0, gearbox: 'auto', wing: 0.3, ride: 0.5, gearing: 0.5, tyre: 0.5, diff: 0.3, boost: 0, paint: 0, livery: 0, accent: 0 };

