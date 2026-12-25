// Room screen of preview 205 with a scripted server: Ready button, the friendly note, the garage, the second door. ON6, ON7, ON8, ON10.
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame } from './helpers.mjs';
import { FAKE_SERVER, waitInPage } from './mp-helpers.mjs';

describe('room: Ready, the note, the garage', () => {
  let env; before(async () => { env = await startEnv(); }); after(async () => { await env.close(); });
  const P = (id, name, paint, slot, o) => ({ id, name, paint, slot, look: 0, racing: false, ok: false, garage: false, ready: true, back: false, ...o });
  const lobby = (host, mine = {}, ben = {}) => ({ t: 'lobby', phase: 'lobby', track: 0, host, raceId: 0, results: [], players: [P('h', 'Asha', 1, 0, { ok: host === 'h' }), P('me', 'Me', 0, 1, { ok: host === 'me', ...mine }), P('b', 'Ben', 2, 2, ben)] });
  const say = (g, m) => g.page.evaluate(m => window.__fakeServer.deliver(m), m), rdy = g => g.page.evaluate(() => window.__fakeServer.sent('rdy').map(s => s.m)), txt = (g, id) => g.page.evaluate(id => document.getElementById(id).textContent, id);
  const seen = (g, id) => g.page.evaluate(id => { const e = document.getElementById(id), r = e.getBoundingClientRect(), t = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return !e.hidden && r.width > 20 && (e === t || e.contains(t)); }, id), click = (g, id) => g.page.evaluate(id => document.getElementById(id).click(), id);
  async function room(host = 'h') {
    const g = await openGame(env, { track: 1, menu: true, size: { width: 1000, height: 560 }, initScripts: [[FAKE_SERVER, null]] });
    await g.page.evaluate(async () => { document.getElementById('title').click(); document.getElementById('monline').click(); for (let i = 0; i < 20; i++) await 0; document.getElementById('mpgojoin').click(); }); await g.page.fill('#mpname', 'Me'); await g.page.fill('#mpcode', 'ABCDE'); await click(g, 'mpjoinbtn');
    assert.ok(await waitInPage(g, () => window.__sockets.length && window.__sockets.at(-1).readyState === 1)); await say(g, { t: 'welcome', id: 'me', key: 'k', slot: 1, max: 8 }); await say(g, lobby(host)); return g;
  }
  const start = { t: 'start', track: 0, raceId: 1, in: 3000, racers: lobby('h').players };

  it('ON6: a guest gets a Ready button and no Start; pressing it is told to the room, pressing again takes it back', async () => {
    const g = await room(); try {
      assert.equal(await seen(g, 'mpready'), true); assert.equal(await seen(g, 'mpstart'), false); assert.match(await txt(g, 'mpplayers'), /Me.*you, not ready/); assert.match(await txt(g, 'mpwait'), /Press Ready/);
      await click(g, 'mpready'); assert.deepEqual((await rdy(g)).at(-1), { t: 'rdy', on: true, garage: false }); assert.match(await txt(g, 'mpready'), /You are ready/);
      await say(g, lobby('h', { ok: true })); assert.match(await txt(g, 'mpwait'), /Waiting for Ben/); await say(g, lobby('h', { ok: true }, { ok: true })); assert.match(await txt(g, 'mpwait'), /Everyone is ready/);
      await click(g, 'mpready'); assert.equal((await rdy(g)).at(-1).on, false);
    } finally { await g.close(); }
  });
  it('ON6: the host gets Start and reads who is missing; after a race Ready starts from nothing', async () => {
    const g = await room('me'); try {
      assert.equal(await seen(g, 'mpready'), false); assert.equal(await seen(g, 'mpstart'), true); assert.match(await txt(g, 'mpwait'), /Waiting for Asha and Ben to press Ready/);
      await say(g, { ...lobby('me'), players: lobby('me').players.map(p => ({ ...p, ok: true })) }); assert.match(await txt(g, 'mpwait'), /Everyone is ready/);
      await say(g, lobby('h')); await click(g, 'mpready'); await say(g, start); assert.equal(await g.ev(sr => sr.mp.ready), false); await say(g, { t: 'results', results: [], raceId: 1 }); await say(g, lobby('h')); assert.equal(await g.ev(sr => sr.mp.ready), false);
    } finally { await g.close(); }
  });
  it('ON7: the note: Ready answers it, Not yet closes it, the second one says that everyone waits; never while ready or racing', async () => {
    const g = await room(); try {
      await say(g, { t: 'nudge', n: 1, ready: 2 }); assert.equal(await seen(g, 'mpnyes'), true); assert.match(await txt(g, 'mpntext'), /friends want to start/i); await click(g, 'mpnno'); assert.equal(await seen(g, 'mpnudge'), false); assert.equal((await rdy(g)).some(m => m.on), false);
      await say(g, { t: 'nudge', n: 2, ready: 2 }); assert.match(await txt(g, 'mpntext'), /Everyone is waiting/); await click(g, 'mpnyes'); assert.equal((await rdy(g)).at(-1).on, true); assert.equal(await seen(g, 'mpnudge'), false);
      await say(g, { t: 'nudge', n: 3, ready: 2 }); assert.equal(await seen(g, 'mpnudge'), false, 'already ready'); await say(g, start); await say(g, { t: 'nudge', n: 4, ready: 2 }); assert.equal(await seen(g, 'mpnudge'), false, 'in the race');
    } finally { await g.close(); }
  });
  it('ON7: the host reads who was asked now and who knows already', async () => {
    const g = await room('me'); try {
      await say(g, { t: 'wait', who: [{ id: 'b', name: 'Ben', told: true, n: 1, in: 60 }] }); assert.match(await txt(g, 'mpwait'), /Ben is not ready yet\. We asked Ben/);
      await say(g, { t: 'wait', who: [{ id: 'b', name: 'Ben', told: false, n: 1, in: 35 }, { id: 'h', name: 'Asha', told: false, n: 1, in: 20 }] }); assert.match(await txt(g, 'mpwait'), /Ben and Asha already know.*35 s/);
      await say(g, { ...lobby('me'), players: lobby('me').players.map(p => ({ ...p, ok: true })) }); assert.match(await txt(g, 'mpwait'), /Everyone is ready/, 'the old text goes when they press Ready');
    } finally { await g.close(); }
  });
  it('ON8: into the garage takes Ready back, out of it gives it back; the note is seen there and its Ready leads out with the chosen car', async () => {
    const g = await room(); try {
      await click(g, 'mpready'); await click(g, 'mpgarage'); assert.deepEqual((await rdy(g)).at(-1), { t: 'rdy', on: false, garage: true }); assert.equal(await txt(g, 'gdone'), 'Back to the room');
      await click(g, 'gdone'); assert.deepEqual((await rdy(g)).at(-1), { t: 'rdy', on: true, garage: false }); assert.equal(await seen(g, 'mpready'), true);
      await click(g, 'mpready'); await click(g, 'mpgarage'); await click(g, 'gnext'); assert.ok(await waitInPage(g, () => window.__sr.build.car !== 0)); await say(g, { t: 'nudge', n: 1, ready: 2 }); assert.equal(await seen(g, 'mpnyes'), true, 'over the garage'); await click(g, 'mpnyes');
      assert.equal(await g.page.evaluate(() => document.body.classList.contains('garage')), false); assert.deepEqual((await rdy(g)).at(-1), { t: 'rdy', on: true, garage: false }); const car = await g.ev(sr => sr.build.car); assert.equal((await g.page.evaluate(() => window.__fakeServer.sent('paint').at(-1).m.look)) >> 6, car, 'the room knows the new car');
    } finally { await g.close(); }
  });
  it('ON8: a race that starts all the same closes the garage and every other page; a car still on its way does not change yours in the race', async () => {
    const g = await room(); try {
      await click(g, 'mpgarage'); await g.page.evaluate(() => { document.getElementById('gnext').click(); }); await say(g, start); const s = await g.ev(sr => ({ garage: document.body.classList.contains('garage'), paused: sr.state.paused, mode: sr.state.mode, set: document.getElementById('settings').hidden })); assert.deepEqual(s, { garage: false, paused: false, mode: 'countdown', set: true });
      const car = await g.ev(sr => sr.player.mesh.uuid); await new Promise(r => setTimeout(r, 3000)); assert.equal(await g.ev(sr => sr.player.mesh.uuid), car);
    } finally { await g.close(); }
  });
  it('ON6: a reconnect: the room has forgotten Ready, the game says it again', async () => {
    const g = await room(); try { await click(g, 'mpready'); const n = (await rdy(g)).length; await say(g, lobby('h', { ok: false })); const a = await rdy(g); assert.equal(a.length, n + 1); assert.equal(a.at(-1).on, true); await say(g, lobby('h', { ok: true })); assert.equal((await rdy(g)).length, n + 1); } finally { await g.close(); }
  });
  it('ON10: the first door is shut: the second one is taken without a word; both shut: a clear message', async () => {
    for (const shut of [1, 2]) {
      const g = await openGame(env, { track: 1, menu: true, size: { width: 1000, height: 560 }, query: 'doors=1', initScripts: [[FAKE_SERVER, null], [n => { const W = window.WebSocket; window.__urls = []; window.WebSocket = class extends W { constructor(u) { super(u); window.__urls.push(u); if (window.__urls.length <= n) { this.readyState = 3; setTimeout(() => { this.onerror && this.onerror({}); this.onclose && this.onclose({ code: 1006 }); }, 5); } } }; }, shut]] });
      try {
        await g.page.evaluate(async () => { document.getElementById('title').click(); document.getElementById('monline').click(); for (let i = 0; i < 20; i++) await 0; document.getElementById('mpgocreate').click(); }); await g.page.fill('#mpname', 'Me'); await click(g, 'mpcreate'); assert.ok(await waitInPage(g, () => window.__urls.length >= 2));
        const u = await g.page.evaluate(() => window.__urls); assert.match(u[0], /pages\.dev\/room\/\w+\?v=3$/); assert.match(u[1], /workers\.dev\/room\/\w+\?v=3$/); assert.equal(u[0].split('/room/')[1], u[1].split('/room/')[1], 'the same room');
        if (shut === 1) { assert.ok(await waitInPage(g, () => window.__sockets.at(-1).readyState === 1)); await say(g, { t: 'welcome', id: 'me', key: 'k', slot: 1, max: 8 }); await say(g, lobby('me')); assert.equal(await seen(g, 'mpstart'), true); assert.equal(await txt(g, 'mpmsg'), ''); }
        else { assert.ok(await waitInPage(g, () => document.getElementById('mpmsg').textContent.length > 10)); assert.equal(await g.page.evaluate(() => window.__urls.length), 2); assert.ok(!/Connecting/.test(await txt(g, 'mpmsg'))); }
      } finally { await g.close(); }
    }
  });
});
