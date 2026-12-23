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
it('changing the weather over and over leaves nothing behind', async t => {
  // A rival drawn for the first time uploads its model (13 shapes or so) and that stays loaded on purpose. So every upload is noted with its owner: the number of shapes may only grow by such new models.
  await g.ev(sr => { let E = sr.scene.children.find(o => o.geometry).geometry; while (E && !Object.hasOwn(E, 'addEventListener')) E = Object.getPrototypeOf(E); const f = E.addEventListener; window.__up = {};
    E.addEventListener = function (type, l) { if (type === 'dispose' && this.isBufferGeometry) for (const c of [sr.player, ...sr.ais]) c.mesh.traverse(o => { if (o.geometry === this) window.__up[c.car ?? 'me'] = (window.__up[c.car ?? 'me'] || 0) + 1; }); return f.call(this, type, l); }; });
  const seen = []; for (let i = 0; i < 8; i++) { for (const w of ['rain', 'sunset', 'clear']) await start(w); const r = await look(), fresh = await g.ev(() => { const n = Object.values(window.__up).filter(v => v >= 10); window.__up = {}; return [n.length, n.reduce((a, b) => a + b, 0)]; }); seen.push([r.geo, r.tex, ...fresh]); }
  t.diagnostic(JSON.stringify(seen)); for (let i = 2; i < 8; i++) { assert.ok(seen[i][0] - seen[i - 1][0] <= seen[i][3], JSON.stringify(seen)); assert.ok(seen[i][1] - seen[i - 1][1] <= seen[i][2] * 2, JSON.stringify(seen)); }
});
it('the reflection camera reaches the sky dome', () => { const s = readFileSync(new URL('../world.js', import.meta.url), 'utf8'), far = +/fromScene\(es, 0\.03, 1, (\d+)\)/.exec(s)?.[1], dome = +/SphereGeometry\((\d+), 24, 16\)/.exec(s)[1]; assert.ok(far > dome, far + ' ' + dome); });
