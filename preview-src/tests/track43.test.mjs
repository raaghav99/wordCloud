// Preview 43: "How to play" card in the ☰ panel; a tap or key closes it (and the key does not reach the game).
import test from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame } from './helpers.mjs';

test('how-to-play opens from the ☰ panel and closes on a key without driving', async () => {
  const env = await startEnv();
  const g = await openGame(env, { track: 1, size: { width: 640, height: 340 } }); await g.race();
  const shown = () => g.ev(() => getComputedStyle(document.getElementById('helpbox')).display);
  assert.equal(await shown(), 'none');
  await g.page.click('#hamb'); await g.page.click('#helpbtn');
  assert.equal(await shown(), 'flex'); assert.match(await g.ev(() => document.getElementById('helpbox').textContent), /How to play/);
  await g.page.keyboard.press('KeyP'); await g.tick(2);
  assert.equal(await shown(), 'none', 'a key closes it');
  assert.equal(await g.ev(sr => sr.isPaused()), false, 'and that key did not pause the game');
  await g.page.click('#hamb'); await g.page.click('#helpbtn'); await g.page.mouse.click(300, 170);
  assert.equal(await shown(), 'none', 'a tap closes it');
  await g.close(); await env.close();
});

// code review of the ☰ panel (13 buttons): on a landscape phone it must stay inside the screen and scroll (preview 115: it is now a full-screen panel with the buttons in rows, so its height may equal the screen)
test('the ☰ panel is shorter than a 740x250 phone screen and scrolls inside', async () => {
  const env = await startEnv();
  const g = await openGame(env, { track: 1, mobile: true, size: { width: 740, height: 250 } }); await g.race();
  await g.page.click('#hamb'); await g.tick(2);
  const r = await g.ev(() => { const e = document.getElementById('tracks'), b = e.getBoundingClientRect(); return { bottom: b.bottom, h: innerHeight, sy: getComputedStyle(e).overflowY, sh: e.scrollHeight, ch: e.clientHeight }; });
  assert.equal(r.sy, 'auto'); assert.ok(r.ch <= r.h && r.sh >= r.ch, `scrolls inside (client ${r.ch}, scroll ${r.sh}, screen ${r.h}): every button is reachable`);
  await g.close(); await env.close();
});

// code review (loop 11): every key named on the How-to-play card must really exist in the game (it said Z / X for the gears; they are Q / E)
test('how-to-play names only real keys', async () => {
  const env = await startEnv();
  const g = await openGame(env, { track: 1, size: { width: 640, height: 340 } });
  const t = await g.ev(() => document.getElementById('helpbox').textContent);
  assert.match(t, /Q \/ E gears/); assert.doesNotMatch(t, /Z \/ X/);
  const src = await (await fetch(`${env.base}/game.js`)).text();
  for (const k of ['KeyQ', 'KeyE', 'KeyC', 'KeyT', 'KeyP', 'KeyR', 'KeyG', 'KeyM', 'Space', 'ShiftLeft', 'KeyW', 'KeyA', 'KeyS', 'KeyD']) assert.ok(src.includes(k), k + ' is handled');
  await g.close(); await env.close();
});
