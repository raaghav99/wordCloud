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
    const src = await g.page.evaluate(async () => (await fetch('./game.js?v=186')).text());
    assert.ok(src.includes('build preview115 v186') && !src.includes('build v124'));
  } finally { await g.close(); await env.close(); }
});
