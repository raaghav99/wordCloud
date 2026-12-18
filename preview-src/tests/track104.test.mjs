// Preview 104 (ideas 154, 158): Calm mode stops the podium rise and hides the confetti; Enter on the start menu starts a local race (not while a button/field has focus).
import test from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame } from './helpers.mjs';

test('Calm mode: podium does not animate, confetti hidden', async () => {
  const env = await startEnv();
  const g = await openGame(env, { track: 1, size: { width: 1280, height: 720 } }); await g.race();
  const r = await g.ev(() => { const sr = window.__sr; sr.player.finishT = 100; sr.player.finished = true; sr.state.mode = 'finished';
    const out = {}; for (const calm of [false, true]) { document.body.classList.toggle('calm', calm); sr.resetRace && 0; sr.showLocalResults();
      const pd = document.querySelector('.podium .pd'), cf = document.querySelector('.podium .confetti');
      out[calm] = { anim: pd ? getComputedStyle(pd).animationName : 'none', conf: cf ? getComputedStyle(cf).display : 'none' }; }
    return out; });
  assert.equal(r.true.anim, 'none'); assert.equal(r.true.conf, 'none');
  assert.notEqual(r.false.anim, 'none', 'normal mode still animates (sanity check of the test)');
  await g.close(); await env.close();
});

test('Enter on the start menu starts a race; ignored when a button is focused', async () => {
  const env = await startEnv();
  const g = await openGame(env, { track: 1, menu: true, size: { width: 1280, height: 720 } });
  await g.ev(() => { const b = document.getElementById('mlocal'); b.disabled = false; window.__clicks = 0; b.addEventListener('click', e => { window.__clicks++; e.stopImmediatePropagation(); }, true); });
  await g.ev(() => document.activeElement && document.activeElement.blur());
  await g.page.keyboard.press('Enter');
  assert.equal(await g.ev(() => window.__clicks), 1);
  await g.ev(() => document.getElementById('mlocal').focus());
  await g.page.keyboard.press('Enter');   // the focused button handles its own Enter (one more click), not two
  assert.equal(await g.ev(() => window.__clicks), 2);
  await g.close(); await env.close();
});
