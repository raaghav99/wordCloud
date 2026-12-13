// Regression tests for bugs found in review (N3-N6 online, AI finish, saved paint, wing kit, auto-accelerate, phone layout).
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame, noErrors } from './helpers.mjs';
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
  try { assert.deepEqual(await g.ev(sr => [sr.build.paint, sr.player.mesh.paint[0].color.getHex() === sr.PAINTS[0]]), [0, true]); }
  finally { await g.close(); }
});

test('when the wing is knocked off, the race-kit end plates go with it (and come back on restart)', async () => {
  const g = await openGame(env, { track: 1, seed: { 'sr:build2': { wing: 0.9 } } });
  try {
    await g.race();
    const r = await g.ev(sr => {
      const c = sr.player.mesh, h = sr.player.h, before = c.kit2.visible;
      sr.damageCar(c, c.position.x - 3 * Math.cos(h), c.position.z + 3 * Math.sin(h), 20, 0, 0);
      const after = [c.inner.getObjectByName('wing').visible, c.kit2.visible];
      sr.resetRace(); return { before, after, reset: [c.inner.getObjectByName('wing').visible, c.kit2.visible] };
    });
    assert.deepEqual(r, { before: true, after: [false, false], reset: [true, true] });
  } finally { await g.close(); }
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

test('phone in landscape: panels fit the VISIBLE height (address bar showing), their top is on screen, and they scroll', async () => {
  const g = await openGame(env, { menu: true, size: { width: 760, height: 330 }, mobile: true });
  try {
    // like Chrome on Android with the address bar showing: 100vh is the screen, the page only gets 250 px of it
    await g.ev(() => { document.documentElement.style.setProperty('--vh', '2.5px'); document.getElementById('monline').click(); });
    const box = sel => g.ev((sr, sel) => { const r = document.querySelector(sel).getBoundingClientRect(); return { top: r.top, h: r.height }; }, sel);
    const m = await box('#menu .gbox');
    assert.ok(m.top >= 0 && m.h <= 231, 'settings panel: ' + JSON.stringify(m));
    await g.ev(() => document.getElementById('mplay').click());
    const p = await box('#mp .gbox');
    assert.ok(p.top >= 0 && p.h <= 231, 'online panel: ' + JSON.stringify(p));
    assert.ok(await g.ev(() => { const b = document.querySelector('#mp .gbox'); return b.scrollHeight > b.clientHeight && getComputedStyle(b).overflowY === 'auto'; }), 'the panel scrolls');
    // the game sets --vh from the real visible height
    await g.ev(() => { document.documentElement.style.removeProperty('--vh'); dispatchEvent(new Event('resize')); });
    assert.equal(await g.ev(() => document.documentElement.style.getPropertyValue('--vh')), (330 / 100) + 'px');
  } finally { await g.close(); }
});

// ---- speed: fast start, about 159 km/h on its own, then FLOW earns +1.5 km/h every 2 s of clean driving, never above 180 ----
test('speed: quick to ~159 km/h, then clean flat-out driving climbs slowly to 180 km/h and no further (nitro included)', async () => {
  const g = await openGame(env, { track: 1 });
  try {
    await g.race(); await g.place(100, { speed: 0 }); await g.down('ArrowUp');
    const kmh = (await g.rail(40, ['vf'])).map(x => x.vf * 3.6);
    assert.ok(kmh[1] > 110, '0 to 110+ km/h in 2 s: ' + kmh[1].toFixed(0));
    assert.ok(kmh[8] > 155 && kmh[8] < 163, 'about 159 after 9 s: ' + kmh[8].toFixed(0));
    const gain = kmh[19] - kmh[13];   // 6 s of flow
    assert.ok(gain >= 3.5 && gain <= 6, 'flow climbs about 1.5 km/h every 2 s: +' + gain.toFixed(1) + ' in 6 s');
    assert.ok(Math.abs(kmh[39] - 180) < 0.5, 'tops out at 180: ' + kmh[39].toFixed(1));
    await g.down('ShiftLeft'); const n = await g.rail(3, ['vf']); await g.up('ShiftLeft');
    assert.ok(Math.max(...n.map(x => x.vf * 3.6)) <= 180.01, 'nitro does not go past 180');
    assert.match(await g.ev(() => document.getElementById('speed').textContent), /🔥 180/, 'HUD shows the earned top speed');
    // a crash into the guard rail loses the earned speed
    await g.ev(sr => { const p = sr.player, i = p.idx, n = sr.track.nors[i]; p.x = sr.track.pts[i].x + n.x * (sr.BARRIER - 1.5); p.z = sr.track.pts[i].z + n.z * (sr.BARRIER - 1.5); p.vx += n.x * 15; p.vz += n.z * 15; window.__tick(2, 50); });
    assert.equal(await g.ev(sr => sr.player.flowTop), 0, 'crash: flow lost');
    await g.up('ArrowUp');
  } finally { await g.close(); }
});

test('race music: soft music plays while racing (not on the menu), and the Settings switch turns it off', async () => {
  const g = await openGame(env, { track: 1, menu: true });
  try {
    const playing = () => g.ev(async () => (await import('/audio.js?v=27')).raceMusicPlaying());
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
    assert.equal(r.touch, 'none', 'touch controls hidden under the results');
    assert.ok(r.big <= 36, 'heading sized for a phone: ' + r.big + 'px');
    await g.tick(1, 1600); await g.page.mouse.click(380, 160);
    assert.deepEqual(await g.ev(sr => [sr.state.mode, getComputedStyle(document.getElementById('touch')).display]), ['countdown', 'flex'], 'tap: race again, controls back');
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
