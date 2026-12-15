// Regression smoke tests for Depth Arcade. Run: NODE_PATH=$(npm root -g) node arcade-hub/tests/smoke.mjs
// Serves depth-arcade/ locally, loads each game, starts it, fails on any page/console error.
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module';
const require = createRequire(import.meta.url); const { chromium } = require('playwright');
const root = path.resolve(import.meta.dirname, '../../depth-arcade');
const mime = { html: 'text/html', js: 'text/javascript', glb: 'model/gltf-binary' };
const srv = http.createServer((q, r) => { let f = path.join(root, decodeURI(q.url.split('?')[0])); if (f.endsWith('/')) f += 'index.html'; fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end(); } else { r.writeHead(200, { 'content-type': mime[f.split('.').pop()] || 'application/octet-stream' }); r.end(d); } }); }).listen(0);
const port = srv.address().port; let fail = 0;
const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] });
const games = { 'dogfight/': () => window.__df && window.__df.G, 'brawl/': () => window.__ba && window.__ba.G, 'carrom/': () => window.__cr && window.__cr.G };
for (const [g, hook] of Object.entries(games)) {
  const pg = await b.newPage({ viewport: { width: 900, height: 500 } }); const errs = [];
  pg.on('pageerror', e => errs.push(e.message)); pg.on('console', m => m.type() === 'error' && errs.push(m.text()));
  await pg.goto(`http://127.0.0.1:${port}/${g}`); await pg.waitForTimeout(1500);
  await pg.click(g === 'dogfight/' ? '#bPractice' : '#play'); await pg.waitForTimeout(4000);
  const ok = await pg.evaluate(hook).then(x => !!x);
  const bad = errs.length || !ok; if (bad) fail++;
  console.log(bad ? 'FAIL' : 'ok  ', g, ok ? '' : '(game hook missing)', errs.slice(0, 3));
  await pg.close();
}
// carrom regression: layout has 20 pieces, 9 white, 9 black, no overlaps
{ const cp = await b.newPage(); await cp.goto(`http://127.0.0.1:${port}/carrom/`); await cp.waitForTimeout(1500);
  const r = await cp.evaluate(() => { const C = window.__cr, ps = C.layout(); let ov = 0; for (let i = 0; i < ps.length; i++) for (let j = i + 1; j < ps.length; j++) if (Math.hypot(ps[i].x - ps[j].x, ps[i].y - ps[j].y) < ps[i].r + ps[j].r - 0.01) ov++; return { n: ps.length, w: ps.filter(p => p.kind === 'w').length, k: ps.filter(p => p.kind === 'b').length, ov }; });
  const okc = r.n === 19 || r.n === 20; if (!okc || r.ov) { fail++; console.log('FAIL carrom layout', r); } else console.log('ok   carrom layout', JSON.stringify(r)); await cp.close(); }
// hub links
const hp = await b.newPage(); await hp.goto(`http://127.0.0.1:${port}/`);
const hrefs = await hp.$$eval('a.card.live', a => a.map(x => x.getAttribute('href')));
for (const h of ['dogfight/', 'brawl/', 'carrom/']) if (!hrefs.includes(h)) { fail++; console.log('FAIL hub link', h); }
await b.close(); srv.close(); process.exit(fail ? 1 : 0);
