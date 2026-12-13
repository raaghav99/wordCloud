# Bugs

All bugs below are **fixed**. Each has a regression test whose name starts with its ID (`grep -rn "MP-09" tests/`).
Run the multiplayer ones (about 1 min): `node --test tests/mp-server.test.mjs tests/mp-client.test.mjs tests/fixes.test.mjs tests/multiplayer.test.mjs`
(`tests/multiplayer.test.mjs` needs `npm install` for wrangler; it runs the real server).

When a new bug is found: add a row, and a test that asserts the correct behaviour marked `{ todo: 'KNOWN BUG <ID>: ...' }`
(it runs and prints its failure but does not fail `npm test`); remove the marker when it is fixed.

## Multiplayer (found by reading `game.js`, `mp.js`, `server/room.js`)

| ID | Was | Fix |
| --- | --- | --- |
| MP-01 | An opponent was drawn 120 ms in the past and held still when its newest report was older than that, then jumped. | Remote cars are **predicted** forward from their newest report along its velocity (up to 0.4 s), and the drawn car eases toward the prediction. |
| MP-02 | Reports were timed by arrival, so a burst of late reports snapped the car forward. | Reports carry the sender's clock (`ts`); the receiver learns the clock offset from the fastest arrivals, so a report's age is known. Without `ts`, the easing spreads the correction. |
| MP-03 | The server re-sent a silent car's last state every tick; a silent car kept spinning its wheels and nitro flame. | The server relays each report once. A car with no report for 0.4 s is drawn stopped (no wheel spin, no flames). |
| MP-04 | About 9 reports a second at 60 fps (`sendAcc = 0` dropped the remainder). | Reports are sent from a 10 Hz timer, not from the frame loop. |
| MP-05 | Reports stopped in a background tab (no animation frames). | The timer keeps sending, and also keeps simulating your car when frames stop. |
| MP-06 | Opponents drawn ~170-300 ms behind real time (120 ms buffer + 100 ms server tick). | Prediction draws them at about the network delay; the server relays at once instead of on its tick. |
| MP-07 | Opponents never leaned, pitched or bounced. | Remote cars get the same body motion as yours (lean, pitch, road rumble). |
| MP-08 | Reports had no brake / drift / off-road flags. | Reports carry `f` (brake, drift, off-road, finished) and `vl` (sideways speed): brake lights, tyre smoke, skid marks and dust on opponents. |
| MP-09 | One racer who never finished kept the race open for 15 minutes. | 30 s after the first finish the race ends; everyone sees a "⏱ Ns left to finish" countdown. |
| MP-10 | Countdown and race clock ran slow on slow devices (dt capped at 50 ms). | Slow frames run several physics steps (real time down to 4 fps); an online race clock follows real time from GO, like the server's. |
| MP-11 | Bump strength depended on network jitter (speed estimated from arrival gaps). | The other car's velocity is the one it reported. |
| MP-12 | The two screens disagreed on a bump. | Contact uses the reported velocity and the predicted (not eased) position; a car's first report is placed at once. |
| MP-13 | Contact damage was applied on every frame of a contact (29 hits for one). | One hit per contact (or a clearly harder new impact). Also for the AI cars. |
| MP-14 | The finish time counted the time the message spent in the network; results ordered by arrival. | The finish carries the racer's own crossing time (`ct`, time since their GO); the room uses it when it is within 2 s of its own clock, and sorts results by time. |
| MP-15 | The host could not end a stuck race. | Host-only "⏹ End race" button during an online race (two taps). |
| MP-16 | A dropped connection threw you out of the race. | The client reconnects (about 25 s of retries) with a seat key from `welcome` and keeps racing; the room keeps a dropped racer's seat for 20 s. "📶 Reconnecting…" is shown. |
| MP-17 | A leaving opponent's car materials leaked. | All its materials, the name-tag texture and dented geometry copies are disposed. |
| MP-18 | Each player was sent their own state back. | The relay skips the sender. |
| MP-19 | A room nobody used stayed stored for ever (and a forgotten tab kept it open). | A room with no player activity for 30 min (keep-alive pings don't count) is closed: players are told, sockets closed, saved data wiped (`IDLE_MS`, an alarm). |
| N1 | **Fake win:** the room accepted "finish, lap 3" at any time, even before GO (time 0). | The room checks every report (no progress faster than the fastest car, no teleports) and accepts a finish only after it has seen 3 laps of driving. |
| N2 | Impossible positions / speeds / progress were relayed to everyone. | Such reports are dropped (see N1). |
| N3 | The ☰ Garage paused an online race: your car froze for everyone and you could re-tune mid-race. | The garage is closed during an online race (message shown). |
| N4 | No way to leave a running online race (☰ Main menu did nothing). | ☰ "🚪 Leave race" (two taps); the room is told it was on purpose (`bye`), so it does not wait for you. |
| N5 | Finished cars stopped on the racing line and still collided with cars still racing. | A finished car rolls to a stop at the edge of the road and has no contact (online, and you vs the AI). |
| N6 | Garage opened from the online panel before joining a room started a local race vs the AI. | Closing it goes back to the online panel. |

## Single player / phone

| Was | Fix |
| --- | --- |
| AI cars kept racing after their 3 laps and never showed as finished. | AI cars finish after 3 laps (time recorded), pull over and stop; they count ahead of you in the position, appear in the results table with their times (it updates as they finish), and get a white ring on the minimap. |
| On phones the panels (start menu, settings, online) were cut off at the top until the race started: 92vh is taller than the screen while the address bar shows. | Panels use the real visible height (`--vh` from `visualViewport`), stay inside the screen and scroll; compact layout on short screens; Play goes full screen (landscape) on phones. |
| A corrupt saved paint turned the car black. | Validated on load. |
| Race-kit end plates stayed in the air after the wing was knocked off. | They go with the wing. |
| With Auto accelerate on, reversing was capped at ~9 km/h. | Auto lets go of the throttle while you brake. |
