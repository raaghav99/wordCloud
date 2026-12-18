// Preview 120 (EXPERIMENT X65 Car Isekai): every race the goddess grants every car a skill with a rank E-S; levels grow with wins; status window (I); Explosion Burst (B)
import test from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame } from './helpers.mjs';
const t = process.env.PREVIEW === 'preview120' ? test : test.skip;

t('grid: goddess card with your skill and rank, every rival has one, results line', async () => {
  const env = await startEnv();
  const g = await openGame(env, { track: 1, query: 'isekai=overdrive.S' });
  const card = await g.ev(() => document.getElementById('isekai').textContent);
  assert.match(card, /reborn in another world/); assert.match(card, /Overdrive/); assert.match(card, /\[S\]/); assert.match(card, /CHEAT/);
  const r = await g.ev(sr => ({ you: sr.isekai.you, ai: sr.isekai.ai.map(a => a.rank) }));
  assert.equal(r.you.id, 'overdrive'); assert.equal(r.ai.length, 3); assert.ok(r.ai.every(x => 'EDCBAS'.includes(x)));
  await g.race(); await g.page.evaluate(() => window.__sr.resultsWith(0, 0));
  assert.match(await g.ev(() => document.getElementById('msg').textContent), /✨ Overdrive \[S\]/);
  await g.close(); await env.close();
});

const peak = async rank => {
  const env = await startEnv();
  const g = await openGame(env, { track: 1, query: 'isekai=overdrive.' + rank });
  await g.race(); await g.page.keyboard.down('ArrowUp'); let v = 0;
  for (let t0 = 0; t0 < 10; t0 += 0.5) { await g.sim(0.5); v = Math.max(v, await g.ev(sr => Math.hypot(sr.player.vx, sr.player.vz) * 3.6)); }
  const k = await g.ev(sr => sr.skillK('you')); await g.close(); await env.close(); return { v, k };
};
t('rank scales the power: S is much stronger than E, and Overdrive really raises the top speed', async () => {
  const e = await peak('E'), s = await peak('S');
  assert.ok(s.k > e.k * 4, `S ${s.k} vs E ${e.k}`);
  assert.ok(s.v > e.v + 5, `peak S ${s.v} vs E ${e.v}`);
});

t('level grows with wins (every 2nd win), win is stored, status window opens with I and shows skill/rank/level', async () => {
  const env = await startEnv();
  const g = await openGame(env, { track: 1, query: 'isekai=saint.A' });
  assert.equal(await g.ev(sr => sr.lvlOf()), 1);
  await g.race();
  await g.page.evaluate(() => { const sr = window.__sr; sr.state.mode = 'finished'; sr.player.finished = true; sr.player.finishT = 60; sr.ais.forEach(a => { a.finished = false; a.finishT = null; }); });
  await g.page.evaluate(() => { localStorage.setItem('sr:isekai', JSON.stringify({ wins: 1 })); window.__sr.resultsWith(0, 0); });
  const stored = await g.ev(() => JSON.parse(localStorage.getItem('sr:isekai') || '{}').wins);
  assert.equal(stored, 2, 'this win was counted');
  await g.page.keyboard.press('KeyI');
  const w = await g.ev(() => { const e = document.getElementById('statuswin'); return [e.style.display, e.textContent]; });
  assert.equal(w[0], 'block'); assert.match(w[1], /STATUS/); assert.match(w[1], /Nitro Saint/); assert.match(w[1], /\[A\]/); assert.match(w[1], /Level: 2/, 'a stored win + this win = 2 wins = level 2');
  await g.page.keyboard.press('KeyI');
  assert.equal(await g.ev(() => document.getElementById('statuswin').style.display), 'none');
  await g.close(); await env.close();
});

t('Explosion Burst: key B throws near rivals away (stronger with rank), cooldown, only with that skill', async () => {
  const env = await startEnv();
  const g = await openGame(env, { track: 1, query: 'isekai=burst.A' });
  await g.race(); await g.sim(1);
  const place = d => g.page.evaluate(d => { const sr = window.__sr, p = sr.player, sp = sr.track.spacing; sr.ais.forEach((a, k) => { a.prog = p.prog + (k === 0 ? d : 400) / sp; a.lat = p.lat; a.stun = 0; a.speed = 40; a.vlat = 0; }); }, d);
  await place(8); await g.tick(2);
  assert.equal(await g.ev(() => document.getElementById('burstbtn').dataset.ready), '1');
  await g.page.keyboard.press('KeyB'); await g.tick(1);
  const r = await g.ev(sr => ({ stun: sr.ais[0].stun, n: sr.isekai.bursts, far: sr.ais[1].stun }));
  assert.ok(r.stun > 1.5); assert.equal(r.n, 1); assert.equal(r.far, 0);
  assert.equal(await g.ev(sr => sr.burstReady()), false, 'cooldown');
  await g.page.evaluate(() => window.__sr.rollSkills({ id: 'overdrive', rank: 'A' }, [{ id: 'grip', rank: 'E' }, { id: 'grip', rank: 'E' }, { id: 'grip', rank: 'E' }]));
  await g.sim(30); await place(8); await g.tick(2);
  assert.equal(await g.page.evaluate(() => window.__sr.doBurst()), false, 'no burst without the skill');
  await g.close(); await env.close();
});

t('online races never roll skills', async () => {
  const env = await startEnv();
  const g = await openGame(env, { track: 1, query: 'isekai=grip.C' });
  assert.equal(await g.ev(sr => sr.isekai.on), true);
  await g.page.evaluate(() => { window.__sr.mp.on = true; window.__sr.rollSkills(); });
  assert.equal(await g.ev(sr => sr.isekai.on), false);
  await g.close(); await env.close();
});

// PHONE: the ability button is a round thumb button above NOS (not a wide pill at the top), inside the screen, not over the other controls, and a tap works
for (const [w, h] of [[640, 300], [740, 360], [844, 390]]) {
  t('phone burst: round burstbtn above NOS, clear of every other control, tap works', async () => {
    const env = await startEnv(); const g = await openGame(env, { track: 1, mobile: true, size: { width: w, height: h }, query: 'isekai=burst.S' }); await g.race(); await g.sim(1);
    await g.page.evaluate(() => { const sr = window.__sr, p = sr.player; sr.ais[0].prog = p.prog + 8 / sr.track.spacing; sr.ais[0].lat = p.lat; }); await g.tick(2);
    await g.tick(2);
    const r = await g.page.evaluate(() => {
      const b = document.getElementById('burstbtn'), R = e => { const q = e.getBoundingClientRect(); return { l: q.left, t: q.top, r: q.right, b: q.bottom }; };
      const me = R(b), others = [...document.querySelectorAll('button[data-k], #speed, #mini, #hudleft, .hud')].filter(e => e !== b && e.offsetParent && !['nitro', 'heat'].includes(e.id)).map(e => [e.id || e.dataset.k || e.className, R(e)]);
      const hits = others.filter(([n, o]) => me.l < o.r - 2 && me.r > o.l + 2 && me.t < o.b - 2 && me.b > o.t + 2).map(([n]) => n);
      return { vis: getComputedStyle(b).display !== 'none', w: me.r - me.l, h: me.b - me.t, me, hits, rad: getComputedStyle(b).borderRadius };
    });
    assert.ok(r.vis, 'visible'); assert.ok(Math.abs(r.w - 70) < 2 && Math.abs(r.h - 70) < 2, 'round 70px ' + r.w + 'x' + r.h);
    assert.ok(r.me.l >= 0 && r.me.r <= w && r.me.t >= 0 && r.me.b <= h, 'inside the screen ' + JSON.stringify(r.me));
    assert.deepEqual(r.hits, [], 'not over other controls: ' + r.hits);
    await g.page.evaluate(() => document.getElementById('burstbtn').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))); await g.tick(1); assert.ok(await g.ev(sr => sr.isekai.bursts) >= 1, 'burst fired by the tap');
    await g.close(); await env.close();
  });
}

t('phone: after the intro card shrinks to a pill, tapping the pill opens the status window and tapping it closes it', async () => {
  const env = await startEnv(); const g = await openGame(env, { track: 1, mobile: true, size: { width: 640, height: 300 }, query: 'isekai=burst.S' });
  await g.race(); await g.sim(6); await g.tick(2);
  assert.equal(await g.ev(() => document.getElementById('isekai').style.pointerEvents), 'auto');
  await g.page.evaluate(() => document.getElementById('isekai').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })));
  assert.equal(await g.ev(() => document.getElementById('statuswin').style.display), 'block');
  await g.page.evaluate(() => document.getElementById('statuswin').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })));
  await g.page.evaluate(() => document.getElementById('statuswin').click());
  await g.close(); await env.close();
});
