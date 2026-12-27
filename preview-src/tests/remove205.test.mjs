// ON16: the host removes a player. The room screen of preview 205 with a scripted server.
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame } from './helpers.mjs';
import { FAKE_SERVER, waitInPage } from './mp-helpers.mjs';

describe('room: remove a player', () => {
  let env; before(async () => { env = await startEnv(); }); after(async () => { await env.close(); });
  const P = (id, name, paint, slot) => ({ id, name, paint, slot, look: 0, racing: false, ok: true, garage: false, ready: true, back: false });
  const lobby = (host, kick = true) => ({ t: 'lobby', ...(kick ? { kick: true } : {}), phase: 'lobby', track: 0, host, raceId: 0, results: [], players: [P('h', 'Asha', 1, 0), P('me', 'Me', 0, 1), P('b', '<b>Ben</b>', 2, 2)] });
  const say = (g, m) => g.page.evaluate(m => window.__fakeServer.deliver(m), m), kicks = g => g.page.evaluate(() => window.__fakeServer.sent('kick').map(s => s.m)), crosses = g => g.page.evaluate(() => [...document.querySelectorAll('#mpplayers .out')].map(b => b.textContent + b.dataset.id)), tap = (g, id) => g.page.evaluate(id => document.querySelector(`#mpplayers .out[data-id="${id}"]`).click(), id);
  async function room(host, code = 'ABCDE') {
    const g = await openGame(env, { track: 1, menu: true, size: { width: 1000, height: 560 }, initScripts: [[FAKE_SERVER, null]] });
    await g.page.evaluate(async () => { document.getElementById('title').click(); document.getElementById('monline').click(); for (let i = 0; i < 20; i++) await 0; document.getElementById('mpgojoin').click(); }); await g.page.fill('#mpname', 'Me'); await g.page.fill('#mpcode', code); await g.page.evaluate(() => document.getElementById('mpjoinbtn').click());
    assert.ok(await waitInPage(g, () => window.__sockets.length && window.__sockets.at(-1).readyState === 1)); await say(g, { t: 'welcome', id: 'me', key: 'k', slot: 1, max: 8 }); await say(g, lobby(host)); return g;
  }
  it('ON16: only the host sees it, only where the room can do it; two taps remove, one does not', async () => {
    const g = await room('me'); try {
      assert.deepEqual(await crosses(g), ['✕h', '✕b'], 'not behind the own name'); await tap(g, 'b'); assert.deepEqual(await kicks(g), []); assert.deepEqual(await crosses(g), ['✕h', 'Remove?b']);
      await tap(g, 'h'); assert.deepEqual(await kicks(g), [], 'the first tap on another player is a first tap again'); await tap(g, 'b'); await say(g, lobby('me')); assert.deepEqual(await crosses(g), ['✕h', 'Remove?b'], 'news from the room does not lose the question'); await tap(g, 'b');
      assert.deepEqual(await kicks(g), [{ t: 'kick', id: 'b' }]); assert.equal(await g.page.evaluate(() => document.querySelectorAll('#mpplayers b').length), 0, 'a name is never page code');
      await say(g, lobby('h')); assert.deepEqual(await crosses(g), [], 'a guest'); await say(g, lobby('me', false)); assert.deepEqual(await crosses(g), [], 'an older room server');
    } finally { await g.close(); }
  });
  it('ON16: removed: told why, no new attempts; the mark is another one in another room', async () => {
    const g = await room('h'), mark = x => x.page.evaluate(() => window.__fakeServer.sent('join').map(s => s.m.dev).at(-1)); let m1; try {
      m1 = await mark(g); assert.match(m1, /^[0-9a-f]{16}$/); const n = await g.page.evaluate(() => window.__sockets.length);
      await say(g, { t: 'error', code: 'removed', msg: 'The host removed you from this room' }); await g.page.evaluate(() => { const w = window.__sockets.at(-1); w.readyState = 3; w.onclose({ code: 4003 }); }); await new Promise(r => setTimeout(r, 1500));
      assert.match(await g.page.evaluate(() => document.getElementById('mpmsg').textContent), /removed you/); assert.equal(await g.page.evaluate(() => window.__sockets.length), n, 'no new connection'); assert.equal(await g.ev(sr => sr.mp.on || sr.mp.reconnecting), false);
      const again = async code => { await g.page.fill('#mpcode', code); await g.page.evaluate(() => document.getElementById('mpjoinbtn').click()); assert.ok(await waitInPage(g, () => window.__sockets.at(-1).readyState === 1 && window.__fakeServer.sent('join').length)); return mark(g); };
      assert.equal(await again('ABCDE'), m1, 'the same room knows it again'); await g.page.evaluate(() => { const w = window.__sockets.at(-1); w.readyState = 3; w.onclose({ code: 4003 }); }); assert.notEqual(await again('FGHIJ'), m1);
    } finally { await g.close(); }
  });
});
