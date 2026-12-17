// Preview 68: the screen wake lock is held while racing and released otherwise (mocked API).
import test from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame } from './helpers.mjs';

test('wake lock follows the race state', async () => {
  const env = await startEnv();
  const g = await openGame(env, { track: 1, size: { width: 640, height: 340 }, menu: true });
  await g.ev(() => { window.__wl = { req: 0, rel: 0 }; Object.defineProperty(navigator, 'wakeLock', { configurable: true, value: { request: async () => { window.__wl.req++; const l = new EventTarget(); l.release = async () => { window.__wl.rel++; }; return l; } } }); });
  await g.ev(sr => sr.syncWake());
  assert.equal(await g.ev(() => window.__wl.req), 0, 'menu: no lock');
  await g.ev(() => { document.getElementById('mlocal').click(); document.getElementById('mplay').click(); });
  await g.sim(3.5);
  await g.ev(sr => sr.syncWake()); await g.sim(0.1);
  assert.equal(await g.ev(() => window.__wl.req), 1, 'racing: lock requested once');
  assert.equal(await g.ev(sr => sr.wakeInfo().held), true);
  await g.ev(sr => sr.togglePause(true)); await g.ev(sr => sr.syncWake());
  assert.equal(await g.ev(() => window.__wl.rel), 1, 'pause releases it');
  await g.close(); await env.close();
});
