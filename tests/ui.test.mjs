// DOM / HUD, garage UI, build persistence.
import test, { describe, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { startEnv, openGame, noErrors, ROOT, DEFAULT_BUILD } from './helpers.mjs';

const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');

describe('index.html (static)', () => {
  test('required element ids exist exactly once', () => {
    const ids = ['game', 'info', 'speed', 'mini', 'msg', 'touch', 'tiltbtn', 'autobtn', 'nitro', 'heat', 'warn', 'garage', 'gopts', 'gstats', 'gdone', 'tracks', 'nitrolbl', 'drift', 'wheel', 'fx', 'mp', 'mpname', 'mpcode', 'mpcreate', 'mpjoinbtn', 'mpstart', 'mpleave', 'mptrack', 'mpplayers', 'mppaint', 'mpgarage', 'hamb', 'menu', 'mhome', 'mlocal', 'monline', 'msettings', 'mtilt', 'mauto', 'mplay', 'mback'];
    for (const id of ids) {
      const n = [...html.matchAll(new RegExp(`\\bid="${id}"`, 'g'))].length;
      assert.equal(n, 1, `#${id} should appear exactly once in index.html (found ${n})`);
    }
  });
  test('touch buttons carry exactly the data-k set the input code understands', () => {
    const keys = [...html.matchAll(/<button[^>]*\bdata-k="(\w+)"/g)].map(m => m[1]).sort();
    assert.deepEqual(keys, ['brake', 'drift', 'gas', 'left', 'nitro', 'right', 'shiftdn', 'shiftup']);
  });
  test('viewport meta, importmap and module script present', () => {
    assert.match(html, /<meta name="viewport"/); assert.match(html, /"three":\s*"\.\/vendor\/three\.module\.js"/); assert.match(html, /<script type="module" src="\.\/game\.js\?v=\w+"/);
  });
});

let env, g;
before(async () => { env = await startEnv(); g = await openGame(env, { track: 1, size: { width: 1000, height: 560 } }); });
after(async () => { await g.close(); await env.close(); });
beforeEach(() => g.reset());

describe('HUD at runtime', () => {
  test('all HUD elements are in the DOM and populated after a few frames', async () => {
    await g.race(); await g.tick(3);
    const r = await g.ev(() => {
      const ids = ['game', 'info', 'speed', 'mini', 'msg', 'touch', 'tiltbtn', 'autobtn', 'nitro', 'heat', 'warn', 'garage', 'gopts', 'gstats', 'gdone', 'tracks', 'nitrolbl', 'drift', 'wheel', 'fx', 'mp', 'mpname', 'mpcode', 'mpcreate', 'mpjoinbtn', 'mpstart', 'mpleave', 'mptrack', 'mpplayers', 'mppaint', 'mpgarage', 'hamb', 'menu', 'mhome', 'mlocal', 'monline', 'msettings', 'mtilt', 'mauto', 'mplay', 'mback', 'menubtn'];
      const keys = [...document.querySelectorAll('#touch button[data-k]')].map(b => b.dataset.k).sort();
      return { missing: ids.filter(i => !document.getElementById(i)), keys, speed: document.getElementById('speed').textContent, info: document.getElementById('info').textContent, nitroW: document.querySelector('#nitro i').style.width, heatW: document.querySelector('#heat i').style.width, lbl: document.getElementById('nitrolbl').textContent, trackBtns: document.querySelectorAll('#tracks button').length };
    });
    assert.deepEqual(r.missing, []);
    assert.deepEqual(r.keys, ['brake', 'drift', 'gas', 'left', 'nitro', 'right', 'shiftdn', 'shiftup']);
    assert.match(r.speed, /\d+\s*km\/h/); assert.match(r.info, /Lap 1\/3/); assert.match(r.info, /1st of 4|\dth of 4|\d(st|nd|rd|th) of 4/);
    assert.match(r.info, /Green Valley/); assert.equal(r.nitroW, '100%', 'full tank at the start'); assert.equal(r.heatW, '0%'); assert.match(r.lbl, /NITRO/);
    assert.equal(r.trackBtns, 4, 'Valley + garage + online + menu button (one track for now)');
  });
  test('speed readout, nitro bar and burst label follow the game state', async () => {
    await g.race(); await g.place(40, { speed: 20 }); await g.ev(sr => { sr.player.nitro = 0.3; sr.tryBurst(); });
    await g.tick(2);
    const r = await g.ev(() => ({ speed: document.getElementById('speed').textContent, nitro: document.querySelector('#nitro i').style.width, lbl: document.getElementById('nitrolbl').textContent, fx: document.getElementById('fx').style.opacity }));
    assert.match(r.speed, /^\s*\d+/); assert.ok(+r.speed.match(/\d+/)[0] > 50, 'km/h shown: ' + r.speed);
    assert.match(r.lbl, /NITRO BURST [0-5]\.\ds/); assert.equal(r.fx, '0.9');
    assert.ok(parseInt(r.nitro) <= 30);
  });
  test('countdown message shows 3-2-1 then GO!', async () => {
    const seen = [];
    for (let k = 0; k < 70; k++) { await g.tick(1); seen.push(await g.ev(() => document.querySelector('#msg .big')?.textContent || '')); }
    const uniq = [...new Set(seen)].filter(Boolean);
    assert.deepEqual(uniq.slice(0, 4), ['3', '2', '1', 'GO!']);
  });
  test('mini-map canvas is drawn (not blank)', async () => {
    await g.tick(2);
    const nonBlank = await g.ev(() => { const c = document.getElementById('mini'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 0) n++; return n; });
    assert.ok(nonBlank > 1000, 'minimap pixels: ' + nonBlank);
  });
  test('Auto button toggles auto-accelerate: the car moves without holding gas', async () => {
    await g.ev(() => { document.getElementById('touch').style.display = 'flex'; });
    await g.page.click('#autobtn');
    assert.match(await g.ev(() => document.getElementById('autobtn').textContent), /Auto: on/);
    await g.race(); await g.sim(2);
    assert.ok((await g.ev(sr => sr.player.vf)) > 5);
    await g.page.click('#autobtn');      // leave auto off for the following tests
    assert.match(await g.ev(() => document.getElementById('autobtn').textContent), /Auto: off/);
  });
  test('touch buttons drive the car (pointer events on #touch gas/left)', async () => {
    await g.ev(() => { document.getElementById('touch').style.display = 'flex'; });
    await g.race(); await g.place(40, { speed: 0 });
    const box = await g.page.locator('#touch button[data-k=gas]').boundingBox();
    await g.page.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await g.page.mouse.down();
    await g.sim(1.5);
    assert.ok((await g.ev(sr => sr.player.vf)) > 5, 'gas button should accelerate');
    await g.page.mouse.up();
  });
  test('no console errors', () => { noErrors(g, assert); });
});

describe('garage', () => {
  test('toggleGarage(true) pauses the game, shows the panel and freezes time; closing restarts the race', async () => {
    await g.race(); await g.sim(1);
    const before = await g.ev(sr => ({ t: sr.state.raceTime, x: sr.player.x, z: sr.player.z }));
    await g.ev(sr => sr.toggleGarage(true));
    const r = await g.ev(() => ({ paused: window.__sr.state.paused, disp: getComputedStyle(document.getElementById('garage')).display, rows: document.querySelectorAll('#gopts .grow').length, sliders: document.querySelectorAll('#gopts input[type=range]').length, stats: document.querySelectorAll('#gstats .srow').length }));
    assert.equal(r.paused, true); assert.equal(r.disp, 'flex'); assert.equal(r.sliders, 6); assert.equal(r.stats, 6); assert.ok(r.rows >= 8);
    await g.down('ArrowUp'); await g.sim(2);
    const during = await g.ev(sr => ({ t: sr.state.raceTime, x: sr.player.x, z: sr.player.z }));
    assert.deepEqual(during, before, 'nothing moves while paused');
    await g.up('ArrowUp');
    await g.page.click('#gdone');
    const after = await g.ev(() => ({ paused: window.__sr.state.paused, mode: window.__sr.state.mode, disp: getComputedStyle(document.getElementById('garage')).display, lap: window.__sr.player.lap, t: window.__sr.state.raceTime }));
    assert.deepEqual(after, { paused: false, mode: 'countdown', disp: 'none', lap: 0, t: 0 });
  });
  test('G key toggles, Escape closes; cannot open while loading', async () => {
    await g.page.keyboard.press('KeyG'); assert.equal(await g.ev(sr => sr.state.paused), true);
    await g.page.keyboard.press('KeyG'); assert.equal(await g.ev(sr => sr.state.paused), false);
    await g.page.keyboard.press('KeyG'); await g.page.keyboard.press('Escape'); assert.equal(await g.ev(sr => sr.state.paused), false);
    await g.page.click('#hamb'); await g.page.click('#tracks button[data-garage]'); assert.equal(await g.ev(sr => sr.state.paused), true);
    await g.page.keyboard.press('Escape');
  });
  test('moving a slider updates build, the % label, the stats panel and localStorage sr:build2', async () => {
    await g.ev(sr => sr.toggleGarage(true));
    const stat0 = await g.ev(() => document.getElementById('gstats').textContent);
    await g.ev(() => { const inp = document.querySelectorAll('#gopts input[type=range]')[0]; inp.value = 90; inp.dispatchEvent(new Event('input', { bubbles: true })); });
    const r = await g.ev(sr => ({ wing: sr.build.wing, saved: JSON.parse(localStorage.getItem('sr:build2')), label: document.querySelector('#gopts .grow:nth-child(2) em').textContent, stats: document.getElementById('gstats').textContent }));
    assert.equal(r.wing, 0.9); assert.equal(r.saved.wing, 0.9); assert.equal(r.label, '90%'); assert.notEqual(r.stats, stat0, 'stats should be recomputed');
    // each slider maps to its build key
    const keys = await g.ev(sr => { const out = {}; const inputs = [...document.querySelectorAll('#gopts input[type=range]')]; ['wing', 'ride', 'gearing', 'tyre', 'diff', 'boost'].forEach((k, i) => { inputs[i].value = 10 + i * 10; inputs[i].dispatchEvent(new Event('input', { bubbles: true })); out[k] = sr.build[k]; }); return out; });
    assert.deepEqual(keys, { wing: 0.1, ride: 0.2, gearing: 0.3, tyre: 0.4, diff: 0.5, boost: 0.6 });
  });
  test('gearbox buttons switch the gearbox, persist it, reset the gear and set the body.manual class', async () => {
    await g.ev(sr => { sr.player.gear = 4; sr.toggleGarage(true); });
    await g.page.click('#gopts .gbtns .opt:nth-child(1)');        // Manual
    let r = await g.ev(sr => ({ gb: sr.build.gearbox, gear: sr.player.gear, saved: JSON.parse(localStorage.getItem('sr:build2')).gearbox, manual: document.body.classList.contains('manual') }));
    assert.deepEqual(r, { gb: 'manual', gear: 1, saved: 'manual', manual: true });
    await g.page.click('#gopts .gbtns .opt:nth-child(3)');        // CVT
    r = await g.ev(sr => ({ gb: sr.build.gearbox, manual: document.body.classList.contains('manual') }));
    assert.deepEqual(r, { gb: 'cvt', manual: false });
  });
  test('paint swatch recolours the player car; wing slider hides/shows the wing meshes', async () => {
    await g.ev(sr => sr.toggleGarage(true));
    await g.page.click('#gopts .sw:not(.acc):nth-of-type(2)');
    const r = await g.ev(sr => ({ paint: sr.build.paint, hex: sr.player.mesh.paint[0].color.getHexString() }));
    assert.equal(r.paint, 1); assert.equal(r.hex, '1e6bff');
    const vis = async v => { await g.ev((sr, v) => { const inp = document.querySelectorAll('#gopts input[type=range]')[0]; inp.value = v; inp.dispatchEvent(new Event('input', { bubbles: true })); }, v); return g.ev(sr => { const o = {}; sr.player.mesh.inner.traverse(n => { if (/^wing/.test(n.name)) o[n.name] = n.visible; }); return { wings: o, kit: sr.player.mesh.kit2.visible }; }); };
    let w = await vis(5); assert.ok(Object.values(w.wings).length === 3 && Object.values(w.wings).every(v => v === false), 'wing hidden when angle <= 0.1'); assert.equal(w.kit, false);
    w = await vis(50); assert.ok(Object.values(w.wings).every(v => v === true)); assert.equal(w.kit, false);
    w = await vis(80); assert.equal(w.kit, true, 'race kit visible above 0.65');
  });
  test('"Reset all" restores the default build', async () => {
    await g.reset({ build: { wing: 0.9, gearbox: 'manual', paint: 3 } });
    await g.ev(sr => sr.toggleGarage(true));
    await g.page.click('#gopts .grow:last-child .opt');
    const b = await g.ev(sr => ({ ...sr.build }));
    assert.deepEqual(b, DEFAULT_BUILD);
  });
  test('build persists across reloads (localStorage sr:build2 is read on boot)', async () => {
    const g2 = await openGame(env, { track: 1, seed: { 'sr:build2': { gearbox: 'cvt', wing: 0.77, boost: 0.5, paint: 2 } } });
    try { assert.deepEqual(await g2.ev(sr => ({ gb: sr.build.gearbox, wing: sr.build.wing, boost: sr.build.boost, paint: sr.build.paint, ride: sr.build.ride })), { gb: 'cvt', wing: 0.77, boost: 0.5, paint: 2, ride: 0.5 }); noErrors(g2, assert); } finally { await g2.close(); }
  });
  test('out-of-range values in storage are clamped to 0..1', async () => {
    const g2 = await openGame(env, { track: 1, seed: { 'sr:build2': { wing: 7, ride: -3, tyre: 0.4 } } });
    try { const b = await g2.ev(sr => ({ ...sr.build })); assert.equal(b.wing, 1); assert.equal(b.ride, 0); assert.equal(b.tyre, 0.4); } finally { await g2.close(); }
  });
  test('corrupt stored build (non-numeric slider) falls back to a finite value', async () => {
    const g2 = await openGame(env, { track: 1, seed: { 'sr:build2': { wing: 'abc' } } });
    try { const w = await g2.ev(sr => sr.build.wing); assert.ok(Number.isFinite(w), 'wing=' + w); } finally { await g2.close(); }
  });
  test('unknown stored gearbox value falls back to a valid gearbox', async () => {
    const g2 = await openGame(env, { track: 1, seed: { 'sr:build2': { gearbox: 'bogus' } } });
    try { const ok = await g2.ev(sr => { try { sr.toggleGarage(true); } catch { return false; } return ['manual', 'auto', 'cvt'].includes(sr.build.gearbox); }); assert.ok(ok); } finally { await g2.close(); }
  });
  test('the ghost car is gone: an old saved ghost lap is deleted, and no see-through car is ever shown', async () => {
    const g2 = await openGame(env, { track: 1, seed: { 'sr:ghost:0': { t: 50, f: [0, 0, 0, 1, 1, 0] } } });
    try {
      await g2.race(); await g2.ev(sr => { sr.player.started = true; }); await g2.sim(0.5);
      assert.equal(await g2.ev(() => localStorage.getItem('sr:ghost:0')), null, 'old ghost save removed');
      const seeThrough = await g2.ev(sr => { let n = 0; sr.player.mesh.parent.traverse(o => { if (o.isMesh && o.visible && o.material.transparent && o.material.opacity < 0.5 && o.material.color && o.material.color.getHex() === 0x7fdcff) n++; }); return n; });
      assert.equal(seeThrough, 0, 'no ghost car in the scene');
      noErrors(g2, assert);
    } finally { await g2.close(); }
  });
  test('no console errors from the garage', () => { noErrors(g, assert); });
});

test('☰ button: tracks / garage / online / menu are hidden in one drop-down, which closes after a choice or a tap elsewhere', async () => {
  const g2 = await openGame(env, { track: 1, size: { width: 800, height: 450 } });
  try {
    const vis = () => g2.ev(() => getComputedStyle(document.getElementById('tracks')).display);
    assert.equal(await vis(), 'none', 'no button bar across the screen');
    const hb = await g2.page.locator('#hamb').boundingBox(); assert.ok(hb.x < 40 && hb.y < 40, 'top-left corner');
    await g2.page.click('#hamb'); assert.equal(await vis(), 'flex');
    await g2.page.click('#tracks button:nth-child(1)'); assert.equal(await vis(), 'none', 'closes after picking');
    assert.deepEqual(await g2.ev(sr => [sr.track.idx, sr.state.mode]), [0, 'countdown']);
    await g2.page.click('#hamb'); await g2.page.mouse.click(600, 300); assert.equal(await vis(), 'none', 'tap elsewhere closes it');
    // HUD gauges are small: they do not cover the road
    const n = await g2.page.locator('#nitro').boundingBox(), h = await g2.page.locator('#heat').boundingBox();
    assert.ok(n.width <= 180 && n.height <= 10 && h.height <= 6 && h.y + h.height < 45, JSON.stringify({ n, h }));
    noErrors(g2, assert);
  } finally { await g2.close(); }
});
