// ON9: the fast line. First the module alone with a made-up line, then two real browsers in a real room (wrangler dev), with and without the line.
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import net from 'node:net';
import path from 'node:path';
import { existsSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { startEnv, openGame } from './helpers.mjs';
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), NPX = 'D:/Cache/npm-cache/_npx', WRANGLER = [process.env.WRANGLER_JS, path.join(ROOT, 'node_modules', 'wrangler', 'bin', 'wrangler.js'), ...(existsSync(NPX) ? readdirSync(NPX).map(d => `${NPX}/${d}/node_modules/wrangler/bin/wrangler.js`) : [])].find(f => f && existsSync(f));
const sleep = ms => new Promise(r => setTimeout(r, ms)), until = async (fn, what, ms = 20000) => { const t0 = Date.now(); for (;;) { const v = await fn(); if (v) return v; if (Date.now() - t0 > ms) throw new Error('waited in vain for ' + what); await sleep(80); } };

describe('the fast line alone', async () => {
  const lines = []; class Ch { readyState = 'open'; bufferedAmount = 0; out = []; send(s) { this.out.push(JSON.parse(s)); } close() { this.readyState = 'closed'; } }
  class PC { constructor(o) { this.o = o; this.connectionState = 'new'; lines.push(this); } createDataChannel(n, o) { this.how = o; return this.ch = new Ch(); } async createOffer() { return { type: 'offer', sdp: 'offer' }; } async createAnswer() { return { type: 'answer', sdp: 'answer' }; } async setLocalDescription(d) { this.localDescription = d; } async setRemoteDescription(d) { this.remote = d; } async addIceCandidate(c) { (this.cands ||= []).push(c); } close() { this.shut = true; } }
  globalThis.location = { search: '', hostname: 'game.example' }; globalThis.RTCPeerConnection = PC;
  const F = await import('../fast.js'), told = [], got = [], bumps = []; let race = 7; const atFirst = F.FAST.p2p; F.fastDirect(false); F.fastInit({ send: o => told.push(o), state: (id, c) => got.push([id, c]), clock: () => 5000, hit: (id, a) => bumps.push([id, a]), race: () => race });
  const ways = [{ urls: ['turn:x'], username: 'u', credential: 'c' }], car = [1, 2, 3, 40, 0.5, 100, 1, 1, 3, 0.2, 900], fresh = () => { F.fastStop(); lines.length = told.length = got.length = 0; }, tick = () => sleep(5);
  after(() => { F.fastStop(); });
  it('ON9: asks for access only when somebody else is there; relay only, never sent twice; the smaller id calls', async () => {
    fresh(); F.fastRoom('b', ['b']); assert.equal(told.length, 0); F.fastRoom('b', ['b', 'a', 'c']); assert.deepEqual(told, [{ t: 'ice' }]); F.fastIce({ servers: ways, direct: true }); await tick();
    assert.equal(lines.length, 1, 'calls c only'); assert.equal(lines[0].o.iceTransportPolicy, 'relay', 'also when the answer says otherwise'); assert.deepEqual(lines[0].how, { negotiated: true, id: 0, ordered: false, maxRetransmits: 0 }); assert.equal(told.at(-1).to, 'c'); assert.equal(JSON.parse(told.at(-1).d).o, 'offer');
  });
  it('ON9: answers a call, also one that came before the access; notes from strangers and older tries are ignored', async () => {
    fresh(); F.fastRoom('b', ['b', 'a']); await F.fastSig('a', JSON.stringify({ n: 5, o: 'their offer' })); assert.equal(lines.length, 0); F.fastIce({ servers: ways }); await tick(); assert.equal(lines.length, 1); assert.equal(lines[0].remote.sdp, 'their offer'); assert.equal(JSON.parse(told.at(-1).d).a, 'answer');
    await F.fastSig('a', JSON.stringify({ n: 5, c: { candidate: 'x' } })); await F.fastSig('a', JSON.stringify({ n: 4, c: { candidate: 'old' } })); await F.fastSig('zz', JSON.stringify({ n: 5, o: 'x' })); await F.fastSig('a', '{broken'); await F.fastSig('a', 'null'); assert.deepEqual(lines[0].cands, [{ candidate: 'x' }]); assert.equal(lines.length, 1);
  });
  it('ON9: a report counts for the player at the other end only; anything odd is dropped, too much is cut', async () => {
    fresh(); F.fastRoom('a', ['a', 'b']); F.fastIce({ servers: ways }); await tick(); const ch = lines[0].ch; ch.onopen(); const say = x => ch.onmessage({ data: typeof x === 'string' ? x : JSON.stringify(x) }); say([2, ...car]); assert.deepEqual(got, [['b', car]]); got.length = 0;
    for (const bad of ['', '{', 'null', '5', '{"a":1}', [2], [2, ...car, 1], [2, ...car.slice(1)], [2, 'x', ...car.slice(1)], [2, null, ...car.slice(1)], [2, 1e5, ...car.slice(1)], [2, 1, 2, 3, 900, 0, 1, 1, 0, 0, 0, 1], [9, 1], 'x'.repeat(500)]) say(bad); assert.equal(got.length, 0);
    say([2, 1, 2, 3, 150, 9, 100, 1, 5, 255, 400, 900]); assert.deepEqual(got[0][1], [1, 2, 3, 105, 1, 100, 1, 1, 15, 105, 900]);
  });
  it('ON13: a bump goes over the line too, to that one player', async () => { fresh(); F.fastRoom('a', ['a', 'b']); F.fastIce({ servers: ways }); await tick(); const ch = lines[0].ch; ch.onopen(); F.fastHit('b', [7, 1, 2, 3, 1, 0]); assert.deepEqual(ch.out.at(-1), [3, 7, 1, 2, 3, 1, 0]); F.fastHit('zz', [7]); ch.onmessage({ data: JSON.stringify([3, 7, -1, -2, 3, 1, 0]) }); assert.deepEqual(bumps, [['b', [7, -1, -2, 3, 1, 0]]]); });
  it('ON9: measures the way there and back and how far the clocks are apart, only for the running race', async () => {
    fresh(); F.fastRoom('a', ['a', 'b']); F.fastIce({ servers: ways }); await tick(); const ch = lines[0].ch; ch.onopen(); const now = performance.now(); assert.equal(F.fastShift('b', 7), null);
    ch.onmessage({ data: JSON.stringify([1, now - 40, 2000, 7]) }); const s = F.fastShift('b', 7); assert.ok(Math.abs(s - (now - 20 - 2000)) < 6, 'shift ' + s); assert.equal(F.fastShift('b', 8), null, 'another race has another zero'); assert.ok(F.fastState().ms >= 38 && F.fastState().ms < 60); ch.onmessage({ data: JSON.stringify([0, 123]) }); assert.deepEqual(ch.out.at(-1), [1, 123, 5000, 7]);
  });
  it('ON9: refused access or no WebRTC: silence', async () => { fresh(); F.fastRoom('a', ['a', 'b']); F.fastIce({ off: 'no key' }); await tick(); F.fastSend(car); assert.equal(lines.length, 0); assert.equal(F.fastState().n, 0); const n = told.length; F.fastRoom('a', ['a', 'b']); assert.equal(told.length, n, 'does not ask again and again'); });
  const hi = (from, p2p, ask) => F.fastSig(from, JSON.stringify({ n: 0, p2p, ...(ask ? { ask: 1 } : {}) })), said = () => told.filter(t => t.t === 'sig').map(t => [t.to, JSON.parse(t.d)]);
  it('ON11: direct is on by itself, and the room says "checking" only until the line is measured', async () => {
    assert.equal(atFirst, true); fresh(); F.fastRoom('a', ['a']); assert.equal(F.fastState().checking, false, 'alone'); F.fastDirect(true); F.fastRoom('a', ['a', 'b']); assert.equal(F.fastState().checking, true); await hi('b', 1); await tick(); lines[0].ch.onopen(); assert.equal(F.fastState().checking, true, 'open, not measured'); lines[0].ch.onmessage({ data: JSON.stringify([1, performance.now() - 30, 2000, 7]) }); assert.equal(F.fastState().checking, false); assert.equal(F.fastState().direct, 1);
    F.fastIce({ off: 'switched off' }); assert.equal(F.fastState().checking, false, 'nothing to look for'); F.fastIce({ off: 'no key' }); F.fastDirect(false);
  });
  it('ON11: direct needs a yes from both; before that nothing is opened and no address is asked for', async () => {
    fresh(); F.fastDirect(false); F.fastRoom('a', ['a', 'b', 'c']); F.fastIce({ off: 'no key' }); await hi('b', 1, true); await tick(); assert.equal(lines.length, 0, 'only they want it'); assert.deepEqual(said(), [], 'and we say nothing');
    await F.fastSig('b', JSON.stringify({ n: 9, o: 'offer without a yes from us' })); await tick(); assert.equal(lines.length, 0);
    F.fastDirect(true); await tick(); assert.deepEqual(said().filter(x => x[1].p2p === 1).map(x => x[0]), ['b', 'c']); assert.equal(lines.length, 1, 'b said yes, c did not'); assert.equal(lines[0].o.iceTransportPolicy, 'all'); assert.ok(lines[0].o.iceServers[0].urls.every(u => u.startsWith('stun:'))); assert.equal(said().at(-1)[1].o, 'offer');
    await hi('c', 0); await tick(); assert.equal(lines.length, 1); F.fastDirect(false);
  });
  it('ON11: the other one switches it on later, or reloads the page: the line comes by itself', async () => {
    fresh(); F.fastDirect(true); F.fastRoom('a', ['a', 'b']); await tick(); assert.deepEqual(said(), [['b', { n: 0, p2p: 1, ask: 1 }]]); assert.equal(lines.length, 0); await hi('b', 1); await tick(); assert.equal(lines.length, 1); await hi('b', 1); await tick(); assert.equal(lines.length, 1, 'one line is enough');
    await hi('b', 1, true); await tick(); assert.equal(lines.length, 2, 'their page is new'); assert.ok(lines[0].shut); assert.deepEqual(said().at(-2), ['b', { n: 0, p2p: 1 }], 'and is told'); F.fastDirect(false);
  });
  it('ON11: switched off by one of the two, or by the server: closed at once', async () => {
    for (const how of ['me', 'them', 'server']) { fresh(); F.fastDirect(true); F.fastRoom('a', ['a', 'b']); await hi('b', 1); await tick(); lines[0].ch.onopen(); assert.equal(F.fastState().n, 1);
      if (how === 'me') { F.fastDirect(false); assert.deepEqual(said().at(-1), ['b', { n: 0, p2p: 0 }]); } else if (how === 'them') await hi('b', 0); else F.fastIce({ off: 'switched off' });
      await tick(); assert.ok(lines[0].shut, how); assert.equal(lines.length, 1); assert.equal(F.fastState().n, 0); F.fastRoom('a', ['a', 'b']); await tick(); assert.equal(lines.length, 1, how + ': stays closed'); F.fastDirect(false); F.fastIce({ off: 'no key' }); }
  });
  it('ON11: the one who is called answers only after its own yes; with a relay in the room the others keep their address hidden', async () => {
    fresh(); F.fastDirect(true); F.fastRoom('b', ['b', 'a', 'c']); F.fastIce({ servers: ways }); await hi('a', 1, true); await F.fastSig('a', JSON.stringify({ n: 5, o: 'their offer' })); await tick();
    const by = p => lines.filter(l => l.o.iceTransportPolicy === p); assert.equal(by('all').length, 1); assert.equal(by('all')[0].remote.sdp, 'their offer'); assert.equal(by('relay').length, 1, 'c never said yes'); assert.ok(!JSON.stringify(by('relay')[0].o).includes('stun:')); F.fastDirect(false);
  });
  it('ON9: a full line is not filled further', async () => { fresh(); F.fastRoom('a', ['a', 'b']); F.fastIce({ servers: ways }); await tick(); const ch = lines[0].ch; ch.onopen(); ch.bufferedAmount = 9000; const n = ch.out.length; F.fastSend(car); assert.equal(ch.out.length, n); ch.bufferedAmount = 0; F.fastSend(car); assert.deepEqual(ch.out.at(-1), [2, ...car]); });
});

describe('two browsers in a real room', { skip: WRANGLER ? false : 'no wrangler here' }, () => {
  let env, srv, rooms; const port = () => new Promise(r => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => r(p)); }); });
  before(async () => { env = await startEnv(); const p = await port(); srv = spawn(process.execPath, [WRANGLER, 'dev', '-c', path.join(ROOT, 'server', 'rooms3', 'wrangler.jsonc'), '--ip', '127.0.0.1', '--port', String(p), '--inspector-port', '0', '--persist-to', path.join(ROOT, '.wrangler', 'fast-' + p), '--var', 'FAST:1', '--var', 'FAST_LOCAL:1'], { cwd: ROOT, stdio: 'ignore' }); rooms = `127.0.0.1:${p}`; await until(async () => { try { return (await fetch(`http://${rooms}/room/ABC?v=3`)).status === 426; } catch { return false; } }, 'the room server', 60000); });
  after(async () => { srv?.kill(); await env.close(); });
  const click = (g, id) => g.page.evaluate(id => document.getElementById(id).click(), id), here = (g, f) => g.page.evaluate(f);
  async function pair(code, block, direct) {
    const open = () => openGame(env, { menu: true, size: { width: 480, height: 270 }, initScripts: [[rooms => { const W = window.WebSocket; window.__ws = []; window.WebSocket = class extends W { constructor(u) { super(u.replace(location.host, rooms)); window.__ws.push(this); this.addEventListener('message', e => { if (window.__noice && typeof e.data === 'string' && e.data.startsWith('{"t":"ice"')) e.stopImmediatePropagation(); if (window.__deaf && typeof e.data === 'string' && e.data.startsWith('{"t":"s"')) { e.stopImmediatePropagation(); } }); } }; }, rooms], ...(block ? [[() => { delete window.RTCPeerConnection; }, null]] : []), ...(direct ? [[() => { window.__noice = true; }, null]] : [])] });
    const G = await Promise.all([open(), open()]);
    for (const [i, g] of G.entries()) { await click(g, 'title'); await click(g, 'monline'); await sleep(150); await click(g, i ? 'mpgojoin' : 'mpgocreate'); await g.page.fill('#mpname', i ? 'Ben' : 'Asha'); await g.page.fill(i ? '#mpcode' : '#mpnewcode', code); await click(g, i ? 'mpjoinbtn' : 'mpcreate'); await until(() => here(g, () => !!(window.__sr.mp.lobby)), 'the room'); }
    await click(G[1], 'mpready'); await until(() => here(G[0], () => window.__sr.mp.lobby.players.every(p => p.ok)), 'both ready'); await click(G[0], 'mpstart'); await until(async () => { await run(G, 200); return (await Promise.all(G.map(g => here(g, () => window.__sr.state.mode)))).every(m => m === 'racing'); }, 'the race', 40000); return G;
  }
  // both games go on together, at about the speed of a real clock (the room has a real one)
  const run = async (G, ms) => { for (let t = 0; t < ms; t += 50) { const s = Date.now(); await Promise.all(G.map(g => g.sim(0.05))); await sleep(Math.max(0, 50 - (Date.now() - s))); } };
  const drive = g => g.page.evaluate(() => dispatchEvent(new KeyboardEvent('keydown', { code: 'ArrowUp', key: 'ArrowUp' }))), at = g => here(g, () => { const o = [...window.__sr.remotes.values()][0]; return { x: o.mesh.position.x, z: o.mesh.position.z, last: performance.now() - o.snaps.at(-1).T, n: o.snaps.length, lag: o.lag }; });
  const moves = async (G, what) => { const g = G[0], a = await at(g); await run(G, 1200); const b = await at(g); assert.ok(Math.hypot(a.x - b.x, a.z - b.z) > 3, `${what}: ${JSON.stringify([a, b])}`); return b; };
  it('ON9: the line stands, carries the cars alone when the room is silent, and the room carries on when the line breaks', async () => {
    const G = await pair('FAST' + Date.now() % 1e4); try {
      await until(() => here(G[0], async () => (await import(document.querySelector('script[type=module]').src.replace('game.js', 'fast.js'))).fastState().n === 1), 'the fast line', 15000);
      await drive(G[1]); await run(G, 1500); await here(G[0], () => { window.__deaf = true; }); await run(G, 500); const f = await moves(G, 'only the fast line'); assert.ok(f.lag < 0.05, 'one computer: the delay is known to be small: ' + f.lag);
      await here(G[0], () => { window.__deaf = false; }); await here(G[0], async () => { (await import(document.querySelector('script[type=module]').src.replace('game.js', 'fast.js'))).fastStop(); }); await run(G, 600); await moves(G, 'only the room'); assert.equal(await here(G[0], () => document.getElementById('warn').textContent), '');
    } finally { for (const g of G) await g.close(); }
  });
  it('ON11: the cars come straight from device to device without anybody asking for it, and the room goes on when the line is gone', async () => {
    const G = await pair('DIR' + Date.now() % 1e4, false, true); const mod = (g, what) => g.page.evaluate(async what => { const m = await import(document.querySelector('script[type=module]').src.replace('game.js', 'fast.js')); return what === 'off' ? m.fastDirect(false) : { ...m.fastState(), ways: m.FAST.ways, p2p: m.FAST.p2p }; }, what); try {
      await until(async () => (await mod(G[0])).n === 1, 'the direct line', 15000); const s = await mod(G[0]); assert.equal(s.ways, null, 'no help from the server'); assert.equal(s.p2p, true);
      await drive(G[1]); await run(G, 1500); await here(G[0], () => { window.__deaf = true; }); await run(G, 500); await moves(G, 'only the direct line');
      await here(G[0], () => { window.__deaf = false; }); await mod(G[1], 'off'); await until(async () => (await mod(G[0])).n === 0, 'closed at the other end', 8000); await run(G, 600); await moves(G, 'only the room'); assert.equal(await here(G[0], () => document.getElementById('warn').textContent), ''); assert.deepEqual(G.flatMap(g => g.errors || []), []);
    } finally { for (const g of G) await g.close(); }
  });
  it('ON11: the room says what it does: checking, then the way it found; a friend whose network blocks it gets the server', async () => {
    const open = block => openGame(env, { menu: true, size: { width: 480, height: 270 }, initScripts: [[rooms => { const W = window.WebSocket; window.WebSocket = class extends W { constructor(u) { super(u.replace(location.host, rooms)); this.addEventListener('message', e => { if (typeof e.data === 'string' && e.data.startsWith('{"t":"ice"')) e.stopImmediatePropagation(); }); } }; }, rooms], ...(block ? [[() => { delete window.RTCPeerConnection; }, null]] : [])] });
    const G = await Promise.all([open(), open(), open(true)]), code = 'SW' + Date.now() % 1e4, net = g => here(g, () => { const e = document.getElementById('mpnet'); return e.textContent + (e.classList.contains('busy') ? ' *' : ''); });
    const enter = async (g, i) => { await click(g, 'title'); await click(g, 'monline'); await sleep(150); await click(g, i ? 'mpgojoin' : 'mpgocreate'); await g.page.fill('#mpname', ['Asha', 'Ben', 'Cem'][i]); await g.page.fill(i ? '#mpcode' : '#mpnewcode', code); await click(g, i ? 'mpjoinbtn' : 'mpcreate'); await until(() => here(g, () => !!(window.__sr.mp.lobby)), 'the room'); }; try {
      await enter(G[0], 0); await until(async () => /^Connection \d+ ms$/.test(await net(G[0])), 'alone: only the delay'); await enter(G[1], 1); await until(async () => /^Checking for the best connection… \*$/.test(await net(G[1])), 'checking', 6000).catch(async e => { if (!/direct/.test(await net(G[1]))) throw e; });
      for (const g of G.slice(0, 2)) await until(async () => /^Best connection: direct, \d+ ms$/.test(await net(g)), 'direct', 15000);
      await enter(G[2], 2); await until(async () => /^Best connection: server, \d+ ms$/.test(await net(G[2])), 'blocked: the server, at once', 4000); await until(async () => (await run(G, 500), true) && /^Best connection: direct with 1 of 2 friends, server for the rest, \d+ ms$/.test(await net(G[0])), 'one of each', 15000);
      assert.equal(await here(G[0], () => document.querySelector('#mproom input[type=checkbox]')), null, 'nothing to switch'); assert.deepEqual(G.flatMap(g => g.errors || []), []);
    } finally { for (const g of G) await g.close(); }
  });
  it('ON9: WebRTC blocked, as in an office: the same race through the room, no word about it', async () => {
    const G = await pair('SLOW' + Date.now() % 1e4, true); try { await drive(G[1]); await run(G, 1500); await moves(G, 'the room'); assert.equal(await here(G[0], () => document.getElementById('warn').textContent), ''); assert.deepEqual(G.flatMap(g => g.errors || []), []); } finally { for (const g of G) await g.close(); }
  });
});
