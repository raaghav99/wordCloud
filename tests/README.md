# Regression tests

Browser-level tests for the game, using Node's built-in `node:test` and the globally installed Playwright + Chromium.
No installs, no network, no build step.

## Run

```sh
npm test                                   # whole suite, ~40 s
node --test tests/race.test.mjs            # one file
node --test --test-name-pattern="nitro" tests/*.test.mjs   # by name
```

If Playwright is not found, run with `NODE_PATH=$(npm root -g)`. The runner starts its own static server on a free port
and its own headless Chromium (software GL), and shuts both down afterwards.

## Files

| file | covers |
| --- | --- |
| `assets.test.mjs` | `car.glb` parses and has the required node names; every import reachable from `index.html` exists; `?v=` cache-bust versions agree (no browser) |
| `smoke.test.mjs` | boot on tracks 1-3 with no console/page errors, car model + tyres/rims, 3 AIs, countdown -> racing, real-rAF boot, single render loop |
| `track.test.mjs` | geometry of every theme (N samples, closed, spacing, no self-overlap, corner radius), guard rails |
| `race.test.mjs` | lap counting, finish after 3 laps, records + ghost in localStorage, Enter / R / tap / 1-2-3 keys, `resetRace`, countdown, AI sanity |
| `drive.test.mjs` | nitro burst + overheat hysteresis, gearbox (auto / manual / CVT), keyboard input, drifting |
| `physics.test.mjs` | `specOf` / `estimate` invariants (wing, gearing, tyres, boost, ride height) and a finite-output grid over all sliders |
| `ui.test.mjs` | required DOM ids and touch `data-k` set, HUD updates, garage UI + `sr:build2` persistence |
| `mp-server.test.mjs` | room server (Durable Object in Node, fake sockets + mocked timers): relay, anti-cheat (N1/N2), finish time + deadline, reconnect seats |
| `mp-client.test.mjs` | online client with a fake server: remote car prediction, report rate, body motion, bumps, reconnect, disposal (MP-xx from BUG.md) |
| `fixes.test.mjs` | online garage / leave / finished cars (N3-N6), AI cars finishing, saved paint, wing kit, auto accelerate, phone panel layout |
| `multiplayer.test.mjs` | end to end with the real server (`wrangler dev`, needs `npm install`) and two browsers |
| `helpers.mjs` | server, browser launcher, deterministic game driver |
| `mp-helpers.mjs` | fake server and clock for the multiplayer tests: `openRoom`, `runFrames`, `snapshots`, measurements on the drawn opponent |
| `fixtures/` | `cloudflare:workers` stub and the Node loader hook that maps it (used by `mp-server.test.mjs`) |

## How the tests stay fast and deterministic

`openGame()` injects a **manual clock** before the game loads: `requestAnimationFrame` and `performance.now` are fake, and
`g.tick(n, ms)` / `g.sim(seconds)` run exactly that many 50 ms frames (one 50 ms physics step each; a slower frame runs several steps). `Math.random` is seeded.
GPU draw calls are stubbed (pass `draw: true` to `openGame` to really render, as `smoke.test.mjs` does) because software GL
is slow; scene graph, game logic and shader compilation still run. The page is booted once per file and `g.reset()`
returns it to a known state between tests (keys released, `localStorage.clear()`, default build, fresh race).

Driver cheat-sheet (`g = await openGame(env, { track: 1 })`):

- `g.ev((sr, arg) => ..., arg)`: run code in the page with `window.__sr` (the function is serialised: no closures).
- `g.race()`: advance through the countdown. `g.sim(sec)`, `g.tick(n, ms)`: advance game time.
- `g.place(i, { speed, lat })`: teleport the player onto track sample `i`, AIs moved away.
- `g.rail(sec, fields)`: run with the car kept on the centre line (straight-line tests); returns one sample per second.
- `g.down(key)`, `g.up(key)`, `g.page.keyboard.press(...)`: real keyboard events (`'ArrowUp'`, `'Space'`, `'Shift'`, `'KeyE'`).
- `g.reset({ track, build })`, `g.errors` / `noErrors(g, assert)`: state reset, collected console/page errors.
- `openGame(env, { initScripts: [[fn, arg]] })`: extra init scripts, run before the game loads (the multiplayer tests install their fake WebSocket this way).
- `await g.page.waitForFunction(fn, null, { polling: 100 })`: with the fake clock never use the default `raf` polling.

## Adding a test

1. Add a `test(...)` to the file that matches the area (or a new `tests/<name>.test.mjs`; `npm test` picks up `*.test.mjs`).
2. Use the `before` / `beforeEach(() => g.reset())` pattern from `race.test.mjs`; do not depend on a previous test's state.
3. Prefer `g.ev` + `g.sim` over real waiting. Assertion messages should say what was measured.

## Known-bug tests

Tests for genuine game bugs are kept but flagged with `{ todo: 'KNOWN BUG: ...' }`: they still run and print their failure,
but do not fail the suite. When the bug is fixed the test starts passing; delete the `todo` option to turn it into a real
regression test. Grep for `KNOWN BUG` to list them. All bugs found so far, and how each was fixed, are listed in `BUG.md` at the repo root.

## Multiplayer tests

The `mp-*.test.mjs` files test online play without a network. In the browser (`mp-client.test.mjs`) the game runs unchanged with
a fake WebSocket: the test is the server. `openRoom(env)` creates a room as its host and starts a race against one scripted
opponent (id `op`). Then:

- `deliver(msg)` (in `window.__fakeServer`) sends a server message at the current fake time; `runFrames(g, { events })` delivers
  `[{ at, msg }]` at the fake times it lists, so the test decides the latency and jitter of every snapshot.
- `g.ev(() => window.__fakeServer.sent('state'))` reads what the car reported, with the fake time of each report.
- Page timers run on the fake clock: `g.tick(n, ms)` advances them with the frames, and `window.__timers(ms)` advances only
  them, as in a background tab (animation frames stop, timers keep running).
- Playwright's `waitForFunction` polls with page timers, so these tests poll from Node (`waitInPage`) instead.

`mp-server.test.mjs` runs `server/room.js` in Node: a fake Durable Object context and fake sockets, mocked timers
(`mock.timers`), and `fixtures/cf-loader.mjs` maps `cloudflare:workers` to a stub. Nothing needs wrangler or a browser.
