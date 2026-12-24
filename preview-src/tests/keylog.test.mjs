// The key tracker: notes a press, the car's reaction and the browser's delay; no errors; the summary fits the server's limits.
import test from 'node:test'; import assert from 'node:assert/strict'; import { startEnv, openGame, noErrors } from './helpers.mjs';
test('key tracker: a press is matched with the car and the picture', { timeout: 60000 }, async t => { const env = await startEnv(); t.after(() => env.close()); const g = await openGame(env, { track: 1 });
  await g.ev(sr => sr.UI.choose('keytrack', true)); for (let i = 0; i < 200 && await g.ev(sr => sr.state.mode) !== 'racing'; i++) await g.sim(0.25);
  await g.down('ArrowUp'); await g.sim(1); await g.down('ArrowLeft'); await g.sim(0.3); await g.up('ArrowLeft'); await g.sim(0.6);
  const s = await g.ev(sr => ({ ...sr.keySummary(), w: sr.keyWords(), log: sr.keyLog().filter(x => x.key === 'left'), text: document.getElementById('keytrack').textContent })); console.log(JSON.stringify(s));
  assert.ok(['keyboard', 'game', 'picture'].every(f => s.log.some(x => x.from === f)), JSON.stringify(s.log)); assert.equal(s.missed, 0); assert.equal(s.turnedAlone, 0); assert.equal(s.w.length, 1); assert.match(s.w[0], /^L\d+,/); assert.match(s.text, /Keyboard.*Car.*(Browser|Press a key)/);
  noErrors(g, assert); await g.close(); });
test('by default Shift drifts', { timeout: 60000 }, async t => { const env = await startEnv(); t.after(() => env.close()); const g = await openGame(env, { track: 1 });
  await g.ev(sr => { sr.UI.choose('keytrack', true); }); for (let i = 0; i < 200 && await g.ev(sr => sr.state.mode) !== 'racing'; i++) await g.sim(0.25);
  await g.down('ArrowUp'); await g.sim(2); await g.down('ArrowLeft'); await g.down('ShiftLeft'); await g.sim(0.5);
  const a = await g.ev(sr => ({ drift: sr.player.driftAmt, saved: sr.binds.drift[0], shown: document.querySelector('#keytrack div').textContent && [...document.querySelectorAll('#keytrack div:first-child i.on')].map(e => e.textContent) }));
  assert.ok(a.drift > 0.5 && a.saved === 'ShiftLeft', JSON.stringify(a)); assert.ok(a.shown.includes('Drift') && !a.shown.includes('Nitro'), JSON.stringify(a));
  noErrors(g, assert); await g.close(); });
