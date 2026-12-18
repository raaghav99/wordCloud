// Preview 121 (EXPERIMENT X15 Nitro market): the tank is a wallet; nitro has a moving price; earn by clean driving; interest in a surge
import test from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame } from './helpers.mjs';
const t = process.env.PREVIEW === 'preview121' ? test : test.skip;

t('off by default in tests (mkt=0) and the ticker is hidden', async () => {
  const env = await startEnv(); const g = await openGame(env, { track: 1 });
  assert.equal(await g.ev(sr => sr.mkt.on), false);
  await g.race(); await g.sim(2);
  assert.equal(await g.ev(() => document.getElementById('mkt').style.display), 'none');
  assert.ok(await g.ev(sr => sr.player.nitro) > 0.9);
  await g.close(); await env.close();
});

t('market on: you start with 30 coins, the ticker shows price and coins, price stays within 0.4-3', async () => {
  const env = await startEnv(); const g = await openGame(env, { track: 1, query: 'mkt=1' });
  assert.ok(Math.abs(await g.ev(sr => sr.player.nitro) - 0.3) < 0.01);
  await g.race(); await g.sim(1);
  const txt = await g.ev(() => document.getElementById('mkt').textContent);
  assert.match(txt, /NITRO 1\.0×/); assert.match(txt, /💰 \d+/);
  const ps = []; for (let i = 0; i < 40; i++) ps.push(await g.page.evaluate(x => window.__sr.marketPrice(x), i * 2));
  assert.ok(Math.min(...ps) >= 0.4 && Math.max(...ps) <= 3, 'range ' + Math.min(...ps) + '..' + Math.max(...ps));
  await g.close(); await env.close();
});

t('no free refill: with the market on, idle nitro does not regenerate by itself, clean driving earns', async () => {
  const env = await startEnv(); const g = await openGame(env, { track: 1, query: 'mkt=1.5' });
  await g.race(); const n0 = await g.ev(sr => sr.player.nitro);
  await g.sim(3); // standing still: nothing earned (speed < 12)
  assert.ok(Math.abs(await g.ev(sr => sr.player.nitro) - n0) < 0.005, 'idle');
  await g.page.keyboard.down('ArrowUp'); await g.sim(4);
  assert.ok(await g.ev(sr => sr.player.nitro) > n0, 'earns while driving');
  assert.ok(await g.ev(sr => sr.mkt.earned) > 0);
  await g.close(); await env.close();
});

t('price scales the cost: nitro drains faster at a high price than a low one', async () => {
  const drain = async price => {
    const env = await startEnv(); const g = await openGame(env, { track: 1, query: 'mkt=' + price });
    await g.race(); await g.page.keyboard.down('ArrowUp'); await g.sim(3);
    await g.ev(sr => { sr.player.nitro = 0.9; sr.mkt.spent = 0; }); await g.page.keyboard.down('Shift'); await g.sim(1.5);
    const sp = await g.ev(sr => sr.mkt.spent); await g.close(); await env.close(); return sp;
  };
  const cheap = await drain(0.5), dear = await drain(2.5);
  assert.ok(dear > cheap * 2.5, `cheap ${cheap} dear ${dear}`);
});

t('a surge pays interest when you hold your coins; results show the market line; online (mp.on) never', async () => {
  const env = await startEnv(); const g = await openGame(env, { track: 1, query: 'mkt=2.8' });
  await g.race(); await g.ev(sr => { sr.player.nitro = 0.6; });
  await g.page.keyboard.down('ArrowUp'); await g.sim(7);
  assert.ok(await g.ev(sr => sr.mkt.interest) > 0.5, 'interest');
  assert.ok(await g.ev(sr => sr.mkt.surge) >= 1, 'surge flagged');
  await g.page.evaluate(() => window.__sr.resultsWith(0, 0));
  assert.match(await g.ev(() => document.getElementById('msg').textContent), /Nitro market: earned \d+ · spent \d+/);
  await g.page.evaluate(() => { window.__sr.mp.on = true; window.__sr.marketReset(); });
  assert.equal(await g.ev(sr => sr.mkt.on), false);
  await g.close(); await env.close();
});
