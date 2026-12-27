// Preview 202 menus: what a player sees first, creating / joining a room, invite links, settings, loading, keys.
import { it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame } from './helpers.mjs';
let env; before(async () => { env = await startEnv(); }); after(() => env.close());
const PHONE = { menu: true, mobile: true, size: { width: 780, height: 360 } }, LAPTOP = { menu: true, size: { width: 1280, height: 720 } };
const ready = g => g.page.waitForSelector('#title.ready', { state: 'attached', timeout: 60000 });
const visible = (g, sel) => g.ev((sr, s) => [...document.querySelectorAll(s)].filter(e => e.offsetParent !== null || getComputedStyle(e).position === 'fixed' && getComputedStyle(e).display !== 'none').map(e => e.id || e.dataset.set || e.textContent.trim()), sel);
// nothing cut off: every button of a panel lies inside the window (a panel that scrolls on purpose is given in `scroll`)
const outside = (g, sel) => g.ev((sr, s) => [...document.querySelectorAll(s)].filter(e => e.offsetParent).filter(e => { const r = e.getBoundingClientRect(); return r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1; }).map(e => e.id || e.textContent), sel);

for (const [name, opts, ctl] of [['phone', PHONE, ['tilt', 'auto', 'drive']], ['laptop', LAPTOP, ['auto', 'drive']]]) it(`${name}: steering and accelerate choices are on the home screen and in every step to a race`, async () => {
  const g = await openGame(env, opts); await ready(g); await g.ev(() => document.getElementById('title').click());
  assert.deepEqual(await visible(g, '#mhome .srow'), ctl); assert.deepEqual(await outside(g, '#mhome button, #mhome .logo'), []);
  await g.ev(() => document.querySelector('#mhome [data-set=auto] button[data-v=true]').click());
  assert.equal(await g.ev(() => JSON.parse(localStorage.getItem('sr:settings')).auto), true);
  await g.ev(() => document.getElementById('monline').click());
  assert.deepEqual(await visible(g, '#mp input, #mp .go'), ['mpgocreate', 'mpgojoin'], 'first only: create or join');
  await g.ev(() => document.getElementById('mpgojoin').click()); assert.deepEqual(await visible(g, '#mp input, #mp .go'), ['mpname', 'mpcode', 'mpjoinbtn']);
  await g.ev(() => document.getElementById('mpstepback').click()); await g.ev(() => document.getElementById('mpgocreate').click());
  assert.deepEqual(await visible(g, '#mp input, #mp .go'), ['mpname', 'mpnewcode', 'mpcreate']); assert.deepEqual(await visible(g, '#mp .srow'), ctl); assert.deepEqual(await outside(g, '#mp button, #mp input'), []);
  assert.equal(await g.ev(() => document.querySelector('#mp [data-set=auto] button[data-v=true]').classList.contains('on')), true, 'the same choice everywhere');
  assert.deepEqual(g.errors.filter(e => !/room\//.test(e)), []); await g.close();
});
it('ON1: an invite link asks for the name only', async () => {
  const g = await openGame(env, { ...PHONE, query: 'room=OFFICE' }); await ready(g);
  await g.page.waitForFunction(() => getComputedStyle(document.getElementById('mp')).display !== 'none');
  assert.deepEqual(await visible(g, '#mp input, #mp .go'), ['mpname', 'mpjoinbtn']); assert.equal(await g.ev(() => document.getElementById('mpinvcode').textContent), 'OFFICE'); assert.deepEqual(await outside(g, '#mp button, #mp input'), []); await g.close();
});
it('settings: six groups, every row works, kept after a reload, Esc closes, a race waits behind them', async () => {
  const g = await openGame(env, { size: { width: 1280, height: 720 } }); await g.race();
  await g.ev(() => { document.getElementById('hamb').click(); document.getElementById('hsettings').click(); });
  assert.deepEqual(await g.ev(() => [...document.querySelectorAll('#stabs button')].map(b => b.textContent)), ['Controls', 'Keys', 'Race', 'Sound', 'Display', 'Bug or idea']);
  const t0 = await g.ev(sr => sr.state.raceTime); await g.sim(1); assert.equal(await g.ev(sr => sr.state.raceTime), t0, 'the race waits');
  const bad = await g.ev(async sr => { const bad = []; for (const t of document.querySelectorAll('#stabs button')) { t.click(); for (const id of [...document.querySelectorAll('#srows .srow')].map(r => r.dataset.set)) { if (id === 'reset' || /^key(_|reset)/.test(id)) continue; const n = document.querySelectorAll(`#srows [data-set=${id}] button`).length; for (let k = n - 1; k >= 0; k--) { const b = document.querySelectorAll(`#srows [data-set=${id}] button`)[k]; if (b.disabled) continue; b.click(); await 0; await 0; if (!b.classList.contains('on')) bad.push(id + ':' + b.dataset.v); } } } return bad; });
  assert.deepEqual(bad, []);
  await g.ev(sr => { sr.UI.choose('sound', false); sr.UI.choose('unit', 'mph'); }); assert.deepEqual(await g.ev(() => { const s = JSON.parse(localStorage.getItem('sr:settings')); return [s.sound, s.unit]; }), [false, 'mph']);
  await g.page.keyboard.press('Escape'); assert.equal(await g.ev(() => document.getElementById('settings').hidden), true); await g.sim(1); assert.ok(await g.ev(sr => sr.state.raceTime) > t0, 'and goes on'); assert.deepEqual(g.errors, []); await g.close();
});
it('loading: starts with 4 cars, the other 12 follow; picking a car that is still on its way shows it when it is here', async () => {
  const g = await openGame(env, { ...LAPTOP, initScripts: [[() => { const f = window.fetch; window.fetch = (u, o) => new Promise(r => setTimeout(r, /car[^/]*\.glb/.test(String(u && u.url || u)) ? 1500 : 0)).then(() => f(u, o)); }, null]] });
  await ready(g); const left = await g.ev(sr => sr.carsLeft()); assert.ok(left >= 10, 'left ' + left);
  await g.ev(() => { document.getElementById('title').click(); document.getElementById('mlocal').click(); });
  const want = await g.ev(sr => { let i = 0; while (sr.models[i]) i++; sr.pickCar(0, i); return i; }); assert.notEqual(await g.ev(sr => sr.build.car), want);
  await g.page.waitForFunction(i => window.__sr.build.car === i, want, { polling: 100, timeout: 30000 }); assert.deepEqual(g.errors, []); await g.close();
});
it('UI2: own keys: click, press, saved after a reload; a used key changes places; fixed keys are refused; Space can be set; reset', async () => {
  let g = await openGame(env, { size: { width: 1280, height: 720 } }); const btn = (a, i) => `#srows [data-set=key_${a}] button:nth-child(${i + 1})`, txt = (a, i) => g.page.textContent(btn(a, i)), note = a => g.page.textContent(`#srows [data-set=key_${a}] small`);
  const open = async () => { await g.ev(sr => sr.UI.openSettings('Keys')); }; const set = async (a, i, k) => { await g.page.click(btn(a, i)); assert.equal(await txt(a, i), 'Press a key'); await g.page.keyboard.press(k); };
  await open(); if (process.env.SHOT) await g.page.screenshot({ path: process.env.SHOT });
  await set('left', 0, 'KeyJ'); assert.equal(await txt('left', 0), 'J');
  await set('cam', 0, 'Space'); await g.page.waitForTimeout(100); assert.equal(await txt('cam', 0), 'Space'); await set('drift', 0, 'KeyZ'); assert.equal(await txt('drift', 0), 'Z'); assert.equal(await txt('nitro', 0), 'Shift'); assert.match(await note('drift'), /changed places/);
  await set('gas', 1, 'KeyP'); assert.equal(await txt('gas', 1), 'W'); assert.match(await note('gas'), /pauses/);
  await g.page.click(btn('gas', 0)); await g.page.keyboard.press('Escape'); assert.equal(await txt('gas', 0), '\u2191'); assert.equal(await g.ev(() => document.getElementById('settings').hidden), false, 'Esc only ends the waiting');
  const saved = await g.ev(() => Object.fromEntries(Object.keys(localStorage).filter(k => /settings/.test(k)).map(k => [k, JSON.parse(localStorage.getItem(k))]))); await g.close(); g = await openGame(env, { size: { width: 1280, height: 720 }, seed: saved }); await open(); assert.equal(await txt('left', 0), 'J'); assert.equal(await txt('nitro', 0), 'Shift'); await g.ev(sr => sr.UI.closeSettings());
  await g.race(); await g.place(20, { speed: 40 }); await g.down('ArrowUp'); await g.down('KeyJ'); await g.down('KeyZ'); await g.sim(0.5); const r = await g.ev(sr => ({ s: sr.player.steer, d: sr.player.driftAmt })); assert.ok(r.s > 0.3 && r.d > 0.5, JSON.stringify(r)); await g.releaseAll();
  await g.down('ArrowLeft'); await g.sim(0.4); assert.ok(Math.abs(await g.ev(sr => sr.player.steer)) < 0.05, 'the old key is free'); await g.releaseAll();
  await open(); await g.page.click('#srows [data-set=keyreset] button'); assert.equal(await txt('left', 0), '\u2190'); assert.equal(await txt('drift', 0), 'Shift'); assert.deepEqual(g.errors, []); await g.close();
});
it('drift: X does the same as Shift', async () => {
  const g = await openGame(env, { size: { width: 640, height: 360 } }); const turn = async (steer, key) => { await g.ev(sr => sr.resetRace(0)); await g.race(); await g.place(20, { speed: 40 }); await g.down('ArrowUp'); await g.down(steer); await g.down(key); const h = await g.ev(sr => sr.player.h); await g.sim(0.7); const d = await g.ev(sr => sr.player.h) - h; await g.releaseAll(); return d; };
  const l = await turn('ArrowLeft', 'KeyX'), l2 = await turn('ArrowLeft', 'ShiftLeft'), r = await turn('ArrowRight', 'KeyX'); console.log('DRIFT left X / left Shift / right X', l, l2, r);
  assert.ok(Math.abs(l - l2) < 0.03); assert.ok(l * r < 0 && Math.abs(Math.abs(l) - Math.abs(r)) < 0.12 * Math.abs(l), 'left and right turn the same'); await g.close();
});
it('RA2: finish card: place, podium, three numbers and three buttons, no race display behind it, no emoji', async () => {
  for (const size of [{ width: 1366, height: 768 }, { width: 667, height: 320 }]) {
    const g = await openGame(env, { size, mobile: size.width < 700 }); await g.race(); await g.ev(sr => { sr.player.topSpd = 70; sr.resultsWith(3, 1); });
    const c = await g.ev(() => ({ text: document.querySelector('#msg .card').innerText, nums: document.querySelectorAll('#msg .nums dd').length, btns: [...document.querySelectorAll('#msg .btns button')].map(b => b.textContent), hud: [...document.querySelectorAll('.hud, #mini')].filter(e => e.offsetParent !== null || getComputedStyle(e).display !== 'none').map(e => e.id) }));
    assert.equal(c.nums, 3); assert.equal(c.btns.length, 3); assert.match(c.btns[0], /^Next track: /); assert.deepEqual(c.btns.slice(1), ['Race again', 'Main menu']); assert.deepEqual(c.hud, []);
    assert.doesNotMatch(c.text, /\p{Extended_Pictographic}|·/u); assert.deepEqual(await outside(g, '#msg button, #msg dd, #msg .big'), []);
    await g.ev(() => document.getElementById('retry').click()); assert.equal(await g.ev(sr => sr.state.mode), 'countdown'); assert.deepEqual(g.errors, []); await g.close();
  }
});
it('RA1: the countdown waits for the loading screen, and the browser tab keeps its name in a race', async () => {
  const g = await openGame(env, { size: { width: 1280, height: 720 } }); const name = await g.ev(() => document.title);
  await g.ev(sr => { sr.resetRace(0); document.getElementById('loader').hidden = false; }); await g.sim(6); assert.equal(await g.ev(sr => sr.state.mode), 'countdown');
  await g.ev(() => { document.getElementById('loader').hidden = true; }); await g.sim(4); assert.equal(await g.ev(sr => sr.state.mode), 'racing'); assert.equal(await g.ev(() => document.title), name); await g.close();
});
it('nitro: the label keeps its text and the bars move without a new layout (both froze the first nitro for 0.7 s)', async () => {
  const g = await openGame(env, { size: { width: 1280, height: 720 } }); await g.race(); await g.sim(0.2); const read = () => g.ev(() => ({ label: document.getElementById('nitrolbl').textContent, w: document.querySelector('#nitro i').style.width, t: document.querySelector('#nitro i').style.transform, fx: document.getElementById('fx').style.opacity }));
  const a = await read(); await g.ev(sr => { sr.player.nitro = 0.6; sr.tryBurst(); }); await g.sim(0.5); const c = await read();
  assert.equal(a.label, c.label); assert.equal(c.w, ''); assert.match(c.t, /^scaleX\(0\.\d+\)$/); assert.equal(c.fx, '0.9'); await g.close();
});
it('nothing piles up while the game waits: pause, help and garage start no new sounds frame after frame', async () => {
  const count = () => { window.__snd = 0; const P = BaseAudioContext.prototype; for (const f of ['createOscillator', 'createBufferSource', 'createGain']) { const o = P[f]; P[f] = function () { window.__snd++; return o.call(this); }; } };
  const g = await openGame(env, { initScripts: [[count, null]] }), made = {}; await g.page.keyboard.press('KeyL'); await g.race();
  const frames = async n => { await g.tick(5); const a = await g.ev(() => window.__snd); await g.tick(60); made[n] = await g.ev(() => window.__snd) - a; };
  assert.ok(await g.ev(() => window.__snd) > 0, 'the counter works');
  await g.page.keyboard.press('KeyP'); await frames('pause'); await g.page.keyboard.press('KeyP'); await g.page.keyboard.press('KeyH'); await frames('help'); await g.page.keyboard.press('KeyH'); await g.page.keyboard.press('KeyG'); await frames('garage');
  console.log('SOUNDS in 60 frames', JSON.stringify(made)); for (const k in made) assert.ok(made[k] < 40, k + ' ' + made[k]); await g.close();   // (it was about 800 in the pause)
});
// (preview 204) a phone in Chrome with the address bar showing: only about 280-340 px high. Nothing under the edge, and a finger can scroll what is longer.
for (const [w, h] of [[792, 300], [740, 280], [880, 340]]) it(`phone with the address bar, ${w}x${h}: every option on every menu screen can be reached`, async () => {
  const g = await openGame(env, { menu: true, mobile: true, size: { width: w, height: h } }); await ready(g); const click = s => g.ev((sr, s) => document.querySelector(s).click(), s), cut = async (name, sel) => assert.deepEqual(await outside(g, sel), [], name);
  await click('#title'); await cut('home', '#mhome button, #mhome .logo'); await click('#mlocal'); await click('#gdone'); await cut('tracks', '#mtracks button'); await click('#mtrkback');
  const cdp = await g.page.context().newCDPSession(g.page), swipe = async (x, y, dx, dy) => { const t = (type, i) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: x + dx * i / 10, y: y + dy * i / 10 }] }); await t('touchStart', 0); for (let i = 1; i <= 10; i++) { await t('touchMove', i); await g.page.waitForTimeout(16); } await t('touchEnd'); };
  await g.page.waitForTimeout(300); await swipe(w * .6, h * .8, -w * .5, 0); await g.page.waitForFunction(() => document.getElementById('gopts').scrollLeft > 50 || [...document.querySelectorAll('#gopts *')].some(e => e.scrollLeft > 50), null, { timeout: 5000 });
  await g.ev(sr => sr.openMenu()); await click('#msetbtn'); await g.page.waitForTimeout(200); await swipe(w * .5, h * .85, 0, -h * .6); await g.page.waitForFunction(() => document.getElementById('srows').scrollTop > 20, null, { timeout: 5000 }); await click('#sclose');
  await click('#monline'); await cut('online', '#mp button'); await click('#mpgocreate'); await cut('create a room', '#mp button, #mp input'); await g.close();
});
it('phone: the first tap asks for full screen once, a laptop never', async () => {
  for (const [opts, n] of [[PHONE, 1], [LAPTOP, 0]]) { const g = await openGame(env, opts); await ready(g); await g.ev(() => { window.__fs = 0; Element.prototype.requestFullscreen = () => { window.__fs++; return Promise.reject(new Error('off')); }; document.getElementById('title').click(); document.getElementById('msetbtn').click(); }); assert.equal(await g.ev(() => window.__fs), n); await g.close(); }
});
