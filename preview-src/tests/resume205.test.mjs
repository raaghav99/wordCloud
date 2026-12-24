// Preview 205: a reload brings the player back to the same screen, or into the same race (paused). A new visit starts at the title.
import { it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame, noErrors } from './helpers.mjs';
let env, g; before(async () => { env = await startEnv(); g = await openGame(env, {}); }); after(() => env.close());
const click = s => g.ev((_, s) => document.querySelector(s).click(), s);
const reload = async () => { await g.page.reload(); await g.page.waitForFunction(() => window.__sr && __sr.state.mode !== 'loading', null, { polling: 100, timeout: 60000 }); await new Promise(r => setTimeout(r, 300)); await g.sim(0.5); };
const at = () => g.ev(sr => { const v = i => { const e = document.getElementById(i); return getComputedStyle(e).display !== 'none' && !e.hidden; }, p = sr.player; return { title: v('title'), home: v('menu') && v('mhome'), tracks: v('menu') && v('mtracks'), garage: v('garage'), pause: v('pausebox'), mode: sr.state.mode, track: sr.track.idx, on: [...document.querySelectorAll('.trk')].findIndex(b => b.classList.contains('on')), lap: p.lap, prog: p.prog, nitro: p.nitro, dmg: p.damage, best: p.best, kmh: Math.hypot(p.vx, p.vz) * 3.6, t: sr.state.raceClock, laps: document.querySelector('#plaps .on')?.textContent, riv: sr.ais.map(a => [a.car, a.prog]), car: sr.build.car, note: document.querySelector('#pinfo').textContent, top: p.flowTop, nolimit: sr.NOLIM }; });
it('start menu, garage and track screen with the chosen track', async () => {
  await g.ev(sr => sr.openMenu()); await reload(); let r = await at(); assert.ok(!r.title && r.home, JSON.stringify(r));
  await click('#mnolimit'); await reload(); r = await at(); assert.ok(r.garage && !r.title, JSON.stringify(r)); await click('#gdone'); await click('#mtrklist button:nth-child(6)'); await reload(); r = await at(); assert.ok(r.tracks && r.on === 5, JSON.stringify(r)); assert.match(await g.ev(() => document.querySelector('#mtracks h2').textContent), /No limit/);
});
it('RA4: a race waits, paused, just as it was: lap, place, time, rivals, nitro, engine, earned top speed', async () => {
  await g.ev(sr => { sr.UI.choose('laps', 5); document.querySelector('#mtrklist button:nth-child(6)').click(); document.querySelector('#mgo').click(); }); for (let i = 0; i < 200 && await g.ev(sr => sr.state.mode) !== 'racing'; i++) { await g.sim(0.25); await new Promise(r => setTimeout(r, 40)); } await g.sim(5); await g.place(60, { speed: 40 }); await g.ev(sr => Object.assign(sr.player, { lap: 2, prog: 2 * sr.N + 60, started: true, nitro: 0.4, damage: 0.1, best: 61.5, flowTop: 111 }));
  const a = await at(); await reload(); const b = await at(), s = JSON.stringify([a, b]); assert.ok(b.pause && !b.title && b.mode === 'racing' && b.track === 7 && b.lap === 2 && b.best === 61.5 && b.nolimit, s); assert.match(b.note, /lap 3 of 5.*Welcome back/);
  assert.ok(Math.abs(b.prog - a.prog) < 6 && Math.abs(b.t - a.t) < 0.6 && Math.abs(b.nitro - 0.4) < 0.05 && Math.abs(b.dmg - 0.1) < 0.02 && b.top > 110 && b.kmh > 100, s); b.riv.forEach(([c, p], k) => assert.ok(c === a.riv[k][0] && Math.abs(p - a.riv[k][1]) < 8, s));
  await g.sim(2); assert.equal((await at()).t, b.t, 'it waits'); await click('#presume'); await g.sim(1); assert.ok((await at()).t > b.t + 0.5, 'it goes on');
});
it('damaged or old notes, and a new visit, start at the title', async () => {
  for (const v of ['{broken', JSON.stringify({ v: 1, at: 5, page: 'race' }), JSON.stringify({ v: 1, at: Date.now(), page: 'race', race: { track: 99 } })]) { await g.ev(sr => sr.openMenu()); await g.page.addInitScript(v => { if (!window.__once) { window.__once = 1; sessionStorage.setItem('sr:here', v); } }, v); await reload(); const r = await at(); assert.ok(r.mode === 'menu' && !r.pause, v + JSON.stringify(r)); }
  assert.deepEqual(g.errors.filter(e => !/^requestfailed: (.*\.glb|blob:)/.test(e)), []);   // (a car or its picture still on its way when the page reloads is cut off: that is no error)
  const n = await openGame(env, { menu: true }); await n.page.waitForSelector('#title.ready', { state: 'attached', timeout: 60000 }); assert.equal(await n.ev(() => document.getElementById('title').hidden), false); await n.close();
});
