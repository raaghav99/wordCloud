// Preview 205: rear lights on every car (also streaks on a wet road), car paint that really reflects, the Weather option on every track.
import { it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { startEnv, openGame, noErrors } from './helpers.mjs';
let env, g; before(async () => { env = await startEnv(); g = await openGame(env, {}); }); after(() => env.close());
const start = async (w, k = 0) => { await g.ev((sr, [w, k]) => { sr.setWeather(w); sr.resetRace(k); }, [w, k]); for (let i = 0; i < 200 && await g.ev(sr => sr.state.mode) !== 'racing'; i++) await g.sim(0.25); };
const look = () => g.ev(sr => { const m = sr.player.mesh; return { lamps: m.lamps.visible, wet: m.wet.visible, x: +m.wet.scale.x.toFixed(1), rivals: sr.ais.every(a => a.mesh.lamps && a.mesh.wet) }; });
it('lamps: off by day until you brake, always on in the rain and at night, streaks only on a wet road', async () => {
  await start('clear'); await g.sim(0.2); let r = await look(); assert.deepEqual([r.lamps, r.wet, r.rivals], [false, false, true]);
  await g.place(20, { speed: 40 }); await g.down('ArrowDown'); await g.sim(0.15); r = await look(); assert.deepEqual([r.lamps, r.wet], [true, false]); await g.releaseAll();
  await start('rain'); await g.sim(0.2); r = await look(); assert.ok(r.lamps && r.wet && r.x === 5, JSON.stringify(r)); await g.place(20, { speed: 40 }); await g.down('ArrowDown'); await g.sim(0.15); assert.equal((await look()).x, 7.5); await g.releaseAll();
  await start('clear', 9); await g.sim(0.2); r = await look(); assert.deepEqual([r.lamps, r.wet], [true, false]);
});
it('every car lights the road ahead: strong at night, faint in the rain, not by day', async () => {
  const pool = () => g.ev(sr => [sr.player.mesh, ...sr.ais.map(a => a.mesh)].map(m => m.beam.visible ? +m.beam.material.color.r.toFixed(2) : 0)); const all = (v, r) => assert.ok(r.length > 1 && r.every(x => x === v), v + ' expected: ' + r);
  await start('clear'); await g.sim(0.2); all(0, await pool()); await start('rain'); await g.sim(0.2); all(0.2, await pool()); await start('clear', 9); await g.sim(0.2); all(0.4, await pool());
});
it('the lamps sit on the rear of every car, left and right alike', async () => {
  await g.page.waitForFunction(() => __sr.carsLeft() === 0, null, { polling: 100, timeout: 60000 });
  const bad = await g.ev(sr => { const bad = []; for (let i = 0; i < sr.models.length; i++) { sr.pickCar(0, i); const m = sr.player.mesh, p = m.lamps.geometry.attributes.position, v = [...p.array], z = v.filter((_, k) => k % 3 === 2), x = v.filter((_, k) => k % 3 === 0); if (!(Math.max(...x) < -1.2 && Math.abs(Math.min(...z) + Math.max(...z)) < 0.12 && Math.max(...z) > 0.6)) bad.push([i, Math.max(...x).toFixed(2), Math.min(...z).toFixed(2), Math.max(...z).toFixed(2)].join(':')); } return bad; }); assert.deepEqual(bad, []);
});
it('car paint holds the picture of the sky, also after a change of weather, and changing cars leaves nothing behind', async () => {
  for (const w of ['clear', 'rain', 'sunset']) { await start(w); await g.sim(0.2); assert.ok(await g.ev(sr => { const b = sr.player.mesh.inner.getObjectByName('body'); return [].concat(b.material).every(m => m.envMap === sr.scene.environment && m.envMapIntensity > sr.scene.environmentIntensity); }), w); }
  const round = () => g.ev(sr => { for (let i = 0; i < sr.models.length; i++) { sr.pickCar(0, i); window.__tick(2, 50); } const m = sr.renderer.info.memory; return [m.geometries, m.textures]; }); await round(); const a = await round(); await round(); const b = await round(); assert.deepEqual(b, a);
});
it('Riviera Bay: nothing stands between the coast road and the harbour, and boats, yachts, palms and lamps are there', async () => {
  await g.ev(sr => sr.resetRace(4)); await g.page.waitForFunction(() => { let ok = false; __sr.scene.traverse(o => { if (o.name === 'tl_p') ok = true; }); return ok; }, null, { polling: 100, timeout: 30000 });   // the trees arrive after the houses
  const r = await g.ev(sr => { const T = sr.track, sea = T.theme.sea, [a, b] = sea.quay, n = {}, bad = []; let grp = null; sr.scene.traverse(o => { if (o.name === 'sea') grp = o.parent; });
    const every = []; for (const [k, l] of Object.entries(sr.forestSpots())) { n[k] = l.length; if (k !== 'tl_p') for (const [x, z] of l) every.push([k, x, z]); }   // (the meshes hold only the trees in view)
    grp.traverse(o => { if (!o.isInstancedMesh || /^t[lh]_/.test(o.name)) return; n[o.name] = (n[o.name] || 0) + o.count; if (!/^houses/.test(o.name)) return; const e = o.instanceMatrix.array; for (let i = 0; i < o.count; i++) every.push([o.name, e[i * 16 + 12], e[i * 16 + 14]]); });
    for (const [name, x, z] of every) { const road = T.pts.filter(p => Math.abs(p.x - x) < 15).map(p => p.z); if (road.length && x > a + 20 && x < b - 20 && z > Math.max(...road)) bad.push(name + ' ' + Math.round(x) + ',' + Math.round(z)); }
    let near = 1e9; for (const p of T.pts) near = Math.min(near, (sea.z - p.z) * sea.dir); return { n, bad, near, quay: !!grp.getObjectByName('quay') }; });
  assert.deepEqual(r.bad, []); assert.ok(r.near > 24, 'the water stays behind the guard rail: ' + r.near); assert.ok(r.quay && r.n.yachts > 50 && r.n.superyachts >= 6 && r.n.quaylamps > 15 && r.n.tl_p > 20, JSON.stringify(r.n));
});
it('the boats in the harbour roll with the waves; the wind keeps growing past the normal top speed only in No limit', async () => {
  const r = await g.ev(sr => { const m = {}; sr.scene.traverse(o => { if (/yachts$/.test(o.name)) m[o.name] = o.material.customProgramCacheKey(); }); return m; }); assert.deepEqual(r, { yachts: 'boat', superyachts: 'boat' });
  const s = readFileSync(new URL('../game.js', import.meta.url), 'utf8'); assert.match(s, /Math\.min\(NOLIM \? 9 : 1, Math\.abs\(player\.vf\) \/ NITRO_MAX\)/);
});
it('DR9: the rear lights are on while drifting without the brake, on both sides, and off again within half a second; friends are told too', async () => {
  const lit = () => g.ev(sr => ({ lamps: sr.player.mesh.lamps.visible, brake: sr.player.braking }));
  for (const side of ['ArrowLeft', 'ArrowRight']) {
    await start('clear'); await g.place(20, { speed: 45 }); await g.down('ArrowUp'); await g.sim(0.2); let r = await lit(); assert.deepEqual(r, { lamps: false, brake: false }, side + ' before the drift');
    await g.down(side); await g.down('Shift'); await g.sim(0.4); r = await lit(); assert.deepEqual(r, { lamps: true, brake: false }, side + ' in the drift'); await g.up('Shift'); await g.up(side); await g.sim(0.5); r = await lit(); assert.deepEqual(r, { lamps: false, brake: false }, side + ' after the drift'); await g.releaseAll();
  }
  assert.match(readFileSync(new URL('../game.js', import.meta.url), 'utf8'), /f = \(driftLit\(\) \? 1 : 0\) \|/, 'the state sent to friends carries the same light');
});
it('Gulf Night: rain can be chosen in the menu, as on every other track', async () => {
  await g.ev(sr => { sr.openMenu(); document.querySelector('#mlocal').click(); document.querySelector('#gdone').click(); }); const at = n => g.ev((sr, n) => { document.querySelector(`#mtrklist button:nth-child(${n})`).click(); const r = document.querySelector('#mrace [data-set=weather]'); return [r.classList.contains('locked'), r.querySelector('small').textContent]; }, n);
  assert.equal((await at(8))[0], false);
});
