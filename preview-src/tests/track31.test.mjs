// Preview 31: the game starts on the track you last raced (no ?track in the address).
import test from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame } from './helpers.mjs';

test('the last raced track is saved; opening without ?track starts on it', async () => {
  const env = await startEnv();
  const g = await openGame(env, { track: 4, size: { width: 640, height: 340 } });
  assert.equal(await g.ev(() => JSON.parse(localStorage.getItem('sr:lastTrack'))), 3, 'track 4 saved as index 3');
  assert.equal(await g.ev(sr => sr.track.idx), 3);
  await g.page.goto(`${env.base}/index.html#debug`);
  await g.page.waitForFunction(() => window.__sr && window.__sr.state.mode !== 'loading', null, { polling: 100, timeout: 30000 });
  assert.equal(await g.ev(sr => sr.track.idx), 3, 'no ?track: back on the last raced track');
  await g.page.goto(`${env.base}/index.html?track=1#debug`);
  await g.page.waitForFunction(() => window.__sr && window.__sr.state.mode !== 'loading', null, { polling: 100, timeout: 30000 });
  assert.equal(await g.ev(sr => sr.track.idx), 0, '?track=1 still wins');
  await g.close(); await env.close();
});
