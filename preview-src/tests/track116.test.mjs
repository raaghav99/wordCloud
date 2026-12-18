// Preview 116 (EXPERIMENT X51 Dice of Fate): every offline race rolls a d6 for you and each rival
import test from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame } from './helpers.mjs';
// experiment test: only meaningful on the Dice of Fate preview
const t = process.env.PREVIEW === 'preview116' ? test : test.skip;

t('a die is rolled on the grid: banner, every racer has a face 1-6, results line', async () => {
  const env = await startEnv();
  const g = await openGame(env, { track: 1, query: 'dice=5' });
  const r = await g.ev(sr => ({ on: sr.fate.on, you: sr.fate.you, ai: sr.fate.ai.slice() }));
  assert.equal(r.on, true); assert.equal(r.you, 5); assert.equal(r.ai.length, 3);
  assert.ok(r.ai.every(x => x >= 1 && x <= 6));
  const txt = await g.ev(() => document.getElementById('fate').textContent);
  assert.match(txt, /🎲 5/); assert.match(txt, /Mirror steering/);
  await g.race(); await g.page.evaluate(() => window.__sr.resultsWith(0, 0));
  assert.match(await g.ev(() => document.getElementById('msg').textContent), /🎲 5: Mirror steering/);
  await g.close(); await env.close();
});

const topSpeed = async (face, sec) => {
  const env = await startEnv();
  const g = await openGame(env, { track: 1 });
  await g.page.evaluate(f => window.__sr.rollDice(f, [1, 1, 1]), face);
  await g.race(); await g.page.keyboard.down('ArrowUp'); let v = 0;
  for (let t = 0; t < sec; t += 0.5) { await g.sim(0.5); v = Math.max(v, await g.ev(sr => Math.hypot(sr.player.vx, sr.player.vz) * 3.6)); }
  const nitro = await g.ev(sr => sr.player.nitro);
  await g.close(); await env.close(); return { v, nitro };
};

t('+100 km/h is much faster than the baseline and -100 km/h is slower', async () => {
  const base = await topSpeed(1, 10), plus = await topSpeed(2, 10), minus = await topSpeed(3, 10);
  assert.ok(plus.v > base.v + 15, `plus ${plus.v} vs base ${base.v}`);
  assert.ok(minus.v < base.v - 15, `minus ${minus.v} vs base ${base.v}`);
});

t('unlimited nitro keeps the bar full while holding nitro', async () => {
  const env = await startEnv();
  const g = await openGame(env, { track: 1 });
  await g.page.evaluate(() => window.__sr.rollDice(1, [2, 2, 2]));
  await g.race(); await g.page.keyboard.down('ArrowUp'); await g.page.keyboard.down('ShiftLeft'); await g.sim(5);
  assert.ok(await g.ev(sr => sr.player.nitro) > 0.99);
  await g.close(); await env.close();
});

t('reverse swaps gas/brake for 6 s, mirror flips steering, curses wear off, grip is a face', async () => {
  const env = await startEnv();
  const g = await openGame(env, { track: 1 });
  await g.page.evaluate(() => window.__sr.rollDice(4, [1, 1, 1]));
  await g.race();
  assert.equal(await g.ev(sr => sr.fateOn('you', 'reverse')), true);
  await g.sim(7);
  assert.equal(await g.ev(sr => sr.fateOn('you', 'reverse')), false, 'curse over after 6 s');
  await g.page.evaluate(() => window.__sr.rollDice(6, [1, 1, 1]));
  assert.equal(await g.ev(sr => sr.fateOn('you', 'grip')), true);
  await g.close(); await env.close();
});

t('online races never roll', async () => {
  const env = await startEnv();
  const g = await openGame(env, { track: 1, query: 'dice=3' });
  assert.equal(await g.ev(sr => sr.fate.on), true);
  await g.page.evaluate(() => { window.__sr.mp.on = true; window.__sr.rollDice(2); });
  assert.equal(await g.ev(sr => sr.fate.on), false);
  await g.close(); await env.close();
});
