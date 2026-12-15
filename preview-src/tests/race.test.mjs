// Race flow: laps, finish, records, restart / next track, resetRace.
import test, { before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame, noErrors } from './helpers.mjs';

let env, g;
before(async () => { env = await startEnv(); g = await openGame(env, { track: 1 }); });
after(async () => { await g.close(); await env.close(); });
beforeEach(() => g.reset());

/** Put the player 3 samples before the line on lap `lap` (0-based), moving at `speed`, and run until the lap counter changes. */
const crossLine = (lap, speed = 30) => g.ev((sr, a) => {
  const { player, track, N, state } = sr, i = N - 3;
  const p = track.pts[i], t = track.tans[i];
  player.x = p.x; player.z = p.z; player.h = Math.atan2(-t.z, t.x); player.vx = t.x * a.speed; player.vz = t.z * a.speed; player.vf = a.speed;
  player.idx = i; player.prog = a.lap * N + i; player.started = true; player.lapStart = state.raceTime - 20;
  sr.ais.forEach((x, k) => { x.prog = 300 + k * 20; });
  const before = player.lap;
  for (let k = 0; k < 40 && player.lap === before && state.mode === 'racing'; k++) window.__tick(1, 50);
  return { lap: player.lap, mode: state.mode, finished: player.finished, best: player.best, prog: player.prog };
}, { lap, speed });

test('crossing the line increments the lap counter and records a best lap (no ghost car saved)', async () => {
  await g.race(); await g.sim(0.5);
  const r = await crossLine(0);
  assert.equal(r.lap, 1); assert.equal(r.mode, 'racing');
  assert.ok(r.best > 15 && r.best < 40, 'lap time derived from raceTime - lapStart: ' + r.best);
  const st = await g.ev(sr => ({ best: sr.store.get('best:0', null), ghost: sr.store.get('ghost:0', null), race: sr.store.get('race:0', null), raw: localStorage.getItem('sr:best:0') }));
  assert.ok(st.best > 0, 'sr:best:0 saved'); assert.equal(st.raw, JSON.stringify(st.best));
  assert.equal(st.ghost, null, 'no ghost lap is saved any more');
  assert.equal(st.race, null, 'race record only written when the race finishes');
  const hud = await g.ev(() => document.getElementById('info').textContent);
  assert.match(hud, /Lap 2\/3/);
});

test('driving backwards over the line does not count a lap', async () => {
  await g.race();
  await g.ev(sr => { const { player, track, N } = sr, i = 2, p = track.pts[i], t = track.tans[i]; player.x = p.x; player.z = p.z; player.h = Math.atan2(-t.z, t.x) + Math.PI; player.vx = -t.x * 20; player.vz = -t.z * 20; player.vf = -20; player.idx = i; player.prog = i; player.started = true; });
  await g.sim(1.5);
  assert.equal(await g.ev(sr => sr.player.lap), 0);
});

test('finish() fires after exactly 3 laps: mode finished, race record + best lap saved, message shown', async () => {
  await g.race(); await g.sim(0.5);
  assert.equal((await crossLine(0)).lap, 1);
  assert.equal((await crossLine(1)).lap, 2);
  assert.equal(await g.ev(sr => sr.state.mode), 'racing', 'not finished after 2 laps');
  const r = await crossLine(2);
  assert.equal(r.lap, 3); assert.equal(r.mode, 'finished'); assert.equal(r.finished, true);
  const s = await g.ev(sr => ({ race: sr.store.get('race:0', null), best: sr.store.get('best:0', null), rt: sr.state.raceTime, msg: document.getElementById('msg').textContent, again: !!document.getElementById('again') }));
  assert.ok(Math.abs(s.race - s.rt) < 1e-9, 'race:0 equals total race time'); assert.ok(s.best > 0);
  assert.match(s.msg, /place/); assert.match(s.msg, /personal record/); assert.ok(s.again, 'next-track button present');
  // a slower later race must not overwrite the record
  await g.ev(sr => { sr.store.set('race:0', 1); sr.resetRace(); });
  await g.race(); await g.sim(0.5);
  await crossLine(0); await crossLine(1); const again = await crossLine(2);
  assert.equal(again.mode, 'finished');
  const s2 = await g.ev(sr => ({ race: sr.store.get('race:0'), msg: document.getElementById('msg').textContent }));
  assert.equal(s2.race, 1, 'slower race kept the old record'); assert.doesNotMatch(s2.msg, /personal record/);
});

test('after finishing, HUD keeps showing lap 3/3 and the car slows down', async () => {
  await g.race(); await g.sim(0.5);
  await crossLine(0); await crossLine(1); await crossLine(2);
  await g.sim(3);
  const r = await g.ev(sr => ({ hud: document.getElementById('info').textContent, vf: sr.player.vf }));
  assert.match(r.hud, /Lap 3\/3/);
  assert.ok(r.vf < 30, 'braking after the flag: vf=' + r.vf);
});

test('after finishing, the car stays stopped instead of reversing away', async () => {
  await g.race(); await g.sim(0.5);
  await crossLine(0); await crossLine(1); await crossLine(2);
  await g.sim(10);
  const vf = await g.ev(sr => sr.player.vf);
  assert.ok(vf > -1, 'car is reversing after the finish, vf=' + vf);
});

test('reverse speed is capped to something sane (< 90 km/h)', async () => {
  await g.race(); await g.place(100, { speed: 0 });
  await g.down('ArrowDown');
  const minVf = await g.ev(sr => { let m = 0; for (let k = 0; k < 80; k++) { window.__tick(1, 50); m = Math.min(m, sr.player.vf); } return m; });
  assert.ok(minVf > -25, 'reverse speed reached ' + (-minVf * 3.6).toFixed(0) + ' km/h');
});

test('pressing an on-screen control (gas, drift…) after finish does NOT skip the results; tapping the screen races again', async () => {
  await g.race(); await g.sim(0.3); await crossLine(0); await crossLine(1); await crossLine(2);
  await g.tick(1, 1600);
  await g.ev(() => document.querySelector('#touch button[data-k="gas"]').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 7 })));
  assert.deepEqual(await g.ev(sr => [sr.track.idx, sr.state.mode]), [0, 'finished'], 'gas button press skipped the results screen');
  await g.page.mouse.click(160, 100);
  assert.deepEqual(await g.ev(sr => [sr.track.idx, sr.state.mode]), [3, 'countdown'], 'a tap goes on to the next track');
});

test('Enter after finish goes to the next track (Valley -> Eifel Ring -> Valley); R retries the same one', async () => {
  const finishRace = async () => { await g.race(); await g.sim(0.3); await crossLine(0); await crossLine(1); await crossLine(2); assert.equal(await g.ev(sr => sr.state.mode), 'finished'); };
  const seq = [];
  for (let k = 0; k < 2; k++) { await finishRace(); await g.page.keyboard.press('Enter'); seq.push(await g.ev(sr => [sr.track.idx, sr.state.mode])); }
  assert.deepEqual(seq, [[3, 'countdown'], [0, 'countdown']]);
  await finishRace(); assert.match(await g.ev(() => document.getElementById('again').textContent), /Next: Eifel Ring/);
  await g.page.keyboard.press('KeyR');
  assert.deepEqual(await g.ev(sr => [sr.track.idx, sr.state.mode, sr.player.lap, sr.player.finished]), [0, 'countdown', 0, false]);
  noErrors(g, assert);
});

test('Enter / R are ignored while still racing', async () => {
  await g.race();
  await g.page.keyboard.press('Enter'); await g.page.keyboard.press('KeyR');
  assert.deepEqual(await g.ev(sr => [sr.track.idx, sr.state.mode]), [0, 'racing']);
});

test('tapping the screen after finish races again, but not within 1.5 s of finishing', async () => {
  await g.race(); await g.sim(0.3); await crossLine(0); await crossLine(1); await crossLine(2);
  await g.page.mouse.click(160, 100);                 // too early (finishAt just set)
  assert.equal(await g.ev(sr => sr.state.mode), 'finished');
  await g.tick(1, 1600);
  await g.page.mouse.click(160, 100);
  assert.deepEqual(await g.ev(sr => [sr.track.idx, sr.state.mode]), [3, 'countdown'], 'a tap goes on to the next track');
});

test('Green Valley and the Eifel Ring can be raced: key 1 / 4 pick them, keys 2 / 3 (Desert, Night) and ?track=2 do nothing', async () => {
  await g.race();
  await g.page.keyboard.press('Digit3'); await g.page.keyboard.press('Digit2');
  assert.deepEqual(await g.ev(sr => [sr.track.idx, sr.state.mode]), [0, 'racing'], 'keys 2 / 3 ignored');
  await g.page.keyboard.press('Digit1');
  assert.deepEqual(await g.ev(sr => [sr.track.idx, sr.state.mode, sr.track.theme.name]), [0, 'countdown', 'Green Valley']);
  await g.tick(1);
  const btns = await g.ev(() => [...document.querySelectorAll('#tracks button[data-i]')].map(b => [b.textContent, b.classList.contains('on')]));
  assert.deepEqual(btns, [['☀️ Valley', true], ['🏁 Eifel Ring', false]], 'two track buttons, the current one highlighted');
  assert.deepEqual(await g.ev(() => [...document.querySelectorAll('#mptrack option')].map(o => o.value)), ['0', '3'], 'online: Valley and the Ring');
  await g.page.keyboard.press('Digit4');
  assert.deepEqual(await g.ev(sr => [sr.track.idx, sr.state.mode, sr.track.theme.name, sr.track.pts.length]), [3, 'countdown', 'Eifel Ring', 700]);
});

test('resetRace fully resets heat, burst, nitro, gear, drift score, lap and position', async () => {
  await g.race(); await g.sim(1);
  const r = await g.ev(sr => {
    const p = sr.player;
    Object.assign(p, { heat: 0.97, overheated: true, burstT: 3.3, burstGap: 4, nitro: 0.02, nitroOn: true, gear: 5, shiftT: 0.2, rpm: 0.9, spool: 0.8, damage: 0.9, lockT: 0.5, driftScore: 123, driftTotal: 456, driftCombo: 4, drifting: true,
      lap: 2, best: 31, started: true, finished: true, newRecord: true, vx: 20, vz: 5, vf: 20, steer: 0.7, x: 999, z: 999, prog: 1500, hitT: 1 });
    sr.resetRace();
    const grid = sr.track.pts[sr.N - 8 - 3 * 9 + sr.N * 0];
    return { ...Object.fromEntries(['heat', 'overheated', 'burstT', 'burstGap', 'nitro', 'nitroOn', 'gear', 'shiftT', 'rpm', 'spool', 'damage', 'lockT', 'driftScore', 'driftTotal', 'driftCombo', 'drifting', 'lap', 'best', 'started', 'finished', 'newRecord', 'vx', 'vz', 'vf', 'steer'].map(k => [k, p[k]])),
      prog: p.prog, mode: sr.state.mode, countdown: sr.state.countdown, raceTime: sr.state.raceTime, paused: sr.state.paused,
      distToGrid: Math.hypot(p.x - grid.x, p.z - grid.z), ai: sr.ais.map(a => a.speed) };
  });
  assert.deepEqual({ heat: r.heat, overheated: r.overheated, burstT: r.burstT, burstGap: r.burstGap, nitro: r.nitro, nitroOn: r.nitroOn, gear: r.gear, shiftT: r.shiftT, spool: r.spool, damage: r.damage, lockT: r.lockT, rpm: r.rpm, driftScore: r.driftScore, driftTotal: r.driftTotal, driftCombo: r.driftCombo, drifting: r.drifting, lap: r.lap, best: r.best, started: r.started, finished: r.finished, newRecord: r.newRecord, vx: r.vx, vz: r.vz, vf: r.vf, steer: r.steer },
    { heat: 0, overheated: false, burstT: 0, burstGap: 0, nitro: 1, nitroOn: false, gear: 1, shiftT: 0, spool: 0, damage: 0, lockT: 0, rpm: 0.16, driftScore: 0, driftTotal: 0, driftCombo: 1, drifting: false, lap: 0, best: null, started: false, finished: false, newRecord: false, vx: 0, vz: 0, vf: 0, steer: 0 });
  assert.ok(r.prog < 0, 'starts behind the line (prog < 0): ' + r.prog);
  assert.equal(r.mode, 'countdown'); assert.equal(r.countdown, 3); assert.equal(r.raceTime, 0); assert.equal(r.paused, false);
  assert.ok(r.distToGrid < 6, 'back on the grid, dist=' + r.distToGrid);
  assert.deepEqual(r.ai, [0, 0, 0]);
});

test('countdown: player cannot move before GO, then can', async () => {
  await g.down('ArrowUp'); await g.sim(2);
  assert.ok(Math.abs(await g.ev(sr => sr.player.vf)) < 0.01, 'car must not move during countdown');
  await g.sim(1.5);
  await g.sim(2);
  assert.ok(await g.ev(sr => sr.player.vf) > 5, 'car should accelerate once racing');
});

test('AI cars drive laps on their own, stay on the road and never produce NaN', async () => {
  await g.race(); await g.sim(10);
  const r = await g.ev(sr => ({ ais: sr.ais.map(a => ({ prog: a.prog, speed: a.speed, x: a.x, z: a.z, lat: a.lat })) }));
  for (const a of r.ais) {
    assert.ok([a.prog, a.speed, a.x, a.z].every(Number.isFinite), 'NaN in AI state'); assert.ok(a.speed > 15, 'AI too slow: ' + a.speed); assert.ok(Math.abs(a.lat) < 10, 'AI off road: ' + a.lat);
  }
});
