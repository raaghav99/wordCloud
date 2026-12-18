// Preview 123 (EXPERIMENT X1 Physics Lab): rare impossible-physics events: tunnelling, cosmic ray, neutron burst, gravity flip, superfluid
import test from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame } from './helpers.mjs';
const t = process.env.PREVIEW === 'preview123' ? test : test.skip;

t('off in tests by default (phys=off)', async () => {
  const env = await startEnv(); const g = await openGame(env, { track: 1 });
  assert.equal(await g.ev(sr => sr.phys.on), false);
  await g.race(); await g.sim(8);
  assert.equal(await g.ev(() => document.getElementById('phys').style.display), 'none');
  assert.equal(await g.ev(sr => sr.phys.cur), null);
  await g.close(); await env.close();
});

t('forced event starts at 4 s, shows the banner naming the physics, ends after its duration and then repeats later', async () => {
  const env = await startEnv(); const g = await openGame(env, { track: 1, query: 'phys=flip' });
  await g.race(); await g.sim(2); assert.equal(await g.ev(sr => sr.phys.cur), null);
  await g.sim(3); assert.equal(await g.ev(sr => sr.phys.cur), 'flip');
  assert.match(await g.ev(() => document.getElementById('phys').textContent), /GRAVITY FLIP/);
  assert.equal(await g.ev(sr => sr.renderer.domElement.style.transform), 'rotate(180deg)');
  await g.sim(5); assert.equal(await g.ev(sr => sr.phys.cur), null);
  assert.equal(await g.ev(sr => sr.renderer.domElement.style.transform), '');
  await g.sim(18); assert.ok(await g.ev(sr => sr.phys.n.flip) >= 2, 'repeats');
  await g.close(); await env.close();
});

t('quantum tunnelling: a rival overlapping you makes contact normally, none during the event', async () => {
  const env = await startEnv(); const g = await openGame(env, { track: 1 }); await g.race();
  const hit = () => g.ev(sr => !!sr.carContact(sr.player.x + 1, sr.player.z, 0, 0, 1, 1));
  assert.equal(await hit(), true);
  await g.page.evaluate(() => { window.__sr.phys.on = true; window.__sr.physStart('tunnel'); });
  assert.equal(await hit(), false);
  await g.close(); await env.close();
});

t('cosmic ray: gas does nothing while it lasts, the car accelerates again after', async () => {
  const env = await startEnv(); const g = await openGame(env, { track: 1 }); await g.race();
  await g.page.keyboard.down('ArrowUp');
  await g.page.evaluate(() => { window.__sr.phys.on = true; window.__sr.physStart('ray'); });
  await g.sim(1.0);
  const v1 = await g.ev(sr => Math.hypot(sr.player.vx, sr.player.vz));
  await g.sim(2.5);
  const v2 = await g.ev(sr => Math.hypot(sr.player.vx, sr.player.vz));
  assert.ok(v1 < 3, 'engine cut ' + v1); assert.ok(v2 > v1 + 8, `recovers ${v1} -> ${v2}`);
  await g.close(); await env.close();
});

const peak = async ev => {   // launched above the top speed: how much it bleeds off to the car's own top speed in 2.5 s
  const env = await startEnv(); const g = await openGame(env, { track: 1 }); await g.race();
  await g.page.keyboard.down('ArrowUp'); await g.sim(1);
  if (ev) await g.page.evaluate(e => { window.__sr.phys.on = true; window.__sr.physStart(e); window.__sr.phys.until = 999; }, ev);
  await g.ev(sr => { const P = sr.player; P.vx = Math.cos(P.h) * 75; P.vz = -Math.sin(P.h) * 75; });
  await g.sim(2.5);
  const v = await g.ev(sr => Math.hypot(sr.player.vx, sr.player.vz)); await g.close(); await env.close(); return v;
};
t('neutron burst: the heavy car has a clearly lower top speed', async () => {
  const a = await peak(null), b = await peak('neutron');
  assert.ok(b < a * 0.92, `normal ${a} neutron ${b}`);
});

t('superfluid: the car keeps sliding sideways (lateral speed decays far slower)', async () => {
  const lat = async ev => {
    const env = await startEnv(); const g = await openGame(env, { track: 1 }); await g.race();
    await g.page.keyboard.down('ArrowUp'); await g.sim(3);
    if (ev) await g.page.evaluate(e => { window.__sr.phys.on = true; window.__sr.physStart(e); window.__sr.phys.until = 999; }, ev);
    await g.page.keyboard.up('ArrowUp');
    await g.ev(sr => { const P = sr.player, sx = Math.sin(P.h), sz = Math.cos(P.h); P.vx += sx * 12; P.vz += sz * 12; });
    await g.sim(0.6);
    const v = await g.ev(sr => { const P = sr.player; return Math.abs(P.vx * Math.sin(P.h) + P.vz * Math.cos(P.h)); });
    await g.close(); await env.close(); return v;
  };
  const a = await lat(null), b = await lat('fluid');
  assert.ok(b > a * 2 && b > 4, `grip ${a} fluid ${b}`);
});

t('results list the events; online (mp.on) never', async () => {
  const env = await startEnv(); const g = await openGame(env, { track: 1, query: 'phys=ray' });
  await g.race(); await g.sim(8);
  await g.page.evaluate(() => window.__sr.resultsWith(0, 0));
  assert.match(await g.ev(() => document.getElementById('msg').textContent), /Physics Lab: ☄/);
  await g.page.evaluate(() => { window.__sr.mp.on = true; window.__sr.physReset(); });
  assert.equal(await g.ev(sr => sr.phys.on), false);
  await g.close(); await env.close();
});
