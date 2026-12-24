// Preview 205: rain is grey (no blue summer clouds), the road is wet, and rain / dusk / night have real reflections (the sky dome used to stand outside the range of the reflection camera).
import { it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { startEnv, openGame, noErrors } from './helpers.mjs';
let env, g; before(async () => { env = await startEnv(); g = await openGame(env, {}); }); after(() => env.close());
const start = async w => { await g.ev((sr, w) => { sr.setWeather(w); sr.settings.laps = 3; sr.resetRace(0); }, w); for (let i = 0; i < 200 && await g.ev(sr => sr.state.mode) !== 'racing'; i++) await g.sim(0.25); };
const look = () => g.ev(sr => { const keys = [], names = []; sr.scene.traverse(o => { names.push(o.name); if (o.material && o.material.customProgramCacheKey) keys.push(o.material.customProgramCacheKey()); }); return { over: keys.filter(k => /^overcast/.test(k)).length, wet: keys.includes('worn-roadW'), dry: keys.includes('worn-road'), clouds: names.includes('clouds'), geo: sr.renderer.info.memory.geometries, tex: sr.renderer.info.memory.textures }; });
it('rain: grey lid, hazy hills, wet road; clear and dusk keep their sky', async () => {
  await start('rain'); let r = await look(); assert.ok(r.over >= 3 && r.wet && !r.dry && !r.clouds, JSON.stringify(r)); await g.sim(2); noErrors(g, assert);
  for (const w of ['clear', 'sunset']) { await start(w); r = await look(); assert.ok(!r.over && !r.wet && r.dry && r.clouds, w + JSON.stringify(r)); }
});
it('SM3 RA5: changing the weather over and over leaves nothing behind', async t => {
  // Car models (and effects such as smoke) are kept on purpose and loaded when first seen, some parts later than others. Everything else must be freed when the next race is built.
  // So every upload is noted by identity: what is still loaded at the end of a round must be in the scene now, or belong to one of the car models.
  await g.ev(sr => { let E = sr.scene.children.find(o => o.geometry).geometry; while (E && !Object.hasOwn(E, 'addEventListener')) E = Object.getPrototypeOf(E); const f = E.addEventListener, r = E.removeEventListener; window.__live = new Set();
    E.addEventListener = function (type, l) { if (type === 'dispose' && this.isBufferGeometry) window.__live.add(this); return f.call(this, type, l); };
    E.removeEventListener = function (type, l) { if (type === 'dispose' && this.isBufferGeometry) window.__live.delete(this); return r.call(this, type, l); }; });
  // Which rivals come is luck, and the driver of the Ion (a model as well) comes with the car: loaded here first, and known by identity, so a second copy of it would count.
  await g.ev(async sr => { for (let i = 0; i < sr.CARS.length; i++) await sr.getCar(i); const url = performance.getEntriesByType('resource').map(r => r.name).find(n => /scenery\.js/.test(n)), seat = sr.scene.clone(false); (await import(url)).seatDriver(seat); for (let k = 0; k < 100 && !seat.getObjectByProperty('isMesh', true); k++) await new Promise(r => setTimeout(r, 50)); window.__driver = []; seat.traverse(o => { if (o.geometry) window.__driver.push(o.geometry); }); });
  assert.ok(await g.ev(() => window.__driver.length) > 0, 'the driver is loaded');
  const seen = []; for (let i = 0; i < 8; i++) { for (const w of ['rain', 'sunset', 'clear']) await start(w); const r = await look(); seen.push([r.geo, r.tex, ...await g.ev(sr => { const here = new Set(), model = new Set(window.__driver); sr.scene.traverse(o => { if (o.geometry) here.add(o.geometry); }); for (const m of sr.models) if (m) (m.scene || m).traverse?.(o => { if (o.geometry) model.add(o.geometry); }); let left = 0, kept = 0; for (const G of window.__live) { if (model.has(G)) kept++; else if (!here.has(G)) left++; } return [left, kept, window.__live.size]; })]); }
  t.diagnostic(JSON.stringify(seen)); const last = seen[7], other = r => r[4] - r[3]; assert.ok(last[4] > 100 && last[3] > 10, 'the hook sees the uploads: ' + JSON.stringify(seen)); assert.ok(other(last) - other(seen[1]) <= 3, 'a leak would add 3 or more per round: ' + JSON.stringify(seen)); assert.ok(last[2] < 12, 'not in the scene: ' + JSON.stringify(seen)); assert.ok(last[1] - seen[1][1] <= 16, JSON.stringify(seen));
});
it('the reflection camera reaches the sky dome', () => { const s = readFileSync(new URL('../world.js', import.meta.url), 'utf8'), far = +/fromScene\(es, 0\.03, 1, (\d+)\)/.exec(s)?.[1], dome = +/SphereGeometry\((\d+), 24, 16\)/.exec(s)[1]; assert.ok(far > dome, far + ' ' + dome); });
