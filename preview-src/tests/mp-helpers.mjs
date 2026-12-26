// Helpers for the multiplayer bug tests (tests/mp-*.test.mjs). Nothing here changes the game.
// In the browser the real game runs with a fake WebSocket (window.__fakeServer) and the manual clock from helpers.mjs.
// Each test plays the server and decides when every message arrives, so the runs are deterministic and fast.
import { openGame } from './helpers.mjs';

/** Marks a test as a known bug: it runs and prints its failure, but does not fail the suite (see tests/README.md). */
export const bug = (id, text) => ({ todo: `KNOWN BUG ${id}: ${text}` });

/** Speed (u/s) of the scripted opponent. It reports the same speed as vf. */
export const SPEED = 40;

/**
 * Injected before the game loads (serialised: no closures). WebSocket becomes a fake that the test drives.
 * window.__fakeTimers() (called by openRoom after the game has booted) moves the page's timers onto the fake clock: they
 * fire when the test advances time with __tick, and __timers(ms) advances only them, as in a background tab where
 * animation frames stop but timers keep running.
 */
export function FAKE_SERVER() {
  window.__sockets = [];
  const realSetTimeout = window.setTimeout.bind(window);   // the socket must open without the test ticking
  class FakeWebSocket {
    constructor(url) {
      this.url = url; this.readyState = 0; this.sent = [];
      window.__sockets.push(this);
      realSetTimeout(() => { if (this.readyState === 0) { this.readyState = 1; if (this.onopen) this.onopen({}); } }, 0);
    }
    send(data) { this.sent.push({ at: performance.now(), data }); if (data === 'ping' && this.onmessage) this.onmessage({ data: 'pong' }); }   // (the room answers pings by itself)
    close() {
      if (this.readyState === 3) return;
      this.readyState = 3;
      realSetTimeout(() => { if (this.onclose) this.onclose({ code: 1000 }); }, 0);
    }
  }
  window.WebSocket = FakeWebSocket;
  const current = () => window.__sockets[window.__sockets.length - 1];
  window.__fakeServer = {
    /** the server says `msg` to the client, on its current socket */
    deliver(msg) { const ws = current(); if (ws && ws.onmessage) ws.onmessage({ data: JSON.stringify(msg) }); },
    /** what the client sent on its current socket, pings left out: [{ at (fake ms), m (parsed) }], only `type` if given */
    sent(type) {
      const ws = current();
      return (ws ? ws.sent : []).filter(s => s.data !== 'ping').map(s => ({ at: s.at, m: JSON.parse(s.data) })).filter(s => !type || s.m.t === type);
    },
  };
  window.__fakeTimers = () => {
    let timers = [], timerId = 1;
    const runTimers = until => {
      let guard = 0;
      for (;;) {
        if (++guard > 100000) throw new Error('fake timers: a timer keeps re-arming itself at the same time');
        timers.sort((a, b) => a.due - b.due || a.id - b.id);
        const next = timers[0];
        if (!next || next.due > until) break;
        timers.shift();
        window.__setNow(next.due);
        if (next.every) { next.due += next.every; timers.push(next); }
        next.fn();
      }
    };
    window.setTimeout = (fn, ms = 0) => { const t = { id: timerId++, due: performance.now() + Math.max(0, ms), fn }; timers.push(t); return t.id; };
    window.setInterval = (fn, ms = 0) => { const every = Math.max(1, ms); const t = { id: timerId++, due: performance.now() + every, every, fn }; timers.push(t); return t.id; };
    const clear = id => { timers = timers.filter(t => t.id !== id); };
    window.clearTimeout = clear; window.clearInterval = clear;
    const baseTick = window.__tick;   // from helpers.mjs: runs the queued animation frames at the current fake time
    window.__tick = (n = 1, ms = 50) => {
      for (let i = 0; i < n; i++) {
        const target = performance.now() + ms;
        runTimers(target);
        window.__setNow(target);
        baseTick(1, 0);
      }
      return performance.now();
    };
    window.__timers = ms => { const target = performance.now() + ms; runTimers(target); window.__setNow(target); };
  };
}

/** Waits until fn(arg) is true in the page. Polls from Node, because the page's own timers may be the fake ones. */
export async function waitInPage(g, fn, arg = null, timeout = 10000) {
  const until = Date.now() + timeout;
  while (!(await g.page.evaluate(fn, arg))) {
    if (Date.now() > until) return false;
    await new Promise(r => setTimeout(r, 20));
  }
  return true;
}

/**
 * Opens the game on `track` (1-based), creates an online room as its host and starts a race against one scripted opponent.
 * You are `myId` and the opponent `rivalId` (defaults 'me' and 'op'). Returns the driver with the race running.
 */
export async function openRoom(env, { track = 1, me = 'Tester', rival = 'Rival', myId = 'me', rivalId = 'op', query = '' } = {}) {
  const g = await openGame(env, { track, query, initScripts: [[FAKE_SERVER, null]] });
  await g.race();   // the loading screen needs drawn frames to go away
  await g.page.evaluate(() => window.__fakeTimers());   // from here on the page's timers run on the fake clock
  if (await g.page.$('#mpgocreate')) await g.page.evaluate(async () => { window.__sr.openMenu(); document.getElementById('monline').click(); for (let i = 0; i < 20; i++) await 0; document.getElementById('mpgocreate').click(); });   // preview 202: menu, online, create a room
  else { await g.page.click('#hamb'); await g.page.click('#onlinebtn'); }
  await g.page.fill('#mpname', me);
  await g.page.click('#mpcreate');
  if (!(await waitInPage(g, () => window.__sockets.length > 0 && window.__sockets[window.__sockets.length - 1].readyState === 1))) {
    await g.close(); throw new Error('the online socket did not open');
  }
  await g.page.evaluate(([myId, rivalId, me, rival, tr]) => {
    const S = window.__fakeServer;
    S.deliver({ t: 'welcome', id: myId, slot: 0, max: 8 });
    S.deliver({ t: 'lobby', phase: 'lobby', track: tr, host: myId, raceId: 0, results: [], players: [
      { id: myId, name: me, paint: 0, slot: 0, racing: false }, { id: rivalId, name: rival, paint: 1, slot: 1, racing: false }] });
    S.deliver({ t: 'start', track: tr, raceId: 1, in: 3000, racers: [
      { id: myId, name: me, paint: 0, slot: 0 }, { id: rivalId, name: rival, paint: 1, slot: 1 }] });
  }, [myId, rivalId, me, rival, track - 1]);
  await g.sim(3.2);
  const mode = await g.ev(sr => sr.state.mode);
  if (mode !== 'racing') { await g.close(); throw new Error('the race did not start, state is ' + mode); }
  return g;
}

/** Runs `fn(g)` in a freshly opened room and always closes the browser context afterwards. */
export async function withRoom(env, fn, opts) {
  const g = await openRoom(env, opts);
  try { return await fn(g); } finally { await g.close(); }
}

/** The opponent's frame, read from its car on the grid: position, unit forward vector (tx, tz) and heading. */
export const opponentFrame = (g, id = 'op') => g.ev((sr, id) => {
  const m = sr.remotes.get(id).mesh;
  return { x: m.position.x, z: m.position.z, tx: Math.cos(m.rotation.y), tz: -Math.sin(m.rotation.y), h: m.rotation.y };
}, id);

/**
 * Snapshots of a scripted car driving along `frame`: one every 100 ms of sender time from `base` (fake ms), `count` of them.
 * distance(sec) = how far along the frame the car is (u); latency(k) = one-way delay of snapshot k (ms).
 * Arrivals keep the order they were sent in, as on one WebSocket. Returns [{ at, msg }] with arrival times on the fake clock.
 */
export function snapshots(frame, base, count, { id = 'op', latency = () => 40, distance = sec => SPEED * sec, heading = frame.h, steer = 0, vf = SPEED } = {}) {
  const out = []; let last = -Infinity;
  for (let k = 0; k < count; k++) {
    const s = distance(k * 0.1), at = Math.max(last + 1, base + 100 * k + latency(k));
    last = at;
    out.push({ at, msg: { t: 's', s: [[id, frame.x + frame.tx * s, frame.z + frame.tz * s, heading, vf, steer, 300, 1, 0]] } });
  }
  return out;
}

/**
 * Plays `frames` frames of the real game loop (or one per entry of `dts`, in ms). `events` are server messages with their
 * fake arrival times: [{ at, msg }], delivered when their time comes. `drive` pins your car's velocity before each frame
 * (to keep pushing into something). Returns one sample per frame: { now, own: {x,z,vx,vz}, op: {x,z,vis,roll,spin,hits} | null }.
 */
export function runFrames(g, { frames = 0, dtMs = 1000 / 60, dts = null, events = [], drive = null, watch = 'op' } = {}) {
  const n = dts ? dts.length : frames;
  return g.ev((sr, a) => {
    const out = []; let next = 0;
    for (let k = 0; k < a.n; k++) {
      const t0 = performance.now(), dt = a.dts ? a.dts[k] : a.dtMs;
      while (next < a.events.length && a.events[next].at <= t0 + dt) {
        window.__setNow(Math.max(t0, a.events[next].at));
        window.__fakeServer.deliver(a.events[next].msg);
        next++;
      }
      window.__setNow(t0);
      const p = sr.player;
      if (a.drive) { p.vx = a.drive.vx; p.vz = a.drive.vz; p.vf = a.drive.vf; }
      window.__tick(1, dt);
      const r = sr.remotes.get(a.watch);
      out.push({
        now: performance.now(),
        own: { x: p.x, z: p.z, vx: p.vx, vz: p.vz },
        op: r ? { x: r.mesh.position.x, z: r.mesh.position.z, vis: r.mesh.visible, roll: r.mesh.inner.rotation.x, spin: r.mesh.spin, hits: r.mesh.hits || 0 } : null,
      });
    }
    return out;
  }, { n, dtMs, dts, events, drive, watch });
}

/** deterministic pseudo-random numbers in [0, 1) */
export function rng(seed) {
  let s = seed >>> 0;
  return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
}

// ---- measurements on the drawn opponent (samples from runFrames) ----

/** distance (u) of a drawn sample along the frame's forward direction */
const along = (s, f) => (s.x - f.x) * f.tx + (s.z - f.z) * f.tz;

/** longest stretch (ms) in which the opponent was drawn still while it was driving; counts samples from `from` (fake ms) on */
export function stillMs(trace, f, from) {
  let best = 0, lastMove = null, prev = null;
  for (const s of trace) {
    if (!s.op || s.now < from) continue;
    const d = along(s.op, f);
    if (prev === null) lastMove = s.now;
    else if (Math.abs(d - prev) >= 0.05) { if (lastMove !== null) best = Math.max(best, s.now - lastMove); lastMove = s.now; }
    prev = d;
  }
  return best;
}

/** largest distance (u) the opponent was drawn to move between two frames */
export function largestStepU(trace, f, from) {
  let best = 0, prev = null;
  for (const s of trace) {
    if (!s.op || s.now < from) continue;
    const d = along(s.op, f);
    if (prev !== null) best = Math.max(best, Math.abs(d - prev));
    prev = d;
  }
  return best;
}

/** mean age (ms) of the drawn opponent: how long ago it really was where it is drawn (its path starts at `base`) */
export function drawnAgeMs(trace, f, base, from) {
  const ages = [];
  for (const s of trace) {
    if (!s.op || s.now < from) continue;
    ages.push(s.now - (base + (along(s.op, f) / SPEED) * 1000));
  }
  return ages.reduce((a, b) => a + b, 0) / ages.length;
}
