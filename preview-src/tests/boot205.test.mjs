// Preview 205: the first visit. The track is built while the cars download, the sky photo is converted before the big batch of shaders is sent, and nothing that fails to load keeps the player out.
import { it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startEnv } from './helpers.mjs';
let env; before(async () => { env = await startEnv(); }); after(() => env.close());
async function visit({ detail = 'low', carDelay = 0, block = null, store = {} } = {}) {
  // a browser of its own for every visit: the software renderer of the tests can take the whole browser down when a page is closed while it still draws (the version before did the same)
  const own = await env.browser.browserType().launch({ executablePath: process.env.TEST_BROWSER || undefined, args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), c = await own.newContext({ viewport: { width: 480, height: 270 } }), p = await c.newPage(), errors = []; p.on('pageerror', e => errors.push(e.message));
  try {
  if (carDelay) await p.route('**/car*.glb*', async r => { await new Promise(ok => setTimeout(ok, carDelay)); await r.continue().catch(() => {}); });
  if (block) await p.route(block, r => r.abort());
  await p.addInitScript(store => { for (const [k, v] of Object.entries(store)) localStorage.setItem(k, JSON.stringify(v)); const P = WebGL2RenderingContext.prototype, s = P.shaderSource, l = P.linkProgram, a = P.attachShader; window.__order = [];
    P.shaderSource = function (sh, src) { sh.__k = /PMREMEquirectangularToCubemap/.test(src) ? 'sky photo' : /tuft/.test(src) ? 'ground' : ''; return s.call(this, sh, src); }; P.attachShader = function (pr, sh) { pr.__k ||= sh.__k; return a.call(this, pr, sh); }; P.linkProgram = function (pr) { if (pr.__k) window.__order.push(pr.__k); return l.call(this, pr); };
    window.__early = null; const t = setInterval(() => { const g = window.__sr; if (g && window.__early === null && g.track.pts.length) { window.__early = g.models.filter(Boolean).length; clearInterval(t); } }, 5); }, store);
  await p.goto(`${env.base}/index.html?dice=0&isekai=0&detail=${detail}#debug`); await p.waitForSelector('#title.ready', { state: 'attached', timeout: 60000 });
  const r = await p.evaluate(() => ({ track: __sr.track.idx, carsAtTrack: window.__early, order: window.__order, cars: [__sr.player, ...__sr.ais].filter(a => a.mesh).length, mode: __sr.state.mode, env: !!__sr.scene.environment })); return { ...r, errors: [...errors] }; } finally { await own.close().catch(() => {}); } }
it('SM4: the track stands before the first car has arrived; the sky photo goes before the big shaders', async () => {
  const r = await visit({ detail: 'high', carDelay: 1500 }), s = JSON.stringify(r); assert.equal(r.carsAtTrack, 0, s); assert.equal(r.cars, 4, s); assert.equal(r.mode, 'menu', s); assert.equal(r.order.filter(k => k === 'sky photo').length, 1, 'made once, for the right target: ' + s); assert.ok(r.order.indexOf('sky photo') < r.order.indexOf('ground'), s); assert.deepEqual(r.errors, [], s);
});
it('the last track comes back, a wrong one does not break the start', async () => {
  const a = await visit({ store: { 'sr:lastTrack': 8 } }), b = await visit({ store: { 'sr:lastTrack': 77 } }); assert.equal(a.track, 8); assert.equal(b.track, 0); assert.deepEqual([...a.errors, ...b.errors], []);
});
it('without the sky photo the game still starts, with plain reflections', async () => {
  const r = await visit({ block: '**/day.hdr*' }), s = JSON.stringify(r); assert.equal(r.mode, 'menu', s); assert.ok(r.env && r.cars === 4, s); assert.deepEqual(r.errors, [], s);
});
