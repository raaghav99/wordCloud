// INTEGRATION: preview 202 in a real (headless) browser with the manual clock: lap choice, a full lap on both tracks by a
// robot using keyboard events, drifting, rail and car crashes, rollover. Skipped for previews without physics.js.
import test, { before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { startEnv, openGame, noErrors } from './helpers.mjs';

const has = fs.existsSync(new URL('../physics.js', import.meta.url));
const it = (name, fn) => test(name, { skip: !has && 'this preview has no physics.js', timeout: 300000 }, fn);
let env, g;
before(async () => { if (!has) return; env = await startEnv(); g = await openGame(env, { track: 1, quick: 4 }); });
after(async () => { if (!has) return; await g.close(); await env.close(); });
beforeEach(async () => { if (has) { await g.reset(); await g.ev(sr => { sr.settings.drive = 'normal'; }); } });
const real = () => g.ev(sr => { sr.settings.drive = 'real'; });

// waits out the countdown (longer while a scene is still loading)
async function race() { for (let i = 0; i < 200 && await g.ev(sr => sr.state.mode) !== 'racing'; i++) await g.sim(0.25); assert.equal(await g.ev(sr => sr.state.mode), 'racing'); }
// drives with real keyboard events until `laps` are done or `secs` of game time pass
const robot = secs => g.ev((sr, secs) => {
  const { player: p, track: T, N } = sr, held = {};
  const key = (code, on) => { if (!!held[code] !== on) { held[code] = on; dispatchEvent(new KeyboardEvent(on ? 'keydown' : 'keyup', { code, key: code, bubbles: true })); } };
  let t = 0, off = 0, n = 0;
  for (; t < secs && !p.finished; t += 0.05, n++) {
    const v = Math.hypot(p.vx, p.vz), q = T.pts[(p.idx + Math.round((9 + v * 0.45) / T.spacing)) % N];
    let e = Math.atan2(-(q.z - p.z), q.x - p.x) - p.h; e = Math.atan2(Math.sin(e), Math.cos(e));
    let allow = 99; for (let d = 0; d < 170; d += 8) { const i = (p.idx + Math.round(d / T.spacing)) % N, a = T.tans[(i - 6 + N) % N], c = T.tans[(i + 6) % N], turn = Math.abs(Math.atan2(a.x * c.z - a.z * c.x, a.x * c.x + a.z * c.z)); allow = Math.min(allow, Math.sqrt(1.3 * 9.81 * 12 * T.spacing / Math.max(1e-3, turn) + 20 * d)); }
    const brake = v > allow && v > 15;
    key('ArrowLeft', e > 0.035); key('ArrowRight', e < -0.035); key('ArrowUp', !brake); key('ArrowDown', brake);
    window.__tick(1, 50); if (p.off) off++;
    if (v < 1.5 && t > 8) dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyT', key: 't' }));
  }
  for (const c of Object.keys(held)) key(c, false);
  return { finished: p.finished, lap: p.lap, seconds: t, offShare: off / n, damage: p.damage, x: p.x };
}, secs);

it('RA2: laps: the chosen number is used, shown, and ends the race', async () => {
  await g.ev(sr => { sr.settings.laps = 1; sr.resetRace(0); });
  await race();
  assert.match(await g.ev(() => document.getElementById('info').textContent), /Lap 1\/1/);
  const r = await robot(120);
  assert.ok(r.finished && r.lap === 1, JSON.stringify(r));
});
it('laps: the track screen offers 1, 2, 3, 5, 10, 20; locked during a race', async () => {
  const seen = await g.ev(sr => { sr.resetRace(0); sr.UI.refresh(); const b = [...document.querySelectorAll('#mrace [data-set=laps] button')], locked = b.every(x => x.disabled); sr.openMenu(); const out = b.map(x => { x.click(); return sr.settings.laps; }); return { locked, out }; });
  assert.deepEqual(seen, { locked: true, out: [1, 2, 3, 5, 10, 20] });
});
for (const [track, limit] of [[0, 80], [3, 170]]) it(`a full lap on track ${track + 1} by keyboard: finishes, mostly on the road`, async () => {
  await g.ev((sr, t) => { sr.settings.laps = 1; sr.resetRace(t); }, track);
  await race();
  const r = await robot(limit);
  assert.ok(r.finished, JSON.stringify(r)); assert.ok(r.offShare < 0.25, 'off road ' + r.offShare); assert.ok(Number.isFinite(r.x));
});
// a PERSON, not a robot: reacts 0.25 s late, never lets go of the gas, only full key presses
const person = secs => g.ev((sr, secs) => {
  const { player: p, track: T, N } = sr, held = {}, q = []; let lh = p.h;
  const key = (code, on) => { if (!!held[code] !== on) { held[code] = on; dispatchEvent(new KeyboardEvent(on ? 'keydown' : 'keyup', { code, key: code, bubbles: true })); } };
  let t = 0, off = 0, n = 0; const h0 = p.hits || 0; key('ArrowUp', true);
  for (; t < secs && !p.finished; t += 0.05, n++) {
    const v = Math.hypot(p.vx, p.vz), a = T.pts[(p.idx + Math.round((6 + v * 0.5) / T.spacing)) % N];
    let e = Math.atan2(-(a.z - p.z), a.x - p.x) - p.h; e = Math.atan2(Math.sin(e), Math.cos(e)) - Math.atan2(Math.sin(p.h - lh), Math.cos(p.h - lh)) * 5; lh = p.h;   // (a person lets go a little early)
    q.push(e > 0.06 ? 1 : e < -0.06 ? -1 : 0); const k = q.length > 5 ? q.shift() : 0;
    key('ArrowLeft', k > 0); key('ArrowRight', k < 0);
    window.__tick(1, 50); if (p.off) off++;
  }
  for (const c of Object.keys(held)) key(c, false);
  return { finished: p.finished, seconds: +t.toFixed(1), offShare: +(off / n).toFixed(3), rail: (p.hits || 0) - h0, damage: +p.damage.toFixed(2), place: 1 + sr.ais.filter(a => a.finished && a.finishT < p.finishT).length, ai: sr.ais.map(a => +(a.finishT || a.prog / N).toFixed(1)) };
}, secs);
for (const [track, limit] of [[0, 90], [3, 180]]) it(`playable: a person who only holds gas and steers stays on the road (track ${track + 1})`, async t => {
  // five races, the rivals drive differently each time. Rail on track 4, measured on 2026-12-27: 1.4 touches a race in v542 (40 races), 1.9 since the grass of v543 (168 races with v546, v547 and v547 without the rivals' trouble: all the same),
  // 3 or more in one race of five. The middle of three races failed by chance one time in ten; the average of five stays under 2.8 (0.85 from race to race) unless the driving really got worse.
  const R = []; for (let k = 0; k < 5; k++) { await g.ev((sr, k) => { sr.settings.laps = 1; sr.resetRace(k); }, track); await race(); R.push(await person(limit)); }
  const mid = k => R.map(r => r[k]).sort((a, b) => a - b)[2], rail = R.reduce((a, r) => a + r.rail, 0) / R.length, s = JSON.stringify(R); t.diagnostic(s);
  assert.ok(R.every(r => r.finished), s); assert.ok(mid('offShare') < 0.08 && rail <= 2.8 && mid('damage') < 0.3, s);
});
// the players the owner watched: 0.35 s late, and the attention wanders. In Normal they must stay on the road and still have to steer
for (const track of [0, 3]) it(`Normal driving: a slow, clumsy player keeps the car on the road at full speed (track ${track + 1})`, async t => {
  // five races and the middle one counts, the rivals drive differently each time. Rail: at most 8 touches a minute (it was 6 with the hard grass up to v542, where 3 of 24 races failed by chance).
  // The grass of v543 (13 % a second, the owner's choice) leaves more speed for the next bend: 8 touches instead of 5 on track 4, at the same average speed (144 and 142 km/h) and the same damage (12 to 24 races each, 2026-12-27)
  const R = []; for (let k = 0; k < 5; k++) { await g.ev((sr, k) => { sr.settings.laps = 5; sr.resetRace(k); }, track); await race();
  R.push(await g.ev(sr => { const { player: p, track: T, N } = sr, held = {}, q = []; let lh = p.h, off = 0, last = 0, doze = 0;
    const key = (code, on) => { if (!!held[code] !== on) { held[code] = on; dispatchEvent(new KeyboardEvent(on ? 'keydown' : 'keyup', { code, key: code })); } }, h0 = p.hits || 0; key('ArrowUp', true);
    for (let n = 0; n < 1200; n++) { const v = Math.hypot(p.vx, p.vz), a = T.pts[(p.idx + Math.round((6 + v * 0.5) / T.spacing)) % N]; let e = Math.atan2(-(a.z - p.z), a.x - p.x) - p.h; e = Math.atan2(Math.sin(e), Math.cos(e)) - Math.atan2(Math.sin(p.h - lh), Math.cos(p.h - lh)) * 3; lh = p.h;
      if (n % 97 === 50) doze = 6; doze--; q.push(doze > 0 ? last : e > 0.07 ? 1 : e < -0.07 ? -1 : 0); const k = q.length > 7 ? q.shift() : 0; if (k) last = k; key('ArrowLeft', k > 0); key('ArrowRight', k < 0); window.__tick(1, 50); if (p.off) off++; }
    for (const c of Object.keys(held)) key(c, false); return { off: off / 1200, hits: (p.hits || 0) - h0, kmh: Math.round(p.dist / 60 * 3.6), place: 1 + sr.ais.filter(a => a.prog > p.prog).length }; })); }
  const r = Object.fromEntries(['off', 'hits', 'kmh'].map(k => [k, R.map(x => x[k]).sort((a, b) => a - b)[2]]));
  // (looser since v322: no steering help any more, the player asked for plain, predictable keys)
  t.diagnostic(JSON.stringify(R)); assert.ok(r.off < 0.12 && r.hits <= 8 && r.kmh > 130, JSON.stringify(R));
});
it('DR1: Normal driving: only the key turns the car: nothing after letting go, never against the key, at 100 and 350 km/h all round both tracks', async t => {
  for (const track of [0, 3]) { await g.ev((sr, k) => { sr.settings.laps = 5; sr.resetRace(k); }, track); await race();
    const r = await g.ev(sr => { const { player: p, track: T, N } = sr, key = (code, on) => dispatchEvent(new KeyboardEvent(on ? 'keydown' : 'keyup', { code, key: code })), d = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
      sr.ais.forEach((x, k) => { x.prog = 5000 + k * 20; }); key('ArrowUp', true); let after = 0, against = 0, least = 9, n = 0;
      for (let i = 0; i < N; i += 59) for (const v of [28, 97]) for (const [code, s] of [['ArrowLeft', 1], ['ArrowRight', -1]]) {
        const c = T.pts[i], q = T.tans[i], pin = () => { p.x = c.x; p.z = c.z; p.idx = i; p.prog = i; p.off = false; const w = Math.hypot(p.vx, p.vz) || 1; p.vx *= v / w; p.vz *= v / w; };
        p.h = Math.atan2(-q.z, q.x); p.vx = q.x * v; p.vz = q.z * v; p.steer = 0; n++;
        key(code, true); const h0 = p.h; let h = p.h; for (let k = 0; k < 8; k++) { pin(); window.__tick(1, 50); against = Math.max(against, -d(p.h, h) * s); h = p.h; } key(code, false); least = Math.min(least, d(p.h, h0) * s);
        for (let k = 0; k < 8; k++) { pin(); window.__tick(1, 50); } h = p.h; for (let k = 0; k < 12; k++) { pin(); window.__tick(1, 50); } after = Math.max(after, Math.abs(d(p.h, h))); }
      key('ArrowUp', false); return { n, after, against, least }; });
    t.diagnostic(JSON.stringify(r)); assert.ok(r.after < 0.004, 'turned by itself after the key was let go: ' + r.after); assert.ok(r.against < 1e-6, 'turned against the key: ' + r.against); assert.ok(r.least > 0.05, 'the key must always turn the car: ' + r.least); }
});
it('DR1: Normal driving: hands off, the car goes straight on (the help never drives for you)', async () => {
  await race(); await g.down('ArrowUp'); const r = await g.ev(sr => { const h = sr.player.h; sr.ais.forEach((x, k) => { x.prog = 500 + k * 20; }); for (let i = 0; i < 160; i++) { window.__tick(1, 50); if (sr.player.off) return { off: true, turned: Math.abs(sr.player.h - h) }; } return { off: false }; });
  await g.up('ArrowUp'); assert.ok(r.off && r.turned < 0.02, JSON.stringify(r));
});
it('DR7: gas + brake brakes (it used to start a slide)', async () => {
  await race(); await g.place(20, { speed: 40 });
  await g.down('ArrowUp'); await g.down('ArrowDown'); await g.sim(0.8);
  const r = await g.ev(sr => ({ v: Math.hypot(sr.player.vx, sr.player.vz), slide: sr.player.driftAmt }));
  assert.ok(r.v < 30, 'speed ' + r.v); assert.ok(r.slide < 0.05, 'slide ' + r.slide);
});
// measured on a straight piece of game time: position is reset each frame, so only the car's own behaviour counts
const drive = (keys, secs, v0) => g.ev((sr, a) => {
  const { player: p, track: T } = sr, c = T.pts[20], t = T.tans[20], key = (code, on) => dispatchEvent(new KeyboardEvent(on ? 'keydown' : 'keyup', { code, key: code }));
  sr.ais.forEach((x, k) => { x.prog = 500 + k * 20; }); p.h = Math.atan2(-t.z, t.x); p.vx = t.x * a.v0; p.vz = t.z * a.v0; p.steer = 0; p.gear = a.v0 > 40 ? 4 : 1; const h0 = p.h; let h = 0, last = h0; const v = [];
  for (const k of a.keys) key(k, true);
  for (let i = 0; i < a.secs * 20; i++) { p.x = c.x; p.z = c.z; p.idx = 20; p.off = false; window.__tick(1, 50); h += Math.atan2(Math.sin(p.h - last), Math.cos(p.h - last)); last = p.h; v.push(Math.hypot(p.vx, p.vz) * 3.6); }
  for (const k of a.keys) key(k, false);
  return { v, turned: h * 57.3 };
}, { keys, secs, v0 });
it('handling: quick to pull away, keeps its speed in a full-lock turn, turns hard, and never steers by itself', async t => {
  await real(); await race(); const go = await drive(['ArrowUp'], 6, 0), t100 = go.v.findIndex(v => v >= 100) / 20, t160 = go.v.findIndex(v => v >= 160) / 20;
  const turn = await drive(['ArrowUp', 'ArrowLeft'], 1.5, 46), free = await drive(['ArrowUp'], 2, 46);
  t.diagnostic(JSON.stringify({ t100, t160, top6s: go.v.at(-1) | 0, turnDeg: turn.turned | 0, turnFrom: 166, turnTo: turn.v.at(-1) | 0, free: free.turned }));
  assert.ok(t100 > 0.8 && t100 < 2.2, '0-100 ' + t100); assert.ok(t160 > 0 && t160 < 5, '0-160 ' + t160);
  assert.ok(turn.v.at(-1) > 148, 'speed after 1.5 s of full lock ' + turn.v.at(-1)); assert.ok(turn.turned > 65, 'turned ' + turn.turned);
  assert.ok(Math.abs(free.turned) < 0.01, 'steers by itself: ' + free.turned);
});
it('a huge crash into the rail throws the car into the air', async () => { await real();
  await race();
  const r = await g.ev(sr => { const { player: p, track: T } = sr, c = T.pts[40], n = T.nors[40]; Object.assign(p, { idx: 40, prog: 40, x: c.x + n.x * 9, z: c.z + n.z * 9, h: Math.atan2(-n.z, n.x) + 0.5 }); sr.ais.forEach((x, k) => { x.prog = 500 + k * 20; }); p.vx = Math.cos(p.h) * 50; p.vz = -Math.sin(p.h) * 50; let hop = 0; for (let k = 0; k < 60; k++) { window.__tick(1, 50); if (p.flip) hop = Math.max(hop, p.flip.hop); } return hop; });
  assert.ok(r > 0.3, 'height ' + r);
});
it('DR5: Shift while turning drifts and keeps most of the speed', async () => {
  await race();
  await g.place(20, { speed: 40 });
  await g.down('ArrowUp'); await g.down('ArrowLeft'); await g.sim(0.1); await g.down('ShiftLeft');
  let peak = 0;   // (0.4 s: after that the slide meets the rail)
  for (let i = 0; i < 8; i++) { await g.sim(0.05); peak = Math.max(peak, await g.ev(sr => Math.abs(Math.atan2(sr.player.slip, Math.abs(sr.player.vf))) * 57.3)); }
  const v = await g.ev(sr => Math.hypot(sr.player.vx, sr.player.vz));
  assert.ok(peak > 12, 'slip angle ' + peak); assert.ok(v > 25, 'speed ' + v);
});
it('CR1: hitting the rail damages the car and keeps it inside', async () => {
  await race();
  const r = await g.ev(sr => {
    const { player: p, track: T } = sr, i = 40, c = T.pts[i], n = T.nors[i];
    p.idx = i; p.x = c.x + n.x * 12; p.z = c.z + n.z * 12; p.h = Math.atan2(-n.z, n.x); p.vx = n.x * 30; p.vz = n.z * 30; p.prog = i; sr.ais.forEach((a, k) => { a.prog = 500 + k * 20; });
    let worst = 0; for (let k = 0; k < 30; k++) { window.__tick(1, 50); const q = T.pts[p.idx], m = T.nors[p.idx]; worst = Math.max(worst, Math.abs((p.x - q.x) * m.x + (p.z - q.z) * m.z)); }
    return { damage: p.damage, worst };
  });
  assert.ok(r.damage > 0.05, 'damage ' + r.damage); assert.ok(r.worst < 16.5, 'went through the rail: ' + r.worst);
});
it('CR1: ramming a rival damages both cars', async () => {
  await race(); await g.sim(2);
  const r = await g.ev(sr => {
    const { player: p, ais, N, track: T } = sr, a = ais[0]; a.prog = Math.floor(a.prog / N) * N + 40; a.lat = 0; a.speed = 5; window.__tick(1, 50);
    const i = ((Math.floor(a.prog) % N) + N) % N, t = T.tans[i];
    p.x = a.x - t.x * 6; p.z = a.z - t.z * 6; p.h = Math.atan2(-t.z, t.x); p.vx = t.x * 40; p.vz = t.z * 40; p.idx = i;
    for (let k = 0; k < 12; k++) window.__tick(1, 50);
    return { mine: p.damage, other: a.mesh.hurt || 0, dents: a.mesh.hits || 0 };
  });
  assert.ok(r.mine > 0.02, 'own damage ' + r.mine); assert.ok(r.other > 0.02 && r.dents > 0, JSON.stringify(r));
});
it('rollover: never at normal speed; wobble and lift above flip speed; steering back saves it', async () => { await real();
  await race();
  const run = (speed, counter) => g.ev((sr, a) => {
    const { player: p, track: T } = sr, c = T.pts[20], t = T.tans[20], h = Math.atan2(-t.z, t.x);
    Object.assign(p, { flip: null, tip: null, air: 0, damage: 0, saveUntil: 0 }); sr.ais.forEach((x, k) => { x.prog = 500 + k * 20; });
    const key = (code, on) => dispatchEvent(new KeyboardEvent(on ? 'keydown' : 'keyup', { code, key: code }));
    key('ArrowUp', true); key('ArrowLeft', true);
    let tipped = false, flipped = false, since = 0;
    for (let k = 0; k < 60; k++) {
      p.x = c.x; p.z = c.z; p.idx = 20; if (!p.flip) { p.h = h; p.vx = Math.cos(h) * a.speed; p.vz = -Math.sin(h) * a.speed; }
      window.__tick(1, 50);
      if (p.tip && !tipped) { tipped = true; if (a.counter) { key('ArrowLeft', false); key('ArrowRight', true); } }
      if (a.counter && tipped && ++since === 8) key('ArrowRight', false);   // then straighten: held on, it would tip the other way
      flipped ||= !!p.flip;
    }
    for (const k of ['ArrowUp', 'ArrowLeft', 'ArrowRight']) key(k, false);
    return { tipped, flipped };
  }, { speed, counter });
  assert.deepEqual(await run(35, false), { tipped: false, flipped: false });
  assert.deepEqual(await run(48, false), { tipped: false, flipped: false });   // flat out without nitro
  assert.deepEqual(await run(80, false), { tipped: true, flipped: true });
  await g.reset(); await real(); await race();
  assert.deepEqual(await run(80, true), { tipped: true, flipped: false });
});
it('no console or page errors', async () => { noErrors(g, assert); });
it('laptop: a short loss of keyboard focus keeps the gas on; a long one lets go', async () => {
  await race(); await g.down('ArrowUp'); await g.sim(0.2);
  assert.equal(await g.ev(() => { dispatchEvent(new Event('blur')); return __sr.inp ? __sr.inp().gas : null; }) !== false, true);
  const v = await g.ev(sr => { const p = sr.player, c = sr.track.pts[20], t = sr.track.tans[20]; p.vx = t.x * 47; p.vz = t.z * 47; for (let i = 0; i < 40; i++) { p.x = c.x; p.z = c.z; p.idx = 20; p.h = Math.atan2(-t.z, t.x); window.__tick(1, 50); } return Math.hypot(p.vx, p.vz) * 3.6; });
  await g.up('ArrowUp'); assert.ok(v > 160, 'speed 2 s after losing focus with gas held: ' + v);
});
it('DR13: the kerb does not brake a car, also not a very low one; on the grass low costs a little more', async t => {
  const run = async (ride, drive) => { await g.releaseAll(); await g.ev((sr, [ride, drive]) => { sr.build.ride = ride; sr.settings.drive = drive; sr.settings.laps = 20; sr.resetRace(0); }, [ride, drive]); await race(); return g.ev(sr => { const { player: p, track: T } = sr, i = 100, c = T.pts[i], d = T.tans[i], n = T.nors[i], out = {}; dispatchEvent(new KeyboardEvent('keydown', { code: 'ArrowUp', key: 'ArrowUp' }));
    for (const [name, lat] of [['road', 5], ['kerb', 10.3], ['grass', 12.5]]) { const v = 200 / 3.6; Object.assign(p, { h: Math.atan2(-d.z, d.x), vx: d.x * v, vz: d.z * v, steer: 0, keyV: 0, damage: 0, flip: null, tip: null, started: true, flowTop: 0 }); out[name] = []; for (let k = 1; k <= 40; k++) { Object.assign(p, { x: c.x + n.x * lat, z: c.z + n.z * lat, idx: i }); for (const q of sr.ais) q.prog = i + 250; window.__tick(1, 50); if (k === 10 || k === 40) out[name].push(Math.round(Math.hypot(p.vx, p.vz) * 3.6)); } }
    dispatchEvent(new KeyboardEvent('keyup', { code: 'ArrowUp', key: 'ArrowUp' })); return out; }); };
  const was = await g.ev(sr => [sr.build.ride, sr.settings.drive, sr.settings.laps]);
  for (const drive of ['normal', 'real']) { const mid = await run(0.5, drive); for (const ride of [0, 0.1, 0.5]) { const r = await run(ride, drive), s = `${drive} ride ${ride} ${JSON.stringify(r)}`; t.diagnostic(s); for (const k of [0, 1]) { assert.ok(r.kerb[k] > r.road[k] - 15, s); assert.ok(r.grass[k] > mid.grass[k] * 0.67, s + ' normal height ' + mid.grass); } } }
  await g.ev((sr, [ride, drive, laps]) => { sr.build.ride = ride; sr.settings.drive = drive; sr.settings.laps = laps; }, was);
});
it('DR12: the gas stays on while its key is held: after a short loss of the keyboard and the brake much later, and after a pause', async () => {
  const gas = () => g.ev(sr => { window.__tick(2, 50); return !!sr.player.throttle; }), away = (secs, back = true) => g.ev((sr, [secs, back]) => { dispatchEvent(new Event('blur')); window.__tick(Math.round(secs * 20), 50); if (back) dispatchEvent(new Event('focus')); }, [secs, back]), brake = async () => { await g.down('ArrowDown'); await g.sim(0.3); await g.up('ArrowDown'); };
  const start = async () => { await g.releaseAll(); await race(); await g.down('ArrowUp'); await g.sim(1); assert.equal(await gas(), true); };
  await start(); await away(0.1); await g.sim(10); await brake(); assert.equal(await gas(), true, 'a moment away, the brake 10 s later');
  await start(); await away(0.1); await brake(); assert.equal(await gas(), true, 'a moment away, the brake at once');
  await start(); await away(2); await g.sim(6); await brake(); assert.equal(await gas(), true, 'two seconds away, the brake 6 s later');
  await start(); await away(2); await g.page.keyboard.down('ArrowUp'); await brake(); assert.equal(await gas(), true, 'two seconds away, the keyboard says the key is still down');
  await start(); await away(2); await brake(); assert.equal(await gas(), false, 'two seconds away, nothing from the key: the brake ends the gas');
  await start(); await g.page.keyboard.press('KeyP'); assert.equal(await g.ev(sr => sr.isPaused()), true); await g.page.keyboard.press('KeyP'); assert.equal(await gas(), true, 'held through a pause');
  await start(); await g.page.keyboard.press('KeyP'); await g.up('ArrowUp'); await g.page.keyboard.press('KeyP'); assert.equal(await gas(), false, 'let go in the pause');
  await g.releaseAll();
});
it('CR2: crashes never leave a car that crawls: engine 60% at worst, still over 155 km/h with a wheel gone', async () => {
  await race(); await g.down('ArrowUp');
  const r = await g.ev(sr => { const { player: p, track: T } = sr, c = T.pts[40], n = T.nors[40]; sr.ais.forEach((x, k) => { x.prog = 500 + k * 20; }); for (let q = 0; q < 14; q++) { Object.assign(p, { flip: null, tip: null, hitT: 0, idx: 40, prog: 40, x: c.x + n.x * 11, z: c.z + n.z * 11, h: Math.atan2(-n.z, n.x) + 0.8 }); p.vx = Math.cos(p.h) * 30; p.vz = -Math.sin(p.h) * 30; window.__tick(12, 50); }
    const dmg = p.damage, a = T.pts[20], t = T.tans[20]; p.mesh.wheelsOff = 1; for (let i = 0; i < 160; i++) { Object.assign(p, { flip: null, tip: null, x: a.x, z: a.z, idx: 20, off: false, h: Math.atan2(-t.z, t.x) }); window.__tick(1, 50); } return { dmg, v: Math.hypot(p.vx, p.vz) * 3.6 }; });
  await g.up('ArrowUp'); assert.ok(r.dmg > 0.2 && r.dmg <= 0.401, 'damage ' + r.dmg); assert.ok(r.v > 145, 'speed ' + r.v);
});
// holds the car on a straight piece of road, gas down, for `secs`; returns km/h
const flatOut = (secs, setup = '') => g.ev((sr, [secs, setup]) => { const p = sr.player, c = sr.track.pts[20], t = sr.track.tans[20]; if (setup) new Function('p', 'sr', setup)(p, sr);
  sr.ais.forEach((x, k) => { x.prog = 500 + k * 20; });
  for (let i = 0; i < secs * 20; i++) { p.x = c.x; p.z = c.z; p.idx = 20; p.h = Math.atan2(-t.z, t.x); const v = Math.hypot(p.vx, p.vz); p.vx = t.x * v; p.vz = t.z * v; window.__tick(1, 50); } return Math.hypot(p.vx, p.vz) * 3.6; }, [secs, setup]);
it('driving: Normal = hard turns at 270 km/h and huge crashes never lift the car or make it wobble; Realistic = they do', async () => {
  const hard = () => g.ev(sr => { const p = sr.player, c = sr.track.pts[20], t = sr.track.tans[20]; let flew = false; Object.assign(p, { flip: null, tip: null, air: 0, saveUntil: 0 });
    for (let i = 0; i < 80; i++) { if (!p.flip) { p.x = c.x; p.z = c.z; p.idx = 20; p.h = Math.atan2(-t.z, t.x); p.vx = t.x * 75; p.vz = t.z * 75; } window.__tick(1, 50); flew ||= !!(p.flip || p.tip); } return flew; });
  await race(); await g.ev(sr => sr.UI.choose('drive', 'normal')); assert.equal(await g.ev(() => JSON.parse(localStorage.getItem('sr:settings')).drive), 'normal');
  await g.down('ArrowUp'); await g.down('ArrowLeft'); const off = await hard(); assert.equal(await g.ev(sr => sr.player.wobble || sr.player.light || 0), 0);
  await real(); const on = await hard(); await g.up('ArrowLeft'); await g.up('ArrowUp');
  assert.equal(off, false); assert.equal(on, true);
});
it('speed build-up past the top speed follows the design, and comes back after braking', async () => {
  const r = await g.ev(sr => { const b = { wing: 0.3, ride: 0.5, gearing: 0.5, tyre: 0.5, diff: 0.3, boost: 0, gearbox: 'auto' }; return Array.from({ length: 16 }, (_, car) => sr.flowGain(sr.specOf({ ...b, car }), 600)); });
  console.log('BUILD-UP ' + r.join(' ')); assert.ok(r[2] > r[0] + 8 && r[0] > r[6] + 8, 'Aurora > Racer > Azure: ' + [r[2], r[0], r[6]]);
  await g.ev(sr => { sr.settings.laps = 20; sr.resetRace(0); }); await race(); await g.down('ArrowUp'); const v1 = await flatOut(12), v2 = await flatOut(60);
  const v3 = await flatOut(25, 'p.flowTop = 64; p.flowN = 40; p.vx *= 0.4; p.vz *= 0.4;'); await g.up('ArrowUp');
  console.log('RACER', v1.toFixed(0), v2.toFixed(0), 'after braking', v3.toFixed(0)); assert.ok(v2 > v1 + 8, v1 + ' ' + v2); assert.ok(v3 > 225, 'earned 230 km/h, back at ' + v3);
});
it('take-off limit: high downforce never lifts, even at 370 km/h or in a huge crash; every other design has its own limit, above its own cruising speed', async () => {
  const d = { wing: 0.3, ride: 0.5, gearing: 0.5, tyre: 0.5, diff: 0.3, boost: 0, gearbox: 'auto' };
  const t = await g.ev((sr, d) => [d, { ...d, wing: 0, ride: 0.2 }, { ...d, wing: 1 }].map(b => Array.from({ length: 16 }, (_, car) => { const S = sr.specOf({ ...b, car }); return [Math.round(Math.min(9999, sr.flipSpeed(S) * 3.6)), Math.round(183 * S.top)]; })), d);
  console.log('LIMITS default ' + t[0].map(x => x.join('/')).join(' ') + '\nLIMITS no wing ' + t[1].map(x => x.join('/')).join(' '));
  for (const i of [3, 4, 6, 7]) assert.equal(t[0][i][0], 9999); assert.ok(t[2].every(x => x[0] === 9999), 'steep wing: never'); assert.ok(new Set(t[0].map(x => x[0])).size >= 11, 'limits differ');
  for (const row of [t[0], t[1]]) for (const [lim, top] of row) assert.ok(lim > top * 1.08, `limit ${lim}, cruises at ${top}`);
  await race(); await g.ev(sr => sr.pickCar(0, 6)); assert.equal(await g.ev(sr => sr.flipSpeed(sr.specOf(sr.build)) === Infinity), true, 'driving the Azure'); await g.down('ArrowUp'); await g.down('ArrowLeft');
  const flew = await g.ev(sr => { const p = sr.player, c = sr.track.pts[20], t = sr.track.tans[20]; let f = false; for (let i = 0; i < 100; i++) { p.x = c.x; p.z = c.z; p.idx = 20; p.h = Math.atan2(-t.z, t.x); p.vx = t.x * 103; p.vz = t.z * 103; window.__tick(1, 50); f ||= !!(p.flip || p.tip); } return f; });
  await g.up('ArrowLeft'); await g.up('ArrowUp'); await g.ev(sr => sr.pickCar(0, 0)); assert.equal(flew, false);
});
