// Preview 107 (manual-play fix after 106): on a 640x300 phone the start menu panel stays on screen with a full profile (the tip line hides); on a bigger phone the tip stays.
import test from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame } from './helpers.mjs';

const seed = { 'sr:profile': { races: 15, wins: 12, podiums: 14, top: 187 }, 'sr:last': { place: 1, t: 140, track: 'Green Valley' }, 'sr:streak': 3, 'sr:best:0': 63.2, 'sr:best:3': 101.5 };
const probe = g => g.ev(() => { const b = document.querySelector('#menu .gbox').getBoundingClientRect(), t = document.getElementById('mtip'); const gb = document.querySelector('#menu .gbox'); return { bottom: b.bottom, h: innerHeight, over: gb.scrollHeight - gb.clientHeight, tip: getComputedStyle(t).display }; });

test('640x300 menu: panel inside the screen, tip hidden', async () => {
  const env = await startEnv();
  const g = await openGame(env, { track: 1, mobile: true, menu: true, size: { width: 640, height: 300 }, seed });
  const r = await probe(g);
  assert.ok(r.bottom <= r.h, `panel bottom ${r.bottom} within ${r.h}`);
  assert.ok(r.over <= 1, `panel content fits without scrolling (overflow ${r.over}px)`);
  assert.equal(r.tip, 'none');
  await g.close(); await env.close();
});

test('844x390 menu: tip still shown, panel inside the screen', async () => {
  const env = await startEnv();
  const g = await openGame(env, { track: 1, mobile: true, menu: true, size: { width: 844, height: 390 }, seed });
  const r = await probe(g);
  assert.ok(r.bottom <= r.h); assert.ok(r.over <= 1, `fits (${r.over})`); assert.notEqual(r.tip, 'none');
  await g.close(); await env.close();
});

test('a saving warning stays visible even on the small phone', async () => {
  const env = await startEnv();
  const g = await openGame(env, { track: 1, mobile: true, menu: true, size: { width: 640, height: 300 } });
  await g.ev(() => { const t = document.getElementById('mtip'); t.textContent = '⚠ This browser blocks saving'; t.classList.add('warn'); });
  assert.notEqual((await probe(g)).tip, 'none');
  await g.close(); await env.close();
});
