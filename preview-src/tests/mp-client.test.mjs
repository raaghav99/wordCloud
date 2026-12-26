// Multiplayer client bugs (game.js + mp.js) in a real browser, with a fake server and the manual clock from helpers.mjs.
// The test plays the server: it decides when each snapshot arrives, when frames run, and what each car reports.
// Test names start with the bug ID from BUG.md (all fixed: these are now regression tests).
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame } from './helpers.mjs';
import { withRoom, openRoom, opponentFrame, runFrames, snapshots, stillMs, largestStepU, drawnAgeMs, rng, SPEED } from './mp-helpers.mjs';

let env;
before(async () => { env = await startEnv(); });
after(async () => { await env?.close(); });

/** change in your own car's velocity at the first frame where it changes by more than 0.5 u/s (0 if it never does) */
function firstKick(trace) {
  for (let k = 1; k < trace.length; k++) {
    const p = trace[k - 1].own, q = trace[k].own;
    const dvx = q.vx - p.vx, dvz = q.vz - p.vz;
    if (Math.hypot(dvx, dvz) > 0.5) return { x: dvx, z: dvz };
  }
  return { x: 0, z: 0 };
}

test('MP-01 the opponent is not drawn still while it drives, even when snapshots arrive late', () => withRoom(env, async g => {
  const f = await opponentFrame(g), base = await g.ev(() => performance.now());
  const jit = rng(7);
  const events = snapshots(f, base, 60, { latency: () => 20 + 140 * jit() });   // 20 to 160 ms one-way: a phone on a bad 4G connection
  const trace = await runFrames(g, { frames: 240, events });                    // 4 s
  const still = stillMs(trace, f, base + 1000);
  assert.ok(still <= 50, `the opponent stood still for ${still.toFixed(0)} ms while driving at ${SPEED} u/s (limit 50 ms)`);
}));

test('MP-02 snapshots that arrive in a burst do not make the opponent jump', () => withRoom(env, async g => {
  const f = await opponentFrame(g), base = await g.ev(() => performance.now());
  // every 6th snapshot is held up 300 ms; the ones sent after it queue behind it and arrive together (like TCP)
  const events = snapshots(f, base, 40, { latency: k => (k % 6 === 5 ? 300 : 40) });
  const trace = await runFrames(g, { frames: 150, events });
  const step = largestStepU(trace, f, base + 1000);
  assert.ok(step <= 1.5, `the opponent moved ${step.toFixed(2)} u in one frame (a normal frame is ${(SPEED / 60).toFixed(2)} u; limit 1.5 u)`);
}));

test('MP-03 client: a car that stops reporting does not keep spinning its wheels', () => withRoom(env, async g => {
  const f = await opponentFrame(g), base = await g.ev(() => performance.now());
  const events = snapshots(f, base, 1, { latency: () => 40 });   // one report at full speed, then silence
  const trace = await runFrames(g, { frames: 240, events });      // 4 s without a word from the opponent: it rolls to a stop in 2 s (ON12, dead205)
  const from = trace.find(s => s.now >= base + 2300), last = trace[trace.length - 1];
  const turned = last.op.spin - from.op.spin;
  assert.ok(!last.op.vis || Math.abs(turned) < 1, `the silent opponent's wheels turned ${turned.toFixed(0)} rad after it stood (want none, or the car hidden)`);
}));

test('MP-04 the car reports its state 10 times a second, even when frame times jitter', () => withRoom(env, async g => {
  const jit = rng(3);
  const dts = Array.from({ length: 180 }, () => 1000 / 60 + (jit() - 0.5) * 2);   // 3 s of frames, 16.7 ms ± 1 ms
  const t0 = await g.ev(() => performance.now());
  await runFrames(g, { dts });
  const sends = await g.ev((sr, t0) => window.__fakeServer.sent('state').filter(s => s.at >= t0).length, t0);
  assert.ok(sends >= 29, `${sends} state reports in 3 s of racing (want 30: 10 per second)`);
}));

test('MP-05 a car keeps reporting while its tab is in the background', () => withRoom(env, async g => {
  await runFrames(g, { frames: 30 });                                // a moment of racing
  const before = await g.ev(() => window.__fakeServer.sent('state').length);
  await g.ev(() => window.__timers(1500));                           // background tab: no animation frames, timers still run
  const after = await g.ev(() => window.__fakeServer.sent('state').length);
  assert.ok(after - before >= 5, `${after - before} state reports while the frame loop was paused for 1.5 s (want about 15)`);
}));

test('MP-06 the opponent is drawn close to where it really is', () => withRoom(env, async g => {
  const f = await opponentFrame(g), base = await g.ev(() => performance.now());
  const events = snapshots(f, base, 40, { latency: () => 50 });   // a steady 50 ms one-way
  const trace = await runFrames(g, { frames: 150, events });
  const age = drawnAgeMs(trace, f, base, base + 1000);
  assert.ok(age <= 150, `the opponent is drawn ${age.toFixed(0)} ms behind real time (limit 150 ms, with 50 ms one-way)`);
}));

test('MP-07 the opponent body leans in a corner, like your own car does', () => withRoom(env, async g => {
  // control: your own car leans when it steers, so the measurement below means something
  await g.ev(sr => { const p = sr.player; p.vf = 25; p.vx = Math.cos(p.h) * 25; p.vz = -Math.sin(p.h) * 25; });
  await g.down('ArrowLeft'); await g.sim(0.5); await g.up('ArrowLeft');
  const own = await g.ev(sr => Math.abs(sr.player.mesh.inner.rotation.x));
  assert.ok(own > 0.005, `control failed: your own car did not lean while steering (${own})`);
  const f = await opponentFrame(g), base = await g.ev(() => performance.now());
  const events = snapshots(f, base, 40, { latency: () => 40, steer: 0.5, vf: 30 });   // steering at 30 u/s
  const trace = await runFrames(g, { frames: 120, events });
  const lean = Math.max(...trace.map(s => Math.abs(s.op.roll)));
  assert.ok(lean > 0.005, `the opponent leaned ${lean.toFixed(4)} rad while steering (your car leans ${own.toFixed(3)} rad)`);
}));

test('MP-08 the state report says when the car is braking or drifting', () => withRoom(env, async g => {
  await g.ev(sr => { const p = sr.player; p.vf = 25; p.vx = Math.cos(p.h) * 25; p.vz = -Math.sin(p.h) * 25; });
  await g.down('ArrowDown'); await g.sim(0.5);
  const report = await g.ev(() => window.__fakeServer.sent('state').slice(-1)[0].m);
  await g.up('ArrowDown');
  const motion = ['t', 'x', 'z', 'h', 'vf', 'st', 'pg', 'lap', 'n'];
  const extra = Object.keys(report).filter(k => !motion.includes(k));
  assert.ok(extra.length > 0, `the report has only ${Object.keys(report).join(', ')}: nothing says the car is braking`);
}));

test('MP-10 the race clock follows real time when frames are slow', async () => {
  const g = await openGame(env, { track: 1 });   // a local race: the countdown starts
  try {
    for (let k = 0; k < 600 && await g.ev(() => { window.__tick(3, 1000 / 60); return window.__sr.state.mode !== 'racing'; }); k++) await new Promise(r => setTimeout(r, 30));   // (the loading screen runs on the real clock; the countdown itself: start205)
    const c0 = await g.ev(() => window.__sr.state.raceTime);
    const clock = await g.ev(() => { for (let k = 0; k < 45; k++) window.__tick(1, 1000 / 15); return window.__sr.state.raceTime; });
    assert.ok(Math.abs(clock - c0 - 3) <= 0.1, `the race clock went on ${(clock - c0).toFixed(2)} s after 3.00 s of real time at 15 fps`);
  } finally { await g.close(); }
});

test('MP-11 a bump has the same strength whatever the jitter of the arrivals', async () => {
  const bump = jitter => withRoom(env, async g => {
    const f = await opponentFrame(g), base = await g.ev(() => performance.now());
    // your car stands still 14 u ahead of the opponent's grid slot; the opponent drives straight at it
    await g.ev((sr, f) => { const p = sr.player; p.x = f.x + f.tx * 14; p.z = f.z + f.tz * 14; p.h = f.h; p.vf = 0; p.vx = 0; p.vz = 0; }, f);
    const jit = rng(11);
    const events = snapshots(f, base, 30, { latency: jitter ? () => 20 + 100 * jit() : () => 40 });
    const kick = firstKick(await runFrames(g, { frames: 120, events }));
    return Math.hypot(kick.x, kick.z);
  });
  const steady = await bump(false), jittery = await bump(true);
  assert.ok(steady > 0.5, `control failed: no bump at all with steady arrivals (${steady.toFixed(2)} u/s)`);
  assert.ok(Math.abs(jittery - steady) <= 0.1 * steady, `the bump changed your speed by ${jittery.toFixed(1)} u/s with jittery arrivals and ${steady.toFixed(1)} u/s with steady ones`);
});

for (const [seed, late] of [[5, 0], [1, 37], [2, 74], [10, 70]]) test(`MP-12 ON13 both screens agree on a bump: what one car loses the other gains (timing ${seed})`, async () => {
  const a = await openRoom(env, { me: 'Ann', rival: 'Ben', myId: 'a', rivalId: 'b' });
  const b = await openRoom(env, { me: 'Ben', rival: 'Ann', myId: 'b', rivalId: 'a' });
  try {
    let base = Math.max(await a.ev(() => performance.now()), await b.ev(() => performance.now()));   // (never back: a game whose clock is put back sends nothing until it has caught up)
    for (const g of [a, b]) { await g.ev((sr, t) => window.__setNow(t), base); await g.tick(2, 16); await g.ev(sr => { sr.player.ghostT = 0; for (const o of sr.remotes.values()) o.stillT = 0; }); }   // (how long loading took must not decide whether a standing car is a ghost already)
    base += 32 + late;
    // Ann stands still on her grid slot; Ben starts 44 u behind her (so that some of his reports are there before the bump), pointed at her, and drives at 40 u/s
    const A = await a.ev(sr => ({ x: sr.player.x, z: sr.player.z, h: sr.player.h }));
    await b.ev((sr, A) => {
      const p = sr.player, fx = Math.cos(A.h), fz = -Math.sin(A.h);
      p.x = A.x - fx * 44; p.z = A.z - fz * 44; p.h = A.h; p.vf = 40; p.vx = fx * 40; p.vz = fz * 40;
    }, A);
    for (const g of [a, b]) await g.ev(() => { window.__seen = window.__fakeServer.sent().filter(s => s.m.t === 'state' || s.m.t === 'sig').length; });
    const pages = { a, b }, other = { a: 'b', b: 'a' };
    const inbox = { a: [], b: [] }, last = { a: -Infinity, b: -Infinity }, trace = { a: [], b: [] };
    const jit = rng(seed), dt = 1000 / 60;
    for (let k = 0; k < 150; k++) {
      const T = base + (k + 1) * dt;
      for (const who of ['a', 'b']) {
        const due = inbox[who].filter(e => e.at <= T).sort((x, y) => x.at - y.at);
        inbox[who] = inbox[who].filter(e => e.at > T);
        const r = await pages[who].ev((sr, arg) => {
          const t0 = performance.now();
          for (const e of arg.due) { window.__setNow(Math.max(t0, e.at)); window.__fakeServer.deliver(e.msg); }
          window.__setNow(t0);
          window.__tick(1, arg.dt);
          const all = window.__fakeServer.sent().filter(s => s.m.t === 'state' || s.m.t === 'sig');
          const sent = all.slice(window.__seen).map(s => ({ at: s.at, m: s.m }));
          window.__seen = all.length;
          const p = sr.player, rem = sr.remotes.get(arg.watch);
          return { sent, sample: { own: { x: p.x, z: p.z, vx: p.vx, vz: p.vz }, op: rem ? { x: rem.mesh.position.x, z: rem.mesh.position.z } : null } };
        }, { dt, due, watch: other[who] });
        trace[who].push(r.sample);
        for (const s of r.sent) {   // this car's report reaches the other screen: Ben's late and jittery, Ann's steady
          const at = Math.max(last[other[who]] + 1, s.at + (who === 'b' ? 20 + 100 * jit() : 40));
          last[other[who]] = at;
          const m = s.m; if (m.t === 'sig') { inbox[other[who]].push({ at, msg: { t: 'sig', from: who, d: m.d } }); continue; }
          inbox[other[who]].push({ at, msg: { t: 's', s: [[who, m.x, m.z, m.h, m.vf, m.st, m.pg, m.lap, m.n ? 1 : 0, m.f, m.vl, m.ts]] } });
        }
      }
    }
    const touched = t => Math.min(...t.filter(s => s.op).map(s => Math.hypot(s.op.x - s.own.x, s.op.z - s.own.z)));
    // (one screen is enough: with some timings the message about the bump is there a moment before the cars are drawn touching, 5.9 u; both must have felt it, the next lines measure that)
    assert.ok(Math.min(touched(trace.a), touched(trace.b)) < 4, `control failed: the cars did not touch on any screen (closest ${touched(trace.a).toFixed(1)} and ${touched(trace.b).toFixed(1)} u)`);
    const ka = firstKick(trace.a), kb = firstKick(trace.b);
    const mismatch = Math.hypot(ka.x + kb.x, ka.z + kb.z), size = Math.max(Math.hypot(ka.x, ka.z), Math.hypot(kb.x, kb.z));
    assert.ok(Math.min(Math.hypot(ka.x, ka.z), Math.hypot(kb.x, kb.z)) > 5, 'one of the two felt nothing');
    assert.ok(mismatch <= 0.1 * size + 0.2, `Ann's car changed by (${ka.x.toFixed(1)}, ${ka.z.toFixed(1)}) on her screen and Ben's by (${kb.x.toFixed(1)}, ${kb.z.toFixed(1)}) on his: the screens disagree`);
  } finally { await a.close(); await b.close(); }
});

test('MP-13 holding the throttle into a car damages it once, not on every frame', () => withRoom(env, async g => {
  const f = await opponentFrame(g), base = await g.ev(() => performance.now());
  // you stand 14 u ahead of the opponent's grid slot, facing back at it; the opponent is parked there
  await g.ev((sr, f) => { const p = sr.player; p.x = f.x + f.tx * 14; p.z = f.z + f.tz * 14; p.h = f.h + Math.PI; }, f);
  const events = snapshots(f, base, 60, { latency: () => 40, distance: () => 0, vf: 0 });
  // you keep driving into it at 40 u/s
  const trace = await runFrames(g, { frames: 60, events, drive: { vx: -f.tx * SPEED, vz: -f.tz * SPEED, vf: SPEED } });
  let hits = 0;
  for (let k = 1; k < trace.length; k++) if (trace[k].op.hits > trace[k - 1].op.hits) hits++;
  assert.ok(hits >= 1, 'control failed: there was no contact at all');
  assert.ok(hits <= 2, `the parked car took damage in ${hits} frames of one contact (want 1 or 2)`);
}));

test('MP-15 the host can end a stuck race from the race screen', () => withRoom(env, async g => {
  const controls = await g.page.evaluate(() => [...document.querySelectorAll('button')].filter(b => b.offsetParent !== null && /end race|abort|stop race/i.test(b.textContent)).length);
  assert.ok(controls > 0, 'no visible "end race" button during an online race');
}));

test('MP-16 a dropped connection rejoins the room instead of ending your race', () => withRoom(env, async g => {
  await g.page.evaluate(() => window.__sockets[window.__sockets.length - 1].close());
  let rejoined = false;
  for (let i = 0; i < 100 && !rejoined; i++) {   // up to 10 s of game time: a retry is allowed to wait on a timer
    await g.tick(1, 100);
    rejoined = await g.page.evaluate(() => window.__sockets.length >= 2 && window.__sockets[window.__sockets.length - 1].sent.some(s => s.data.includes('"join"')));
  }
  assert.ok(rejoined, 'the connection dropped and the client did not reconnect and rejoin the room within 10 s');
}));

test('MP-17 an opponent who leaves frees the GPU memory of its car', () => withRoom(env, async g => {
  const r = await g.ev(() => {
    const car = window.__sr.remotes.get('op').mesh, made = new Set();
    car.traverse(o => { if (o.material) made.add(o.material); }); window.__sr.player.mesh.traverse(o => { if (o.material) made.delete(o.material); });   // (some are shared by every car)
    window.__disposed = 0;
    for (const m of made) { const f = () => { m.removeEventListener('dispose', f); window.__disposed++; }; m.addEventListener('dispose', f); }   // each counts once
    window.__fakeServer.deliver({ t: 'left', id: 'op' });
    return { made: made.size, freed: window.__disposed };
  });
  assert.equal(r.freed, r.made, `${r.freed} of ${r.made} materials of the car that left were disposed`);
}));

test('MP-20 a bad network (jitter, 25 % lost reports, a 1.2 s dead patch) never makes the opponent jump or drive backwards', () => withRoom(env, async g => {
  const f = await opponentFrame(g), base = await g.ev(() => performance.now());
  const jit = rng(11), all = snapshots(f, base, 90, { latency: () => 30 + 200 * jit() });
  const events = all.filter((e, k) => !(k > 30 && k < 42) && (k < 10 || jit() > 0.25));   // lost reports + a dead patch (the sender keeps driving)
  const trace = await runFrames(g, { frames: 600, events });                              // 10 s
  const step = largestStepU(trace, f, base + 1000);
  let back = 0, prev = null;
  for (const s of trace) { if (!s.op || s.now < base + 1000) continue; const d = (s.op.x - f.x) * f.tx + (s.op.z - f.z) * f.tz; if (prev !== null) back = Math.max(back, prev - d); prev = d; }
  assert.ok(step <= 4, `the opponent jumped ${step.toFixed(2)} u in one frame (a normal frame is ${(SPEED / 60).toFixed(2)} u; limit 4 u)`);
  assert.ok(back <= 0.6, `the opponent was drawn driving backwards by ${back.toFixed(2)} u in one frame`);
}));
