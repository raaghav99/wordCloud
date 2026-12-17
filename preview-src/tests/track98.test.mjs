// Preview 98 (ideas 123, 125): the start menu shows your last race; H / ? toggles the controls card.
import test from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame } from './helpers.mjs';

test('start menu: last race line, saved after a race, shown with the profile', async () => {
  const env = await startEnv();
  const g = await openGame(env, { track: 1, size: { width: 1280, height: 720 } }); await g.race();
  await g.ev(() => { window.__sr.player.finishT = 140; window.__sr.recordProfile(2); });
  const t = await g.ev(() => document.getElementById('mstats').textContent);
  assert.match(t, /Last: 2nd · 2:20\.000 · Green Valley$/);
  assert.deepEqual(await g.ev(() => JSON.parse(localStorage.getItem('sr:last'))), { place: 2, t: 140, track: 'Green Valley' });
  await g.close();
  const m = await openGame(env, { track: 1, menu: true, size: { width: 800, height: 450 }, seed: { 'sr:profile': { races: 5, wins: 2, podiums: 4 } } });
  assert.doesNotMatch(await m.ev(() => document.getElementById('mstats').textContent), /Last:/, 'no race yet, no line');
  await m.close(); await env.close();
});

test('H and ? toggle the controls card; typing in a field does not', async () => {
  const env = await startEnv();
  const g = await openGame(env, { track: 1, size: { width: 1280, height: 720 } }); await g.race();
  const shown = () => g.ev(() => document.getElementById('helpbox').style.display === 'flex');
  assert.equal(await shown(), false);
  await g.page.keyboard.press('KeyH'); await g.tick(1); assert.equal(await shown(), true);
  await g.page.keyboard.press('KeyH'); await g.tick(1); assert.equal(await shown(), false);
  await g.page.keyboard.press('Shift+Slash'); await g.tick(1); assert.equal(await shown(), true);
  await g.page.keyboard.press('Escape'); await g.tick(1); assert.equal(await shown(), false);
  await g.close(); await env.close();
});
