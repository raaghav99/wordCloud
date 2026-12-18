// Preview 129 (EXPERIMENT X64 Drift bomb): drifting charges a bomb (full after 3 s); when the drift ends it is released as a shockwave that throws nearby rivals away
import test from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame } from './helpers.mjs';
const t = process.env.PREVIEW === 'preview129' ? test : test.skip;
const slide = (g, deg = 30) => g.ev((sr, deg) => { const p = sr.player, tn = sr.track.tans[40], c = sr.track.pts[40], va = Math.atan2(-tn.z, tn.x);
  p.x = c.x; p.z = c.z; p.idx = 40; p.prog = 40; p.h = va + deg / 57.3; p.vf = 30 * Math.cos(deg / 57.3); p.vx = tn.x * 30; p.vz = tn.z * 30; p.driftAmt = 1; p.drifting = true;
  sr.ais.forEach((a, k) => { a.prog = (340 + k * 20) % sr.N; }); }, deg);

t('a real drift charges the bomb and the pill shows the percentage', async () => {
  const env = await startEnv(); const g = await openGame(env, { track: 1 }); await g.race(); await g.sim(1);
  await slide(g); await g.page.keyboard.down('Space'); await g.page.keyboard.down('ArrowUp'); await g.sim(0.8);
  assert.ok(await g.ev(sr => sr.DBOMB.charge) > 0.1, 'charging ' + await g.ev(sr => sr.DBOMB.charge));
  assert.match(await g.ev(() => document.getElementById('dbomb').textContent), /DRIFT BOMB .*\d+%/);
  await g.close(); await env.close();
});

t('the charge grows over 3 s of drifting and is capped at 100 %; it fires when the drift ends (>= 25 % only), bigger charge = bigger radius', async () => {
  const env = await startEnv(); const g = await openGame(env, { track: 1 }); await g.race(); await g.sim(1);
  const feed = (sec, sliding) => g.page.evaluate(([sec, sl]) => { const sr = window.__sr, p = sr.player; p.off = false; for (let i = 0; i < sec * 20; i++) { p.drifting = sl; p.driftIdle = sl ? 0 : 1; sr.dbombTick(0.05); } }, [sec, sliding]);
  await feed(0.6, true); const c1 = await g.ev(sr => sr.DBOMB.charge); assert.ok(c1 > 0.15 && c1 < 0.25, 'about 0.2: ' + c1);
  await feed(0.1, false); assert.equal(await g.ev(sr => sr.DBOMB.released), 0, 'a tiny charge does not fire'); assert.equal(await g.ev(sr => sr.DBOMB.charge), 0);
  await feed(5, true); assert.equal(await g.ev(sr => sr.DBOMB.charge), 1, 'capped');
  assert.ok(await g.ev(sr => sr.dbombRadius(1)) > await g.ev(sr => sr.dbombRadius(0.3)) * 1.5);
  await g.close(); await env.close();
});

t('release throws rivals inside the radius (stun, sideways) and not the far ones; results line; none online', async () => {
  const env = await startEnv(); const g = await openGame(env, { track: 1 }); await g.race(); await g.sim(1);
  await g.page.evaluate(() => { const sr = window.__sr, p = sr.player; sr.ais[0].prog = p.prog + 12 / sr.track.spacing; sr.ais[0].lat = p.lat; sr.ais[1].prog = p.prog + 300 / sr.track.spacing; sr.ais.forEach(a => { a.stun = 0; }); }); await g.tick(2);
  const n = await g.page.evaluate(() => { const sr = window.__sr; sr.DBOMB.charge = 1; return sr.dbombRelease(); });
  assert.ok(n >= 1, 'hit ' + n); assert.ok(await g.ev(sr => sr.ais[0].stun) > 1.5, 'stunned'); assert.equal(await g.ev(sr => sr.ais[1].stun), 0, 'far one untouched');
  await g.page.evaluate(() => window.__sr.resultsWith(0, 0));
  assert.match(await g.ev(() => document.getElementById('msg').textContent), /Drift bombs: 1 · \d cars? thrown · best 100%/);
  await g.page.evaluate(() => { const sr = window.__sr; sr.mp.on = true; sr.DBOMB.charge = 0.8; sr.player.drifting = true; sr.player.driftIdle = 0; sr.dbombTick(0.1); });
  assert.equal(await g.ev(() => document.getElementById('dbomb').style.display), 'none', 'online: no pill');
  await g.close(); await env.close();
});

t('phone 640x300: the charge pill does not cover the nitro bar or the minimap', async () => {
  const env = await startEnv(); const g = await openGame(env, { track: 1, mobile: true, size: { width: 640, height: 300 } }); await g.race(); await g.sim(1);
  await g.page.evaluate(() => { const sr = window.__sr, p = sr.player; sr.DBOMB.charge = 0.7; p.drifting = true; p.driftIdle = 0; sr.dbombTick(0.01); });
  const r = await g.page.evaluate(() => { const R = e => { const q = e.getBoundingClientRect(); return { l: q.left, t: q.top, r: q.right, b: q.bottom }; }, me = R(document.getElementById('dbomb')); const hits = [...document.querySelectorAll('#nitro, #heat, #mini, #speed, button[data-k]')].filter(e => e.offsetParent).filter(e => { const o = R(e); return me.l < o.r - 1 && me.r > o.l + 1 && me.t < o.b - 1 && me.b > o.t + 1; }).map(e => e.id || e.dataset.k); return { hits, me }; });
  assert.deepEqual(r.hits, [], JSON.stringify(r));
  await g.close(); await env.close();
});

t('finishing with a charge: the pill disappears and the charge is dropped (no bomb on the results screen)', async () => {
  const env = await startEnv(); const g = await openGame(env, { track: 1 }); await g.race(); await g.sim(1);
  await g.page.evaluate(() => { const sr = window.__sr; sr.DBOMB.charge = 0.8; sr.player.drifting = true; sr.player.driftIdle = 0; sr.state.mode = 'finished'; sr.dbombTick(0.1); });
  assert.equal(await g.ev(sr => sr.DBOMB.charge), 0); assert.equal(await g.ev(sr => sr.DBOMB.released), 0);
  assert.equal(await g.ev(() => document.getElementById('dbomb').style.display), 'none');
  await g.close(); await env.close();
});
