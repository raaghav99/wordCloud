// preview 115 review fixes (2026-12-19): F3/backquote ignored while typing, tall results card may scroll by touch, diagnostics label, remote paint fallback.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame } from './helpers.mjs';
const t = process.env.PREVIEW === 'preview115' ? test : test.skip;
const env = await startEnv();
t('a backquote typed into a text box does not toggle the diagnostics box', async () => {
  const g = await openGame(env, { track: 1, menu: true });
  try {
    const r = await g.ev(() => {
      const i = document.createElement('input'); document.body.appendChild(i); i.focus();
      const e = new KeyboardEvent('keydown', { code: 'Backquote', key: '`', bubbles: true, cancelable: true });
      i.dispatchEvent(e); return e.defaultPrevented;
    });
    assert.equal(r, false, 'not swallowed in an input');
    const r2 = await g.ev(() => { const e = new KeyboardEvent('keydown', { code: 'F3', bubbles: true, cancelable: true }); document.body.dispatchEvent(e); return e.defaultPrevented; });
    assert.equal(r2, true, 'F3 outside inputs still toggles');
  } finally { await g.close(); }
});
t('touchmove inside the results card is not blocked (it can scroll); on the track it still is', async () => {
  const g = await openGame(env, { track: 1, size: { width: 640, height: 300 }, mobile: true });
  try {
    const r = await g.ev(() => {
      const card = document.createElement('div'); card.className = 'card'; document.getElementById('msg').appendChild(card);
      const mk = () => new Event('touchmove', { bubbles: true, cancelable: true });
      const a = mk(); card.dispatchEvent(a);
      const b = mk(); document.getElementById('game').dispatchEvent(b);
      return [a.defaultPrevented, b.defaultPrevented];
    });
    assert.deepEqual(r, [false, true]);
  } finally { await g.close(); }
});
t('the diagnostics label names this build, not v124', async () => {
  const g = await openGame(env, { track: 1, menu: true });
  try {
    const src = await g.page.evaluate(async () => (await fetch('./game.js?v=187')).text());
    assert.ok(src.includes('build preview115 v187') && !src.includes('build v124'));
  } finally { await g.close(); }
});
t('640x300: minimap and speed gauge no longer touch; no idle sun-effect canvas; restart clears stuck timers; pause box can scroll', async () => {
  const g = await openGame(env, { track: 1, size: { width: 640, height: 300 }, mobile: true });
  try {
    await g.race(); await g.tick(5);
    const r = await g.ev(() => {
      const b = id => document.getElementById(id).getBoundingClientRect();
      const m = b('mini'), s = b('speed');
      const overlap = m.right > s.left && m.left < s.right && m.bottom > s.top && m.top < s.bottom;
      return { overlap, sunfx: !!document.getElementById('sunfx') };
    });
    assert.equal(r.overlap, false, 'mini vs gauge');
    assert.equal(r.sunfx, false, 'no sunfx canvas while off');
    const st = await g.ev(sr => { sr.player.stillT = 9; sr.player.wrongT = 9; sr.resetRace(); return [sr.player.stillT, sr.player.wrongT]; });
    assert.deepEqual(st, [0, 0]);
    const css = await g.ev(() => { const p = document.getElementById('pausebox'); return p && p.firstElementChild ? getComputedStyle(p.firstElementChild).overflowY : 'none'; });
    assert.equal(css, 'auto');
  } finally { await g.close(); await env.close(); }
});
