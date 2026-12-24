// Preview 205: laps and track from the menu inside a race; the graphics level that picks itself.
import { it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame, noErrors } from './helpers.mjs';
let env; before(async () => { env = await startEnv(); }); after(() => env.close());
const click = (g, s) => g.ev((sr, s) => document.querySelector(s).click(), s), shown = (g, s) => g.ev((sr, s) => getComputedStyle(document.querySelector(s)).display !== 'none', s);
const race = async opts => { const g = await openGame(env, { menu: true, size: { width: 792, height: 300 }, ...opts }); await g.page.waitForSelector('#title.ready', { state: 'attached', timeout: 60000 }); await click(g, '#title'); await g.ev(sr => { sr.resetRace(0); document.getElementById('menu').style.display = 'none'; document.body.classList.remove('menu'); sr.state.mode = 'racing'; }); return g; };
const pause = async g => { await click(g, '#hamb'); await click(g, '#hrace'); await g.page.waitForFunction(() => getComputedStyle(document.getElementById('pausebox')).display !== 'none', null, { polling: 100, timeout: 5000 }); };

it('RA3: laps can go up in the middle of a race, never below what somebody has already driven', async () => {
  const g = await race(); await g.ev(sr => { sr.player.lap = 1; sr.ais[0].prog = sr.N * 2.5; }); await pause(g);
  const on = () => g.ev(() => [...document.querySelectorAll('#plaps button')].filter(b => !b.disabled).map(b => +b.textContent)); assert.deepEqual(await on(), [3, 5, 10, 20]);
  await click(g, '#plaps button:nth-child(4)'); assert.match(await g.ev(() => document.getElementById('pinfo').textContent), /lap 2 of 5/); assert.equal(await g.ev(() => JSON.parse(localStorage.getItem('sr:settings')).laps), 5);
  assert.equal(await g.ev(sr => { const b = [...document.querySelectorAll('#pausebox button')].filter(b => { const r = b.getBoundingClientRect(); return r.bottom > innerHeight + 1 || r.top < -1; }); return b.length; }), 0, 'all of it on a phone screen');
  await click(g, '#presume'); await g.ev(sr => { sr.ais[0].finished = true; }); await pause(g); assert.deepEqual(await on(), [5], 'fixed once a rival is home'); noErrors(g, assert); await g.close();
});
it('change track from a race: back returns to the same paused race, a track starts a new one', async () => {
  const g = await race(); await g.ev(sr => { sr.player.lap = 1; }); await pause(g); await click(g, '#ptrack'); assert.equal(await shown(g, '#mtracks'), true); assert.equal(await shown(g, '#pausebox'), false);
  await g.page.keyboard.press('Escape'); assert.equal(await shown(g, '#pausebox'), true); assert.equal(await shown(g, '#menu'), false); assert.deepEqual(await g.ev(sr => [sr.player.lap, sr.state.mode, sr.track.idx]), [1, 'racing', 0]);
  await click(g, '#ptrack'); await click(g, '#mtrklist button:nth-child(3)'); assert.equal(await shown(g, '#menu'), true, 'choosing does not start yet'); await click(g, '#mgo'); await g.page.waitForFunction(() => __sr.track.idx === 4, null, { polling: 100, timeout: 60000 }); assert.equal(await shown(g, '#pausebox'), false); assert.equal(await shown(g, '#menu'), false); assert.equal(await g.ev(sr => sr.player.lap), 0);
  await g.ev(sr => sr.openMenu()); await click(g, '#mlocal'); await click(g, '#gdone'); assert.match(await g.ev(() => document.getElementById('mtrkback').textContent), /garage/); noErrors(g, assert); await g.close();
});
it('graphics level: up when there is room, down when it does not keep up, and never a level that failed again', async () => {
  const g = await race(); const next = (...a) => g.ev((sr, a) => sr.levelNext(...a), a);
  assert.deepEqual(await next(1, 2, 6, 0, false), { at: 2, top: 2 }, 'fast laptop'); assert.deepEqual(await next(1, 2, 12, 0, false), { at: 1, top: 2 }, 'busy laptop stays'); assert.deepEqual(await next(1, 2, 8.5, 0, true), { at: 1, top: 2 }, 'phone keeps a reserve');
  assert.deepEqual(await next(2, 2, 17, 0, false), { at: 1, top: 1 }); assert.deepEqual(await next(1, 1, 5, 0, false), { at: 1, top: 1 }); assert.deepEqual(await next(1, 2, 0, 0.5, false), { at: 0, top: 0 }, 'without a timer: by the frame rate'); assert.deepEqual(await next(0, 0, 20, 1, false), { at: 0, top: 0 });
  await g.close();
});
it('SM2: graphics can be fixed in Settings and changes with the next race', async () => {
  const g = await race(); for (const [n, lv] of [['low', 0], ['high', 2], ['medium', 1]]) { await g.ev((sr, n) => { sr.settings.detail = n; sr.resetRace(0); }, n); assert.equal(await g.ev(sr => sr.level), lv); await g.sim(0.2); assert.equal(await g.ev(sr => sr.renderer.shadowMap.autoUpdate), true, 'shadows are drawn every frame at every level (every second frame = they flicker)'); await g.page.waitForTimeout(400); }
  noErrors(g, assert); await g.close();
});
it('people: a full stand and fence, they look at the road, and have more than one shirt', async () => {
  const g = await race(); const r = await g.ev(sr => { let n = 0, away = 0, cols = new Set(); const P = sr.track.pts; sr.scene.traverse(o => { if (o.name !== 'people') return; const e = o.userData.everybody, c = o.instanceColor.array;   // (the mesh itself draws only the people in view)
    for (let i = 0; i < e.length / 16; i++) { n++; cols.add(c.slice(i * 3, i * 3 + 3).join()); if (e[i * 16 + 13] > 7) continue; const x = e[i * 16 + 12], z = e[i * 16 + 14]; let b = null, bd = 1e9; for (const p of P) { const d = (p.x - x) ** 2 + (p.z - z) ** 2; if (d < bd) { bd = d; b = p; } } const l = Math.hypot(e[i * 16 + 8], e[i * 16 + 10]) * Math.sqrt(bd); if ((e[i * 16 + 8] * (b.x - x) + e[i * 16 + 10] * (b.z - z)) / l < 0) away++; } }); return { n, away: away / n, cols: cols.size }; });
  assert.ok(r.n > 100 && r.away < 0.1 && r.cols > 8, JSON.stringify(r)); noErrors(g, assert); await g.close();
});
