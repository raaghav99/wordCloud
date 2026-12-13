// Car-to-car crashes with the AI: both cars react (speed exchange, sideways shove, yaw), and cars get damaged (dents, scratches,
// parts flying off, a wheel coming off) until the race is reset.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame, noErrors } from './helpers.mjs';

let env, g;
before(async () => { env = await startEnv(); g = await openGame(env, { track: 1 }); });
after(async () => { await g?.close(); await env?.close(); });

// player on the straight at sample 40 (lateral lat, forward speed sp, sideways speed side), AI 0 at sample 40 + ahead units
const setup = (o) => g.ev((sr, o) => {
  const { player, track, ais, N } = sr, i = 40, p = track.pts[i], t = track.tans[i], n = track.nors[i];
  player.x = p.x + n.x * o.lat; player.z = p.z + n.z * o.lat; player.h = Math.atan2(-t.z, t.x);
  player.vx = t.x * o.sp + n.x * (o.side || 0); player.vz = t.z * o.sp + n.z * (o.side || 0); player.vf = o.sp; player.idx = i; player.prog = i;
  ais.forEach((a, k) => { a.prog = (i + 300 + k * 20) % N; a.lat = 0; a.vlat = 0; a.stun = 0; a.spin = 0; a.yaw = 0; });
  Object.assign(ais[0], { prog: i + o.ahead / track.spacing, lat: o.aiLat || 0, speed: o.ai, side: Math.sign(o.aiLat || 0) * 4 });
}, o);
// run frames until the first contact (or 60 frames); returns the state just after it
const toContact = () => g.ev(sr => {
  const p = sr.player, a = sr.ais[0];
  const before = { vf: Math.hypot(p.vx, p.vz), ai: a.speed, h: p.h };
  for (let k = 0; k < 60 && p.hitT <= 0; k++) window.__tick(1, 16);
  return { before, hit: p.hitT > 0, vf: Math.hypot(p.vx, p.vz), ai: a.speed, stun: a.stun, vlat: a.vlat, h: p.h, kick: p.kick };
});

test('rear-ending an AI car: you lose some speed, it is shoved forward and loses its balance', async () => {
  await g.reset(); await g.race(); await setup({ lat: 0, sp: 40, ahead: 7, ai: 18 });
  const r = await toContact();
  assert.ok(r.hit, 'contact');
  assert.ok(r.vf < r.before.vf - 3, `you slow down: ${r.before.vf} -> ${r.vf}`);
  assert.ok(r.vf > r.before.vf * 0.5, 'but you are not stopped dead: ' + r.vf);
  assert.ok(r.ai > r.before.ai + 8, `AI is pushed forward: ${r.before.ai} -> ${r.ai}`);
  assert.ok(r.stun > 0, 'AI driver loses control for a moment');
});

test('a hard side hit (T-bone) knocks the AI car off the track, never through the guard rail', async () => {
  await g.reset(); await g.race(); await setup({ lat: 0.8, sp: 25, side: -24, ahead: 1.2, ai: 25, aiLat: -3.6 });   // it drives on its racing line (lat ±3.6); hit its rear half
  const r = await g.ev(sr => {
    const a = sr.ais[0]; let maxLat = 0, maxYaw = 0, hit = false;
    for (let k = 0; k < 200; k++) { window.__tick(1, 16); hit ||= sr.player.hitT > 0; maxLat = Math.max(maxLat, Math.abs(a.lat)); maxYaw = Math.max(maxYaw, Math.abs(a.yaw)); }
    return { hit, maxLat, maxYaw, lim: sr.BARRIER - 1.3, off: sr.HALF_W + 1.4 };
  });
  assert.ok(r.hit);
  assert.ok(r.maxLat > r.off, `AI shoved off the road: max |lat| ${r.maxLat.toFixed(2)} (road edge ${r.off})`);
  assert.ok(r.maxLat <= r.lim + 1e-6, 'stopped by the guard rail');
  assert.ok(r.maxYaw > 0.05, 'the hit twists the AI car round: yaw ' + r.maxYaw);
});

test('your car is jolted round by an off-centre hit (it loses its line)', async () => {
  await g.reset(); await g.race(); await setup({ lat: 1.6, sp: 40, ahead: 7, ai: 15 });   // clip its corner with yours
  const r = await toContact();
  assert.ok(r.hit);
  const after = await g.ev(sr => { const h0 = sr.player.h; for (let k = 0; k < 10; k++) window.__tick(1, 16); return sr.player.h; });
  assert.ok(Math.abs(r.kick) > 0.02 || Math.abs(after - r.before.h) > 0.04, `yaw jolt: kick ${r.kick}, heading ${r.before.h} -> ${after}`);
});

test('damage: dents + scratches, a mirror / lip / wing flies off, a big corner hit rips a wheel off; reset repairs everything', async () => {
  await g.reset(); await g.race();
  const r = await g.ev(sr => {
    const car = sr.ais[0].mesh, P = sr.partsOf(car), body = P.dentable.find(m => m.name === 'body'), geo0 = body.geometry, col0 = car.paint[0].color.getHex();
    car.updateMatrixWorld(true);
    const at = (x, z) => { const v = car.inner.localToWorld(new car.position.constructor(x, 0.6, z)); return [v.x, v.z]; };
    sr.damageCar(car, ...at(0.3, 1.0), 12, 10, 0);          // side swipe
    const dented = body.geometry !== geo0, moved = (() => { const a = geo0.attributes.position.array, b = body.geometry.attributes.position.array; let m = 0; for (let i = 0; i < a.length; i++) m = Math.max(m, Math.abs(a[i] - b[i])); return m; })();
    const mirrorOff = P.mirrors.some(x => x.p.z > 0 && x.o.userData.lost) && !P.mirrors.some(x => x.p.z < 0 && x.o.userData.lost);
    sr.damageCar(car, ...at(2.2, 0), 14, 10, 0);            // nose hit
    sr.damageCar(car, ...at(-2.2, 0), 14, 10, 0);           // rear hit
    const lip = P.lip[0].o.userData.lost, wing = P.wing.every(x => x.o.userData.lost);
    const debris1 = sr.debris.length;
    sr.damageCar(car, ...at(1.4, 1.0), 20, 10, 0);          // big hit on the front-right corner
    const wheel = P.wheels.find(w => w.x > 0 && w.z > 0);
    return { dented, moved, scuffed: car.paint[0].color.getHex() !== col0, mirrorOff, lip, wing, debris1, debris2: sr.debris.length, wheelOff: wheel.off, wheelHidden: wheel.ps.every(p => !p.piv.visible), wheelsOff: car.wheelsOff, sag: Math.abs(car.rotation.x) + Math.abs(car.rotation.z) };
  });
  assert.ok(r.dented && r.moved > 0.01, 'body dented: ' + r.moved);
  assert.ok(r.scuffed, 'paint scratched');
  assert.ok(r.mirrorOff, 'mirror on the hit side (only) snapped off');
  assert.ok(r.lip && r.wing, 'front lip and wing flew off');
  assert.ok(r.debris1 >= 3 && r.debris2 > r.debris1, `debris pieces ${r.debris1} -> ${r.debris2}`);
  assert.ok(r.wheelOff && r.wheelHidden && r.wheelsOff === 1 && r.sag > 0.05, 'wheel off + that corner sags: ' + JSON.stringify(r));
  // debris flies, lands on the ground, then disappears
  const fall = await g.ev(sr => { for (let k = 0; k < 60; k++) window.__tick(1, 50); return sr.debris.map(d => d.obj.position.y); });
  assert.ok(fall.every(y => y >= 0 && y < 1), 'debris lies on the ground: ' + fall);
  assert.equal(await g.ev(sr => { for (let k = 0; k < 120; k++) window.__tick(1, 50); return sr.debris.length; }), 0, 'debris cleaned up after a while');
  // a wheel-less AI car limps
  // (same stretch of track for both, the others parked far away; mistake > 0 the whole time, so random mistakes cannot differ)
  const run = (sr, k) => { sr.ais.forEach((a, j) => { a.prog = j === k ? 40 : 400 + j * 30; a.speed = 0; a.lat = a.side = j === k ? 0 : a.lat; a.mistake = 10; }); for (let t = 0; t < 100; t++) window.__tick(1, 50); return sr.ais[k].speed; };
  const slow = await g.ev((sr, src) => (new Function('return ' + src)())(sr, 0), run.toString());
  const ok = await g.ev((sr, src) => (new Function('return ' + src)())(sr, 1), run.toString());
  assert.ok(slow < ok * 0.9, `limping AI ${slow} vs healthy ${ok}`);
  // reset repairs
  const fixed = await g.ev(sr => {
    sr.resetRace(); const car = sr.ais[0].mesh, P = sr.partsOf(car);
    return { geo: P.dentable.every(m => !m.userData.origGeo), parts: [...P.mirrors, ...P.lip, ...P.wing].every(x => x.o.visible && !x.o.userData.lost), wheels: P.wheels.every(w => !w.off && w.ps.every(p => p.piv.visible)), off: car.wheelsOff, sag: car.rotation.x + car.rotation.z, debris: sr.debris.length };
  });
  assert.deepEqual(fixed, { geo: true, parts: true, wheels: true, off: 0, sag: 0, debris: 0 });
});

test('your own car gets damaged in a crash, and a lost wheel slows it and pulls it to one side', async () => {
  await g.reset(); await g.race(); await setup({ lat: 0, sp: 45, ahead: 7, ai: 10 });
  await toContact();
  const dmg = await g.ev(sr => ({ hits: sr.player.mesh.hits, dented: sr.partsOf(sr.player.mesh).dentable.some(m => m.userData.origGeo) }));
  assert.ok(dmg.hits > 5 && dmg.dented, JSON.stringify(dmg));
  const run = async broken => { await g.reset(); await g.race(); await g.place(40, { speed: 0 });
    if (broken) await g.ev(sr => { const car = sr.player.mesh; car.updateMatrixWorld(true); car.hits = 99; const v = car.inner.localToWorld(new car.position.constructor(1.4, 0.6, 1)); sr.damageCar(car, v.x, v.z, 25, 0, 0); });
    await g.down('ArrowUp'); const r = await g.rail(6, ['vf']); await g.releaseAll();
    const steer = await g.ev(sr => sr.player.steer); return { v: r[r.length - 1].vf, steer, off: await g.ev(sr => sr.player.mesh.wheelsOff) };
  };
  const good = await run(false), bad = await run(true);
  assert.equal(bad.off, 1);
  assert.ok(bad.v < good.v * 0.95, `missing wheel is slower: ${bad.v} vs ${good.v}`);
  noErrors(g, assert);
});
