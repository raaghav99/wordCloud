// Preview 105 (ideas 133, 135): the countdown number pulses (not the results title, not in Calm); the Local race button pulses after 20 s idle on the menu.
import test from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame } from './helpers.mjs';

test('countdown digit has the pulse animation, results card title does not, Calm turns it off', async () => {
  const env = await startEnv();
  const g = await openGame(env, { track: 1, size: { width: 1280, height: 720 } }); await g.sim(1.5);
  const name = () => g.ev(() => { const b = document.querySelector('#msg > .big'); return b ? getComputedStyle(b).animationName : 'none'; });
  assert.equal(await name(), 'cdPulse');
  await g.ev(() => document.body.classList.add('calm')); assert.equal(await name(), 'none');
  await g.ev(() => document.body.classList.remove('calm'));
  await g.race(); await g.ev(() => { window.__sr.player.finishT = 100; window.__sr.showLocalResults(); });
  assert.equal(await g.ev(() => { const t = document.querySelector('#msg .card .big'); return getComputedStyle(t).animationName; }), 'none');
  await g.close(); await env.close();
});

test('menu: Local race button nudges only after 20 s idle', async () => {
  const env = await startEnv();
  const g = await openGame(env, { track: 1, menu: true, size: { width: 1280, height: 720 } });
  const r = await g.ev(() => { const sr = window.__sr, t = performance.now(), o = []; o.push(sr.menuNudge(t + 5000)); o.push(sr.menuNudge(t + 25000)); o.push(document.getElementById('mlocal').classList.contains('nudge')); o.push(sr.menuNudge(t)); o.push(document.getElementById('mlocal').classList.contains('nudge')); return o; });
  assert.deepEqual(r, [false, true, true, false, false]);
  await g.close(); await env.close();
});
