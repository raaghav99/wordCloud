// Preview 54: optional corner alert: a tick + "⚠ Corner ahead" before a sharp bend when fast and not braking; once per 3 s; off by default.
import test from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame } from './helpers.mjs';

test('corner alert fires before a sharp bend only when fast, once per 3 s; setting is off by default and saved', async () => {
  const env = await startEnv();
  const g = await openGame(env, { track: 1, size: { width: 640, height: 340 } }); await g.race();
  assert.equal(await g.ev(sr => !!sr.settings.corner), false, 'off by default');
  const bend = await g.ev(sr => {
    const { tans } = sr.track, n = tans.length;
    for (let i = 0; i < n; i++) { const j = (i + Math.round(50 * 1.3 / sr.track.spacing)) % n; if (Math.acos(Math.max(-1, Math.min(1, tans[i].x * tans[j].x + tans[i].z * tans[j].z))) > 0.8) return i; }
    return -1;
  });
  assert.ok(bend >= 0, 'the track has a sharp bend');
  assert.equal(await g.ev((sr, i) => sr.cornerAlert(i, 20), bend), false, 'too slow: no alert');
  assert.equal(await g.ev((sr, i) => sr.cornerAlert(i, 50), bend), true, 'fast before a bend: alert');
  assert.equal(await g.ev((sr, i) => sr.cornerAlert(i, 50), bend), false, 'cooldown');
  await g.sim(3.2);
  assert.equal(await g.ev((sr, i) => sr.cornerAlert(i, 50), bend), true, 'again after 3 s');
  await g.tick(2);
  assert.match(await g.ev(() => document.getElementById('warn').textContent), /Corner/);
  await g.page.click('#hamb'); await g.page.click('#morebtn'); await g.page.click('#cornerbtn');
  assert.equal((await g.ev(() => JSON.parse(localStorage.getItem('sr:settings')))).corner, true);
  await g.close(); await env.close();
});
