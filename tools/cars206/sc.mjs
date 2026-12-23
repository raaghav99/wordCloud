// node py/sc.mjs <script.sculta> <out.glb> <strict 0|1> [name=file ...]: runs Sculta with the given files handed over as assets
import fs from 'fs'; const S = await import('file:///D:/Cache/npm-cache/_npx/25a423798c737677/node_modules/sculta-3d/lib/index.mjs'); const [, , src, out, strict, ...as] = process.argv;
if (src === 'keys') { console.log(Object.keys(S)); process.exit(); }
const sc = await S.loadSculta(), s = sc.createSession ? sc.createSession() : new sc.Session(); for (const a of as) { const [n, f] = a.split('='); s.insertAsset(n, new Uint8Array(fs.readFileSync(f))); }
const t = Date.now(), r = s.eval(fs.readFileSync(src, 'utf8'), { strict: strict === '1' }); for (const [n, p] of Object.entries(r.parts || {})) console.log(n, p.tris, 'tris, watertight', p.watertight, 'nm', p.non_manifold_edges, 'open', p.boundary_edges, 'comps', p.components); console.log(r.ok, (r.warnings || []).join(' | ').slice(0, 600), Date.now() - t, 'ms');
if (process.env.PNG) fs.writeFileSync(process.env.PNG, s.exportScenePngBytes(1200, process.env.VIEW || 'quad'));
const b = s.exportSceneBytes('glb'); fs.writeFileSync(out, b); console.log(out, b.length >> 10, 'KB');
