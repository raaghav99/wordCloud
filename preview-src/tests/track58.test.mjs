// Preview 58: restart resets the corner-alert cooldown; a new personal-best lap buzzes longer.
import test from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame } from './helpers.mjs';

test('restart clears the corner cooldown', async () => {
  const env = await startEnv();
  const g = await openGame(env, { track: 1, size: { width: 640, height: 340 } }); await g.race();
  const bend = await g.ev(sr => { const { tans } = sr.track, n = tans.length; for (let i = 0; i < n; i++) { const j = (i + Math.round(50 * 1.3 / sr.track.spacing)) % n; if (Math.acos(Math.max(-1, Math.min(1, tans[i].x * tans[j].x + tans[i].z * tans[j].z))) > 0.8) return i; } return -1; });
  assert.equal(await g.ev((sr, i) => sr.cornerAlert(i, 50), bend), true);
  assert.equal(await g.ev((sr, i) => sr.cornerAlert(i, 50), bend), false);
  await g.ev(sr => sr.resetRace(sr.track.idx));
  assert.equal(await g.ev((sr, i) => sr.cornerAlert(i, 50), bend), true, 'cooldown cleared by restart');
  await g.close(); await env.close();
});

test('a record lap buzzes with the long pattern', async () => {
  const env = await startEnv();
  const g = await openGame(env, { track: 1, size: { width: 640, height: 340 } });
  await g.ev(() => { window.__buzz = []; navigator.vibrate = p => { window.__buzz.push(p); return true; }; });
  await g.race();
  await g.ev(sr => { sr.store.set('best:' + sr.track.idx, 9999); sr.player.started = true; sr.player.lapStart = sr.state.raceTime; sr.player.prog = sr.N * 1 + 1; });
  await g.sim(0.3);
  const b = await g.ev(() => window.__buzz.map(x => JSON.stringify(x)));
  assert.ok(b.includes('[30,40,30,40,80]'), b.join(' '));
  await g.close(); await env.close();
});
