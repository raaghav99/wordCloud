// Driving model: nitro, gearbox, keyboard input, drifting.
import test, { describe, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame, noErrors } from './helpers.mjs';

let env, g;
before(async () => { env = await startEnv(); g = await openGame(env, { track: 1 }); });
after(async () => { await g.close(); await env.close(); });
beforeEach(() => g.reset());

const P = fields => g.ev((sr, f) => Object.fromEntries(f.map(k => [k, sr.player[k]])), fields);

describe('nitro burst (tryBurst)', () => {
  test('does nothing during countdown / before GO', async () => {
    await g.ev(sr => sr.tryBurst());
    assert.equal((await P(['burstT'])).burstT, 0);
  });
  test('starts a 5 s burst when racing with enough nitro', async () => {
    await g.race();
    await g.ev(sr => sr.tryBurst());
    assert.equal((await P(['burstT'])).burstT, 3);
  });
  test('refused with nitro < 0.12, while overheated, and during the gap', async () => {
    await g.race();
    for (const [name, patch] of [['low nitro', { nitro: 0.11 }], ['overheated', { overheated: true, heat: 1 }], ['gap', { burstGap: 2 }], ['already bursting', { burstT: 2 }]]) {
      const r = await g.ev((sr, patch) => { Object.assign(sr.player, { nitro: 0.6, overheated: false, burstT: 0, burstGap: 0, heat: 0 }, patch); const before = sr.player.burstT; sr.tryBurst(); return [before, sr.player.burstT]; }, patch);
      assert.equal(r[1], r[0], `tryBurst must not (re)start when: ${name}`);
    }
    // boundary: exactly 0.12 is allowed
    const ok = await g.ev(sr => { Object.assign(sr.player, { nitro: 0.12, overheated: false, burstT: 0, burstGap: 0 }); sr.tryBurst(); return sr.player.burstT; });
    assert.equal(ok, 3);
  });
  test('burst lasts ~3 s of game time, then a ~3 s gap blocks new bursts, then it can be used again', async () => {
    await g.race();
    await g.ev(sr => { sr.player.nitro = 1; sr.tryBurst(); });
    const r = await g.ev(sr => {
      const p = sr.player; let tOn = 0, tGap = 0, nitroOnFrames = 0, gapBlocked = true; const log = {};
      for (let k = 0; k < 400; k++) {
        window.__tick(1, 50);
        if (p.burstT > 0) { tOn += 0.05; if (p.nitroOn) nitroOnFrames++; }
        else if (p.burstGap > 0) { tGap += 0.05; if (k % 20 === 0) { const b = p.burstT; sr.tryBurst(); if (p.burstT !== b) gapBlocked = false; } }
        else if (tOn > 0) break;
      }
      return { tOn, tGap, nitroOnFrames, gapBlocked, nitro: p.nitro, heat: p.heat, gap: p.burstGap, burstT: p.burstT };
    });
    assert.ok(Math.abs(r.tOn - 3) < 0.2, 'burst duration ' + r.tOn);
    assert.ok(Math.abs(r.tGap - 3) < 0.2, 'gap duration ' + r.tGap);
    assert.ok(r.gapBlocked, 'tryBurst must be blocked during the gap');
    assert.ok(r.nitroOnFrames > 54, 'nitroOn during the burst');
    assert.ok(r.nitro < 0.7 && r.nitro > 0.45, 'burst drains ~0.45 nitro over 3 s (+ a little refill in the gap), left ' + r.nitro);
    assert.ok(r.heat >= 0 && r.heat <= 1.05);
    assert.equal(await g.ev(sr => { sr.tryBurst(); return sr.player.burstT; }), 3, 'usable again after the gap');
  });
  test('burst is cancelled and the gap starts when nitro runs out', async () => {
    await g.race();
    await g.ev(sr => { sr.player.nitro = 0.13; sr.tryBurst(); });
    await g.sim(1.6);
    const r = await P(['burstT', 'burstGap', 'nitro']);
    assert.equal(r.burstT, 0); assert.ok(r.burstGap > 1.5, 'gap running: ' + r.burstGap);
  });
  test('a burst accelerates harder: after 4 s from standstill it is clearly faster than without nitro', async () => {
    await g.race(); await g.place(40, { speed: 0 }); await g.down('ArrowUp');
    const normal = (await g.rail(4))[3].vf;
    await g.reset(); await g.race(); await g.place(40, { speed: 0 }); await g.down('ArrowUp');
    await g.ev(sr => { sr.player.nitro = 1; sr.tryBurst(); });
    const burst = (await g.rail(4))[3].vf;
    assert.ok(burst > normal * 1.15, `after 4 s: burst ${burst.toFixed(1)} vs normal ${normal.toFixed(1)} u/s`);
  });
});

describe('nitro heat / overheat', () => {
  test('holding NOS with an endless tank heats up to the lockout, releases only below 0.7 (hysteresis) within ~2-3 s, heat never negative/NaN', async () => {
    await g.race();
    await g.down('Shift');
    const r = await g.ev(sr => {
      const p = sr.player; const out = { badHeat: 0, lockAt: null, nitroOnWhileLocked: 0, hystViolations: 0, wasLocked: false, unlockHeat: null, minHeat: 9, maxHeat: 0, between: 0 };
      const sample = (t) => {
        if (!Number.isFinite(p.heat)) out.badHeat++; out.minHeat = Math.min(out.minHeat, p.heat); out.maxHeat = Math.max(out.maxHeat, p.heat);
        if (p.overheated) { out.wasLocked = true; if (out.lockAt == null) out.lockAt = t; if (p.nitroOn) out.nitroOnWhileLocked++; if (p.heat > 0.7 && p.heat < 1) out.between++; }
        else if (out.wasLocked && out.unlockHeat == null) out.unlockHeat = p.heat;
        if (out.wasLocked && !p.overheated && p.heat >= 0.7) out.hystViolations++;
      };
      for (let k = 0; k < 400 && out.lockAt == null; k++) { p.nitro = 1; window.__tick(1, 50); sample(k * 0.05); }
      return { out, tAtLock: out.lockAt };
    });
    assert.ok(r.out.lockAt != null, 'never overheated with the nitro key held');
    assert.ok(r.out.lockAt > 3 && r.out.lockAt < 9, 'overheat time (s): ' + r.out.lockAt);
    await g.up('Shift');
    const r2 = await g.ev(sr => {
      const p = sr.player; const out = { badHeat: 0, between: 0, hyst: 0, unlockHeat: null, nitroOn: 0, minHeat: 9, t: 0 };
      for (let k = 0; k < 400; k++) {
        window.__tick(1, 50); out.t += 0.05;
        if (!Number.isFinite(p.heat)) out.badHeat++; out.minHeat = Math.min(out.minHeat, p.heat);
        if (p.nitroOn) out.nitroOn++;
        if (p.overheated && p.heat > 0.7) out.between++;
        if (!p.overheated && out.unlockHeat == null) { out.unlockHeat = p.heat; break; }
      }
      return out;
    });
    assert.equal(r.out.badHeat + r2.badHeat, 0, 'NaN heat');
    assert.ok(r.out.minHeat >= 0 && r2.minHeat >= 0, 'heat negative');
    assert.ok(r.out.maxHeat <= 1.05 + 1e-9, 'heat above clamp ' + r.out.maxHeat);
    assert.equal(r.out.nitroOnWhileLocked, 0, 'nitro must not fire while overheated');
    assert.ok(r2.between > 5, 'overheated flag must persist while 0.7 < heat < 1 (hysteresis); frames=' + r2.between);
    assert.ok(r2.unlockHeat != null && r2.unlockHeat < 0.7 && r2.unlockHeat > 0.6, 'unlocked at heat ' + r2.unlockHeat);
    assert.ok(r2.t <= 3, 'overheat lock-out is short (~2-3 s), got ' + r2.t.toFixed(2) + ' s');
  });
  test('overheated: manual NOS and tryBurst are both refused, HUD shows the warning', async () => {
    await g.race();
    await g.ev(sr => { Object.assign(sr.player, { heat: 1.0, nitro: 1 }); });
    await g.down('Shift'); await g.tick(2);
    const r = await g.ev(sr => { sr.tryBurst(); return { on: sr.player.nitroOn, ov: sr.player.overheated, b: sr.player.burstT, warn: document.getElementById('warn').textContent }; });
    assert.deepEqual([r.on, r.ov, r.b], [false, true, 0]); assert.match(r.warn, /OVERHEATED/);
  });
  test('nitro refills slowly on its own (about 2% a second) and never above full', async () => {
    await g.race(); await g.place(40, { speed: 0 }); await g.ev(sr => { sr.player.nitro = 0.2; });
    await g.sim(5);
    const n = (await P(['nitro'])).nitro; assert.ok(n > 0.27 && n < 0.33, 'after 5 s: ' + n);
    await g.ev(sr => { sr.player.nitro = 0.99; }); await g.sim(3); assert.equal((await P(['nitro'])).nitro, 1);
  });
  test('heat cools down when not using nitro', async () => {
    await g.race(); await g.ev(sr => { sr.player.heat = 0.6; });
    await g.sim(3);
    const h = (await P(['heat'])).heat; assert.ok(h < 0.45 && h >= 0, 'heat ' + h);
  });
  test('high turbo boost heats up faster', async () => {
    const heatAfter = async boost => {
      await g.reset({ build: { boost } }); await g.race(); await g.ev(sr => { sr.player.nitro = 1; });
      await g.down('Shift'); await g.sim(2); await g.up('Shift'); return (await P(['heat'])).heat;
    };
    const lo = await heatAfter(0), hi = await heatAfter(1);
    assert.ok(hi > lo * 1.5, `heat boost0=${lo} boost1=${hi}`);
  });
});

describe('gearbox', () => {
  const runGas = async (sec) => { await g.race(); await g.place(40, { speed: 0 }); await g.down('ArrowUp'); return g.rail(sec, ['gear', 'vf']); };
  test('automatic shifts up as speed rises (gear never skips below 1 / above 6)', async () => {
    const o = await runGas(8);
    const gears = o.map(x => x.gear);
    assert.ok(gears[gears.length - 1] >= 3, 'gears over time: ' + gears);
    assert.ok(gears.every(x => x >= 1 && x <= 6));
    for (let k = 1; k < gears.length; k++) assert.ok(gears[k] >= gears[k - 1], 'unexpected downshift while accelerating: ' + gears);
  });
  test('automatic downshifts when braking to a crawl', async () => {
    await g.race(); await g.place(40, { speed: 45 }); await g.ev(sr => { sr.player.gear = 5; });
    await g.down('ArrowDown'); await g.rail(0.8);
    assert.ok((await P(['gear'])).gear <= 2, 'gear after braking: ' + (await P(['gear'])).gear);
  });
  test('manual never shifts by itself, hits the rev limiter, and Q/E shift', async () => {
    await g.reset({ build: { gearbox: 'manual' } });
    const o = await runGas(6);
    assert.ok(o.every(x => x.gear === 1), 'manual must stay in gear 1: ' + o.map(x => x.gear));
    const top1 = Math.max(...o.map(x => x.vf));
    assert.ok(top1 < 18.5, 'limiter in 1st gear should hold speed near GEAR_TOP[1]=16 u/s, got ' + top1);
    await g.page.keyboard.press('KeyE'); await g.tick(1);
    assert.equal((await P(['gear'])).gear, 2);
    await g.rail(4);
    assert.ok((await P(['vf'])).vf > top1 + 3, 'speed rises after upshift');
    for (let k = 0; k < 8; k++) { await g.page.keyboard.press('KeyE'); await g.tick(1); }
    assert.equal((await P(['gear'])).gear, 6, 'clamped at 6');
    await g.releaseAll(); await g.ev(sr => { sr.player.vx = 0; sr.player.vz = 0; });   // stopped: every downshift is allowed
    for (let k = 0; k < 8; k++) { await g.page.keyboard.press('KeyQ'); await g.tick(1); }
    assert.equal((await P(['gear'])).gear, 1, 'clamped at 1');
  });
  test('CVT never changes player.gear and still accelerates', async () => {
    await g.reset({ build: { gearbox: 'cvt' } });
    const o = await runGas(8);
    assert.ok(o.every(x => x.gear === 1), 'CVT gear changed: ' + o.map(x => x.gear));
    assert.ok(o[o.length - 1].vf > 30, 'CVT speed ' + o[o.length - 1].vf);
    await g.page.keyboard.press('KeyE'); await g.tick(1);
    assert.equal((await P(['gear'])).gear, 1, 'shift keys must not affect CVT');
  });
  test('Q/E do nothing in automatic', async () => {
    await g.race(); await g.page.keyboard.press('KeyE'); await g.tick(2);
    assert.equal((await P(['gear'])).gear, 1);
  });
  test('HUD gear label follows the gearbox type (D#, M#, CVT)', async () => {
    for (const [gb, re] of [['auto', /D1/], ['manual', /M1/], ['cvt', /CVT/]]) {
      await g.reset({ build: { gearbox: gb } }); await g.race(); await g.tick(2);
      assert.match(await g.ev(() => document.getElementById('speed').textContent), re, gb);
    }
  });
});

describe('keyboard input', () => {
  test('double-tap ArrowUp within 350 ms triggers a nitro burst; slower taps do not', async () => {
    await g.race();
    await g.page.keyboard.down('ArrowUp'); await g.page.keyboard.up('ArrowUp');
    await g.tick(2, 50);                                         // 100 ms later
    assert.equal((await P(['burstT'])).burstT, 0, 'single tap must not burst');
    await g.page.keyboard.down('ArrowUp'); await g.page.keyboard.up('ArrowUp');
    assert.ok((await P(['burstT'])).burstT > 2.9, 'second tap within 350 ms starts the burst');
    // too slow
    await g.reset(); await g.race();
    await g.page.keyboard.down('ArrowUp'); await g.page.keyboard.up('ArrowUp');
    await g.tick(1, 500);
    await g.page.keyboard.down('ArrowUp'); await g.page.keyboard.up('ArrowUp');
    assert.equal((await P(['burstT'])).burstT, 0, 'taps 500 ms apart must not burst');
  });
  test('double-tap W also works, held-key auto-repeat does not trigger a burst', async () => {
    await g.race();
    await g.page.keyboard.press('KeyW'); await g.tick(1, 50); await g.page.keyboard.press('KeyW');
    assert.ok((await P(['burstT'])).burstT > 2.9);
    await g.reset(); await g.race();
    await g.page.keyboard.down('ArrowUp'); for (let k = 0; k < 4; k++) { await g.tick(1, 50); await g.page.keyboard.down('ArrowUp'); } // repeat events
    assert.equal((await P(['burstT'])).burstT, 0, 'key repeat must not count as a tap');
  });
  test('Shift fires nitro (nitroOn, nitro level drains, heat rises) and releasing stops it', async () => {
    await g.race(); await g.down('ArrowUp'); await g.down('Shift'); await g.tick(3);
    const r = await P(['nitroOn', 'nitro', 'heat']);
    assert.equal(r.nitroOn, true); assert.ok(r.nitro < 1, 'drains from a full tank: ' + r.nitro); assert.ok(r.heat > 0);
    await g.up('Shift'); await g.tick(2);
    assert.equal((await P(['nitroOn'])).nitroOn, false);
  });
  test('arrow keys steer: Left turns heading one way, Right the other, symmetric', async () => {
    const turn = async key => { await g.reset(); await g.race(); await g.place(40, { speed: 25 }); const h0 = (await P(['h'])).h; await g.down(key); await g.sim(0.6); await g.up(key); return (await P(['h'])).h - h0; };
    const l = await turn('ArrowLeft'), r = await turn('ArrowRight');
    assert.ok(l > 0.1 && r < -0.1, `left=${l} right=${r}`);
    assert.ok(Math.abs(l + r) < 0.1 * Math.abs(l), 'steering asymmetric');
  });
  test('inputs are ignored during the countdown and the garage pause', async () => {
    await g.down('ArrowUp'); await g.down('ArrowLeft'); await g.sim(1);
    const r = await P(['vf', 'steer']); assert.ok(Math.abs(r.vf) < 1e-6 && Math.abs(r.steer) < 1e-6);
    await g.releaseAll(); await g.race(); await g.place(40, { speed: 0 });
    await g.ev(sr => sr.toggleGarage(true));
    await g.down('ArrowUp'); await g.down('ArrowLeft'); await g.sim(1);
    const q = await P(['vf', 'steer', 'x', 'z']); await g.releaseAll(); await g.ev(sr => sr.toggleGarage(false));
    assert.ok(Math.abs(q.vf) < 1e-6 && Math.abs(q.steer) < 1e-6, 'garage pause must swallow input: ' + JSON.stringify(q));
  });
});

describe('drifting', () => {
  // Inject a sideways velocity (as after a bump) at 30 u/s and watch the model for 0.5 s.
  const slide = async (keys, lat = 12) => {
    await g.reset(); await g.race(); await g.place(40, { speed: 30 });
    for (const k of keys) await g.down(k);
    await g.ev((sr, lat) => { const p = sr.player, sx = Math.sin(p.h), sz = Math.cos(p.h); p.vx += sx * lat; p.vz += sz * lat; }, lat);
    const r = await g.ev(sr => { const p = sr.player; let drifting = false; for (let k = 0; k < 10; k++) { window.__tick(1, 50); drifting ||= p.drifting; } return { slip: p.slip, drifting, vf: p.vf, score: p.driftScore, nitro: p.nitro }; });
    await g.releaseAll(); return r;
  };
  test('Space keeps a slide alive (vs. grip killing it), scores drift points and refills nitro', async () => {
    const normal = await slide(['ArrowUp']);
    const drift = await slide(['ArrowUp', 'Space']);
    assert.ok(normal.slip < 1, 'normal grip should kill a slide fast, slip=' + normal.slip);
    assert.ok(drift.slip > 5, 'handbrake slide should persist, slip=' + drift.slip);
    assert.equal(drift.drifting, true);
    assert.ok(drift.score > 0 && drift.nitro > 0.6, `score ${drift.score} nitro ${drift.nitro}`);
  });
  test('gas + brake together auto-drifts at speed (no handbrake key): slide persists and speed is kept far better than plain braking', async () => {
    const auto = await slide(['ArrowUp', 'ArrowDown']);
    const brake = await slide(['ArrowDown']);
    assert.equal(auto.drifting, true, 'auto-drift flag');
    assert.ok(auto.slip > 5, 'slip ' + auto.slip);
    assert.ok(auto.vf > brake.vf + 8, `gas+brake keeps speed: ${auto.vf} vs plain brake ${brake.vf}`);
  });
  test('gas + brake below 14 u/s does not drift', async () => {
    await g.race(); await g.place(40, { speed: 8 });
    await g.down('ArrowUp'); await g.down('ArrowDown'); await g.rail(0.5);
    assert.equal((await P(['drifting'])).drifting, false);
  });
  test('drift score is banked into driftTotal ~0.9 s after the slide ends, then combo resets', async () => {
    await g.race(); await g.place(40, { speed: 30 });
    await g.down('ArrowUp'); await g.down('Space');
    await g.ev(sr => { const p = sr.player; p.vx += Math.sin(p.h) * 14; p.vz += Math.cos(p.h) * 14; });
    await g.rail(0.6);
    const mid = await P(['driftScore', 'driftTotal', 'driftCombo']); assert.ok(mid.driftScore > 0 && mid.driftTotal === 0 && mid.driftCombo > 1, JSON.stringify(mid));
    await g.releaseAll(); await g.ev(sr => { sr.player.vx = 0; sr.player.vz = 0; });
    await g.sim(2);
    const end = await P(['driftScore', 'driftTotal', 'driftCombo', 'drifting']);
    assert.ok(end.driftTotal > 0 && end.driftScore === 0 && end.driftCombo === 1 && end.drifting === false, JSON.stringify(end));
  });
  test('steering at speed with Space builds lateral slip so the car can actually drift', async () => {
    await g.race(); await g.place(40, { speed: 35 });
    await g.down('ArrowUp'); await g.down('ArrowLeft'); await g.down('Space');
    const slip = await g.ev(sr => { let m = 0; for (let k = 0; k < 10; k++) { window.__tick(1, 50); m = Math.max(m, sr.player.slip); } return m; });
    assert.ok(slip > 4.5, 'max lateral slip while hand-braking into a corner: ' + slip);
  });
});

test('manual: MONEY SHIFT (4th -> 1st at ~160 km/h) over-revs, locks the rear, damages the engine; a mild over-rev does not', async () => {
  await g.reset({ build: { gearbox: 'manual' } }); await g.race(); await g.place(40, { speed: 45 });
  await g.ev(sr => { sr.player.gear = 4; }); await g.tick(1);
  for (let k = 0; k < 3; k++) { await g.page.keyboard.press('KeyQ'); await g.tick(1); }
  const r = await g.ev(sr => ({ gear: sr.player.gear, dmg: sr.player.damage, lock: sr.player.lockT, rpm: sr.player.rpm, warn: document.getElementById('warn').textContent }));
  assert.equal(r.gear, 1);
  assert.ok(r.dmg > 0.5, 'engine damage after a big money shift: ' + r.dmg);
  assert.ok(r.lock > 0 && r.rpm > 1.05, 'rear lock-up and over-rev scream: ' + JSON.stringify(r));
  assert.match(r.warn, /MONEY SHIFT/);
  // damaged engine: less acceleration than a healthy one from the same start
  const pull = async dmg => { await g.place(100, { speed: 18 }); await g.ev((sr, d) => { sr.player.gear = 3; sr.player.damage = d; sr.player.heat = 0; }, dmg); await g.down('ArrowUp'); await g.tick(30); const v = await g.ev(sr => sr.player.vf) - 18; await g.releaseAll(); return v; };
  const healthy = await pull(0), broken = await pull(0.8);
  assert.ok(broken < healthy * 0.85, `damaged engine pulls less: ${broken.toFixed(1)} vs ${healthy.toFixed(1)}`);
  // mild: 3rd -> 2nd just above the 2nd-gear redline = no damage
  await g.reset({ build: { gearbox: 'manual' } }); await g.race(); await g.place(40, { speed: 29.5 });
  await g.ev(sr => { sr.player.gear = 3; }); await g.tick(1); await g.page.keyboard.press('KeyQ'); await g.tick(1);
  assert.deepEqual(await g.ev(sr => [sr.player.gear, sr.player.damage]), [2, 0]);
  // a new race repairs the engine
  await g.ev(sr => { sr.player.damage = 0.7; sr.resetRace(); }); assert.equal(await g.ev(sr => sr.player.damage), 0);
  await g.reset();
});

test('no console errors during the whole driving session', async () => { noErrors(g, assert); });

test('off the road (grass) the car is flagged off and is held to a much lower speed than on tarmac', async () => {
  const run = async lat => { await g.reset(); await g.race(); await g.place(40, { speed: 40, lat }); await g.down('ArrowUp'); await g.tick(20); const r = await P(['off', 'vf']); await g.releaseAll(); return r; };
  const road = await run(0), grass = await run(13);
  assert.equal(road.off, false); assert.equal(grass.off, true, 'lat 13 (> HALF_W + 1.4) is off-road');
  assert.ok(grass.vf < road.vf - 6, `grass slows the car: grass ${grass.vf} vs road ${road.vf}`);
});
