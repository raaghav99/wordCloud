// Preview 79: the ☰ panel opens scrolled to the top; the lap block pulses on a new lap (not in Calm cam).
import test from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame } from './helpers.mjs';

test('panel opens at the top', async () => {
  const env = await startEnv();
  const g = await openGame(env, { track: 1, mobile: true, size: { width: 640, height: 300 } }); await g.race();
  await g.page.click('#hamb'); await g.page.click('#morebtn');
  await g.ev(() => { document.getElementById('tracks').scrollTop = 400; });
  assert.ok(await g.ev(() => document.getElementById('tracks').scrollTop) > 0, 'was scrolled');
  await g.page.click('#hamb'); await g.page.click('#hamb');
  assert.equal(await g.ev(() => document.getElementById('tracks').scrollTop), 0);
  await g.close(); await env.close();
});

test('lap block pulse follows Calm cam', async () => {
  const env = await startEnv();
  const g = await openGame(env, { track: 1, size: { width: 640, height: 300 } }); await g.race(); await g.sim(0.5);
  const an = () => g.ev(() => getComputedStyle(document.querySelector('#info .hlap')).animationName);
  assert.equal(await an(), 'lapPulse');
  await g.ev(sr => { sr.settings.calm = true; document.body.classList.add('calm'); });
  assert.equal(await an(), 'none');
  await g.close(); await env.close();
});
