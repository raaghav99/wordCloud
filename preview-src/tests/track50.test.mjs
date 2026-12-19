// Preview 50: the five comfort options sit behind one "⚙ Options" row in the ☰ panel (shorter panel on a phone).
import test from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame } from './helpers.mjs';

test('options row hides/shows the seven option buttons; the ☰ panel is shorter by default', async () => {
  const env = await startEnv();
  const g = await openGame(env, { track: 1, mobile: true, size: { width: 740, height: 250 } }); await g.race();
  const vis = () => g.ev(() => ({ n: ['volbtn', 'cornerbtn', 'calmbtn', 'unitbtn', 'hudbtn', 'steerbtn', 'bigbtn', 'fpsbtn', 'resetbtn'].filter(id => document.getElementById(id).offsetParent !== null).length, h: document.getElementById('tracks').scrollHeight }));
  await g.page.click('#hamb'); const closed = await vis(); assert.equal(closed.n, 0, 'hidden by default');
  await g.page.click('#morebtn'); const open = await vis(); assert.equal(open.n, 9); assert.ok(open.h >= closed.h, `not shorter when open (preview 115: the panel is full screen, buttons in rows): ${closed.h} -> ${open.h}`);
  assert.match(await g.ev(() => document.getElementById('morebtn').textContent), /▴/);
  await g.page.click('#morebtn'); assert.equal((await vis()).n, 0, 'folds again');
  await g.close(); await env.close();
});
