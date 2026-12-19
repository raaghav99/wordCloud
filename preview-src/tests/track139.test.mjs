// Preview 139 (CONCEPT "Deals": betting + slipstream pact, IDEAS X12 X14). Pause card: Deals on/test/off + Bet. Offline only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame } from './helpers.mjs';
const t = process.env.PREVIEW === 'preview139' ? test : test.skip;
const open = async (o = {}) => { const env = await startEnv(); const g = await openGame(env, { track: 1, query: 'deal=on', ...o }); await g.race(); return { env, g }; };
const ahead = gap => { const sr = window.__sr, p = sr.player, a = sr.ais[0]; a.prog = p.prog + gap / sr.track.spacing; a.lat = p.lat || 0; a.finished = false; };

t('bet settles once: top 3 won = +20, "win" lost = -20, coins saved, never below 0; no bet = no line', async () => {
  const { env, g } = await open(); await g.sim(1);
  const r = await g.page.evaluate(() => {
    const sr = window.__sr, D = sr.DEAL, p = sr.player, o = {}; localStorage.removeItem('sr:dealCoins'); D.coins = 100; D.settled = null;
    p.prog += 5000; D.bet = 'top3'; o.s1 = sr.dealSettle(); o.again = sr.dealSettle() === o.s1; o.coins1 = D.coins;
    D.settled = null; D.bet = 'win'; o.s2 = sr.dealSettle(); o.coins2 = D.coins; p.prog -= 10000; D.settled = null; D.bet = 'win'; o.s3 = sr.dealSettle(); o.coins3 = D.coins;
    D.settled = null; D.coins = 10; D.bet = 'top3'; sr.dealSettle(); o.floor = D.coins; D.settled = null; D.bet = 'none'; o.none = sr.dealSettle(); o.saved = JSON.parse(localStorage.getItem('sr:dealCoins')); return o;
  });
  assert.equal(r.s1.win, true); assert.equal(r.s1.gain, 20); assert.ok(r.again); assert.equal(r.coins1, 120); assert.equal(r.s2.gain, 80); assert.equal(r.coins2, 200);
  assert.equal(r.s3.win, false); assert.equal(r.coins3, 180); assert.equal(r.floor, 0); assert.equal(r.none, null); assert.equal(r.saved, 0);
  await g.close(); await env.close();
});

t('results line shows the bet outcome and the pact counts; pause card bet button cycles none → top 3 → win and locks once the race is running', async () => {
  const { env, g } = await open(); await g.page.keyboard.press('KeyP'); await g.tick(1);
  const txt = () => g.page.evaluate(() => document.getElementById('pbet').textContent);
  await g.page.evaluate(() => { window.__sr.DEAL.coins = 100; window.__sr.DEAL.bet = 'none'; }); await g.page.click('#pbet'); assert.match(await txt(), /top 3/); await g.page.click('#pbet'); assert.match(await txt(), /win \(\+80\)/); await g.page.click('#pbet'); assert.match(await txt(), /none/);
  await g.page.click('#pbet'); await g.page.evaluate(() => { window.__sr.state.raceTime = 10; }); await g.page.click('#pbet'); assert.equal(await g.ev(sr => sr.DEAL.bet), 'top3', 'locked');
  await g.page.keyboard.press('KeyP'); await g.tick(1);
  await g.page.evaluate(() => { const sr = window.__sr; sr.player.prog += 5000; sr.DEAL.accepted = 2; sr.DEAL.betrayed = 1; sr.DEAL.declined = 1; sr.resultsWith(0, 0); });
  const m = await g.ev(() => document.getElementById('msg').textContent); assert.match(m, /Bet top 3: WON \+20 → \d+ coins/); assert.match(m, /Pacts: 2 accepted · 1 betrayed you · 1 declined/);
  await g.close(); await env.close();
});

t('a rival 4–40 units ahead offers a pact (round 🤝 / ✖ buttons); accept starts it, decline / timeout counts as declined; no offer when nobody is ahead', async () => {
  const { env, g } = await open(); await g.sim(1);
  await g.page.evaluate(() => { const sr = window.__sr; for (const a of sr.ais) a.prog = sr.player.prog - 500; sr.state.raceTime = sr.DEAL.nextOffer + 1; sr.dealTick(0.05); });
  assert.equal(await g.ev(sr => sr.DEAL.offer), null);
  await g.page.evaluate(ahead => { eval('(' + ahead + ')')(15); window.__sr.state.raceTime += 5; window.__sr.dealTick(0.05); }, ahead.toString());
  assert.equal(await g.ev(sr => sr.DEAL.offer && sr.DEAL.offer.k), 0); assert.equal(await g.ev(() => getComputedStyle(document.getElementById('dealbar')).display), 'flex');
  assert.match(await g.ev(() => document.getElementById('dealpill').textContent), /Blue offers a draft pact/);
  await g.page.evaluate(() => { window.__sr.dealAnswer(true); }); assert.equal(await g.ev(sr => sr.DEAL.pact.k), 0); assert.equal(await g.ev(sr => sr.DEAL.accepted), 1);
  await g.page.evaluate(() => { const sr = window.__sr; sr.DEAL.pact = null; sr.DEAL.nextOffer = 0; sr.dealTick(0.05); }); assert.ok(await g.ev(sr => sr.DEAL.offer), 'second offer');
  await g.page.evaluate(() => { for (let i = 0; i < 100; i++) window.__sr.dealTick(0.1); }); assert.equal(await g.ev(sr => sr.DEAL.declined), 1);
  await g.close(); await env.close();
});

t('pact: +5 % top speed only while you sit 2–16 units behind the partner in its lane; the partner eases; at the end it is honest or (35 %) brake-checks you', async () => {
  const { env, g } = await open(); await g.sim(1);
  const r = await g.page.evaluate(ahead => {
    const sr = window.__sr, D = sr.DEAL, o = {}; const f = eval('(' + ahead + ')'); D.pact = { k: 0, t: 20 }; D.offer = null;
    f(8); sr.dealTick(0.1); o.near = sr.dealTopK(); f(40); sr.dealTick(0.1); o.far = sr.dealTopK();
    D.rng = () => 0; f(10); sr.ais[0].speed = 50; D.pact = { k: 0, t: 0.05 }; sr.dealTick(0.1); o.brake = sr.ais[0].speed < 30; o.betrayed = D.betrayed;
    D.rng = () => 0.9; f(10); sr.ais[0].speed = 50; D.pact = { k: 0, t: 0.05 }; sr.dealTick(0.1); o.honest = sr.ais[0].speed > 40; o.betrayed2 = D.betrayed; return o;
  }, ahead.toString());
  assert.equal(r.near, 1.05); assert.equal(r.far, 1); assert.ok(r.brake && r.betrayed === 1 && r.honest && r.betrayed2 === 1, JSON.stringify(r));
  await g.close(); await env.close();
});

t('test mode offers early and always betrays; off / online = no offers, no bonus', async () => {
  const { env, g } = await open(); await g.sim(1);
  await g.page.evaluate(ahead => { const sr = window.__sr; sr.DEAL.mode = 'test'; sr.DEAL.nextOffer = 15; sr.state.raceTime = 4.1; eval('(' + ahead + ')')(12); sr.dealTick(0.05); }, ahead.toString());
  assert.ok(await g.ev(sr => sr.DEAL.offer), 'early offer');
  await g.page.evaluate(() => { const sr = window.__sr; sr.DEAL.offer = null; sr.DEAL.mode = 'off'; sr.state.raceTime = 500; sr.dealTick(0.05); });
  assert.equal(await g.ev(sr => sr.DEAL.offer), null); assert.equal(await g.ev(() => document.getElementById('dealpill').style.display), 'none'); assert.equal(await g.ev(sr => sr.dealTopK()), 1);
  await g.page.evaluate(() => { const sr = window.__sr; sr.DEAL.mode = 'on'; sr.mp.on = true; }); assert.equal(await g.ev(sr => sr.dealOn()), false);
  await g.close(); await env.close();
});

for (const [w, h] of [[640, 300], [740, 360], [844, 390]]) {
  t(`phone ${w}x${h}: the 🤝 / ✖ buttons are round, on screen, clear of every control and tappable; the pause card with the deal buttons fits`, async () => {
    const { env, g } = await open({ mobile: true, size: { width: w, height: h } }); await g.sim(1);
    await g.page.evaluate(ahead => { const sr = window.__sr; sr.state.raceTime = sr.DEAL.nextOffer + 1; eval('(' + ahead + ')')(15); sr.dealTick(0.05); }, ahead.toString()); await g.tick(1);
    const r = await g.page.evaluate(() => { const R = e => { const q = e.getBoundingClientRect(); return { l: q.left, t: q.top, r: q.right, b: q.bottom }; }, ov = (a, o) => a.l < o.r - 1 && a.r > o.l + 1 && a.t < o.b - 1 && a.b > o.t + 1, bs = ['dealyes', 'dealno'].map(i => document.getElementById(i)), bad = [];
      for (const b of bs) { const me = R(b); if (me.l < 0 || me.r > innerWidth || me.t < 0 || me.b > innerHeight || Math.abs(me.r - me.l - 46) > 2) bad.push('geom:' + b.id); for (const e of document.querySelectorAll('button[data-k], #speed, #mini, .hud, #powerbar, #dealpill')) if (e.offsetParent && !bs.includes(e) && ov(me, R(e))) bad.push(b.id + '×' + (e.id || e.className)); }
      return { vis: getComputedStyle(document.getElementById('dealbar')).display, bad }; });
    assert.equal(r.vis, 'flex'); assert.deepEqual(r.bad, []);
    await g.page.evaluate(() => document.getElementById('dealyes').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))); await g.tick(1); assert.equal(await g.ev(sr => sr.DEAL.accepted), 1, 'tap accepted');
    await g.page.keyboard.press('KeyP'); await g.tick(1);
    const c = await g.page.evaluate(() => { const q = document.querySelector('#pausebox > div').getBoundingClientRect(); return { cb: q.bottom, ct: q.top, h: innerHeight, b: document.getElementById('pbet').getBoundingClientRect().bottom }; });
    assert.ok(c.cb <= c.h + 1 && c.ct >= -1 && c.b <= c.h, JSON.stringify(c));
    await g.close(); await env.close();
  });
}
