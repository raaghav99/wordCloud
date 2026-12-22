// Preview 205: rear lights on every car (also streaks on a wet road), car paint that really reflects, an honest Weather option at night.
import { it, before, after } from 'node:test';
import assert from 'node:assert/strict';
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
it('the lamps sit on the rear of every car, left and right alike', async () => {
  await g.page.waitForFunction(() => __sr.carsLeft() === 0, null, { polling: 100, timeout: 60000 });
  const bad = await g.ev(sr => { const bad = []; for (let i = 0; i < sr.models.length; i++) { sr.pickCar(0, i); const m = sr.player.mesh, p = m.lamps.geometry.attributes.position, v = [...p.array], z = v.filter((_, k) => k % 3 === 2), x = v.filter((_, k) => k % 3 === 0); if (!(Math.max(...x) < -1.2 && Math.abs(Math.min(...z) + Math.max(...z)) < 0.12 && Math.max(...z) > 0.6)) bad.push([i, Math.max(...x).toFixed(2), Math.min(...z).toFixed(2), Math.max(...z).toFixed(2)].join(':')); } return bad; }); assert.deepEqual(bad, []);
});
it('car paint holds the picture of the sky, also after a change of weather, and changing cars leaves nothing behind', async () => {
  for (const w of ['clear', 'rain', 'sunset']) { await start(w); await g.sim(0.2); assert.ok(await g.ev(sr => { const b = sr.player.mesh.inner.getObjectByName('body'); return [].concat(b.material).every(m => m.envMap === sr.scene.environment && m.envMapIntensity > sr.scene.environmentIntensity); }), w); }
  const round = () => g.ev(sr => { for (let i = 0; i < sr.models.length; i++) { sr.pickCar(0, i); window.__tick(2, 50); } const m = sr.renderer.info.memory; return [m.geometries, m.textures]; }); await round(); const a = await round(); await round(); const b = await round(); assert.deepEqual(b, a);
});
it('Gulf Night: the weather cannot be chosen and the menu says why', async () => {
  await g.ev(sr => { sr.openMenu(); document.querySelector('#mlocal').click(); document.querySelector('#gdone').click(); }); const at = n => g.ev((sr, n) => { document.querySelector(`#mtrklist button:nth-child(${n})`).click(); const r = document.querySelector('#mrace [data-set=weather]'); return [r.classList.contains('locked'), r.querySelector('small').textContent]; }, n);
  assert.deepEqual(await at(8), [true, 'Always a clear night here']); assert.equal((await at(1))[0], false); noErrors(g, assert);
});
