// Preview 205: No limit on the start menu, and the keyboard picture before the first races on a computer.
import { it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame, noErrors } from './helpers.mjs';
let env, g; before(async () => { env = await startEnv(); g = await openGame(env, {}); await settled(); }); after(() => env.close());
// openGame presses Start race: on a busy computer that start is still under way behind the loading screen (a player cannot click then), and it would close a menu opened now
const settled = async () => { for (let i = 0; i < 200 && await g.ev(sr => sr.state.mode !== 'countdown' && sr.state.mode !== 'racing' || !document.querySelector('#loader').hidden); i++) { await g.sim(0.05); await new Promise(r => setTimeout(r, 60)); } };
const click = s => g.ev((_, s) => document.querySelector(s).click(), s), menu = () => g.ev(sr => sr.openMenu());
const race = async () => { await g.ev(() => { document.querySelector('#gdone').click(); document.querySelector('#mtrklist button').click(); document.querySelector('#mgo').click(); }); for (let i = 0; i < 80 && await g.ev(sr => sr.state.mode !== 'countdown' || !document.querySelector('#loader').hidden); i++) { await g.sim(0.1); await new Promise(r => setTimeout(r, 60)); } };
const see = () => g.ev(sr => { const k = document.querySelector('#kbd'), key = c => k && k.querySelector(`[data-code=${c}]`)?.className; return { mode: sr.state.mode, count: sr.state.countdown, kbd: !!k, say: k && k.querySelector('.kbsay')?.textContent, z: key('KeyZ'), shift: key('ShiftLeft'), up: key('ArrowUp'), g: key('KeyG'), nolimit: sr.NOLIM, load: !document.querySelector('#loader').hidden, paused: sr.state.paused, pb: getComputedStyle(document.querySelector('#pausebox')).display, clock: +sr.state.clock.toFixed(2), go: +sr.state.goClock.toFixed(2) }; });
it('No limit on the start menu starts that mode, Race starts the normal one', async () => {
  await g.ev(() => localStorage.setItem('sr:kbd', '3')); await menu(); await click('#mnolimit'); await click('#gdone'); assert.match(await g.ev(() => document.querySelector('#mtracks h2').textContent), /No limit/); await menu(); await click('#mnolimit'); await race(); let r = await see(); assert.ok(r.nolimit && !r.kbd, JSON.stringify(r));
  await menu(); await click('#mlocal'); await race(); r = await see(); assert.equal(r.nolimit, false);
});
it('the very first race waits for a key and shows where the keys are; later only the picture; then nothing', async () => {
  await g.ev(() => localStorage.removeItem('sr:kbd')); await menu(); await click('#mlocal'); await race(); await g.sim(5); let r = await see();
  assert.ok(r.mode === 'countdown' && r.kbd && /any key/.test(r.say), JSON.stringify(r)); assert.ok(/nitro/.test(r.z) && /drift/.test(r.shift) && /gas/.test(r.up) && r.g === 'k', JSON.stringify(r));
  await g.ev(() => { for (const t of ['keydown', 'keyup']) dispatchEvent(new KeyboardEvent(t, { code: 'KeyW', key: 'w' })); }); await g.sim(1); r = await see(); assert.ok(r.kbd && !r.say && r.count < 2.5, JSON.stringify(r)); for (let i = 0; i < 80 && (await see()).mode !== 'racing'; i++) await g.sim(0.05); r = await see(); assert.ok(r.mode === 'racing' && !r.kbd, 'the keyboard is gone at GO ' + JSON.stringify(r));
  await menu(); assert.equal((await see()).kbd, false); await click('#mlocal'); await race(); await g.sim(1); r = await see(); assert.ok(r.kbd && !r.say && r.count < 2.9, JSON.stringify(r));
  for (let i = 0; i < 2; i++) { await menu(); await click('#mlocal'); await race(); } assert.equal((await see()).kbd, false);
});
it('RA1: a track is chosen first and the race starts with the button; the choice stays when an option changes', async () => {
  await g.ev(() => localStorage.setItem('sr:kbd', '3')); await menu(); await click('#mlocal'); await click('#gdone'); const at = () => g.ev(sr => [sr.state.mode, [...document.querySelectorAll('#mtrklist .trk')].findIndex(b => b.classList.contains('on')), document.querySelectorAll('#mtrklist .on').length, document.querySelector('#mgo small').textContent]);
  let r = await at(); assert.ok(r[1] >= 0 && r[2] === 1, r.join()); await click('#mtrklist button:nth-child(5)'); await click('#mrace [data-set=nolimit] button[data-v=true]'); r = await at(); assert.ok(r[0] !== 'countdown' && r[1] === 4 && r[2] === 1 && /Daytona/.test(r[3]), r.join());
  await click('#mgo'); await g.page.waitForFunction(() => __sr.track.idx === 6 && __sr.state.mode === 'countdown', null, { polling: 100, timeout: 30000 });
});
it('nobody has to press anything: after 15 seconds it starts', async () => { await g.ev(() => localStorage.removeItem('sr:kbd')); await menu(); await click('#mlocal'); await race(); await g.sim(20); assert.equal((await see()).mode, 'racing'); });
it('the picture follows the player\'s own keys, also in How to play', async () => {
  await g.ev(sr => { sr.setBind('nitro', 0, 'KeyJ'); localStorage.removeItem('sr:kbd'); }); await menu(); await click('#mlocal'); await race(); const r = await g.ev(() => [...document.querySelectorAll('#kbd .nitro')].map(k => k.dataset.code)); assert.ok(r.includes('KeyJ') && !r.includes('KeyZ'), r.join());
  assert.ok(await g.ev(() => document.querySelectorAll('#helpbox .kb .k').length > 30)); noErrors(g, assert);
});
it('UI1: Start race is a normal button on every screen: it covers nothing and is never stretched (it once filled the middle of a phone)', async () => {
  for (const [w, h, mobile] of [[792, 300, true], [844, 390, true], [780, 360, true], [800, 364, true], [915, 412, true], [667, 320, true], [640, 360, true], [1280, 600, false], [1600, 731, false]]) {
    const p = await openGame(env, { menu: true, mobile, size: { width: w, height: h } }); await p.page.waitForSelector('#title.ready', { state: 'attached', timeout: 60000 });
    const r = await p.ev(() => { for (const i of ['title', 'mlocal', 'gdone']) document.getElementById(i).click(); const box = e => e.getBoundingClientRect(), g = box(document.getElementById('mgo')); return { h: Math.round(g.height), low: Math.round(g.bottom - innerHeight), over: [...document.querySelectorAll('#mtracks button:not(#mgo), #mtracks h2, #mtracks .stxt span')].filter(e => e.offsetParent).filter(e => { const b = box(e); return b.width && b.left < g.right - 1 && b.right > g.left + 1 && b.top < g.bottom - 1 && b.bottom > g.top + 1; }).map(e => e.textContent.trim()) }; });
    assert.ok(r.h >= 34 && r.h < 76 && r.low <= 0 && (innerSmall(h) ? !r.over.length : true), `${w}x${h} ${JSON.stringify(r)}`); await p.close();
  }
});
const innerSmall = h => h < 460 || h > 700;   // (between those the button may float over a list that scrolls)
