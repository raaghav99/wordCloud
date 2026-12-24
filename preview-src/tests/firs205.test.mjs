// Preview 205: natural trees. Branches at their own heights (no flat layers), needles with gaps, muted greens, every tree its own shade, and only the kinds a track uses are made.
import { it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame, noErrors } from './helpers.mjs';
let env, g; before(async () => { env = await startEnv(); g = await openGame(env, { query: 'detail=high' }); }); after(() => env.close());
const models = want => g.ev(async (sr, want) => { const u = performance.getEntriesByType('resource').map(r => r.name).find(n => /\/trees\.js/.test(n)), T = await import(u), l = T.makeTrees(want);
  return { same: T.makeTrees(want).every((m, i) => m === l[i]), list: l.map(m => { const leaf = m.parts.find(p => p.mat.userData.leaf), G = leaf.geo.attributes, y = new Set(); for (let i = 0; i < G.position.count; i += 4) y.add(G.position.getY(i).toFixed(6)); const d = leaf.mat.map.image.data; let r = 0, gr = 0, b = 0, n = 0; for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 200) { r += d[i]; gr += d[i + 1]; b += d[i + 2]; n++; }
    return { name: m.name, tri: m.parts.reduce((a, p) => a + p.geo.index.count / 3, 0), cards: G.position.count / 4, heights: y.size, full: n / (d.length / 4), rgb: [r / n, gr / n, b / n], nan: Object.values(G).some(a => a.array.some(v => !Number.isFinite(v))) }; }) }; }, want);
it('only the wanted kinds, each made once', async () => {
  const r = await models({ d: 1, c: 0.2 }); assert.deepEqual(r.list.map(m => m.name).sort(), ['th_c', 'th_d', 'tl_c', 'tl_d']); assert.ok(r.same);
});
it('firs: a branch at every height, gaps between the needles; no neon colours; light enough', async () => {
  const { list } = await models({ a: 1, b: 1, c: 1, d: 1, e: 1, p: 1, y: 1, s: 1 }); assert.equal(list.length, 16);
  for (const m of list) { const s = JSON.stringify(m), [r, gr, b] = m.rgb; assert.ok(!m.nan, s); assert.ok(m.tri < (m.name[1] === 'l' ? 130 : 480), s); assert.ok(m.full > 0.2 && m.full < 0.8, s); assert.ok(gr > r && gr > b && gr < 130, s); if (/_[de]$/.test(m.name)) assert.ok(m.heights > m.cards * 0.9, 'flat layers: ' + s); if (/_[abcde]$/.test(m.name)) assert.ok((gr - b) / gr < 0.65, 'neon: ' + s); }
});
it('neighbouring trees have different shades, but all of them natural', async () => {
  await g.page.waitForFunction(() => { let n = 0; __sr.forestView(__sr.camera); __sr.scene.traverse(o => { if (/^tl_/.test(o.name)) n += o.count; }); return n > 50; }, null, { polling: 100, timeout: 30000 });   // the trees arrive after the track
  const r = await g.ev(sr => { const c = []; sr.scene.traverse(o => { if (/^tl_/.test(o.name)) for (let i = 0; i < o.count; i++) c.push([...o.instanceColor.array.slice(i * 3, i * 3 + 3)]); }); return { n: c.length, kinds: new Set(c.map(v => v.map(q => q.toFixed(2)).join())).size, min: Math.min(...c.flat()), max: Math.max(...c.flat()) }; });
  const s = JSON.stringify(r); assert.ok(r.n > 50 && r.kinds > 30, s); assert.ok(r.min > 0.65 && r.max < 1.4, s); noErrors(g, assert);
});
