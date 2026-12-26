# Sculta Racer: how it is built, and how to work on it

For the next AI session. Only AI writes this code; the owner plays it and never reads it. Read this page, then search a name in `MAP.md`, then open only that part. Do not read the whole game.

## Where is what
| Place | What |
|---|---|
| `preview-src/game/NN-name.js` | **The source of the game**, 35 parts. `game.js` is only these joined together |
| `preview-src/build.mjs` | Joins the parts to `preview205/game.js`, checks every name, writes `MAP.md` |
| `preview-src/MAP.md` | Which function is in which part (written by the build) |
| `preview-src/ACCEPTANCE.md` | What must be true for the player: every rule with its test |
| `preview-src/tests/`, `regress.sh` | Tests in a real browser with a clock we control |
| `preview205/*.js` (all but `game.js`) | Modules of their own, edit them directly: `world.js` tracks, sky, scenery; `physics.js` boxes, impulses, car data; `mp.js` connection and lobby; `fast.js` the fast line between players; `smooth.js` leaves scenery out on a weak or hot processor; `audio.js` sound; `ui.js`/`ui.css`/`index.html` screens |
| `preview202/` | Cars, trees, textures and three.js for every version. **Never delete or rename** |
| `preview204/` | Cloudflare `/preview/`. Never change |
| `preview206`, `207`, `208` | Ultra graphics, two joysticks, smooth mode for weak computers: older copies of the game, each with its own changes |
| `server/` | Cloudflare Worker: `worker.js`, `room.js` (one online room). `build-static.mjs` packs a folder for live. `rooms3/`: the room server of preview 205 (`sculta-rooms`, same `room.js`, protocol v3) and its door in Delhi (`rooms3/door`, `sculta-gate.pages.dev`), apart from live |

The parts, by number: 0x rules, cars, top speed · 1x picture · 2x race setup and input · 3x driving, crashes, rivals, camera · 40 HUD · 41 sounds · 50 online · 60 main loop · 7x garage, pause, settings, menu · 80 start.
All parts share one scope (they are one file in the browser), so a name must be unique in the whole game. The order matters only for `const`/`let` that run at the start.

## How to change something
1. Rule in `ACCEPTANCE.md`, then a test that fails on the old version, then the code.
2. Edit the part, never `game.js`. `node preview-src/build.mjs`.
3. Tests for what you touched: `bash tools/test.sh changed` picks them itself (one by name: `suites ko205`). The full set (`full`) only before a live deploy. A new part of the game goes into the map in `tools/test/affected.mjs`. Never start `regress.sh` or `node --test` directly on the laptop: `tools/TESTING.md`.
4. For anything you can see: take a picture and look at it.
5. `node preview-src/build.mjs --bump` before each publish, or browsers keep the old files.
6. GitHub Pages (preview) needs no question. **Live (Cloudflare) needs the owner's OK every time.**

## One picture, step by step (`60-loop.js`)
`frame()` → `stepTime()` runs `simulate()` in steps of about 1/60 s on every computer → `stepPlayer()` (32), `stepAI()` (37) → online cars `stepRemotes()` (50) → on fast screens `between()` moves the cars between the last two steps, only for the drawing → camera (39), effects, HUD (40) → `renderFrame()` (13) → `backToStep()`.
So: things that change the race belong in a step (`dt`), things you only see belong after it (`total`). Never let the race read a mesh position.

## State you will meet
`player` (x, z, h heading, vf speed along the nose, vx/vz real velocity in m/s, idx nearest track point, prog points since the start, lat distance from the middle, damage 0-1, nitro 0-1, flowTop earned top speed, flip rolling over), `ais[]` (prog, lat, speed; `fly`/`out` = knocked out), `remotes` (friends), `state.mode` menu, lobby, loading, countdown, racing, finished; `NOLIM` = this race is No limit. 1 m/s = 3.6 km/h, road half width 10 m, wall at 16 m.

## Things that already went wrong once
- **One step per picture:** walls, rams and drifts came out differently on fast and slow screens. That is why there are fixed steps.
- **Rules tested one by one:** the bug sat in the combination (crash, then turn, below the top speed). Use `hunt205`, `monkey205`, `fps205`, `ram205`.
- **Tests that measure themselves:** a car pinned next to a wall, a rival placed inside your car, a time limit that looks like a crash. If a result is odd, first trace one case picture by picture.
- **Version numbers:** the car files and the room protocol (`/room/…?v=3` in `mp.js`; live still speaks v=2, `room.js` serves both, everything new hangs on `M.v3`) have their own; a blind replace would cut everybody off from online play.
- **Several copies of the source:** fixes were lost between live, 205 and the working copy. The parts are the only source now.
- The game draws about 95 % of its processor time; its own code is about 5 %. For lag: fewer draw orders, not another language.

## The owner's rules
Only the driver's keys turn the car. The feel of a normal race does not change without asking. Graphics and comfort never get worse. Simple screens. No new features on your own. Answers in plain, short English. Copies and test files on D:, not C:.

## Online, from v537 on

- **The room is the judge and always carries everything.** The fast line (`fast.js`, WebRTC) only brings the same car reports earlier; `50-online.js` drops the second copy by its time stamp. Line blocked or no key: silence, the room does it all. `?fast=0` switches it off to compare.
- **Direct (from v538):** device to device with STUN only, no key, no cost, no change on the server: the two players find each other with `sig` notes through the room. Automatic since v539 (the owner wanted no switch); both games first exchange `p2p: 1` notes. It shows the players of a room each other's internet address; the help says so. The relay (TURN) needs a payment card at Cloudflare; the owner declined it on 2026-12-26, so do not ask for it again.
- **Dead reckoning** (`remoteTarget()` in 50): full speed for 0.4 s without news, then an even roll-out until 2 s (`EXTRAP_S`, `ROLL_S`). It once stopped dead at 0.4 s: that was the stop and go on mobile data. `dead205` tests it in a second, without a browser.
- **Bumps between two players** (`50-online.js`): the player who feels the bump tells the other (`mpHit` → `bumped()` → `feelTold()`), so both feel it, once. Our push stays on the friend's predicted car until their report shows it (`o.kicks`); a predicted car never goes through the guard rail (`wallStop`). `bump205`, `edge205` and `edge-kit.mjs` test this on bad networks.
- **Slow network** (`51-net-watch.js`): over 200 ms or gaps for 3 seconds shows a note and logs `net_slow`; `net_race` is one line per race, `car_jump` says why a car jumped (network, friend's device, own device, game). No names, no room codes. Logs exist only on live.
- **Two doors to one room** (`DOORS` in `mp.js`): Delhi first, `workers.dev` when that is shut.
- **Ready:** `room.js` starts only when all are ready (`notReady()`), and asks each missing player at most once a minute (`nudge()`).
- **Smooth mode:** steps 1 to 4 in `smooth.js`; `gpuDown()` (13) for the graphics chip. `?smooth=0` switches it off; the tests do that, except smooth205.
