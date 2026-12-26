// Preview 205, No limit: the knock-out from 400 km/h, what it does to the race, and how much damage and dirt cost. Rules NL4, NL5, NL7-NL11, NL13-NL15, CR3 in ACCEPTANCE.md
import { it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame, noErrors } from './helpers.mjs';
let env, g; before(async () => { env = await startEnv(); g = await openGame(env, { query: 'detail=high', quick: 4 }); }); after(() => env.close());
const ready = async p => { for (let i = 0; i < 200 && await p.ev(sr => sr.state.mode) !== 'racing'; i++) await p.sim(0.25); };
const race = async (on, k = 5, laps = 3) => { await g.ev((sr, [k, n, laps]) => { Object.assign(sr.settings, { nolimit: n, laps, auto: false }); sr.resetRace(k); }, [k, on, laps]); await ready(g); await g.sim(0.1); };
// your car at point i with v m/s, rival n right in front of it (the others far away), then the crash
const hit = (v, n = 0, w = 60, i = 146) => g.ev((sr, [v, n, w, i]) => { const { player: p, track: T, ais } = sr, c = T.pts[i], t = T.tans[i]; ais.forEach((a, k) => { if (!a.out && k !== n) Object.assign(a, { prog: i + 250 + 20 * k, speed: 30 }); }); Object.assign(p, { x: c.x, z: c.z, h: Math.atan2(-t.z, t.x), vx: t.x * v, vz: t.z * v, idx: i, prog: i, flowTop: v, started: true, steer: 0 }); Object.assign(ais[n], { prog: i + 3.2 / T.spacing, lat: 0, side: 0, speed: w });   // (close: a rival steers out of your way)
  const before = { v: Math.hypot(p.vx, p.vz), dmg: p.damage }; dispatchEvent(new KeyboardEvent('keydown', { code: 'ArrowUp', key: 'ArrowUp' })); let top = 0, flew = 0, far = 0, seen = 0; for (let k = 0; k < 80; k++) { window.__tick(1, 50); if (k < 4) { before.after = Math.hypot(p.vx, p.vz); before.d2 = p.damage; }   // (later the car may meet the wall)
    const a = ais[n]; if (a.fly) { flew++; top = Math.max(top, a.fly.y); let d = 1e9; for (const q of T.pts) d = Math.min(d, Math.hypot(q.x - a.x, q.z - a.z)); far = d; seen += a.mesh.visible ? 1 : 0; } }
  dispatchEvent(new KeyboardEvent('keyup', { code: 'ArrowUp', key: 'ArrowUp' })); const a = ais[n]; return { flew, top, far, seen, out: a.out, vis: a.mesh.visible, lost: 1 - before.after / before.v, dmg: before.d2 - before.dmg }; }, [v, n, w, i]);
const board = () => g.ev(() => document.body.innerText.match(/OUT/g)?.length || 0);
it('NL7, NL8: a rival touched at 400+ flies over the wall, bursts and never comes back; you lose little', async t => {
  for (const k of [5, 0, 6]) { await race(true, k); const r = await hit(115); t.diagnostic(k + ' ' + JSON.stringify(r)); assert.ok(r.flew > 25 && r.seen === r.flew && r.top > 12 && r.far > 30, JSON.stringify(r)); assert.ok(r.out && !r.vis, 'gone'); assert.ok(r.lost < 0.05 && r.dmg <= 0.081 && r.dmg >= 0.04, JSON.stringify(r)); await g.sim(15); assert.deepEqual(await g.ev(sr => [sr.ais[0].out, sr.ais[0].mesh.visible, sr.ais[0].fly]), [true, false, null]); }
  noErrors(g, assert);
});
it('NL10: out = last, marked OUT, no contact, not heard; the others and you race on; who went out later is placed higher', async t => {
  await race(true, 5, 1); await hit(115, 0); await g.sim(0.3); assert.equal(await board(), 1); assert.equal(await g.ev(sr => { const { player: p, ais, track: T } = sr, a = ais[0], h = p.hits || 0; a.x = p.x; a.z = p.z; window.__tick(10, 50); return (p.hits || 0) - h; }), 0);
  await hit(115, 1); await g.sim(0.3); assert.equal(await board(), 2); assert.equal(await g.ev(sr => sr.ais.filter(a => a.out).length), 2); assert.ok(await g.ev(sr => sr.ais[1].prog > sr.ais[0].prog && sr.ais[2].prog > sr.ais[1].prog), 'order'); assert.equal(await g.ev(() => document.querySelector('.hpos').innerText.replace(/\s+/g, ' ').slice(0, 3)), '2nd', 'behind the one that still drives');
  assert.equal(await g.ev(sr => sr.state.mode), 'racing', 'one rival still drives'); await g.ev(sr => { const p = sr.player, T = sr.track; sr.ais[2].prog = 100; const i = sr.N - 3, c = T.pts[i], d = T.tans[i]; Object.assign(p, { x: c.x, z: c.z, idx: i, prog: sr.N - 3, lap: 0, h: Math.atan2(-d.z, d.x), vx: d.x * 40, vz: d.z * 40, started: true }); }); await g.sim(3);
  const end = await g.ev(sr => [sr.state.mode, document.body.innerText.includes('You won!'), (document.querySelector('.podium').textContent.match(/\(out\)/g) || []).length]); assert.deepEqual(end, ['finished', true, 1]); await g.sim(6); noErrors(g, assert);
});
// a rival drives into you from behind (back) or you stand in its way: v = your speed, w = its speed, m/s
const rammed = (v, w, n = 0, i = 146) => g.ev((sr, [v, w, n, i]) => { const { player: p, track: T, ais } = sr, c = T.pts[i], t = T.tans[i]; ais.forEach((a, k) => { if (!a.out && k !== n) Object.assign(a, { prog: i + 250 + 20 * k, speed: 30 }); }); Object.assign(p, { x: c.x, z: c.z, h: Math.atan2(-t.z, t.x), vx: t.x * v, vz: t.z * v, idx: i, prog: i, flowTop: v, started: true, steer: 0, damage: 0 }); Object.assign(ais[n], { prog: i - 4.6 / T.spacing, lat: 0, side: 0, speed: w });
  let flew = 0, top = 0, seen = 0, touch = 0; for (let k = 0; k < 90; k++) { window.__tick(1, 50); if (ais[n].touch > 0) touch = 1; if (p.fly) { flew++; top = Math.max(top, p.fly.y); seen += p.mesh.visible ? 1 : 0; } } return { flew, top, seen, touch, me: !!p.out, it: !!ais[n].out, mode: sr.state.mode }; }, [v, w, n, i]);
const card = () => g.ev(() => document.querySelector('#msg').innerText.replace(/\s+/g, ' '));
it('NL13: a burning rival that drives into you knocks YOU out, at any speed of yours; the result says so; the next race is whole', async t => {
  const best = () => g.ev(sr => [localStorage.getItem('sr:race:5'), (JSON.parse(localStorage.getItem('sr:profile') || '{}').wins || 0)].join());
  for (const v of [112, 90, 40, 0]) { await race(true); const was = await best(), r = await rammed(v, 140); t.diagnostic(v + ' ' + JSON.stringify(r)); assert.ok(r.me && !r.it && r.flew > 25 && r.seen === r.flew && r.top > 10 && r.mode === 'finished', JSON.stringify(r)); const s = await card(); assert.ok(/Knocked out/.test(s) && /4th/.test(s) && !/You won|personal best/i.test(s), s); assert.equal(await best(), was, 'no best time, no win'); }
  await g.sim(5); assert.equal(await g.ev(sr => sr.state.mode), 'finished'); await race(true); assert.ok(await g.ev(sr => { const p = sr.player; return !p.out && !p.fly && p.mesh.visible && !p.damage && !p.mesh.wheelsOff && Math.abs(p.mesh.rotation.x) < 0.01 && Math.abs(p.mesh.position.y) < 0.01; }), 'whole again'); noErrors(g, assert);
});
it('NL13: both buttons of the result are on the screen, also in a low window and with a wide font', async () => {
  await race(true); await rammed(90, 140);
  for (const [width, height] of [[960, 540], [1280, 600], [740, 360], [390, 740]]) for (const font of ['', 'Verdana, "DejaVu Sans", sans-serif']) { await g.page.setViewportSize({ width, height }); const r = await g.ev((sr, font) => { document.getElementById('wide')?.remove(); if (font) { const s = document.createElement('style'); s.id = 'wide'; s.textContent = `#msg * { font-family: ${font} !important; }`; document.head.append(s); } const c = document.querySelector('#msg .card').getBoundingClientRect(); return [...document.querySelectorAll('#msg .btns button')].map(b => { const q = b.getBoundingClientRect(); return [b.textContent, q.bottom <= c.bottom && q.bottom <= innerHeight && q.top >= c.top]; }); }, font); assert.deepEqual(r, [['Race again', true], ['Main menu', true]], `${width}x${height} ${font}`); }
  await g.ev(() => document.getElementById('wide')?.remove()); await g.page.setViewportSize({ width: 320, height: 200 });
});
it('NL13: not by a rival below 400, not just after Back on track; who drives into whom decides', async () => {
  await race(true); let r = await rammed(60, 105); assert.ok(!r.me && !r.it && r.touch, 'below 400: ' + JSON.stringify(r));
  await race(true); await g.sim(3); assert.equal(await g.ev(sr => { sr.player.started = true; return sr.backOnTrack(); }), true); r = await g.ev(sr => { const { player: p, track: T, ais } = sr; Object.assign(ais[0], { prog: p.idx - 5 / T.spacing, lat: 0, side: 0, speed: 130 }); window.__tick(8, 50); return [!!p.out || !!p.fly, !!ais[0].out]; }); assert.deepEqual(r, [false, false], 'just put back');
  await race(true); r = await hit(130, 0, 115); assert.ok(r.out, 'both burn, you drive into it'); assert.equal(await g.ev(sr => !!sr.player.out), false);
});
it('NL13: placed ahead of those who went out before; the rest race on', async () => {
  await race(true); await hit(115, 1); await hit(115, 2); const r = await rammed(100, 140, 0); assert.ok(r.me, JSON.stringify(r)); const s = await card(); assert.ok(/2nd/.test(s), s); noErrors(g, assert);
});
it('NL14: all rivals out: the race stops, you are the last one standing and have won; no best time from it', async () => {
  await race(true, 5, 3); await g.ev(() => localStorage.removeItem('sr:race:5')); for (const n of [0, 1, 2]) { assert.equal(await g.ev(sr => sr.state.mode), 'racing'); await hit(115, n); } await g.sim(1);
  assert.equal(await g.ev(sr => sr.state.mode), 'finished'); const s = await card(); assert.ok(/Last one standing/.test(s) && /1/.test(s), s); assert.equal(await g.ev(() => localStorage.getItem('sr:race:5')), null); assert.equal(await g.ev(() => JSON.parse(localStorage.getItem('sr:last')).place), 1); await g.sim(4); noErrors(g, assert);
  await race(true, 5, 3); await g.ev(sr => { Object.assign(sr.ais[2], { finished: true, finishT: 50, prog: sr.N * 3 + 5 }); }); await hit(115, 0); await hit(115, 1); await g.sim(2); assert.equal(await g.ev(sr => sr.state.mode), 'racing', 'one is already home: on to the line');
});
it('NL15: the button, the track screen and the countdown say it is dangerous; a normal race shows nothing of it', async () => {
  const p = await openGame(env, { menu: true, size: { width: 1280, height: 720 } }), look = () => p.ev(() => ({ tape: getComputedStyle(document.getElementById('mtracks'), '::before').backgroundImage.includes('repeating'), h: document.querySelector('#mtracks h2').textContent })), count = async on => { await p.ev((sr, on) => { sr.settings.nolimit = on; sr.resetRace(0); }, on); await p.sim(0.6); return p.ev(() => document.querySelector('#msg').innerText); };
  await p.page.waitForSelector('#title.ready', { state: 'attached' }); await p.ev(() => document.getElementById('title').click()); assert.ok(await p.ev(() => getComputedStyle(document.getElementById('mnolimit')).backgroundImage.includes('repeating') && !getComputedStyle(document.getElementById('mlocal')).backgroundImage.includes('repeating')), 'button');
  for (const [id, on] of [['mnolimit', true], ['mlocal', false]]) { await p.ev((sr, id) => { document.getElementById(id).click(); document.getElementById('gdone').click(); }, id); const r = await look(); assert.equal(r.tape, on, id); assert.equal(/No limit/.test(r.h), on, r.h); await p.ev(() => document.getElementById('mtrkhome').click()); }
  assert.match(await count(true), /last one standing/i); assert.doesNotMatch(await count(false), /last one standing/i); noErrors(p, assert); await p.close();
});
it('CR3: the next race has everybody back, whole and visible; ten knock-outs leave nothing behind', async t => {
  const count = () => g.ev(sr => { let n = 0; sr.scene.traverse(() => n++); return [n, sr.renderer.info.memory.geometries, sr.renderer.info.memory.textures]; }); for (let k = 0; k < 21; k++) { await race(true); await hit(115, k % 3); } await race(true); const a = await count();   // (some rival cars show a driver: up to 8 objects each)
  for (let k = 0; k < 10; k++) { await race(true); await hit(115, k % 3); } await race(true); const b = await count(); t.diagnostic(a + ' / ' + b);
  assert.ok(Math.abs(b[0] - a[0]) <= 24 && b[1] - a[1] <= 6 && b[2] - a[2] <= 2, a + ' / ' + b); assert.ok(await g.ev(sr => sr.ais.every(a => !a.out && !a.fly && a.mesh.visible && a.prog > -50 && !a.mesh.wheelsOff && !a.mesh.hits))); assert.equal(await board(), 0); noErrors(g, assert);
});
it('NL10: after a reload the rival is still out', async () => {
  await race(true); await hit(115, 1); await g.sim(1); const s = await g.ev(sr => { sr.noteHere(); return JSON.stringify(sessionStorage) + JSON.stringify(localStorage); }); assert.ok(/\\*"out\\*":true/.test(s), 'the note of the race says it');
});
it('NL4: the engine can go down to 10 %, never lower; a normal race stops at 60 %', async t => {
  const wreck = async on => { await race(on); return g.ev(sr => { const { player: p, track: T } = sr; let low = 0; for (let k = 0; k < 40; k++) { const i = (30 + k * 15) % sr.N, c = T.pts[i], n = T.nors[i], d = T.tans[i]; for (const a of sr.ais) a.prog = i + 300; Object.assign(p, { x: c.x + n.x * 11, z: c.z + n.z * 11, idx: i, h: Math.atan2(-(d.z + n.z), d.x + n.x), vx: (d.x + n.x) * 50, vz: (d.z + n.z) * 50, flip: null }); window.__tick(16, 50); low = Math.max(low, p.damage); } return +low.toFixed(3); }); };
  const nl = await wreck(true), no = await wreck(false); t.diagnostic(nl + ' ' + no); assert.ok(nl > 0.85 && nl <= 0.9, 'no limit ' + nl); assert.ok(no > 0.3 && no <= 0.4, 'normal ' + no);
});
it('NL5: dirt costs about 10 km/h per second in No limit, much more in a normal race', async t => {
  const dirt = async (on, v) => { await race(on, 6); return g.ev((sr, v) => { const { player: p, track: T } = sr, c = T.pts[20], n = T.nors[20], d = T.tans[20]; Object.assign(p, { h: Math.atan2(-d.z, d.x), vx: d.x * v / 3.6, vz: d.z * v / 3.6, steer: 0, damage: 0, flowTop: sr.NOLIM ? v / 3.6 : 0 }); const top = p.flowTop; dispatchEvent(new KeyboardEvent('keydown', { code: 'ArrowUp', key: 'ArrowUp' })); for (let k = 0; k < 40; k++) { Object.assign(p, { x: c.x + n.x * 13.4, z: c.z + n.z * 13.4, idx: 20 }); for (const a of sr.ais) a.prog = 370; window.__tick(1, 50); } dispatchEvent(new KeyboardEvent('keyup', { code: 'ArrowUp', key: 'ArrowUp' })); return [Math.round(v - Math.hypot(p.vx, p.vz) * 3.6), p.off, +((p.flowTop - top) * 3.6).toFixed(1)]; }, v); };
  const a = await dirt(true, 300), b = await dirt(true, 600), c = await dirt(false, 200); t.diagnostic(JSON.stringify([a, b, c])); for (const r of [a, b]) assert.ok(r[1] && r[0] > 8 && r[0] < 32 && r[2] === 0, JSON.stringify(r)); assert.ok(c[1] && c[0] > 60, JSON.stringify(c));
});
it('NL11: at the same speed in a normal race: no fire, no knock-out', async () => {
  await race(false); const r = await hit(115); assert.ok(!r.out && r.flew === 0 && r.vis, JSON.stringify(r)); assert.equal(await g.ev(sr => !!sr.player.burning), false); noErrors(g, assert);
});
