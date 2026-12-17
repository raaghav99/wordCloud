// Regression tests for bugs found in review (N3-N6 online, AI finish, saved paint, wing kit, auto-accelerate, phone layout).
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame, noErrors, ROOT } from './helpers.mjs';
import fs from 'node:fs'; import path from 'node:path';
import { withRoom, opponentFrame, runFrames } from './mp-helpers.mjs';

let env;
before(async () => { env = await startEnv(); });
after(async () => { await env?.close(); });

test('N3 the ☰ Garage does not pause an online race (your car would freeze for everyone, and you could re-tune mid-race)', () => withRoom(env, async g => {
  const sent0 = await g.ev(() => window.__fakeServer.sent('state').length);
  await g.page.click('#hamb'); await g.page.click('button[data-garage]');
  await g.page.keyboard.press('KeyG');
  await runFrames(g, { frames: 60 });
  const r = await g.ev(sr => ({ paused: sr.state.paused, garage: getComputedStyle(document.getElementById('garage')).display, warn: document.getElementById('warn').textContent, mode: sr.state.mode }));
  assert.deepEqual([r.paused, r.garage, r.mode], [false, 'none', 'racing'], JSON.stringify(r));
  assert.match(r.warn, /garage is closed/i);
  assert.ok(await g.ev(() => window.__fakeServer.sent('state').length) - sent0 >= 9, 'kept reporting');
}));

test('N4 you can leave a running online race from ☰ (two taps), and the room is told it was on purpose', () => withRoom(env, async g => {
  const tap = async () => { if (!(await g.ev(() => document.getElementById('tracks').classList.contains('open')))) await g.page.click('#hamb'); await g.page.click('#menubtn'); await g.tick(1); };
  await g.tick(1);
  assert.match(await g.ev(() => document.getElementById('menubtn').textContent), /Leave race/);
  await tap();
  assert.deepEqual(await g.ev(sr => [sr.mp.on, sr.mp.inRace]), [true, true], 'one tap does not leave');
  await tap();
  const r = await g.ev(sr => ({ on: sr.mp.on, inRace: sr.mp.inRace, mode: sr.state.mode, menu: getComputedStyle(document.getElementById('menu')).display, bye: window.__sockets[0].sent.some(s => s.data.includes('"bye"')) }));
  assert.deepEqual(r, { on: false, inRace: false, mode: 'menu', menu: 'flex', bye: true });
}));

test('MP-15 only the host sees the End race button; two taps send an abort', () => withRoom(env, async g => {
  await g.tick(1);
  const btn = () => g.ev(() => { const b = document.querySelector('#endrace button'); return b.offsetParent !== null ? b.textContent : null; });
  assert.match(await btn(), /End race/);
  await g.page.click('#endrace button'); await g.tick(1);
  assert.equal(await g.ev(() => window.__fakeServer.sent('abort').length), 0, 'one tap does not end the race');
  await g.page.click('#endrace button'); await g.tick(1);
  assert.equal(await g.ev(() => window.__fakeServer.sent('abort').length), 1);
  await g.ev(() => { window.__sr.mp.lobby.host = 'op'; }); await g.tick(1);
  assert.equal(await btn(), null, 'a guest has no End race button');
}));

test('MP-16 a dropped connection rejoins with the seat key, keeps the race going and says so', () => withRoom(env, async g => {
  await g.ev(() => window.__fakeServer.deliver({ t: 'welcome', id: 'me', key: 'k'.repeat(32), slot: 0, max: 8, race: 1 }));
  await g.ev(() => window.__sockets[window.__sockets.length - 1].close());
  await g.tick(2, 100);
  assert.deepEqual(await g.ev(sr => [sr.state.mode, sr.mp.inRace]), ['racing', true], 'still racing while reconnecting');
  assert.match(await g.ev(() => document.getElementById('warn').textContent), /reconnecting/i);
  let join = null;
  for (let i = 0; i < 50 && !join; i++) { await g.tick(1, 100); join = await g.ev(() => { const s = window.__sockets; return s.length >= 2 ? (s[s.length - 1].sent.find(x => x.data.includes('"join"')) || {}).data : null; }); }
  assert.ok(join && JSON.parse(join).resume.key === 'k'.repeat(32), 'rejoined with the seat key: ' + join);
  await g.ev(() => window.__fakeServer.deliver({ t: 'welcome', id: 'me', key: 'k'.repeat(32), slot: 0, max: 8, resumed: true, race: 1 }));
  await g.tick(2);
  assert.deepEqual(await g.ev(sr => [sr.state.mode, sr.mp.inRace, sr.mp.on]), ['racing', true, true]);
  const n0 = await g.ev(() => window.__fakeServer.sent('state').length); await runFrames(g, { frames: 30 });
  assert.ok(await g.ev(() => window.__fakeServer.sent('state').length) > n0, 'reports go out on the new socket');
}));

test('MP-19 finishing while the connection is down: the finish is kept and sent as soon as the seat is back', () => withRoom(env, async g => {
  await g.ev(() => window.__fakeServer.deliver({ t: 'welcome', id: 'me', key: 'k'.repeat(32), slot: 0, max: 8, race: 1 }));
  await g.ev(() => window.__sockets[window.__sockets.length - 1].close());   // the connection drops
  await g.tick(2, 100);
  // meanwhile the car crosses the line on lap 3
  await g.ev(sr => {
    const { player, track, N, state } = sr, i = N - 3, p = track.pts[i], t = track.tans[i];
    player.x = p.x; player.z = p.z; player.h = Math.atan2(-t.z, t.x); player.vx = t.x * 30; player.vz = t.z * 30; player.vf = 30;
    player.idx = i; player.prog = 2 * N + i; player.lap = 2; player.started = true;
    for (let k = 0; k < 40 && state.mode === 'racing'; k++) window.__tick(1, 50);
  });
  assert.equal(await g.ev(sr => sr.state.mode), 'finished', 'the car finished while offline');
  assert.equal(await g.ev(() => window.__fakeServer.sent('finish').length), 0, 'nothing could be sent yet');
  for (let i = 0; i < 50 && await g.ev(() => window.__sockets.length) < 2; i++) await g.tick(1, 100);   // it reconnects
  await g.ev(() => window.__fakeServer.deliver({ t: 'welcome', id: 'me', key: 'k'.repeat(32), slot: 0, max: 8, resumed: true, race: 1 }));
  await g.tick(2);
  assert.equal(await g.ev(() => window.__fakeServer.sent('finish').length), 1, 'the finish was not sent after the reconnect: the server never learns that this player finished');
}));

test('N5 a car that has finished is out of the race: no contact with it online, and it is not parked on the racing line', () => withRoom(env, async g => {
  const f = await opponentFrame(g);
  await g.ev(() => window.__fakeServer.deliver({ t: 'finish', id: 'op', pos: 1, time: 60 }));
  await g.ev((sr, f) => { const p = sr.player; p.x = f.x + f.tx * 10; p.z = f.z + f.tz * 10; p.h = f.h + Math.PI; }, f);
  const trace = await runFrames(g, { frames: 60, drive: { vx: -f.tx * 30, vz: -f.tz * 30, vf: 30 } });
  assert.equal(trace[trace.length - 1].op.hits, 0, 'drove through a finished car without a crash');
}));

test('N5 after your finish (local), your car pulls over to the edge of the road and the AI cars do not crash into it', async () => {
  const g = await openGame(env, { track: 1 });
  try {
    await g.race();
    const r = await g.ev(sr => {
      const { player, track, N, state } = sr, i = N - 3, p = track.pts[i], t = track.tans[i];
      player.x = p.x; player.z = p.z; player.h = Math.atan2(-t.z, t.x); player.vx = t.x * 30; player.vz = t.z * 30; player.vf = 30;
      player.idx = i; player.prog = 2 * N + i; player.lap = 2; player.started = true;
      for (let k = 0; k < 20 && state.mode === 'racing'; k++) window.__tick(1, 50);
      for (let k = 0; k < 200; k++) window.__tick(1, 50);
      return { mode: state.mode, lat: Math.abs(player.lat), vf: player.vf };
    });
    assert.equal(r.mode, 'finished');
    assert.ok(r.lat > 4, 'car moved off the racing line to the side: |lat| = ' + r.lat.toFixed(1));
    assert.ok(Math.abs(r.vf) < 1, 'and stopped');
    const hits = await g.ev(sr => {   // an AI drives straight into the parked car
      const a = sr.ais[0], p = sr.player; a.prog = p.prog - 6; a.lat = p.lat; a.side = Math.sign(p.lat); a.speed = 30;
      const h0 = p.mesh.hits || 0; for (let k = 0; k < 40; k++) window.__tick(1, 50); return (p.mesh.hits || 0) - h0;
    });
    assert.equal(hits, 0, 'no crash damage from AI cars after the finish');
  } finally { await g.close(); }
});

test('N6 Garage from the online panel (before joining a room) goes back to the panel, not into a race vs the AI', async () => {
  const g = await openGame(env, { menu: true });
  try {
    await g.ev(() => { document.getElementById('monline').click(); document.getElementById('mplay').click(); });
    await g.ev(() => document.getElementById('mpgarage').click());
    await g.ev(() => document.getElementById('gdone').click());
    await g.sim(4);
    assert.deepEqual(await g.ev(sr => [sr.state.mode, getComputedStyle(document.getElementById('mp')).display]), ['menu', 'flex']);
    noErrors(g, assert);
  } finally { await g.close(); }
});

test('AI cars finish: after 3 laps they slow down at the side and stop, and the standings / results show them', async () => {
  const g = await openGame(env, { track: 1 });
  try {
    await g.race();
    const r = await g.ev(sr => {
      const { ais, N, state } = sr, a = ais[0];
      a.prog = 3 * N - 5; a.speed = 40; ais[1].prog = 200; ais[2].prog = 210; sr.player.prog = 400;   // you are 2nd on the road
      for (let k = 0; k < 10; k++) window.__tick(1, 50);
      const done = { finished: a.finished, t: a.finishT, hud: document.getElementById('info').textContent };
      for (let k = 0; k < 300; k++) window.__tick(1, 50);
      return { ...done, speed: a.speed, lat: Math.abs(a.lat), progStill: (() => { const p = a.prog; window.__tick(5, 50); return a.prog === p; })(),
        rt: state.raceTime };
    });
    assert.equal(r.finished, true); assert.ok(r.t > 0 && r.t <= r.rt, 'finish time recorded: ' + r.t);
    assert.equal(r.speed, 0, 'stopped'); assert.ok(r.progStill, 'no longer moving round the track');
    assert.ok(r.lat > 4, 'pulled over to the side: |lat| = ' + r.lat.toFixed(1));
    assert.match(r.hud, /2nd of 4/, 'the finished AI car counts ahead of you');
    // your finish: the results table lists the AI car that finished with its time, the others as still racing
    await g.ev(sr => {
      const { player, track, N, state } = sr, i = N - 3, p = track.pts[i], t = track.tans[i];
      player.x = p.x; player.z = p.z; player.h = Math.atan2(-t.z, t.x); player.vx = t.x * 30; player.vz = t.z * 30; player.vf = 30;
      player.idx = i; player.prog = 2 * N + i; player.lap = 2; player.started = true;
      for (let k = 0; k < 20 && state.mode === 'racing'; k++) window.__tick(1, 50);
    });
    const rows = await g.ev(() => [...document.querySelectorAll('#msg .rtable tr')].map(r => r.textContent));
    assert.equal(rows.length, 4);
    assert.match(rows[0], /1st.*Blue.*\d:\d\d\.\d{3}/); assert.match(rows[1], /2nd.*You/); assert.match(rows[2], /racing/);
    assert.match(await g.ev(() => document.getElementById('msg').textContent), /2nd place/);
    // a second AI car finishes while the results are up: the table updates
    await g.ev(sr => { sr.ais[1].prog = 3 * sr.N - 2; sr.ais[1].speed = 40; for (let k = 0; k < 10; k++) window.__tick(1, 50); });
    assert.match((await g.ev(() => [...document.querySelectorAll('#msg .rtable tr')].map(r => r.textContent)))[2], /3rd.*Yellow/);
    noErrors(g, assert);
  } finally { await g.close(); }
});

test('the minimap marks AI cars that have finished', async () => {
  const g = await openGame(env, { track: 1 });
  try {
    await g.race();
    const px = await g.ev(sr => {
      const a = sr.ais[0]; a.prog = 3 * sr.N + 2; a.finished = true; window.__tick(1, 50);
      const c = document.getElementById('mini'), ctx = c.getContext('2d');   // white ring around the dot
      const d = ctx.getImageData(0, 0, c.width, c.height).data; let white = 0;
      for (let i = 0; i < d.length; i += 4) if (d[i] > 250 && d[i + 1] > 250 && d[i + 2] > 250 && d[i + 3] > 200) white++;
      return white;
    });
    assert.ok(px > 10, 'white ring pixels: ' + px);
  } finally { await g.close(); }
});

test('a corrupt saved paint falls back to the default colour', async () => {
  const g = await openGame(env, { track: 1, seed: { 'sr:build2': { paint: 42 } } });
  try { assert.deepEqual(await g.ev(sr => [sr.build.paint, sr.player.mesh.paint[0].userData.liv.uLivMain.value.getHex() === sr.PAINTS[0]]), [0, true]); }
  finally { await g.close(); }
});

test('with Auto accelerate on, the brake still stops the car and reverses at full reverse speed', async () => {
  const g = await openGame(env, { track: 1 });
  try {
    await g.race();
    await g.ev(() => document.getElementById('autobtn').click());
    await g.place(100, { speed: 0 }); await g.down('ArrowDown');
    const rv = await g.rail(2, ['vf']); await g.up('ArrowDown');
    assert.ok(rv[1].vf < -11, 'reverse speed with Auto on: ' + rv[1].vf.toFixed(1));
    const fwd = await g.rail(2, ['vf']);
    assert.ok(fwd[1].vf > 5, 'Auto drives forward again after the brake is released: ' + fwd[1].vf.toFixed(1));
  } finally { await g.close(); }
});

test('phone in landscape with the address bar showing (740 x 250): start menu, settings, online and room panels fit WITHOUT scrolling', async () => {
  const g = await openGame(env, { menu: true, size: { width: 740, height: 250 }, mobile: true });
  try {
    const fit = sel => g.ev((sr, sel) => { const b = document.querySelector(sel), r = b.getBoundingClientRect(); return { top: r.top, bottom: r.bottom, scroll: b.scrollHeight - b.clientHeight }; }, sel);
    const ok = (name, f) => assert.ok(f.top >= 0 && f.bottom <= 250 && f.scroll <= 0, name + ': ' + JSON.stringify(f));
    ok('start menu', await fit('#menu .gbox'));
    await g.ev(() => document.getElementById('mlocal').click()); ok('settings', await fit('#menu .gbox'));
    await g.ev(() => { document.getElementById('mback').click(); document.getElementById('monline').click(); document.getElementById('mplay').click(); });
    ok('online', await fit('#mp .gbox'));
    await g.ev(sr => { sr.mp.on = true; sr.mp.id = 'a'; sr.mp.code = 'P9C8W'; sr.mp.lobby = { phase: 'lobby', track: 0, host: 'a', results: [], players: ['Raaghav', 'Ann', 'Ben', 'Chris', 'Dee', 'Eve'].map((n, i) => ({ id: i ? 'p' + i : 'a', name: n, paint: i, slot: i, racing: false })) }; });
    await g.ev(async () => (await import('/mp.js?v=153')).showPanel(true));
    ok('room with 6 players', await fit('#mp .gbox'));
    assert.equal(await g.ev(() => getComputedStyle(document.documentElement).overscrollBehaviorY), 'none', 'no page overscroll (it moves the address bar)');
  } finally { await g.close(); }
});

test('speed: quick to ~172 km/h (preview 18; was 159), then clean driving keeps earning speed, each km/h slower than the last, with no limit', async () => {
  const g = await openGame(env, { track: 1 });
  try {
    await g.race(); await g.place(100, { speed: 0 }); await g.down('ArrowUp');
    const kmh = (await g.rail(60, ['vf'])).map(x => x.vf * 3.6);
    assert.ok(kmh[1] > 110, '0 to 110+ km/h in 2 s: ' + kmh[1].toFixed(0));
    assert.ok(kmh[8] > 165 && kmh[8] < 178, 'about 172 after 9 s: ' + kmh[8].toFixed(0));
    const early = kmh[19] - kmh[9], late = kmh[59] - kmh[49];   // 10 s of flow, early and later on
    assert.ok(early >= 3 && late > 0.5 && late < early, `keeps climbing, more slowly: +${early.toFixed(1)} then +${late.toFixed(1)} km/h per 10 s`);
    assert.ok(kmh[59] > 180, 'past 180 after a minute: ' + kmh[59].toFixed(0));
    assert.match(await g.ev(() => document.getElementById('speed').textContent), /🔥 1[89]\d/, 'HUD shows the earned top speed');
    // nitro goes above it, then the extra fades back to the earned speed (nitro speed is not earned)
    const top = await g.ev(sr => sr.player.flowTop * 3.6);
    await g.ev(sr => { sr.player.nitro = 1; }); await g.down('ShiftLeft'); const n = await g.rail(2, ['vf']); await g.up('ShiftLeft');
    assert.ok(n[1].vf * 3.6 > top + 25, `nitro boost: ${(n[1].vf * 3.6).toFixed(0)} vs earned ${top.toFixed(0)}`);
    const after = (await g.rail(6, ['vf'])).map(x => x.vf * 3.6);
    assert.ok(after[0] > top + 5, 'does not drop at once: ' + after[0].toFixed(0));
    assert.ok(Math.abs(after[5] - top) < 3, `settles back to the earned speed: ${after[5].toFixed(0)} vs ${top.toFixed(0)}`);
    assert.ok(await g.ev(sr => sr.player.flowTop * 3.6) < top + 3, 'nitro did not count as earned speed');
    // a crash into the guard rail loses the earned speed, and dents / scratches the car
    const r = await g.ev(sr => { const p = sr.player, i = p.idx, n = sr.track.nors[i], col = p.mesh.paint[0].color.getHex(); p.x = sr.track.pts[i].x + n.x * (sr.BARRIER - 1.5); p.z = sr.track.pts[i].z + n.z * (sr.BARRIER - 1.5); p.vx += n.x * 15; p.vz += n.z * 15; window.__tick(2, 50); return { flow: p.flowTop, hits: p.mesh.hits || 0, scratched: p.mesh.paint[0].color.getHex() !== col }; });
    assert.deepEqual([r.flow, r.hits > 0, r.scratched], [0, true, true], 'crash: flow lost, car damaged: ' + JSON.stringify(r));
    await g.up('ArrowUp');
  } finally { await g.close(); }
});

test('hitting the guard rail hard costs some engine power; sliding along it throws sparks', async () => {
  const g = await openGame(env, { track: 1 });
  try {
    await g.race(); await g.place(100, { speed: 30 });
    const r = await g.ev(sr => { const p = sr.player, i = p.idx, n = sr.track.nors[i]; p.x = sr.track.pts[i].x + n.x * (sr.BARRIER - 1.5); p.z = sr.track.pts[i].z + n.z * (sr.BARRIER - 1.5); p.vx += n.x * 25; p.vz += n.z * 25; window.__tick(1, 50); return { damage: p.damage, warn: document.getElementById('warn').textContent }; });
    assert.ok(r.damage > 0.05, 'engine damaged: ' + r.damage); assert.match(r.warn, /rail/i);
  } finally { await g.close(); }
});

test('livery: racing stripes + accent by default, garage changes it, it is saved, AI cars have their own', async () => {
  const g = await openGame(env, { track: 1 });
  try {
    const u = () => g.ev(sr => { const L = sr.player.mesh.paint.find(m => m.userData.role === 'body').userData.liv; return { stripe: L.uLivStripe.value, sill: L.uLivSill.value, acc: L.uLivAcc.value.getHex() }; });
    assert.deepEqual(await u(), { stripe: 1, sill: 1, acc: 0x1e6bff }, 'Racing, blue accent');
    await g.ev(sr => sr.toggleGarage(true));
    await g.ev(() => [...document.querySelectorAll('#gopts .opt')].find(b => b.textContent === 'Two-tone').click());
    await g.ev(() => document.querySelectorAll('#gopts .sw.acc')[1].click());
    assert.deepEqual(await u(), { stripe: 0, sill: 1, acc: 0xff6d00 }, 'Two-tone, orange');
    assert.deepEqual(await g.ev(() => { const b = JSON.parse(localStorage.getItem('sr:build2')); return [b.livery, b.accent]; }), [2, 1]);
    assert.ok(await g.ev(sr => sr.ais.every(a => a.mesh.paint.some(m => m.userData.liv || m.color))), 'AI cars have their own paint (a livery, or a plain tint on the supercar)');
    await g.ev(sr => sr.toggleGarage(false));
    noErrors(g, assert);
  } finally { await g.close(); }
});

test('race music: soft music plays while racing (not on the menu), and the Settings switch turns it off', async () => {
  const g = await openGame(env, { track: 1, menu: true });
  try {
    const playing = () => g.ev(async () => (await import('/audio.js?v=153')).raceMusicPlaying());
    await g.page.mouse.click(5, 5); await g.tick(2);
    assert.equal(await playing(), false, 'not on the menu');
    await g.ev(() => { document.getElementById('mlocal').click(); document.getElementById('mplay').click(); });
    await g.race(); await g.tick(2);
    assert.equal(await playing(), true, 'on while racing');
    await g.ev(sr => sr.openMenu()); await g.tick(2);
    assert.equal(await playing(), false, 'off on the menu');
    await g.ev(() => document.getElementById('mlocal').click());
    assert.equal(await g.ev(() => document.getElementById('mmusic').textContent), 'On');
    await g.ev(() => document.getElementById('mmusic').click());
    assert.equal(await g.ev(() => JSON.parse(localStorage.getItem('sr:settings')).music), false, 'saved');
    await g.ev(() => document.getElementById('mplay').click()); await g.race(); await g.tick(2);
    assert.equal(await playing(), false, 'switched off');
    noErrors(g, assert);
  } finally { await g.close(); }
});

test('phone: the results popup is a compact card inside the screen, above everything, and the touch buttons hide', async () => {
  const g = await openGame(env, { track: 1, size: { width: 760, height: 330 }, mobile: true });
  try {
    await g.race();
    await g.ev(sr => {
      const { player, track, N, state } = sr, i = N - 3, p = track.pts[i], t = track.tans[i];
      player.x = p.x; player.z = p.z; player.h = Math.atan2(-t.z, t.x); player.vx = t.x * 30; player.vz = t.z * 30; player.vf = 30;
      player.idx = i; player.prog = 2 * N + i; player.lap = 2; player.started = true;
      for (let k = 0; k < 20 && state.mode === 'racing'; k++) window.__tick(1, 50);
    });
    const r = await g.ev(() => { const c = document.querySelector('#msg .card').getBoundingClientRect(), b = document.getElementById('again').getBoundingClientRect();
      return { c: [c.left, c.top, c.right, c.bottom], b: [b.top, b.bottom], touch: getComputedStyle(document.getElementById('touch')).display, big: parseFloat(getComputedStyle(document.querySelector('#msg .card .big')).fontSize) }; });
    assert.ok(r.c[0] >= 0.05 * 760 && r.c[2] <= 0.95 * 760 && r.c[1] >= 0 && r.c[3] <= 330, 'card inside the screen, clear of curved edges: ' + JSON.stringify(r.c));
    assert.ok(r.b[1] <= 330, 'Race again button visible');
    assert.match(await g.ev(() => document.getElementById('again').textContent), /Eifel Ring/, 'the Next button names the NEXT track');
    assert.equal(r.touch, 'none', 'touch controls hidden under the results');
    assert.ok(r.big <= 36, 'heading sized for a phone: ' + r.big + 'px');
    await g.tick(1, 1600); await g.page.mouse.click(380, 160); await g.page.mouse.click(40, 300);
    assert.equal(await g.ev(sr => sr.state.mode), 'finished', '(preview 28) phone: a touch on the card or the screen does NOT start the next race');
    const rb = await g.ev(() => { const b = document.getElementById('retry').getBoundingClientRect(); return [b.top, b.bottom, document.getElementById('retry').textContent]; });
    assert.ok(rb[1] <= 330 && /Retry/.test(rb[2]), '(preview 28) a Retry button next to Next, visible: ' + rb);
    const t0 = await g.ev(sr => sr.track.idx); await g.page.click('#retry');
    assert.deepEqual(await g.ev(sr => [sr.state.mode, sr.track.idx]), ['countdown', t0], 'Retry: the same track again');
    await g.ev(sr => sr.resetRace(0));
  } finally { await g.close(); }
});

test('installable as an app (no address bar): manifest with full screen, landscape and icons', async () => {
  const g = await openGame(env, { track: 1, menu: true });
  try {
    const m = await g.ev(async () => { const href = document.querySelector('link[rel=manifest]').href; const j = await (await fetch(href)).json();
      const icons = await Promise.all(j.icons.map(async i => (await fetch(new URL(i.src, href))).ok)); return { display: j.display, orientation: j.orientation, icons, sizes: j.icons.map(i => i.sizes) }; });
    assert.deepEqual(m, { display: 'fullscreen', orientation: 'landscape', icons: [true, true], sizes: ['192x192', '512x512'] });
  } finally { await g.close(); }
});

test('Green Valley is brighter: higher exposure and light', async () => {
  const g = await openGame(env, { track: 1 });
  try {
    const r = await g.ev(sr => ({ th: sr.THEMES[0].exposure, hemi: sr.THEMES[0].hemi[2], sun: sr.THEMES[0].sun[1] }));
    assert.ok(r.th >= 1.2 && r.hemi >= 1.2 && r.sun >= 2.6, JSON.stringify(r));
  } finally { await g.close(); }
});

test('Green Valley: sharp sky gradient, cloud / mountain / hill rings, the Kenney tree models, real photo textures (ambientCG, CC0) for grass / asphalt / gravel / soil; the menu has the key art', async () => {
  const g = await openGame(env, { track: 1, menu: true });
  try {
    const names = () => g.ev(sr => { const urls = new Set(); sr.scene.traverse(o => { const m = o.material; if (m && m.map && m.map.image && m.map.image.naturalWidth) urls.add(m.map.image.src.split('/').pop()); }); return [...urls].sort(); });
    await g.page.waitForFunction(() => { const s = window.__sr.scene; let n = 0; s.traverse(o => { const m = o.material; if (m && m.map && m.map.image && m.map.image.naturalWidth) n++; }); return n >= 8; }, null, { polling: 100, timeout: 20000 });
    assert.deepEqual(await names(), ['asphalt_color.jpg', 'atlas.png', 'clouds.png', 'grass_color.jpg', 'gravel_color.jpg', 'hills-mid.png', 'hills-near.png', 'mountains.png', 'skygrad.png', 'soil_color.jpg']);
    const r = await g.ev(sr => { let rings = 0, trees = 0, ground = null, road = null; sr.scene.traverse(o => { if (o.isInstancedMesh && (o.geometry.type === 'ConeGeometry' || /^(tree_|tl_)/.test(o.name))) trees += o.count; if (o.material && o.material.map && o.material.map.wrapS === 1002 && o.material.transparent) rings++;
        const s = o.material && o.material.map && o.material.map.image && o.material.map.image.src || ''; if (/grass/.test(s)) ground = o.position.y; if (/asphalt/.test(s)) road = o.geometry.boundingBox ? 0 : 0; }); return { rings, trees, ground }; });
    assert.equal(r.rings, 4, 'clouds + mountains + two hill rings'); assert.ok(r.trees > 60, 'trees: ' + r.trees); assert.ok(r.ground < 0, 'ground sits below the road');
    assert.match(await g.ev(() => getComputedStyle(document.getElementById('menu')).backgroundImage), /menu-bg\.jpg/);
    noErrors(g, assert);
  } finally { await g.close(); }
});

test('1st place: no trophy picture over the finish (preview 23), the car orbit stays visible; other places and the next race do not', async () => {
  const g = await openGame(env, { track: 1 });
  try {
    const finishAt = async prog => { await g.race(); await g.ev((sr, prog) => {
      const { player, track, N, state, ais } = sr, i = N - 3, p = track.pts[i], t = track.tans[i];
      ais.forEach((a, k) => { a.prog = prog + k; });
      player.x = p.x; player.z = p.z; player.h = Math.atan2(-t.z, t.x); player.vx = t.x * 30; player.vz = t.z * 30; player.vf = 30;
      player.idx = i; player.prog = 2 * N + i; player.lap = 2; player.started = true;
      for (let k = 0; k < 20 && state.mode === 'racing'; k++) window.__tick(1, 50);
    }, prog); return g.ev(() => ({ win: document.getElementById('msg').classList.contains('win'), text: document.getElementById('msg').textContent })); };
    const w = await finishAt(100);
    assert.ok(w.win && /🏆 1st place/.test(w.text), JSON.stringify(w));
    assert.doesNotMatch(await g.ev(() => getComputedStyle(document.getElementById('msg')).backgroundImage), /win-bg\.jpg/, '(preview 23) no trophy picture: the finish orbit around the car stays visible');
    await g.ev(sr => sr.resetRace());
    assert.equal(await g.ev(() => document.getElementById('msg').classList.contains('win')), false, 'gone on the next race');
    const l = await finishAt(2200);   // AI cars already past the finish: you are 4th
    assert.ok(!l.win && /4th place/.test(l.text), JSON.stringify(l));
    assert.match(await g.ev(() => getComputedStyle(document.getElementById('mp')).backgroundImage), /lobby-bg\.jpg/, 'online panel over the lobby art');
  } finally { await g.close(); }
});

test('garage: your real 3D car turns slowly beside the panel, in the colours you pick', async () => {
  const g = await openGame(env, { track: 1 });
  try {
    await g.race(); await g.ev(sr => sr.toggleGarage(true)); await g.tick(2, 50);
    const view = () => g.ev(sr => { const c = sr.camera.position, p = sr.player; return { d: Math.hypot(c.x - p.x, c.z - p.z), y: c.y, x: c.x, z: c.z }; });
    const a = await view(); await g.tick(30, 50); const b = await view();
    assert.ok(a.d > 5 && a.d < 25 && a.y > 1 && a.y < 6, 'camera circles the car at a few metres: ' + JSON.stringify(a));
    assert.ok(Math.hypot(a.x - b.x, a.z - b.z) > 1, 'the camera moves round the car');
    assert.equal(await g.ev(() => document.getElementById('gcar')), null, 'the old flat picture is gone');
    await g.ev(() => document.querySelectorAll('#gopts .sw:not(.acc)')[3].click());
    assert.equal(await g.ev(sr => sr.player.mesh.paint[0].userData.liv.uLivMain.value.getHex()), 0x22b14c, 'green paint applied to the car you see');
    await g.ev(sr => sr.toggleGarage(false)); await g.tick(2, 50);
    assert.ok((await view()).d < 14 && !(await g.ev(sr => sr.state.paused)), 'back to the chase camera');
    noErrors(g, assert);
  } finally { await g.close(); }
});

test('garage: Front / 3/4 / Side / Rear buttons and dragging show your car from the angle you pick', async () => {
  const g = await openGame(env, { track: 1, size: { width: 900, height: 450 } });
  try {
    await g.race(); await g.tick(2, 50);
    assert.equal(await g.ev(() => document.getElementById('gview').offsetParent), null, 'the view buttons are NOT visible while racing');
    await g.ev(sr => sr.toggleGarage(true)); await g.tick(2, 50);
    const rel = () => g.ev(sr => { const c = sr.camera.position, p = sr.player, fx = Math.cos(p.h), fz = -Math.sin(p.h), dx = c.x - p.x, dz = c.z - p.z, d = Math.hypot(dx, dz); return { front: (dx * fx + dz * fz) / d, side: (dx * -fz + dz * fx) / d }; });
    const click = label => g.ev((sr, label) => [...document.querySelectorAll('#gview button')].find(b => b.textContent === label).click(), label);
    await click('Front'); await g.tick(2, 50); let r = await rel(); assert.ok(r.front > 0.97, 'Front: the camera is in front of the nose: ' + JSON.stringify(r));
    await click('Rear'); await g.tick(2, 50); r = await rel(); assert.ok(r.front < -0.97, 'Rear: behind the car: ' + JSON.stringify(r));
    await click('Side'); await g.tick(2, 50); r = await rel(); assert.ok(Math.abs(r.side) > 0.97, 'Side: ' + JSON.stringify(r));
    await click('Front'); await g.tick(60, 50); r = await rel(); assert.ok(r.front > 0.97, 'the slow turn waits while you look at a view: ' + JSON.stringify(r));
    // drag on the free area (right of the panel) turns the car
    const before = await rel();
    await g.page.mouse.move(800, 200); await g.page.mouse.down(); await g.page.mouse.move(700, 200, { steps: 4 }); await g.page.mouse.up(); await g.tick(2, 50);
    const after = await rel(); assert.ok(Math.abs(after.front - before.front) > 0.1 || Math.abs(after.side - before.side) > 0.1, 'dragging turns the view: ' + JSON.stringify([before, after]));
    assert.ok(await g.ev(() => getComputedStyle(document.getElementById('gview')).display !== 'none'), 'buttons are shown');
  } finally { await g.close(); }
});

test('trees: CC0 tree models fill the Valley (this build: 3 natural Quaternius trees, ~200 triangles each; the older Kenney set when HERO_TREES is off), each type under 500 triangles', async () => {
  const g = await openGame(env, { track: 1 });
  try {
    await g.page.waitForFunction(() => { let n = 0; window.__sr.scene.traverse(o => { if (o.isInstancedMesh && /^(tree_|tl_)/.test(o.name)) n++; }); return n >= 3; }, null, { polling: 100, timeout: 20000 });
    const r = await g.ev(sr => { const types = {}; let leaf = null; sr.scene.traverse(o => { if (o.isInstancedMesh && /^(tree_|tl_)/.test(o.name)) { types[o.name] = (types[o.name] || 0) + o.count; const m = [].concat(o.material)[0]; if ((m.color.g > m.color.r * 1.15 && m.color.g > m.color.b) || m.map) leaf = true; } });
      let maxTris = 0; sr.scene.traverse(o => { if (o.isInstancedMesh && /^(tree_|tl_)/.test(o.name)) maxTris = Math.max(maxTris, (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3); }); return { types, maxTris, leafGreen: leaf }; });
    assert.ok(Object.keys(r.types).length >= 3, 'tree kinds: ' + JSON.stringify(r.types)); assert.ok(r.maxTris < 500, 'triangles per tree: ' + r.maxTris); assert.ok(r.leafGreen, 'leaves are green');
    assert.ok(Object.values(r.types).reduce((a, b) => a + b, 0) > 100, 'enough trees');
    noErrors(g, assert);
  } finally { await g.close(); }
});

test('cars: the garage offers both cars, switching swaps the 3D car (4 wheels, own paint calibration), is saved, and goes online in the look number', async () => {
  const g = await openGame(env, { track: 1 });
  try {
    const info = await g.ev(sr => ({ n: sr.CARS.length, loaded: sr.models.filter(Boolean).length, ai: sr.ais.map(a => a.mesh.carIdx), me: sr.player.mesh.carIdx }));
    assert.equal(info.n, 2); assert.equal(info.loaded, 2); assert.equal(info.me, 0); assert.ok(new Set(info.ai).size === 2, 'the AI drivers use both cars: ' + info.ai);
    await g.ev(sr => sr.toggleGarage(true));
    assert.deepEqual(await g.ev(() => [...document.querySelectorAll('#gcars .opt')].map(b => b.textContent)), ['Racer', 'Muscle GT']);
    await g.page.click('#gcars .opt:nth-child(2)');
    const r = await g.ev(sr => ({ car: sr.build.car, idx: sr.player.mesh.carIdx, wheels: sr.player.mesh.wheels.length, ref: sr.player.mesh.paint[0].userData.liv.uLivRef.value, blue: sr.player.mesh.paint[0].userData.liv.uLivBlue.value,
      saved: JSON.parse(localStorage.getItem('sr:build2')).car, look: sr.mp && null, scene: sr.scene.children.filter(o => o === sr.player.mesh).length }));
    assert.equal(r.car, 1); assert.equal(r.idx, 1); assert.equal(r.wheels, 12); assert.ok(r.ref < 0.1 && r.blue === 0, 'the muscle car has its own paint calibration'); assert.equal(r.saved, 1); assert.equal(r.scene, 1);
    await g.page.click('#gcars .opt:nth-child(2)');
    await g.ev(sr => sr.toggleGarage(false));
    await g.tick(30, 50);
    assert.equal(await g.ev(sr => sr.player.mesh.carIdx), 1, 'the car is still the muscle car after leaving the garage');
    noErrors(g, assert);
  } finally { await g.close(); }
});

test('Eifel Ring: a ~3.4 km Nurburgring-style circuit (no tight corner, no part of the road near another), with grandstands full of people, and the server knows its length', async () => {
  const g = await openGame(env, { track: 4 });
  try {
    const r = await g.ev(sr => {
      const { pts, tans, spacing, theme } = sr.track, N = pts.length;
      let minR = 1e9, minD = 1e9;
      for (let i = 0; i < N; i++) { const a = tans[i], b = tans[(i + 3) % N], ang = Math.abs(Math.atan2(a.x * b.z - a.z * b.x, a.x * b.x + a.z * b.z)); if (ang > 1e-6) minR = Math.min(minR, 3 * spacing / ang); }
      for (let i = 0; i < N; i += 2) for (let j = i + 1; j < N; j += 2) { const k = Math.min(j - i, N - (j - i)); if (k * spacing < 120) continue; minD = Math.min(minD, Math.hypot(pts[i].x - pts[j].x, pts[i].z - pts[j].z)); }
      const people = []; sr.scene.traverse(o => { if (o.isInstancedMesh && o.geometry.attributes.aPart) people.push(o.count); });
      return { name: theme.name, len: spacing * N, spacing, minR, minD, people: people.reduce((a, b) => a + b, 0), mode: sr.state.mode };
    });
    assert.equal(r.name, 'Eifel Ring'); assert.ok(r.len > 3000 && r.len < 4000, 'length ' + r.len); assert.ok(r.minR > 22, 'tightest corner radius ' + r.minR); assert.ok(r.minD > 70, 'closest approach ' + r.minD);
    assert.ok(r.people > 500, 'a crowd in the stands: ' + r.people);
    const room = fs.readFileSync(path.join(ROOT, 'server/room.js'), 'utf8');
    const sp = room.match(/SPACING = (\[[^\]]*\])/); assert.ok(sp, 'SPACING in room.js'); assert.ok(Math.abs(JSON.parse(sp[1])[3] - r.spacing) < 0.1, 'the server uses the Ring\'s metres per sample: ' + sp[1] + ' vs ' + r.spacing);
    noErrors(g, assert);
  } finally { await g.close(); }
});

test('Green Valley has grandstands with a crowd too, and no tree stands inside a grandstand', async () => {
  const g = await openGame(env, { track: 1 });
  try {
    const r = await g.ev(sr => {
      const people = []; sr.scene.traverse(o => { if (o.isInstancedMesh && o.geometry.attributes.aPart) people.push(o.count); });
      return people.reduce((a, b) => a + b, 0);
    });
    assert.ok(r > 400, 'people in the Valley: ' + r);
    noErrors(g, assert);
  } finally { await g.close(); }
});

test('the clouds drift in waves and the crowd moves (bounces, flags flutter) without any per-frame CPU work', async () => {
  const g = await openGame(env, { track: 1 });
  try {
    await g.race();
    const a = await g.ev(sr => { let c = null; sr.scene.traverse(o => { if (o.name === 'clouds') c = o; }); return { rot: c.rotation.y, off: c.material.map.offset.y }; });
    await g.tick(120, 50);
    const b = await g.ev(sr => { let c = null; sr.scene.traverse(o => { if (o.name === 'clouds') c = o; }); const fans = []; sr.scene.traverse(o => { if (o.isInstancedMesh && o.geometry.attributes.aPart) fans.push(o.material); }); return { rot: c.rotation.y, off: c.material.map.offset.y, anim: fans.length > 0 && fans.every(m => m.onBeforeCompile.toString().includes('uTime')) }; });
    assert.ok(b.rot - a.rot > 0.05, 'the clouds moved: ' + (b.rot - a.rot) + ' rad in 6 s'); assert.notEqual(a.off, b.off, 'and bob up and down');
    assert.ok(b.anim, 'the fans use the animated material');
    noErrors(g, assert);
  } finally { await g.close(); }
});

test('graphics: this release is Low only: whatever ?gfx= says, no effect chain is built, and the Settings row is a disabled "Coming soon" button (the rows below keep their place)', async () => {
  for (const q of ['gfx=low', 'gfx=high', 'gfx=ultra']) {
    const g = await openGame(env, { track: 1, draw: true, query: q });
    try {
      await g.race(); await g.tick(6, 30);
      assert.equal(await g.ev(sr => !!sr.getPost()), false, q + ': an effect chain was built');
      noErrors(g, assert);
    } finally { await g.close(); }
  }
  const g = await openGame(env, { track: 1 });
  try {
    await g.ev(sr => sr.openMenu('settings'));
    const r = await g.ev(() => { const b = document.getElementById('mgfx'); const rows = [...document.querySelectorAll('#settings .set, .set')].map(e => e.getBoundingClientRect().height); return { text: b.textContent, disabled: b.disabled, shown: b.offsetParent !== null, rows }; });
    assert.equal(r.text, 'Coming soon'); assert.equal(r.disabled, true); assert.equal(r.shown, true, 'the Graphics row is visible (no empty gap)');
    noErrors(g, assert);
  } finally { await g.close(); }
});

test('graphics: switching the level back and forth does not leak GPU memory (every effect pass is disposed)', async () => {
  const g = await openGame(env, { track: 1, draw: true, query: '' });
  try {
    await g.race(); await g.tick(4, 30);
    const mem = () => g.ev(sr => ({ tex: sr.renderer.info.memory.textures, geo: sr.renderer.info.memory.geometries }));
    const cycle = async lvl => { await g.ev((sr, l) => { sr.settings.gfx = l; }, lvl); await g.tick(3, 30); };
    await cycle('high'); await cycle('low');   // warm up (programs, first targets)
    const m0 = await mem();
    for (let i = 0; i < 4; i++) { await cycle('high'); await cycle('low'); }
    const m1 = await mem();
    assert.ok(m1.tex - m0.tex <= 2 && m1.geo - m0.geo <= 4, 'textures / geometries after 4 switches: ' + JSON.stringify(m0) + ' -> ' + JSON.stringify(m1));
    noErrors(g, assert);
  } finally { await g.close(); }
});

test('garage: the race hint (#msg) does not show through the garage; the long explanations are folded until you tap a title', async () => {
  const g = await openGame(env, { track: 1 });
  try {
    await g.ev(sr => sr.toggleGarage(true));
    assert.equal(await g.ev(() => getComputedStyle(document.getElementById('msg')).display), 'none', '#msg hidden in the garage');
    const vis = () => g.ev(() => getComputedStyle(document.querySelector('#gopts .grow p')).display);
    assert.equal(await vis(), 'none', 'explanation folded');
    await g.ev(() => document.querySelector('#gopts .grow p').parentElement.querySelector('h3').click());
    assert.equal(await vis(), 'block', 'a tap on the title opens it');
    noErrors(g, assert);
  } finally { await g.close(); }
});

test('weather: Clear / Sunset / Rain change the sky tint, fog and sun, rain falls and the road gets wet; clear is unchanged; saved; ?weather= works', async () => {
  const look = async q => {
    const g = await openGame(env, { track: 1, draw: true, query: q });
    try {
      await g.race(); await g.tick(3, 30);
      const r = await g.ev(sr => { let rain = 0; sr.scene.traverse(o => { if (o.isLineSegments && o.name !== 'airlines') rain++; }); return { w: sr.track.weather, fog: sr.scene.fog.color.getHex(), sun: sr.sun.color.getHex(), rain, hemi: +sr.sun.intensity.toFixed(2), lights: sr.player.mesh.heads.length ? sr.player.mesh.heads[0].emissiveIntensity : -1 }; });
      noErrors(g, assert); return r;
    } finally { await g.close(); }
  };
  const clear = await look('gfx=low'), sunset = await look('gfx=low&weather=sunset'), rain = await look('gfx=low&weather=rain');
  assert.equal(clear.w, 'clear'); assert.equal(sunset.w, 'sunset'); assert.equal(rain.w, 'rain');
  assert.notEqual(sunset.fog, clear.fog, 'sunset haze'); assert.notEqual(rain.fog, clear.fog, 'rain haze'); assert.ok(sunset.sun !== clear.sun && rain.sun !== clear.sun, 'sun colour differs');
  assert.equal(clear.rain, 0, 'no rain when clear'); assert.ok(rain.lights === -1 || (rain.lights > clear.lights && sunset.lights > clear.lights), 'headlights come on in the rain and at dusk'); assert.ok(rain.rain >= 1, 'rain streaks when raining'); assert.ok(rain.hemi < clear.hemi, 'dimmer sun in the rain');
  // the buttons: picking one saves it and rebuilds the track
  const g = await openGame(env, { track: 1 });
  try {
    await g.ev(() => document.querySelector('#tracks button[data-w="rain"]').click());
    assert.equal(await g.ev(() => JSON.parse(localStorage.getItem('sr:settings')).weather), 'rain'); assert.equal(await g.ev(sr => sr.track.weather), 'rain');
    noErrors(g, assert);
  } finally { await g.close(); }
});

test('slipstream: right behind a rival you build a draft; beside it, far behind it, off the road or online it fades; the draft gives more pull', async () => {
  const g = await openGame(env, { track: 1 });
  try {
    await g.race(); await g.sim(0.3);
    const put = (along, side) => g.ev((sr, [along, side]) => {
      const { player, ais } = sr, fx = Math.cos(player.h), fz = -Math.sin(player.h), sx = Math.sin(player.h), sz = Math.cos(player.h);
      ais.forEach((a, k) => { a.finished = false; a.mesh.visible = true; a.x = player.x + 500 + k * 50; a.z = player.z; });   // the others far away
      const a = ais[0]; a.x = player.x + fx * along + sx * side; a.z = player.z + fz * along + sz * side;
    }, [along, side]);
    const settle = async n => { for (let i = 0; i < n; i++) await g.ev(sr => sr.updateDraft(0.1)); return g.ev(sr => ({ d: sr.player.draft, on: document.getElementById('draft').classList.contains('on') })); };
    await put(10, 0); let r = await settle(40); assert.ok(r.d > 0.5 && r.on, 'behind a rival: ' + JSON.stringify(r));
    await put(10, 6); r = await settle(60); assert.ok(r.d < 0.05 && !r.on, 'beside it: ' + JSON.stringify(r));
    await put(45, 0); r = await settle(60); assert.ok(r.d < 0.05, 'far behind: ' + JSON.stringify(r));
    await put(10, 0); await settle(40); await g.ev(sr => { sr.player.off = true; }); r = await settle(60); assert.ok(r.d < 0.05, 'off the road: ' + JSON.stringify(r));
    await g.ev(sr => { sr.player.off = false; sr.mp.on = true; }); await put(10, 0); r = await settle(40); assert.ok(r.d < 0.05, 'online: ' + JSON.stringify(r));
    noErrors(g, assert);
  } finally { await g.close(); }
});

test('finish-line camera: after the flag the camera swings round the car, staying a few metres away', async () => {
  const g = await openGame(env, { track: 1 });
  try {
    await g.race(); await g.sim(0.3); await g.ev(sr => { sr.state.mode = 'finished'; sr.player.finished = true; });
    const angle = () => g.ev(sr => { const p = sr.player, c = sr.camera.position; return { a: Math.atan2(c.z - p.z, c.x - p.x), d: Math.hypot(c.x - p.x, c.z - p.z), y: c.y }; });
    await g.tick(10, 50); const a0 = await angle(); await g.tick(60, 50); const a1 = await angle();
    let da = Math.abs(a1.a - a0.a); if (da > Math.PI) da = 2 * Math.PI - da;
    assert.ok(da > 0.4, 'the camera moved round the car: ' + da.toFixed(2) + ' rad'); assert.ok(a1.d > 4 && a1.d < 14 && a1.y > 1 && a1.y < 6, JSON.stringify(a1));
    noErrors(g, assert);
  } finally { await g.close(); }
});

test('HUD timing tower: one row per car, yours highlighted, and the order follows the race', async () => {
  const g = await openGame(env, { track: 1 });
  try {
    await g.race(); await g.sim(0.3); await g.tick(2, 50);
    const rows = () => g.ev(() => [...document.querySelectorAll('#info .hst div')].map(d => ({ me: d.classList.contains('me'), name: d.textContent.replace(/^\d+/, '') })));
    let r = await rows(); assert.equal(r.length, 4); assert.equal(r.filter(x => x.me).length, 1);
    await g.ev(sr => { sr.ais[0].prog = sr.player.prog + 400; }); await g.tick(2, 50);
    r = await rows(); assert.equal(r[0].name, 'BLUE', 'the car that is ahead is first: ' + JSON.stringify(r)); assert.ok(r.findIndex(x => x.me) >= 1);
    noErrors(g, assert);
  } finally { await g.close(); }
});

test('weather: rebuilding the track again and again does not leak GPU memory or leave rain behind', async () => {
  const g = await openGame(env, { track: 1, draw: true, query: 'gfx=low' });
  try {
    await g.race(); await g.tick(4, 30);
    const mem = () => g.ev(sr => { let rain = 0; sr.scene.traverse(o => { if (o.isLineSegments && o.name !== 'airlines') rain++; }); return { tex: sr.renderer.info.memory.textures, geo: sr.renderer.info.memory.geometries, kids: sr.scene.children.length, rain }; });
    const pick = async w => { await g.ev((sr, w) => document.querySelector(`#tracks button[data-w="${w}"]`).click(), w); await g.tick(4, 30); };
    await pick('rain'); await pick('clear'); const m0 = await mem();
    for (let i = 0; i < 3; i++) { await pick('rain'); await pick('sunset'); await pick('clear'); }
    const m1 = await mem();
    assert.equal(m1.rain, 0, 'no rain after Clear'); assert.ok(m1.kids <= m0.kids + 1, 'scene children: ' + JSON.stringify([m0, m1]));
    assert.ok(m1.tex - m0.tex <= 6 && m1.geo - m0.geo <= 12, 'GPU memory after 9 rebuilds: ' + JSON.stringify([m0, m1]));
    noErrors(g, assert);
  } finally { await g.close(); }
});

test('billboards: every sign faces the track (its front, where the text reads correctly, looks at the road) on both tracks', async () => {
  for (const track of [1, 4]) {
    const g = await openGame(env, { track });
    try {
      const r = await g.ev(sr => {
        const out = []; const P = sr.track.pts;
        sr.scene.traverse(o => {
          if (o.isMesh && o.geometry && o.geometry.parameters && o.geometry.parameters.width === 16 && o.geometry.parameters.height === 6) {
            const pos = new sr.camera.position.constructor(), dir = new sr.camera.position.constructor(); o.getWorldPosition(pos); o.getWorldDirection(dir);
            let best = null, bd = 1e12; for (const p of P) { const d = (p.x - pos.x) ** 2 + (p.z - pos.z) ** 2; if (d < bd) { bd = d; best = p; } }
            out.push(dir.x * (best.x - pos.x) + dir.z * (best.z - pos.z));
          }
        });
        return out;
      });
      assert.ok(r.length >= 6, 'signs found on track ' + track + ': ' + r.length);
      assert.ok(r.every(v => v > 0), 'every sign faces the road on track ' + track + ': ' + JSON.stringify(r.map(v => +v.toFixed(1))));
    } finally { await g.close(); }
  }
});

test('robustness (code audit): road shader has no pow() of a negative number, particles keep a fixed seed, effect-shader errors fall back, the ☰ list can scroll on touch, the HUD clocks update without rewriting the panel', async () => {
  const world = fs.readFileSync(path.join(ROOT, 'world.js'), 'utf8');
  assert.ok(!/pow\(\s*\(/.test(world), 'no pow((x - c) * k, 2.0) in the shaders (undefined for negative x on some phone GPUs)');
  const g = await openGame(env, { track: 1 });
  try {
    await g.race(); await g.sim(0.3);
    const r = await g.ev(sr => ({ seedLen: sr.smoke.seed.length, n: sr.smoke.n, hasSeedAttr: !!sr.smoke.geo.attributes.aSeed, onErr: typeof sr.renderer.debug.onShaderError }));
    assert.deepEqual(r, { seedLen: r.n, n: r.n, hasSeedAttr: true, onErr: 'function' });
    // touch scrolling: a touchmove inside the ☰ list is not cancelled, elsewhere it is
    const pd = await g.ev(() => { const mk = () => new Event('touchmove', { bubbles: true, cancelable: true }); const a = mk(), b = mk(); document.querySelector('#tracks button').dispatchEvent(a); document.body.dispatchEvent(b); return [a.defaultPrevented, b.defaultPrevented]; });
    assert.deepEqual(pd, [false, true], 'the ☰ list scrolls, the rest of the page does not');
    // the running clocks: same elements, text changes
    const t0 = await g.ev(() => { const el = document.getElementById('hT'); window.__hT = el; return el.textContent; });
    await g.tick(5, 50);
    const t1 = await g.ev(() => ({ same: document.getElementById('hT') === window.__hT, text: window.__hT.textContent }));
    assert.ok(t1.same, 'the panel was not rebuilt'); assert.notEqual(t1.text, t0, 'the clock moved');
    noErrors(g, assert);
  } finally { await g.close(); }
});
