# Sculta Racer

A browser 3D racing game (3 laps vs 3 AI cars, 3 tracks). The car is modelled with
[Sculta](https://github.com/wrong-nebula/sculta) (`car.sculta` → `assets/car.glb`) and rendered with three.js (vendored in `vendor/`, no build step). Plain website, no install.

**Controls:** Arrows / WASD drive, **Space = drift**, **Shift = nitro**, M mute. Manual gearbox: Q / E shift (downshift at too high a speed = money shift: rear lock-up + engine damage for the rest of the race). After a race: Enter / tap = next track, R = retry.
On phones (landscape): on-screen buttons, **🎮 Tilt** to steer with the gyroscope, **⚡ Auto** to accelerate automatically.

**Tracks** (☀️/🌅/🌃 buttons at the top, or keys 1/2/3, or `?track=1..3`): Green Valley, Desert Dusk, Neon Night (rain + headlights). Race end: Enter / tap = next track, R = retry.
Best lap, best race and a ghost car of your best lap are saved in the browser (localStorage).

**Rebuild the car:** `npx -y sculta-3d eval --strict --scene --out assets/car.glb < car.sculta`

**Run locally:** `python3 -m http.server` then open http://localhost:8000

## Tests

`npm test` runs the Playwright regression suite in `tests/` (about 1 minute). `.githooks/pre-push` runs it before every push (`git config core.hooksPath .githooks`).

## Known multiplayer bugs

Found by reading the online-multiplayer code (`game.js`, `mp.js`, `server/room.js`) and measuring it with the tests in `tests/mp-*.test.mjs`. The test name starts with the bug ID. Each test asserts the correct behaviour and is marked `KNOWN BUG`: it runs and prints its failure, but does not fail `npm test`. When a bug is fixed, its test passes: remove the marker and delete the row. `grep -rn "KNOWN BUG" tests/` lists them.

Run only these (about 20 s): `node --test tests/mp-server.test.mjs tests/mp-client.test.mjs`

| ID | Severity | Where | What goes wrong | Test |
| --- | --- | --- | --- | --- |
| MP-01 | High | `game.js:874-880` | The opponent is drawn 120 ms in the past. Once its newest snapshot is older than that, it is held still (no prediction), then jumps when the next one lands. | `mp-client` MP-01 |
| MP-02 | High | `game.js:879, 921-924` | Snapshots are timed by when they arrive, not when they were sent. A burst of late packets snaps the car forward. | `mp-client` MP-02 |
| MP-03 | High | `server/room.js:127`, `game.js:882, 884` | The server re-sends a silent car's last state on every tick, so the car shows zero-motion frames. A silent car keeps spinning its wheels and its nitro flame. | `mp-server` MP-03, `mp-client` MP-03 |
| MP-04 | High | `game.js:970` | Reports go out at about 9 Hz at 60 fps: `sendAcc = 0` throws away the remainder of each 100 ms. | `mp-client` MP-04 |
| MP-05 | High | `game.js:949-951, 970` | Reports are sent from the render loop. In a background tab the loop stops, so the car freezes for everyone else. | `mp-client` MP-05 |
| MP-06 | High | `game.js:874`, `server/room.js:124-127` | Opponents are drawn about 170 ms behind real time (measured, 50 ms one-way). The server's 100 ms tick adds about 50 ms on average, so on a real connection it is nearer 250-300 ms (simulated). | `mp-client` MP-06, `mp-server` MP-06 |
| MP-07 | Medium | `game.js:743-761` vs `881-884` | Opponent bodies never lean, pitch or bounce. Only your own car runs `animatePlayer`. | `mp-client` MP-07 |
| MP-08 | Medium | `game.js:869` | Reports carry no braking or drift flags, so opponents show no brake lights and no drift smoke. | `mp-client` MP-08 |
| MP-09 | High | `server/room.js:9, 111-112, 126` | A racer who stays connected without finishing (for example a backgrounded tab) keeps the race open until the 15-minute cap. | `mp-server` MP-09 |
| MP-10 | Medium | `game.js:951, 962, 967` | The countdown and race clock use dt capped at 50 ms, so on slow devices they run slow compared with the server. | `mp-client` MP-10 |
| MP-11 | Medium | `game.js:888-889` | A bump's speed is estimated from arrival gaps, so its strength depends on network jitter. | `mp-client` MP-11 |
| MP-12 | Medium | `game.js:886-891, 638-656` | Each screen resolves a bump against its own delayed view of the other car, so the two screens can disagree on the result. | `mp-client` MP-12 |
| MP-13 | Medium | `game.js:886-890, 584-606` | Contact damage is applied on every frame of contact: a parked car took 29 hits for one contact. | `mp-client` MP-13 |
| MP-14 | Medium | `server/room.js:88, 100-101` | The finish time counts the time the message spent in transit, and results are ordered by arrival. | `mp-server` MP-14 |
| MP-15 | Medium | `server/room.js:107`, `mp.js` | The host cannot end a stuck race. The server accepts `abort`, but there is no control for it and no client sends it. | `mp-client` MP-15 |
| MP-16 | Medium | `mp.js:54-58`, `game.js:940` | A dropped socket sends you to the menu and out of the race. There is no reconnect. | `mp-client` MP-16 |
| MP-17 | Low | `game.js:863-866`, `172`, `565` | Removing an opponent frees only its name tag. Its car materials and cloned geometry leak (1 of 31 materials disposed). | `mp-client` MP-17 |
| MP-18 | Low | `server/room.js:127` | Each player is sent their own car state back. | `mp-server` MP-18 |

Test choices to confirm: MP-14 assumes the finish message carries the client's own crossing time as `ct`. MP-01 uses a 20-160 ms one-way latency profile (a bad phone connection), and MP-02 holds every sixth snapshot for 300 ms so the next ones arrive as a burst.
