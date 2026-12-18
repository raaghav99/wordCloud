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
