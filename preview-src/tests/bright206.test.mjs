// Preview 206: the clear sky at Ultra no longer floods the picture with white; Settings > Display > Brightness works at once and is remembered.
import { it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame, noErrors } from './helpers.mjs';
let env, g; before(async () => { env = await startEnv(); g = await openGame(env, { query: 'detail=ultra' }); }); after(() => env.close());
const exp = () => g.ev(sr => [sr.renderer.toneMappingExposure, sr.track.exposure]);
it('the sky stays below the glow, so there is no white veil', async () => {
  const r = await g.ev(sr => { let f = ''; sr.scene.traverse(o => { if (o.name === 'photosky') f = o.material.fragmentShader; }); return { th: sr.post.bloom.threshold, roll: /pk > 0\.8/.test(f) }; });
  const top = 0.8 + 4.2 / (1 + 4.2 / 0.75); assert.ok(r.roll && r.th > top, JSON.stringify({ ...r, top }));
});
it('five steps, at once, also after a new track; back to normal with the reset', async () => {
  const [a, base] = await exp(); assert.ok(Math.abs(a - base) < 1e-6);
  const set = v => g.ev((sr, v) => sr.UI.choose('bright', v), v); let last = 0;
  for (const v of [1, 2, 3, 4, 5]) { await set(v); const e = (await exp())[0]; assert.ok(e > last * 1.1, v + ': ' + e); last = e; if (v === 3) assert.ok(Math.abs(e - base) < 1e-6); }
  await set(1); await g.ev(sr => sr.resetRace(6)); await g.sim(0.2); const [e, b] = await exp(); assert.ok(Math.abs(e - b * 0.7) < 1e-6, `${e} ${b}`);
  noErrors(g, assert); await g.ev(() => location.reload()).catch(() => {}); await g.page.waitForFunction(() => window.__sr && __sr.track.exposure, null, { timeout: 40000, polling: 200 }); const [e2, b2] = await exp(); assert.ok(Math.abs(e2 - b2 * 0.7) < 1e-6, `after a reload ${e2} ${b2}`);
  assert.deepEqual(g.errors.filter(x => !/requestfailed: blob:/.test(x)), []);   // (loads cut off by the reload itself do not count)
  await set(3);
});
