// Preview 135 (CONCEPT "Network / computing", IDEAS X6 X7 X10): lag spikes (steering arrives 0.35 s late), TCP slow-start after a wall hit, memory leak until the next lap. Pause card: Network on / test / off + three switches. Offline only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame } from './helpers.mjs';
const t = process.env.PREVIEW === 'preview135' ? test : test.skip;
const open = async (o = {}) => { const env = await startEnv(); const g = await openGame(env, { track: 1, query: 'net=on', ...o }); await g.race(); return { env, g }; };

t('lag spike: steering / drift arrives 0.35 s late while it lasts, instantly otherwise; off when the lag switch is off', async () => {
  const { env, g } = await open(); await g.sim(1);
  const r = await g.page.evaluate(() => {
    const sr = window.__sr, N = sr.NW, S = sr.state, o = {}; N.buf.length = 0;
    const at = (t, left) => { S.raceTime = t; return !!sr.nwInp(() => ({ gas: true, left, right: false, hand: false, nitro: false })).left; };
    N.lagT = 0; o.free = at(1.0, true); N.buf.length = 0;
    N.lagT = 5; at(2.0, false); at(2.2, false); o.early = at(2.3, true); o.late = at(2.8, true);
    N.on.lag = false; N.buf.length = 0; N.lagT = 5; o.off = at(3.0, true); return o;
  });
  assert.deepEqual(r, { free: true, early: false, late: true, off: true });
  await g.close(); await env.close();
});

t('spikes arrive on schedule (and every 5 s in test mode), the pill goes red with ~340 ms, then recovers', async () => {
  const { env, g } = await open(); await g.sim(1);
  await g.page.evaluate(() => { const sr = window.__sr; sr.state.raceTime = sr.NW.nextAt + 0.1; sr.nwTick(0.016); });
  assert.equal(await g.ev(sr => sr.NW.spikes), 1); assert.ok(await g.ev(sr => sr.NW.lagT) > 2);
  await g.page.evaluate(() => { for (let i = 0; i < 40; i++) window.__sr.nwTick(0.05); });
  assert.ok(await g.ev(sr => sr.NW.ping) > 200, 'ping ' + await g.ev(sr => sr.NW.ping));
  assert.match(await g.ev(() => document.getElementById('netpill').style.background), /160/);
  await g.page.evaluate(() => { const sr = window.__sr; sr.NW.mode = 'test'; sr.NW.lagT = 0; sr.state.raceTime += 20; sr.nwTick(0.016); });
  assert.equal(await g.ev(sr => sr.NW.spikes), 2); assert.ok(await g.ev(sr => sr.NW.nextAt - sr.state.raceTime) <= 5.01);
  await g.close(); await env.close();
});

t('TCP slow-start: a wall hit cuts the top speed to 40 %, it doubles each second up to 50 % then grows slowly back to 100 %; the top-speed factor follows', async () => {
  const { env, g } = await open(); await g.sim(1);
  const r = await g.page.evaluate(() => {
    const sr = window.__sr, N = sr.NW, o = {}; sr.player.hits = (sr.player.hits || 0); N.hits = sr.player.hits; N.cwnd = 1; N.lapAt = sr.state.raceTime;
    sr.player.hits++; sr.nwTick(0.016); o.cut = N.cwnd; o.crashes = N.crashes; o.k = sr.nwTopK() / sr.nwLeakK();
    for (let i = 0; i < 4; i++) sr.nwTick(0.25); o.after1 = N.cwnd; for (let i = 0; i < 120; i++) sr.nwTick(0.1); o.after13 = N.cwnd; return o;
  });
  assert.equal(r.cut, 0.4); assert.equal(r.crashes, 1); assert.ok(Math.abs(r.k - 0.4) < 0.001, JSON.stringify(r)); assert.ok(r.after1 > 0.5 && r.after1 < 0.85, JSON.stringify(r)); assert.equal(r.after13, 1);
  await g.close(); await env.close();
});

t('memory leak: top speed leaks up to -20 % during a lap and is restored when the lap number goes up ("garbage collected")', async () => {
  const { env, g } = await open(); await g.sim(1);
  const r = await g.page.evaluate(() => {
    const sr = window.__sr, N = sr.NW, S = sr.state, o = {}; N.cwnd = 1; N.lapAt = 0; S.raceTime = 20; o.k20 = sr.nwLeakK(); S.raceTime = 200; o.kcap = sr.nwLeakK();
    S.raceTime = 60; sr.player.lap = N.lap + 1; sr.nwTick(0.016); o.afterGc = sr.nwLeakK(); o.gcs = N.gcs; return o;
  });
  assert.ok(r.k20 < 1 && r.k20 > 0.9, JSON.stringify(r)); assert.ok(Math.abs(r.kcap - 0.8) < 0.001); assert.ok(r.afterGc > 0.99 && r.gcs === 1, JSON.stringify(r));
  await g.close(); await env.close();
});

t('the TCP window really slows the car: after a crash the top speed in the same stretch is lower than without it', async () => {
  const { env, g } = await open(); await g.page.keyboard.down('ArrowUp'); await g.sim(2);
  const run = async cw => { await g.page.evaluate(cw => { const sr = window.__sr, p = sr.player, i = 40, t = sr.track.tans[i]; p.x = sr.track.pts[i].x; p.z = sr.track.pts[i].z; p.h = Math.atan2(-t.z, t.x); p.vx = t.x * 45; p.vz = t.z * 45; p.vf = 45; p.idx = p.prog = i; sr.NW.cwnd = cw; sr.NW.lagT = 0; sr.NW.nextAt = 1e9; sr.NW.hits = p.hits || 0; }, cw); await g.sim(0.6); return g.ev(sr => Math.hypot(sr.player.vx, sr.player.vz)); };
  const slow = await run(0.4), free = await run(1);
  assert.ok(slow < free - 8, JSON.stringify({ slow, free }));
  await g.close(); await env.close();
});

t('pause card: Network cycles on → test → off (off = no pill, no cut); the three switches turn parts off; saved; online always off; results line', async () => {
  const { env, g } = await open(); await g.sim(1);
  await g.page.keyboard.press('KeyP'); await g.tick(1);
  const txt = id => g.page.evaluate(i => document.getElementById(i).textContent, id);
  assert.match(await txt('pnet'), /on/); await g.page.click('#pnet'); assert.match(await txt('pnet'), /test/);
  await g.page.click('#pnetlag'); assert.match(await txt('pnetlag'), /☐/); assert.equal(await g.ev(sr => sr.NW.on.lag), false);
  await g.page.click('#pnettcp'); await g.page.click('#pnetleak'); assert.equal(await g.ev(sr => sr.nwTopK()), 1);
  await g.page.click('#pnet'); assert.match(await txt('pnet'), /off/); assert.equal(await g.ev(sr => sr.nwOn()), false);
  assert.equal(JSON.parse(await g.ev(() => localStorage.getItem('sr:nwOn'))).lag, false);
  await g.page.evaluate(() => { const sr = window.__sr; sr.NW.mode = 'on'; sr.NW.spikes = 2; sr.NW.crashes = 1; sr.NW.gcs = 1; sr.resultsWith(0, 0); });
  assert.match(await g.ev(() => document.getElementById('msg').textContent), /Network: 2 lag spikes · 1 slow-start · 1 garbage collection/);
  await g.page.evaluate(() => { window.__sr.mp.on = true; }); assert.equal(await g.ev(sr => sr.nwOn()), false);
  await g.close(); await env.close();
});

for (const [w, h] of [[640, 300], [740, 360], [844, 390]]) {
  t(`phone ${w}x${h}: the pause card with the four network buttons fits; the status pill overlaps no control; a tap toggles`, async () => {
    const { env, g } = await open({ mobile: true, size: { width: w, height: h } }); await g.sim(1); await g.tick(2);
    const pill = await g.page.evaluate(() => { const R = e => { const q = e.getBoundingClientRect(); return { l: q.left, t: q.top, r: q.right, b: q.bottom }; }, p = document.getElementById('netpill'), me = R(p), ov = (a, o) => a.l < o.r - 1 && a.r > o.l + 1 && a.t < o.b - 1 && a.b > o.t + 1; return { vis: getComputedStyle(p).display !== 'none', hits: [...document.querySelectorAll('button[data-k], #speed, #mini, .hud, #powerbar')].filter(e => e.offsetParent && ov(me, R(e))).map(e => e.id || e.className) }; });
    assert.ok(pill.vis); assert.deepEqual(pill.hits, [], JSON.stringify(pill));
    await g.page.keyboard.press('KeyP'); await g.tick(1);
    const r = await g.page.evaluate(() => { const c = document.querySelector('#pausebox > div').getBoundingClientRect(); return { cb: c.bottom, ct: c.top, h: innerHeight, b: document.getElementById('pnetleak').getBoundingClientRect().bottom }; });
    assert.ok(r.cb <= r.h + 1 && r.ct >= -1 && r.b <= r.h, JSON.stringify(r));
    await g.page.click('#pnetleak'); assert.equal(await g.ev(sr => sr.NW.on.leak), false);
    await g.close(); await env.close();
  });
}
