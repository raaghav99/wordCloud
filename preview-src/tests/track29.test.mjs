// Preview 29: wrong-way warning, back on track (T / button), results delta vs your saved best.
import test from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame } from './helpers.mjs';

test('wrong way warns; T puts the car back on the road facing forward, same progress', async () => {
  const env = await startEnv();
  const g = await openGame(env, { track: 1, size: { width: 640, height: 340 } }); await g.race();
  await g.sim(1.5);
  const before = await g.ev(sr => ({ idx: sr.player.idx, prog: sr.player.prog }));
  // turn the car round and roll
  await g.ev(sr => { const p = sr.player; p.started = true; p.h += Math.PI; p.vx = 25 * Math.cos(p.h); p.vz = -25 * Math.sin(p.h); });
  await g.sim(1.6);
  const w = await g.ev(sr => [sr.player.wrongT, sr.player.idx, Math.cos(sr.player.h) * sr.track.tans[sr.player.idx].x - Math.sin(sr.player.h) * sr.track.tans[sr.player.idx].z, sr.player.started, sr.state.mode, Math.hypot(sr.player.vx, sr.player.vz), document.getElementById('warn').textContent]);
  assert.match(w[6], /WRONG WAY/, JSON.stringify(w));
  await g.ev(() => dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyT' })));
  await g.tick(2);
  const a = await g.ev(sr => { const p = sr.player, t = sr.track.tans[p.idx]; return { dot: Math.cos(p.h) * t.x - Math.sin(p.h) * t.z, off: p.off, idx: p.idx, prog: p.prog }; });
  assert.ok(a.dot > 0.9, 'facing the track direction'); assert.equal(a.off, false);
  assert.ok(Math.abs(a.prog - before.prog) < 400, 'progress not teleported');
  assert.equal(await g.ev(() => document.getElementById('backbtn') != null), true);
  await g.close(); await env.close();
});

test('results show your time against the saved best', async () => {
  const env = await startEnv();
  const g = await openGame(env, { track: 1, size: { width: 640, height: 340 } }); await g.race();
  const r = await g.ev(sr => { sr.player.prevRace = null; const f = sr.raceDelta(); sr.player.prevRace = 60; sr.player.finishT = 58; const w = sr.raceDelta(); sr.player.finishT = 63.5; return [f, w, sr.raceDelta()]; });
  assert.match(r[0], /First finish/); assert.match(r[1], /−2\.00 s/); assert.match(r[2], /\+3\.50 s/);
  await g.close(); await env.close();
});

// code review (loop 2): T must do nothing before the start line / while paused / after the finish, and not twice within 2 s
test('back on track: only while racing, and not twice within 2 seconds', async () => {
  const env = await startEnv();
  const g = await openGame(env, { track: 1, size: { width: 640, height: 340 } });
  assert.equal(await g.ev(sr => sr.backOnTrack()), false, 'not during the countdown');
  await g.race();
  assert.equal(await g.ev(sr => sr.backOnTrack()), false, 'not before the start line');
  await g.ev(sr => { sr.player.started = true; });
  assert.equal(await g.ev(sr => sr.backOnTrack()), true);
  assert.equal(await g.ev(sr => sr.backOnTrack()), false, 'cooldown');
  await g.ev(sr => { sr.state.mode = 'finished'; });
  await g.sim(0.1);
  assert.equal(await g.ev(sr => sr.backOnTrack()), false, 'not after the finish');
  await g.close(); await env.close();
});
