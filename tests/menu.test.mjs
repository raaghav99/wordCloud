// Start menu: Local / Online → Settings (tilt, auto accelerate) → Play. Nothing starts until Play is pressed.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame, noErrors } from './helpers.mjs';

let env, g;
before(async () => { env = await startEnv(); g = await openGame(env, { track: 1, menu: true }); });
after(async () => { await g?.close(); await env?.close(); });

const ui = () => g.ev(sr => ({
  mode: sr.state.mode, menu: getComputedStyle(document.getElementById('menu')).display,
  home: document.getElementById('mhome').style.display !== 'none', settings: document.getElementById('msettings').style.display !== 'none',
  tracks: getComputedStyle(document.getElementById('tracks')).display, mp: getComputedStyle(document.getElementById('mp')).display,
}));
const click = id => g.ev((sr, id) => document.getElementById(id).click(), id);

test('the game opens on the start menu and does NOT start by itself', async () => {
  let u = await ui();
  assert.deepEqual([u.mode, u.menu, u.home, u.settings, u.tracks], ['menu', 'flex', true, false, 'none']);
  assert.equal(await g.ev(() => document.getElementById('mlocal').disabled), false, 'Play buttons enabled once loaded');
  const p0 = await g.ev(sr => [sr.player.x, sr.player.z, sr.ais.map(a => a.prog)]);
  await g.page.keyboard.down('ArrowUp'); await g.page.keyboard.press('Digit3'); await g.sim(6); await g.page.keyboard.up('ArrowUp');
  u = await ui();
  assert.equal(u.mode, 'menu', 'still on the menu after 6 s');
  assert.deepEqual(await g.ev(sr => [sr.player.x, sr.player.z, sr.ais.map(a => a.prog)]), p0, 'nothing moves, keys ignored');
  assert.equal(await g.ev(sr => sr.track.idx), 0);
});

test('Local race → Settings page → Back → Local → Play starts the countdown', async () => {
  await click('mlocal');
  let u = await ui(); assert.deepEqual([u.home, u.settings], [false, true]);
  assert.match(await g.ev(() => document.getElementById('mplay').textContent), /Play/);
  await click('mback'); u = await ui(); assert.deepEqual([u.home, u.settings], [true, false]);
  await click('mlocal'); await click('mplay');
  u = await ui(); assert.deepEqual([u.mode, u.menu, u.tracks], ['countdown', 'none', 'flex']);
  await g.race();
});

test('desktop: tilt is switched off and cannot be turned on; auto accelerate toggles, is saved and drives the car', async () => {
  await click('menubtn');
  assert.equal((await ui()).mode, 'menu', '☰ Menu goes back to the start menu');
  await click('mlocal');
  const t = await g.ev(() => { const b = document.getElementById('mtilt'); return { dis: b.disabled, txt: b.textContent }; });
  assert.deepEqual(t, { dis: true, txt: 'Phone only' });
  await click('mtilt'); assert.equal(await g.ev(sr => sr.tilt.on), false);
  await click('mauto');
  assert.equal(await g.ev(() => document.getElementById('mauto').textContent), 'On');
  assert.deepEqual(await g.ev(() => JSON.parse(localStorage.getItem('sr:settings'))), { tilt: false, auto: true });
  await click('mplay'); await g.race(); await g.sim(2);
  assert.ok((await g.ev(sr => sr.player.vf)) > 5, 'auto accelerate drives without the gas key');
  assert.match(await g.ev(() => document.getElementById('autobtn').textContent), /Auto: on/);
  // turn it back off from the menu
  await click('menubtn'); await click('mlocal'); await click('mauto'); await click('mplay'); await g.race(); await g.sim(2);
  assert.ok(Math.abs(await g.ev(sr => sr.player.vf)) < 1, 'auto off: the car stays put');
});

test('Online → Play online opens the room panel; closing it goes back to the menu', async () => {
  await click('menubtn'); await click('monline');
  assert.match(await g.ev(() => document.getElementById('mplay').textContent), /online/i);
  await click('mplay');
  let u = await ui(); assert.deepEqual([u.mode, u.menu, u.mp], ['menu', 'none', 'flex'], 'panel open, race not started');
  await g.sim(4); assert.equal((await ui()).mode, 'menu');
  await click('mpclose');
  u = await ui(); assert.deepEqual([u.mode, u.menu, u.home, u.mp], ['menu', 'flex', true, 'none']);
  noErrors(g, assert);
});

test('phone: tilt steering can be switched on in Settings and is used when the race starts', async () => {
  const m = await openGame(env, { track: 1, menu: true, mobile: true });
  try {
    assert.equal(await m.ev(() => matchMedia('(pointer: coarse)').matches), true, 'emulated phone');
    await m.ev(() => document.getElementById('mlocal').click());
    assert.equal(await m.ev(() => document.getElementById('mtilt').disabled), false);
    // permission refused (what Chromium's emulation answers): stays off and says why
    await m.ev(() => document.getElementById('mtilt').click()); await m.tick(1);
    assert.equal(await m.ev(() => document.getElementById('mtilt').textContent), 'Off');
    assert.match(await m.ev(() => document.getElementById('mtiltnote').textContent), /denied/);
    await m.ev(() => { DeviceOrientationEvent.requestPermission = async () => 'granted'; });
    await m.ev(() => document.getElementById('mtilt').click()); await m.tick(1);
    assert.equal(await m.ev(() => document.getElementById('mtilt').textContent), 'On');
    await m.ev(() => document.getElementById('mplay').click()); await m.tick(1);
    assert.equal(await m.ev(sr => sr.tilt.on), true);
    assert.equal(await m.ev(() => document.body.classList.contains('tilt')), true, 'tilt wheel shown instead of ◀ ▶');
    // tilt the phone (landscape: the beta axis is the steering axis)
    await m.race();
    await m.ev(() => window.dispatchEvent(Object.assign(new Event('deviceorientation'), { alpha: 0, beta: 20, gamma: 0 })));
    await m.sim(0.5);
    assert.ok(Math.abs(await m.ev(sr => sr.player.steer)) > 0.3, 'steer from tilt: ' + await m.ev(sr => sr.player.steer));
    noErrors(m, assert);
  } finally { await m.close(); }
});
