// Online multiplayer end to end: the real server (wrangler dev = local Cloudflare Worker + Durable Object) and two browsers.
// Skipped when wrangler is not installed (npm install).
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import net from 'node:net';
import { spawn } from 'node:child_process';
import { startEnv, openGame, ROOT, noErrors } from './helpers.mjs';

const WRANGLER = path.join(ROOT, 'node_modules', '.bin', 'wrangler');
const have = fs.existsSync(WRANGLER);
let env, srv, base, A, B, strict, strictBase;
const freePort = () => new Promise(r => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => r(p)); }); });
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function until(fn, what, ms = 15000) { const t0 = Date.now(); for (;;) { const v = await fn(); if (v) return v; if (Date.now() - t0 > ms) throw new Error('timed out waiting for ' + what); await sleep(100); } }

before(async () => {
  if (!have) return;
  const port = await freePort();
  // the race-flow test teleports cars to save time, so its server runs with the anti-cheat checks off (SR_TEST_RELAX);
  // a second, normal server checks that a finish without the driving is refused
  const port2 = await freePort();
  const dev = (p, extra) => spawn(WRANGLER, ['dev', '--ip', '127.0.0.1', '--port', String(p), '--persist-to', path.join(ROOT, '.wrangler', 'test-state-' + p), ...extra], { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, WRANGLER_SEND_METRICS: 'false' } });
  srv = dev(port, ['--var', 'SR_TEST_RELAX:1']); strict = dev(port2, ['--inspector-port', '0']);
  base = `http://127.0.0.1:${port}`; strictBase = `http://127.0.0.1:${port2}`;
  for (const b of [base, strictBase]) await until(async () => { try { return (await fetch(b + '/')).ok; } catch { return false; } }, 'wrangler dev', 60000);
  env = await startEnv(); env.base = base;
  [A, B] = await Promise.all([openGame(env, { track: 1 }), openGame(env, { track: 1 })]);
});
after(async () => { await A?.close(); await B?.close(); await env?.close(); srv?.kill(); strict?.kill(); });

const lobby = g => g.ev(sr => sr.mp.lobby && { n: sr.mp.lobby.players.length, host: sr.mp.lobby.host, phase: sr.mp.lobby.phase, me: sr.mp.id });
async function joinAs(g, name, code) {
  await g.page.click('#hamb'); await g.page.click('#onlinebtn'); await g.page.fill('#mpname', name);
  if (code) { await g.page.fill('#mpcode', code); await g.page.click('#mpjoinbtn'); } else await g.page.click('#mpcreate');
  await until(() => g.ev(sr => !!(sr.mp.on && sr.mp.lobby)), name + ' in the lobby');
}

test('two players: create + join by code, host starts, both race, see each other, finish order comes from the server', { skip: !have && 'wrangler not installed' }, async () => {
  await joinAs(A, 'Alice');
  const code = await A.ev(sr => sr.mp.code);
  assert.match(code, /^[A-Z0-9]{5}$/);
  await joinAs(B, 'Bob', code);
  await until(async () => (await lobby(A)).n === 2 && (await lobby(B)).n === 2, 'both see 2 players');
  const la = await lobby(A), lb = await lobby(B);
  assert.equal(la.host, la.me, 'creator is the host'); assert.notEqual(lb.host, lb.me);
  assert.equal(await B.ev(() => getComputedStyle(document.getElementById('mpstart')).display), 'none', 'only the host sees Start');
  assert.equal(await A.ev(sr => sr.state.mode), 'lobby');

  // colours: both asked for the default red, the room gives Bob the next free colour; his own car shows it
  const paints = async g => g.ev(sr => Object.fromEntries(sr.mp.lobby.players.map(p => [p.name, p.paint])));
  assert.deepEqual(await paints(A), { Alice: 0, Bob: 1 });
  assert.equal(await B.ev(sr => sr.player.mesh.paint[0].userData.liv.uLivMain.value.getHex() === sr.PAINTS[1]), true, "Bob's car is painted in his room colour");
  assert.equal(await B.ev(() => document.querySelector('#mppaint .sw:nth-child(1)').disabled), true, "Alice's colour is greyed out for Bob");
  await B.ev(() => document.querySelector('#mppaint .sw:nth-child(4)').click());   // Bob picks yellow (3)
  await until(async () => (await paints(A)).Bob === 3, 'Alice sees Bob in yellow');
  assert.equal(await B.ev(sr => sr.build.paint), 3, 'picked colour also saved as his garage colour');
  await B.ev(sr => sr.mp.ws.send(JSON.stringify({ t: 'paint', paint: 0 })));      // try to take Alice's colour by force
  await until(() => B.ev(() => /taken/.test(document.getElementById('mpmsg').textContent)), 'refused');
  assert.deepEqual(await paints(A), { Alice: 0, Bob: 3 });

  // non-host cannot start
  await B.ev(sr => { sr.mp.ws.send(JSON.stringify({ t: 'start', track: 2 })); }); await sleep(400);
  assert.equal((await lobby(A)).phase, 'lobby', 'a guest must not be able to start the race');

  await A.page.selectOption('#mptrack', '0'); await A.page.click('#mpstart');
  for (const g of [A, B]) await until(() => g.ev(sr => sr.state.mode === 'countdown' && sr.track.idx === 0 && sr.remotes.size === 1), 'race start on both');
  const grid = await Promise.all([A, B].map(g => g.ev(sr => [sr.player.x, sr.player.z])));
  assert.ok(Math.hypot(grid[0][0] - grid[1][0], grid[0][1] - grid[1][1]) > 3, 'different grid slots');
  assert.deepEqual(await A.ev(sr => sr.ais.map(a => a.mesh.visible)), [false, false, false], 'no AI cars online');
  assert.equal(await A.ev(sr => [...sr.remotes.values()][0].mesh.paint[0].userData.liv.uLivMain.value.getHex() === sr.PAINTS[3]), true, 'Alice sees Bob in his colour');
  assert.equal(await A.ev(sr => sr.player.mesh.paint[0].userData.liv.uLivMain.value.getHex() === sr.PAINTS[0]), true);
  for (const g of [A, B]) { await g.sim(3.1); assert.equal(await g.ev(sr => sr.state.mode), 'racing'); }
  // single-player shortcuts (1/2/3 track, R restart, Enter) must not touch an online race
  for (const k of ['Digit3', 'KeyR', 'Enter']) await A.page.keyboard.press(k);
  await A.tick(1);
  assert.deepEqual(await A.ev(sr => [sr.track.idx, sr.state.mode]), [0, 'racing'], 'local keys are blocked online');

  // Alice drives; Bob must see her car where she is
  await A.place(150, { speed: 30, prog: 150 });
  await A.tick(3); await sleep(400); await A.tick(3); await sleep(400); await B.tick(4);
  const aPos = await A.ev(sr => [sr.player.x, sr.player.z]);
  const seen = await B.ev(sr => { const o = [...sr.remotes.values()][0]; return { x: o.mesh.position.x, z: o.mesh.position.z, vis: o.mesh.visible, prog: o.prog }; });
  assert.ok(seen.vis, 'remote car visible');
  assert.ok(Math.hypot(seen.x - aPos[0], seen.z - aPos[1]) < 12, `Bob sees Alice near her real position: ${JSON.stringify(seen)} vs ${aPos}`);
  assert.ok(seen.prog > 100, 'remote progress arrives (for the ranking)');
  assert.match(await B.ev(() => document.getElementById('info').textContent), /2nd of 2/, 'Bob is behind Alice');

  // finish: Alice first, then Bob
  const finishRace = (g, lat = 0) => g.ev((sr, lat) => {   // different lanes: cars crash into each other now
    const { player, track, N, state } = sr, i = N - 3, p = track.pts[i], t = track.tans[i], n = track.nors[i];
    player.x = p.x + n.x * lat; player.z = p.z + n.z * lat; player.h = Math.atan2(-t.z, t.x); player.vx = t.x * 30; player.vz = t.z * 30; player.vf = 30;
    player.idx = i; player.prog = 2 * N + i; player.lap = 2; player.started = true;
    for (let k = 0; k < 40 && state.mode === 'racing'; k++) window.__tick(1, 50);
    return state.mode;
  }, lat);
  assert.equal(await finishRace(A, -5), 'finished');
  await until(() => A.ev(() => /1st place/.test(document.getElementById('msg').textContent)), 'Alice told she is 1st');
  assert.equal(await finishRace(B, 5), 'finished');
  await until(() => B.ev(() => /Results/.test(document.getElementById('msg').textContent)), 'results on Bob');
  const res = await B.ev(() => [...document.querySelectorAll('.rtable tr')].map(r => r.textContent));
  assert.match(res[0], /1st.*Alice/); assert.match(res[1], /2nd.*Bob/);
  // (preview 24/28 features online) crowns by place, and no single-player Retry button on the online results
  await A.tick(2); await B.tick(2);
  assert.deepEqual(await A.ev(sr => [sr.WIN.on, sr.WIN.place, sr.WIN.crown && sr.WIN.crown.visible]), [true, 1, true], 'Alice (1st) wears the gold crown');
  assert.deepEqual(await B.ev(sr => [sr.WIN.on, sr.WIN.place]), [true, 2], 'Bob (2nd) the silver one');
  assert.equal(await B.ev(() => !!document.getElementById('retry')), false, 'no Retry online (the host picks the next race)');
  await until(async () => (await lobby(A)).phase === 'lobby', 'room back in the lobby');

  // Bob leaves: Alice sees one player, and Bob is back to a normal race vs the AI
  await B.page.click('#hamb').catch(() => {}); await B.page.click('#onlinebtn').catch(() => {}); await B.ev(() => document.getElementById('mpleave').click());
  await until(async () => (await lobby(A)).n === 1, 'Alice alone');
  assert.equal(await A.ev(sr => sr.remotes.size), 0, 'left car removed');
  assert.deepEqual(await B.ev(sr => [sr.mp.on, sr.state.mode, sr.ais[0].mesh.visible, getComputedStyle(document.getElementById('menu')).display]), [false, 'menu', true, 'flex'], 'leaving the room goes back to the start menu');
  noErrors(A, assert); noErrors(B, assert);
});

test('room is full at 8; bad messages are ignored', { skip: !have && 'wrangler not installed' }, async () => {
  const code = 'FULL' + Math.floor(Math.random() * 1e4);
  const socks = [];
  const open = () => new Promise((res, rej) => { const ws = new WebSocket(base.replace('http', 'ws') + '/room/' + code); const got = []; ws.onmessage = e => got.push(JSON.parse(e.data)); ws.onopen = () => res({ ws, got }); ws.onerror = rej; });
  for (let k = 0; k < 9; k++) { const s = await open(); s.ws.send(JSON.stringify({ t: 'join', name: 'P' + k, paint: k })); socks.push(s); await sleep(60); }
  await sleep(400);
  assert.ok(socks[8].got.some(m => m.t === 'error' && m.code === 'full'), '9th player is refused');
  const lob = socks[0].got.filter(m => m.t === 'lobby').pop();
  assert.equal(lob.players.length, 8);
  assert.deepEqual([...new Set(lob.players.map(p => p.slot))].length, 8, 'each player gets a different grid slot');
  assert.deepEqual([...new Set(lob.players.map(p => p.paint))].length, 8, 'each player gets a different colour');
  // junk / hostile input: not JSON, wrong types, huge name, states before a race
  socks[1].ws.send('not json'); socks[1].ws.send(JSON.stringify({ t: 'state', x: 'NaN' })); socks[1].ws.send(JSON.stringify({ t: 'finish', lap: 3 }));
  await sleep(300);
  assert.ok(!socks.some(s => s.got.some(m => m.t === 'finish')), 'finish outside a race is ignored');
  const s9 = await open(); s9.ws.close();
  for (const s of socks) s.ws.close();
  const name = await new Promise(res => { const ws = new WebSocket(base.replace('http', 'ws') + '/room/N' + code); ws.onopen = () => ws.send(JSON.stringify({ t: 'join', name: '<img src=x onerror=alert(1)>' + 'x'.repeat(50), paint: 99 })); ws.onmessage = e => { const m = JSON.parse(e.data); if (m.t === 'lobby') { ws.close(); res(m.players[0]); } }; });
  assert.ok(!/[<>=]/.test(name.name) && name.name.length <= 16 && name.paint === 7, 'name sanitised, paint clamped: ' + JSON.stringify(name));
});

test('the real server refuses a finish before lap 3, and a "finish" that never drove the 3 laps (fake win)', { skip: !have && 'wrangler not installed' }, async () => {
  const code = 'TIME' + Math.floor(Math.random() * 1e4);
  const open = () => new Promise((res, rej) => { const ws = new WebSocket(strictBase.replace('http', 'ws') + '/room/' + code); const got = []; ws.onmessage = e => got.push(JSON.parse(e.data)); ws.onopen = () => res({ ws, got }); ws.onerror = rej; });
  const a = await open(), b = await open();
  a.ws.send(JSON.stringify({ t: 'join', name: 'A', paint: 0 })); await sleep(150);
  b.ws.send(JSON.stringify({ t: 'join', name: 'B', paint: 1 })); await sleep(150);
  a.ws.send(JSON.stringify({ t: 'start', track: 0 }));
  await until(() => a.got.some(m => m.t === 'start'), 'race started');
  const go = Date.now() + 3000;
  a.ws.send(JSON.stringify({ t: 'finish', lap: 2 })); await sleep(300);
  assert.ok(!a.got.some(m => m.t === 'finish'), 'lap 2 is not a finish');
  await sleep(go + 2200 - Date.now());       // 2.2 s after GO, without having driven anywhere
  a.ws.send(JSON.stringify({ t: 'finish', lap: 3, ct: 0.001 }));
  await sleep(600);
  assert.ok(!b.got.some(m => m.t === 'finish'), 'a fake finish was accepted: ' + JSON.stringify(b.got.filter(m => m.t === 'finish')));
  a.ws.close(); b.ws.close();
});
