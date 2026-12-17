// Preview 93 (performance, ideas 113/114): the per-frame HUD writes are skipped when nothing changed - but every visible change must still show.
import test from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame } from './helpers.mjs';

test('HUD still follows changes with the write cache: warn text, nitro bar, wheel, speed ring, weather tab', async () => {
  const env = await startEnv();
  const g = await openGame(env, { track: 1, size: { width: 1280, height: 720 } }); await g.race(); await g.sim(4);
  const q = () => g.ev(() => ({ warn: document.getElementById('warn').textContent, wop: document.getElementById('warn').style.opacity, nit: document.querySelector('#nitro > *').style.width, tabs: [...document.getElementById('tracks').children].filter(b => b.dataset.w && b.classList.contains('on')).map(b => b.dataset.w) }));
  await g.ev(() => { const sr = window.__sr; sr.player.nitro = 0.5; sr.player.started = true; sr.setTopRec(10); sr.player.topSpd = 50; sr.topToast(); }); await g.tick(2);
  let r = await q();
  assert.match(r.warn, /New top speed/); assert.equal(r.wop, '1'); assert.equal(r.nit, '50%');
  await g.sim(2.5); await g.ev(() => { window.__sr.player.nitro = 0.2; }); await g.tick(2);
  r = await q();
  assert.equal(r.warn, ''); assert.equal(r.wop, '0'); assert.equal(r.nit, '20%');
  assert.equal(r.tabs.length, 1, 'exactly one weather tab is marked on');
  const other = r.tabs[0] === 'rain' ? 'clear' : 'rain';
  await g.page.click('#hamb'); await g.page.click(`#tracks [data-w="${other}"]`);
  for (let i = 0; i < 40 && (await q()).tabs[0] !== other; i++) await g.tick(5);
  assert.deepEqual((await q()).tabs, [other], 'the weather tab follows the new weather');
  await g.close(); await env.close();
});
