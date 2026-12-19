// Preview 71: "Reset options" (two taps) restores the seven comfort options to defaults.
import test from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame } from './helpers.mjs';

test('reset options needs a second tap and restores defaults', async () => {
  const env = await startEnv();
  const g = await openGame(env, { track: 1, mobile: true, size: { width: 740, height: 360 } }); await g.race();
  await g.ev(sr => { Object.assign(sr.settings, { calm: true, corner: true, vol: 'low', big: true, steer: 'sharp', minhud: true, unit: 'mph' }); });
  const open = async () => { await g.page.click('#hamb'); if (!(await g.ev(() => document.getElementById('resetbtn').offsetParent))) await g.page.click('#morebtn'); };
  await open(); await g.page.click('#resetbtn');
  assert.equal(await g.ev(sr => sr.settings.calm), true, 'first tap only arms');
  assert.match(await g.ev(() => document.getElementById('resetbtn').textContent), /Tap again/);
  await open(); await g.page.click('#resetbtn');
  const s = await g.ev(sr => ({ ...sr.settings }));
  const minDef = await g.ev(sr => sr.OPT_DEFAULTS ? sr.OPT_DEFAULTS.minhud : false);   // (preview 115: a phone's default is the minimal HUD)
  assert.deepEqual([s.calm, s.corner, s.vol, s.big, s.steer, s.minhud, s.unit], [false, false, 'full', false, 'normal', minDef, 'kmh']);
  assert.equal((await g.ev(() => JSON.parse(localStorage.getItem('sr:settings')))).unit, 'kmh');
  assert.equal(await g.ev(() => document.body.classList.contains('bighud')), false);
  await g.close(); await env.close();
});
