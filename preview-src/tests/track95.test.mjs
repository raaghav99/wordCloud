// Preview 95 (ideas 122, 138): a coaching line (best lap vs lap 1) on results; the copied result text carries overtakes and best drift.
import test from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame } from './helpers.mjs';

test('lapCoach: only when a later lap beat lap 1 by at least 0.05 s', async () => {
  const env = await startEnv();
  const g = await openGame(env, { track: 1, size: { width: 1280, height: 720 } }); await g.race();
  const r = await g.ev(() => { const sr = window.__sr, p = sr.player, o = [];
    p.laps = [{ t: 60 }]; o.push(sr.lapCoach());
    p.laps = [{ t: 60 }, { t: 59.0 }, { t: 59.5 }]; o.push(sr.lapCoach());
    p.laps = [{ t: 58 }, { t: 59.0 }, { t: 59.5 }]; o.push(sr.lapCoach());   // lap 1 was the best
    p.laps = [{ t: 60 }, { t: 59.97 }]; o.push(sr.lapCoach());                // gain too small
    return o; });
  assert.equal(r[0], ''); assert.equal(r[1], ' · Lap 2 was 1.00 s faster than lap 1'); assert.equal(r[2], ''); assert.equal(r[3], '');
  await g.ev(() => { const p = window.__sr.player; p.finishT = 180; p.laps = [{ t: 62, clean: true }, { t: 59, clean: true }, { t: 59, clean: true }]; window.__sr.showLocalResults(); });
  assert.match(await g.ev(() => document.getElementById('msg').textContent), /Lap 2 was 3\.00 s faster than lap 1/);
  await g.close(); await env.close();
});

test('copied result text includes overtakes and best drift only when there are some', async () => {
  const env = await startEnv();
  const g = await openGame(env, { track: 1, size: { width: 1280, height: 720 } }); await g.race();
  const a = await g.ev(() => { const p = window.__sr.player; p.finishT = 100; p.best = 50; p.passes = 0; p.bestDrift = 0; return window.__sr.resultText(); });
  assert.doesNotMatch(a, /Overtakes|Best drift/);
  const b = await g.ev(() => { const p = window.__sr.player; p.passes = 2; p.bestDrift = 140; return window.__sr.resultText(); });
  assert.match(b, /· (Easy|Medium|Hard) · Overtakes 2 · Best drift 140$/);
  await g.close(); await env.close();
});
