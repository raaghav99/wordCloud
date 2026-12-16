# Sculta Racer: idea lists (one dated section per loop; all ideas unique; status per idea)

Rules (owner): no power-ups; no graphics work; every list = 20 NEW unique ideas (nothing already listed / built / removed counts); the ideas are then built, a few per preview, smallest and most valuable first; deploy only in preview mode.
Already in the game (so NOT new): start lights, lap banner with split time, position pop-up, braking boards, podium + crowns, Chase/Far/Bumper camera, drift score/combo, slipstream, nitro bursts, damage, minimap, weather (clear/rain), kerb rumble, speed warning, diagnostics panel, 3 difficulty levels, Retry/Next buttons. Removed on purpose: ghost car, exhaust smoke, sun rays, Medium/High/Ultra graphics, speed streaks, body air lines, phone sliders, trophy picture.

## 2026-12-16 07:56 UTC, loop 1
Research: GamesRadar "Most modern racing games suck", Goodwood "best racing game features", EA WRC QoL forum thread, Forza Motorsport / Project CARS 3 assist layering, Hotshot Racing + Dangerous Driving reviews (drafting/drifting reward, rubber-banding complaints), a game-design write-up on speed through camera (FOV + shake), Bugnet "racing game handling", Tokyo Xtreme Racer replay update, GRID Legends photo mode.

| # | Idea (one line) | Source | Status |
|---|---|---|---|
| 1 | "Wrong way" warning: if the car faces backwards on the track for >1.5 s, a clear arrow + banner turns you round | every arcade racer; EA WRC QoL thread | built in preview 29 |
| 2 | Auto-reset button/key: put the car back on the track facing forward (after a spin or when stuck) | Forza / GRID "rewind"-style recovery | built in preview 29 |
| 3 | Pause menu with Resume / Restart / Settings / Quit (Esc, or a button), instead of only the ☰ panel | EA WRC "photo/pause live" thread | built in preview 37 (Resume / Restart; settings stay in the ☰ panel) |
| 4 | Best-lap / total-time comparison on the results: your time vs your saved best with the delta (+/- seconds) | Forza / time-trial UIs | built in preview 29 |
| 5 | Sector split bar: the lap split in 3 parts, green/purple/yellow vs your best | F1 games | open |
| 6 | FOV that widens gently with speed (a more pronounced speed sensation), option to switch off | game-design write-up (speed = camera) | dropped: already in the game (camera.fov grows with speed since early previews) |
| 7 | Light camera shake that grows with speed and on kerbs, with an on/off toggle | same write-up | open |
| 8 | Assist levels preset: Beginner / Normal / Pro (steering help, auto-brake before corners, off) | Forza Motorsport, Project CARS 3 Beginner | open |
| 9 | "Clean lap" indicator: a small badge if the lap had no wall hit and no off-road | GRID, F1 | built in preview 32 |
| 10 | Race countdown tips on the grid: one short helpful tip per race (drift, slipstream, brake boards) | Mario Kart / Gran Turismo loading tips | built in preview 33 |
| 11 | Lap-time history list in the ☰ panel: last 10 laps of this track | Forza / time-trial UIs | built in preview 32 |
| 12 | Rain-on-roof sound layer inside the car when raining (low-pass, soft) | Project CARS review | built in preview 39 |
| 13 | Distance-to-car-ahead / behind gap in seconds on the HUD (+0.8 / -1.2) | F1 games | built in preview 35 |
| 14 | Haptics: a short phone buzz on every gear shift and on lap completion | mobile racers | built in preview 30 |
| 15 | Quick "Restart race" key (R) hold-to-confirm on desktop so it is never pressed by accident | UX pattern | built in preview 38 |
| 16 | Remember the last chosen track and weather, and start the menu on them | UX | built in preview 31 (weather was already saved) |
| 17 | Race summary stats: top speed, total drift score, overtakes, time off-road | Forza / NFS post-race screens | built in preview 30 |
| 18 | Smooth the minimap rotation so it follows the car heading option (north-up / heading-up toggle) | mini-map options in many racers | dropped: the map shows the whole track, rotating it about the car clips the outline (poor value) |
| 19 | Performance: skip the per-frame full sort of the standings when positions did not change (cache by progress) | code reading: standings() called often | built in preview 34 (3 → 1 builds/frame) |
| 20 | Performance: reuse temporary THREE.Vector3/Quaternion objects in the per-frame paths instead of allocating (less GC hitching) | code reading: several `new THREE.Vector3` in frame code | open |

Picked for this loop (best value, small): 1, 2, 4, 3.
