// Preview 108 (idea 171): "Hits 0" is green when you had no hits but still went off-road
import test from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame } from './helpers.mjs';

test('results: Hits 0 shows green when off-road, Perfect race otherwise, Hits N plain', async () => {
  const env = await startEnv();
  const g = await openGame(env, { track: 1 });
  await g.race();
  const html = (hits, off) => g.page.evaluate(([h, o]) => { window.__sr.resultsWith(h, o); return document.getElementById('msg').innerHTML; }, [hits, off]);
  assert.ok(await html(0, 2).then(h => /<span class="good">Hits 0<\/span>/.test(h)), 'green Hits 0');
  assert.ok(await html(0, 0).then(h => h.includes('Perfect race')), 'perfect');
  assert.ok(await html(3, 0).then(h => h.includes('Hits 3') && !h.includes('good">Hits')), 'plain hits');
  await g.close(); await env.close();
});
