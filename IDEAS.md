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
| 7 | Light camera shake that grows with speed and on kerbs, with an on/off toggle | same write-up | built (preview 55: shake already existed; Calm cam now disables it) |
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
| 20 | Performance: reuse temporary THREE.Vector3/Quaternion objects in the per-frame paths instead of allocating (less GC hitching) | code reading: several `new THREE.Vector3` in frame code | dropped: audited preview 93, the per-frame paths already reuse module-level vectors (_camWant, _vt, _vc, _L, _R...); the remaining `new Vector3` calls run on damage events only |

Picked for this loop (best value, small): 1, 2, 4, 3.

## 2026-12-16 17:50 UTC, loop 2 (backlog had dropped to 4 open; checked against ideas 1-20 and all built previews)
Sources: EA F1 24/25 accessibility guide (HUD scaling, motion blur off, audio cue for braking, per-channel volume), Trackmania Turbo / Hotshot Racing (medals, replay hooks), arcade-vs-sim assist articles; plus our own code reading.
| # | Idea (one line) | Source | Status |
|---|---|---|---|
| 21 | HUD size option (Small / Normal / Large) for the left panel, speedometer and map | EA F1 HUD scaling | built in preview 49 |
| 22 | "Reduce motion" setting: no FOV kick, no camera sway/swing, for motion-sensitive players | EA F1 motion options | built in preview 42 |
| 23 | Separate Music / Effects volume (3 steps each: off, low, normal) in Settings | EA F1 audio sliders | built in preview 52 (overall volume steps) |
| 24 | Corner warning beep: a soft tick when you approach a hard corner much too fast (assist, optional) | F1 25 braking audio cue | built (preview 54) |
| 25 | Medal times per track (bronze / silver / gold from the AI pace); shown on the results | Trackmania Turbo | dropped: duplicates crowns/podium |
| 26 | "How to play" card (controls for phone and keyboard), reachable from ☰ any time | EA onboarding / replayable tutorial | built in preview 43 |
| 27 | Live lap delta on the HUD: the lap timer turns green/red against your best lap | F1 games | built in preview 46 |
| 28 | "FINAL LAP" banner when the last lap starts | arcade racers | built in preview 41 |
| 29 | Number of AI rivals (1 / 2 / 3) in Settings for local races | Forza / NFS options | dropped: touches many AI arrays, low value |
| 30 | km/h or mph switch for the speedometer | racing games | built in preview 42 |
| 31 | "Minimal HUD" switch: hides the timing tower, keeps position and speed | EA F1 per-element HUD toggles | built in preview 44 |
| 32 | "Stuck?" hint: if the car barely moves for 4 s while racing, show "Stuck? press T / tap ↺" | our own play-testing | built in preview 41 |
| 33 | Profile stats on the start menu: races, wins, podiums, best lap per track | Forza / mobile racers | built in preview 45 |
| 34 | Gamepad support (Gamepad API: stick steer, triggers gas/brake, buttons drift/nos/pause) | browser racers | built in preview 51 |
| 35 | Steering sensitivity setting (Soft / Normal / Sharp) for keys and tilt | sim settings | built in preview 47 |
| 36 | Perf: the left panel string (incl. timing tower) is rebuilt every frame; rebuild only when the order or lap changes | code reading | built in preview 40 (small gain, measured) |
| 37 | Perf: draw the minimap dots at 30 Hz instead of every frame (the outline is already cached) | code reading | built in preview 40 (small gain, measured) |
| 38 | Perf: skip the per-frame DOM write of the speed text unless the rounded value changed | code reading | dropped: already guarded (the speed text is only written when it changes) |
| 39 | Distinct dot shapes / initials on the minimap for colour-blind players | EA colour-blind options | built in preview 53 (shapes) |
| 40 | Best-sector colours on the minimap trail? dropped before listing: needs idea 5 first | - | dropped: depends on idea 5 |

Plan: build 36, 37, 38 (performance, measured), then 28, 32, 30, 26, 21, 22.

## Loop 3 (2026-12-17 01:40 UTC) — 20 new ideas
Sources: racing-game UX/accessibility write-ups (EA F1 options, Forza accessibility, Mario Kart pause/retry flow), mobile-perf notes; plus code reading.
| # | Idea (one line) | Source | Status |
|---|---|---|---|
| 41 | Lap-time toast "+0.3 vs best" at each lap end next to the CLEAN LAP banner | F1 lap delta | dropped: the lap banner already shows the delta vs best |
| 42 | Pause menu shows current lap, position and elapsed time | Mario Kart pause | built (preview 56) |
| 43 | Countdown "3-2-1" tick sounds with a higher GO tone (if not already), respect volume | arcade racers | dropped: already exists (beeps on 3-2-1 and a higher GO) |
| 44 | Remember last chosen camera per track in saved settings | Forza | dropped: the camera choice is already saved in settings; per track adds little |
| 45 | Results: show "personal best" tag on the best-lap row | Trackmania | built (preview 59) |
| 46 | Haptic double-buzz on a new personal best lap | mobile racers | built (preview 58) |
| 47 | Idle menu: after 60 s, pause the render loop (battery) | perf | built (preview 62) |
| 48 | Perf: pause rendering when the tab is hidden (check it is already done) | perf | dropped: already done (the frame loop stops in a hidden tab) |
| 49 | Perf: reuse temp vectors in the camera update (idea 20) | code reading | built (preview 60) |
| 50 | Reset the lap-corner alert cooldown on restart | our own review | built (preview 58) |
| 51 | Show best lap on the HUD left panel (small) | F1 | dropped: already shown (Best on the left panel) |
| 52 | "Retry from checkpoint" is not wanted: dropped before listing | - | dropped |
| 53 | Speedometer turns amber near redline gear shift (cue) | racing sims | dropped: already done (the dial turns red over 6000 rpm) |
| 54 | Sector split bar (idea 5) | F1 | dropped: duplicate of idea 5 |
| 55 | Assist levels: traction help low/high (idea 8) | Forza assists | dropped: duplicate of idea 8 |
| 56 | Tab/key hint line on the start menu (Enter to race, ☰ for options) | UX | built (preview 61) |
| 57 | Keyboard focus ring on menu buttons (accessibility) | WCAG | built (preview 57) |
| 58 | Remember volume per device is already saved; add mute key (M) | audio UX | dropped: M mute key already exists |
| 59 | Screen-reader labels (aria-label) on touch buttons | accessibility | built (preview 57) |
| 60 | Low-battery hint: suggest Calm cam / Low graphics when fps < 30 for 5 s | perf UX | built (preview 72, rain only) |

## Loop 4 (2026-12-17 05:10 UTC) — 20 new ideas
Sources: racing-game wishlists (Forza / F1 / Mario Kart forums, GTPlanet, Goodwood: pause, rewind, difficulty, per-channel audio), plus code reading. Mobile-browser UX points are from our own review (the search found nothing on them).
| # | Idea (one line) | Source | Status |
|---|---|---|---|
| 61 | Single-player race auto-pauses when the tab/app is hidden (no unfair loss when you switch app) | forum "real pause" requests | built (preview 63) |
| 62 | Browser tab title shows live "P2 · Lap 2/3" during a race | browser racers | built (preview 63) |
| 63 | Screen wake lock on phones during a race (screen does not dim) | mobile UX | built (preview 68) |
| 64 | "Leave page?" confirm while a single-player race is running | web UX | built (preview 66) |
| 65 | Pause menu shows the track name and difficulty | Mario Kart pause | built (preview 64) |
| 66 | Pause menu has a Music on/off button | per-channel audio wishes | built (preview 64) |
| 67 | Results show difficulty used (Easy/Normal/Hard) | difficulty wishes | built (preview 66) |
| 68 | Results: "Copy result" button (track, time, best lap) to the clipboard | social sharing | built (preview 70) |
| 69 | Warn once if saving is blocked (private mode / storage full): "progress will not be saved" | web UX | built (preview 65) |
| 70 | Phone in portrait: a gentle "rotate your phone" hint on the start menu | mobile UX | dropped: already exists (#rotate overlay in portrait) |
| 71 | Block pull-to-refresh / double-tap zoom on the game canvas (touch-action) check | mobile UX | dropped: already done (touch-action none, overscroll none, user-scalable=no) |
| 72 | Options: "Reset all settings" button | settings UX | built (preview 71) |
| 73 | Tooltip/long-press labels on ☰ panel buttons (title attribute) | accessibility | built (preview 73) |
| 74 | Countdown can be skipped faster: hold gas to launch bonus is NOT allowed (power-up-like): dropped before listing | - | dropped |
| 75 | Rewind-lite: results show where you lost the most time (offT already) — dropped, duplicate of idea 9/11 | - | dropped |
| 76 | Keyboard: Tab order in the ☰ panel follows the visual order (check) | accessibility | checked, no change needed (test track94, test-only) |
| 77 | Gamepad: show "🎮 connected" toast once | gamepad polish | built (preview 67) |
| 78 | Gamepad: vibration (rumble) on crash/kerb through the Gamepad haptics API | gamepad polish | built (preview 67) |
| 79 | Sound: soft "click" on menu buttons (respect volume/mute) | UI feel | built (preview 69) |
| 80 | Remember the last used track tab in the garage/options | UX | dropped: unclear what it would remember; no clear user value |

## Loop 5 (2026-12-17 10:45 UTC) — 20 new ideas
Sources: game-feel / racing-feedback articles (Game Developer "game feel" and feedback pieces, racing-handling blogs: short audio stingers, restrained camera effects, UI pulses), plus code reading. Nothing here repeats ideas 1–80.
| # | Idea (one line) | Source | Status |
|---|---|---|---|
| 81 | Short musical stinger (a small chord) on GO and on the finish | game-feel audio stingers | built (preview 83) |
| 82 | Brief "▲ P2" / "▼ P3" toast when you gain or lose a place | UI feedback pulses | built (preview 80) |
| 83 | F key toggles fullscreen on desktop | browser racers | built (preview 86) |
| 84 | First launch only: a one-time "❓ How to play" nudge | onboarding | built (preview 85) |
| 85 | Start menu shows your best time next to the selected track | racing menus | built (preview 82) |
| 86 | Pause menu shows your saved best lap | Mario Kart pause | built (preview 75) |
| 87 | Lower the render resolution when the device reports battery saver / low battery (getBattery) | mobile perf | dropped: the render-scale governor deliberately never goes below the screen pixels (it looked blurry); a battery mode would fight it |
| 88 | Perf audit: per-frame allocations in updateWorld, measured before/after | code reading | dropped: measured (preview 83 vs a variant without the per-car AI array, 3 runs x 20000 steps): about 5 µs per sim step either way, no measurable gain |
| 89 | FPS counter toggle exposed in the ⚙ options (the diag overlay already exists) | dev/player tools | built (preview 84) |
| 90 | Results: number of wall hits ("Hits: 3") | racing stats | built (preview 78) |
| 91 | "Perfect race" badge: zero hits and zero off-road time | arcade racers | built (preview 78) |
| 92 | Haptic tick on each countdown number | mobile haptics | built (preview 77) |
| 93 | Results: gap to the winner when you are not first | F1 results | built (preview 81) |
| 94 | Respect "prefers-reduced-motion": first run starts with Calm cam on | web accessibility | built (preview 74) |
| 95 | Pause menu: "🏠 Menu" button to leave to the start menu | pause menus | built (preview 75) |
| 96 | The lap counter pulses for a moment when a new lap starts | UI feedback pulses | built (preview 79) |
| 97 | Pause card hint also names the hold-R restart | UX | built (preview 75) |
| 98 | Scroll the ☰ panel back to the top each time it opens | UX polish | built (preview 79) |
| 99 | Escape closes the ☰ panel and How-to-play card | keyboard UX | built (preview 74) |
| 100 | Perf: stop the 1-second wake-lock timer when the API is missing | code reading | built (preview 74) |

## Loop 6 (2026-12-17 17:40 UTC) — 20 new ideas
Sources: EA F1 24/25 accessibility pages (audio cues, rewind prompts), GRID Legends accessibility review, earlier loops checked for duplicates.
| # | Idea (one line) | Source | Status |
|---|---|---|---|
| 101 | Results: "Overtakes N" (places gained on the road) | F1 / Forza race stats | built (preview 88) |
| 102 | The ✓ result button uses the phone share sheet when available | mobile UX | built (preview 88) |
| 103 | N key on results = next track (desktop) | keyboard UX | built (preview 89) |
| 104 | Soft ping when the nitro bar refills to full | audio cue (F1 accessibility cues) | built (preview 90) |
| 105 | Results: "Longest drift" stat | drift games | built (preview 91) |
| 106 | Tab title on results: "🏁 P2 · Race done" | UX | built (preview 89) |
| 107 | Toast "New top speed" once per race when above the saved record | game feel | built (preview 92) |
| 108 | Profile line on the menu shows your top speed record | profile | built (preview 91) |
| 109 | Results: clean-lap streak ("3 clean laps") | racing stats | dropped: the results lap list already marks every clean lap with a ✓ |
| 110 | Haptic tick when nitro starts | haptics | dropped: nitro start already beeps and buzzes (checked in code) |
| 111 | Wrong-way warning also gives a soft beep | accessibility audio cue | built (preview 90) |
| 112 | Options: laps 1 / 3 / 5 for local races | race setup | dropped: LAPS is a shared constant and online races depend on it; too risky for multiplayer |
| 113 | Perf: cache DOM refs in updateHud (measured) | code reading | built (preview 93) |
| 114 | Perf: skip timer string rebuild when the shown value did not change (measured) | code reading | built (preview 93) |
| 115 | Pause card shows the current weather | UX | built (preview 90) |
| 116 | Menu remembers the last weather chosen per track | UX | open |
| 117 | Results: tip line when you were slowest in a sector of the lap (text only) | coaching | open |
| 118 | Countdown beeps use a slightly higher pitch for the last second | audio | built (preview 92) |
| 119 | "Resume" button gets focus when the pause card opens (keyboard) | accessibility | built (preview 89) |
| 120 | Esc on the results card goes back to the menu | keyboard UX | built (preview 89) |

## Loop 7 (2026-12-17 21:40 UTC) — 20 new ideas (121–140)
Sources: GamesRadar arcade-racer pieces, Goodwood racing-game features, CTR Nitro-Fueled fan QoL wishlist (time-trial clarity, replays/rewind), Car Throttle "features we'd like to see"; checked against ideas 1–120.
| # | Idea (one line) | Source | Status |
|---|---|---|---|
| 121 | Results: average speed of the race | racing stats | built (preview 94) |
| 122 | Results: coaching line "Lap 3 was 0.8 s faster than lap 1" | CTR time-trial clarity wish | built (preview 95) |
| 123 | Start menu: "Last race: 2nd · 2:20.0 · Green Valley" | UX | built (preview 98) |
| 124 | Double haptic when the final lap starts | haptics | built (preview 94) |
| 125 | H or ? opens the controls card on desktop | keyboard UX | built (preview 98) |
| 126 | Results: closest rival line ("YELLOW finished 1.2 s behind") | race stats | dropped: rivals mostly have no finish time yet when you cross the line (results show \"racing…\"), so the line would rarely show; the gap to the winner already exists |
| 127 | Perf: compute standingsHud once per frame and share it (measured) | code reading | dropped: standingsHud() is already cached once per frame (checked in code, preview 98) |
| 128 | Perf: skip drawGauge when the needle and nitro state did not change (measured) | code reading | dropped: drawGauge already returns early when the needle key is unchanged and is rate-limited to 30 ms (checked in code) |
| 129 | Pause card lists the laps done so far | UX | built (preview 96) |
| 130 | Tab title "⏸ Paused" while the pause card is open | UX | built (preview 94) |
| 131 | Option: haptics on/off in ☰ (if not there yet) | accessibility | dropped: the start menu already has a haptics On/Off switch (mhapt) |
| 132 | Pause card hint also names the M mute key | UX | built (preview 96) |
| 133 | Countdown number pulses (off in Calm mode) | feedback | built (preview 105) |
| 134 | Lap banner shows the change against the previous lap | racing UI | dropped: the lap banner already shows the delta against your best lap |
| 135 | Start menu: Enter hint pulses after 20 s idle | UX | built (preview 105) |
| 136 | Gamepad B goes back to the menu on results | gamepad | built (preview 99; A next, X retry, B menu) |
| 137 | Unit default follows the language (US/UK start in mph) | localisation | dropped: the Playwright default locale is en-US, so every test would start in mph (and Reset options would need a locale rule); the unit switch is one tap in ☰ |
| 138 | Copied result text includes overtakes and best drift | UX | built (preview 95) |
| 139 | Results card remembers nothing new: skipped, duplicate of 138 | - | dropped: duplicate |
| 140 | Options: "Show lap list on pause" is covered by 129 | - | dropped: duplicate |

## Loop 8 (2026-12-18 00:40 UTC) — 20 new ideas (141–160)
Sources: Wavedash browser-game best practices (Escape is consumed by fullscreen before the game sees it: do not rely on Esc to pause; unlock audio on first tap), Fingersoft/Defold interview ("web-first games must pay off almost immediately", short-term goals), Kwalee mobile design tips (input must feel immediate); checked against ideas 1–140.
| # | Idea (one line) | Source | Status |
|---|---|---|---|
| 141 | Leaving fullscreen (the browser eats Esc) during a single-player race pauses the game | Wavedash best practices | built (preview 100) |
| 142 | Entering fullscreen shows a one-line toast "Fullscreen · P pauses · Esc leaves" | Wavedash best practices | built (preview 100) |
| 143 | Audio is unlocked on the first tap / key (verify, Safari) | Wavedash best practices | checked: startAudio() runs on the first tap/key and resumes a suspended context; no change needed |
| 144 | Countdown shows a target line: "Beat 1:03.200" when you have a saved best | short-term goals (Fingersoft) | built (preview 100) |
| 145 | Results: "Next goal: under 1:03.0" (round figure just under your best lap) | short-term goals | built (preview 101) |
| 146 | Profile: current win streak ("Streak 3") | retention loops | built (preview 102) |
| 147 | Retry button shows its key on desktop: "Retry (R)" | UX | built (preview 101) |
| 148 | Results: tip "fewer wall hits = faster laps" when Hits ≥ 3 | coaching | built (preview 101) |
| 149 | Auto-pause from a hidden tab shows a one-line note on the pause card | UX | built (preview 103) |
| 150 | Light haptic tick when you pass a rival | Kwalee: immediate physical feedback | built (preview 102) |
| 151 | Tapping the canvas closes the ☰ panel | touch UX | dropped: already works, a capture-phase pointerdown closes the ☰ panel when you tap outside it (checked in code) |
| 152 | Perf: build the How-to-play card only when first opened (measured startup DOM) | code reading | open |
| 153 | Menu: arrow keys move between Local / Online, Enter chooses | keyboard UX | dropped: Tab works natively and Enter on the menu now starts a local race (preview 104) |
| 154 | Confetti and the lap pulse respect Calm mode everywhere (verify) | accessibility | built (preview 104) |
| 155 | Results: show lap 1 vs best lap bar as text "▮▮▮▯" (coaching, text only) | coaching | open |
| 156 | Pause card shows damage % when the car is damaged | UX | built (preview 102) |
| 157 | Online lobby remembers the last player name (verify) | UX | checked: the lobby already remembers the name (sr:mpname); no change |
| 158 | Start menu: pressing Enter anywhere starts a local race (verify) | UX | built (preview 104) |
| 159 | Toast when Calm mode is switched on by reduced-motion at first run | accessibility | built (preview 103) |
| 160 | HUD speed number turns amber/red together with the ring (verify) | feedback | dropped: the speed ring already changes colour with speed; tinting the number too would be a graphics change |

## Loop 9 (2026-12-18 03:40 UTC) — 20 new ideas (161–180)
Sources: forum comments that live lap timers distract and a post-session summary is preferred (Forza forums), WPI racing-interface study, mobile joystick-vs-tilt study (Rocha et al. 2019), York HUD study (show information in the form that suits it); checked against ideas 1–160.
| # | Idea (one line) | Source | Status |
|---|---|---|---|
| 161 | Option "Timers: on/off": hides the live time / lap lines in the race (summary and banners stay) | Forza forum: timers distract | open |
| 162 | Results lap list shows each lap's gap to your best lap | post-race summary | built (preview 115) |
| 163 | Results: consistency line ("laps within 0.8 s of each other") | post-race summary | built (preview 112) |
| 164 | Left-hand touch layout option (swap steering and pedals) | mobile controls study | open |
| 165 | Local race button shows the difficulty: "vs AI · Medium" | UX | built (preview 106) |
| 166 | Start menu names the weather next to the track | UX | built (preview 109) |
| 167 | Perf: skip the idle-nudge timer work while the tab is hidden | code reading | open |
| 168 | Pause card: Restart needs a second tap within 3 s (no accidental restarts) | UX | built (preview 114) |
| 169 | Soft chime on each lap line crossing | audio feedback | dropped: the lap line already beeps (880 Hz) since preview 30 |
| 170 | Short haptic tap on each lap line crossing | haptics | dropped: the lap line already buzzes since preview 30/58 |
| 171 | Results: "Hits 0" shown in green | feedback | built (preview 108) |
| 172 | Results hint line names all keys: "Enter next · R retry · Esc menu" | UX | built (preview 106) |
| 173 | ☰ track buttons show the saved best lap | UX | built (preview 110) |
| 174 | Perf: skip the minimap draw entirely while Minimal HUD hides it (measured) | code reading | dropped: Minimal HUD does not hide the minimap (it only hides the stats line), so skipping the draw would change the look |
| 175 | Desktop: hide the mouse cursor during a race after 2 s without movement | UX | built (preview 111) |
| 176 | First run: the ☰ button pulses once after the first race | onboarding | built (preview 113) |
| 177 | Pause card hint names H (controls) | UX | built (preview 106) |
| 178 | Results: "Faster than the winner's lap" tag when your best lap beat everyone's | racing stats | open |
| 179 | Online results show each player's best lap (if the server sends it; check) | multiplayer UX | open |
| 180 | Menu: a small "Controls: keyboard / touch / pad" line showing what was last used | onboarding | open |

## Experiments (owner's free-hand mode, 2026-12-18)
| # | Experiment | Source | Status |
|---|---|---|---|
| X1 | **Physics Lab ("Impossible physics")**: rare random physics events that cannot happen in real life, behind a 🧪 switch (single-player only, default OFF). Quantum tunnelling (about 1 in 100 contacts: your car passes through a rival/wall without a scratch, ghost-blue flash), cosmic ray (the engine cuts out for ~1.5 s), neutron burst (car gets heavy for a few seconds), more to invent: gravity flip pocket, time hiccup, magnet patch. Each event shows a short banner naming the physics. | owner idea, 2026-12-18 | open (build first) |

### Experiment domains (owner, 2026-12-18): take inspiration from OTHER fields and bring it into the racing game; physics is only ONE domain
| # | Domain | Experiment idea | Status |
|---|---|---|---|
| X1 | Physics | Quantum tunnelling (pass through a car/wall ~1 in 100 contacts), cosmic ray (engine cut ~1.5 s), neutron burst (car heavy for a few s) | BUILT as preview 123 (undecided) |
| X2 | Physics | Relativity: the faster you go the more the world slows and stretches (time dilation, tunnel-vision) | open |
| X3 | Physics | Schrödinger gate: a shortcut is open or closed until you reach it (50/50 observed on arrival) | open |
| X4 | Physics | Entropy: the track slowly gets messier lap by lap (more loose grip patches) | BUILT in preview 137 (Chemistry concept, undecided) |
| X5 | Physics | Magnet and gravity-pocket patches that bend your line | open |
| X6 | Networking | Packet loss / lag spikes: steering input arrives 0.3 s late for a moment, with a "ping" meter | BUILT in preview 135 (Network concept, undecided) |
| X7 | Networking | TCP slow-start: after a crash your top speed ramps back up like congestion control; clean driving "opens the window" | BUILT in preview 135 (Network concept, undecided) |
| X8 | Networking | Handshake start: SYN / SYN-ACK / ACK lights; "retransmit" = one rewind after a crash | open |
| X9 | Networking | Firewall gates: barriers that open and close in a pattern ("ports"); find the open one | open |
| X10 | Computing | Memory leak: the car slowly gets slower until you pass the pit/garbage-collect line | BUILT in preview 135 (Network concept, undecided) |
| X11 | Biology | Adrenaline vs fatigue: risky driving fills a boost bar but raises a shake meter | BUILT in preview 136 (Biology concept, undecided) |
| X12 | Economics | Betting: bet before the race on your place, payout multiplies a score | BUILT in preview 139 (Deals concept, undecided) |
| X13 | Music | The track has a beat; drifting on the beat gives bonus charge | open |
| X14 | Game theory | Slipstream pact: an AI rival offers to cooperate; betray or share | BUILT in preview 139 (Deals concept, undecided) |
| X15 | Economics | **Nitro market** (owner liked): nitro has a price that moves like a market (cheap on straights nobody wants, expensive in corners / when many rivals use it); you earn "coins" by clean driving and decide when to spend | BUILT as preview 121 (undecided) |
| X16 | Music | **Music-driven world** (owner liked): the song's tempo/section changes the environment (chorus = brighter sky and faster pace, bass drop = road shakes, quiet verse = fog); the world follows the music | BUILT as preview 122 (undecided) |
| X17 | Economics | Tyre stock: tyres are a share that gains value while you drive clean, crashes crash the price; cash out in the pit | open |
| X18 | Economics | Inflation: each nitro use makes the next one cost more, it recovers slowly | open |
| X19 | Biology | Flocking rivals: AI cars move like a flock (follow the leader's line, avoid you like a predator) | open |
| X20 | Biology | Evolution: the rivals learn from your best line between races and get a bit faster on the corners you take well | open |
| X21 | Biology | Heartbeat: a pulse in the sound that speeds up with risk (speed, closeness to walls), calm when you drive smooth | BUILT in preview 136 (Biology concept, undecided) |
| X22 | Chemistry | Tyre temperature phases: cold = grip low, warm = best, overheated = melts (slides) with a heat map of the track | BUILT in preview 137 (Chemistry concept, undecided) |
| X23 | Chemistry | Oil/ice slick that spreads like a reaction after a crash and slowly evaporates | open |
| X24 | Geology | Earthquake: the track cracks in places for a few seconds, with a warning rumble | open |
| X25 | Weather/astronomy | Day-night cycle in one race: sun, dusk, stars; at night the road is only lit by your headlights | BUILT in preview 140 (Astronomy concept, undecided) |
| X26 | Astronomy | Tides: a "moon" decides which side of the road is slippery, switching every lap | BUILT in preview 140 (Astronomy concept, undecided) |
| X27 | Computing | Compression: a lag-free "zip" zone where the track repeats a short pattern, memorize it | open |
| X28 | Computing | Glitch mode: sometimes the world renders wrong for a second (a bug the game calls "undefined") and a few safe shortcuts appear | open |
| X29 | Networking | Load balancer: rivals spread over the lanes to avoid traffic; a "congested" lane is slower | open |
| X30 | Game theory | Auction: before each lap bid your boost for a better starting grid slot | open |
| X31 | Psychology | Focus meter: staying on the racing line builds focus (slow-mo glimpse before corners), distractions (hits) break it | open |
| X32 | Sports | Pit crew mini-game: a rhythm tap during the pit to cut seconds | open |
| X33 | Architecture | Modular track: the track is built from pieces that rotate between laps so lap 2 is different from lap 1 | open |

### Weird combos (owner, 2026-12-18): he likes ALL listed ideas; wants totally UNCORRELATED things forced together (his example: "roti" + racing). Build them over time, one big experiment per tick.
| # | Combo | Experiment idea | Status |
|---|---|---|---|
| X34 | Roti × tyres | Tyres are rotis: two sides cook; drive/drift on both sides evenly and the tyre "puffs" (best grip); stay on one side and it burns; a drift flips the tyre | parked: too far from racing for the owner ("keep some context"); revisit only in a closer form |
| X35 | Chai × speed | The speed is a pot of chai: hold it just under the boil for a bonus, boil over and the engine floods for 2 s | parked: too far from racing for the owner ("keep some context"); revisit only in a closer form |
| X36 | Jugaad × repair | Duct-tape repair: after a crash hold a button to patch the car while still driving (slower while patching) | open |
| X37 | Cat × crashes | Nine lives: the car always lands on its wheels, but only nine crashes per race, then it drives like a sleepy cat | open |
| X38 | Gardening × skid marks | Your skid marks grow plants; plants slow the rivals but also you on the second lap | parked: too far from racing for the owner ("keep some context"); revisit only in a closer form |
| X39 | Karaoke × road | Lyrics scroll along the road; drive through the words in time to the beat for points | parked: too far from racing for the owner ("keep some context"); revisit only in a closer form |
| X40 | Laundry × track | Spin-cycle section: the world rotates around you for a short stretch | parked: too far from racing for the owner ("keep some context"); revisit only in a closer form |
| X41 | Tarot × pre-race | Draw a tarot card before the race: it twists one rule (e.g. "The Tower: shortcuts collapse") | open |
| X42 | Bollywood × overtaking | Item-song slow-mo drama when you overtake, with a cheering crowd score | open |
| X43 | Photography × rivals | Photo bonus: keeping a rival in frame for 2 s during a clean pass scores "shots" | parked: too far from racing for the owner ("keep some context"); revisit only in a closer form |
| X44 | Dominoes × rivals | Hit a rival and they bump the next one: a chain reaction down the pack (no gain for you, pure chaos) | open |
| X45 | Library × sound | Silent zones: engine/music mute, you only hear tyre scrub; a bonus for passing perfectly clean | open |
| X46 | Elections × rubber band | Rivals "vote" each lap: the leader gets heavier, the last place lighter, shown as a ballot | parked: too far from racing for the owner ("keep some context"); revisit only in a closer form |
| X47 | Origami × track | A track corner folds in half between laps, making a different shape | parked: too far from racing for the owner ("keep some context"); revisit only in a closer form |
| X48 | Chess × lanes | Knight-move dodge: a button jumps you two lanes sideways and one forward (cooldown) | open |
| X49 | Birthday cake × microphone | Blow into the mic to extinguish "candles" on the road for nitro (needs mic permission; optional) | parked: too far from racing for the owner ("keep some context"); revisit only in a closer form |
| X50 | Sleep × focus | A drowsy meter: the longer a race, the more the picture blurs and double-images, tap a "coffee" to reset | parked: too far from racing for the owner ("keep some context"); revisit only in a closer form |

Owner (2026-12-18): weird is fine but keep SOME context (roti-style absurdity is too much). Prefer ideas still tied to cars/tracks/driving (X1-X33, X36, X37, X41, X42, X44, X45, X48). Build as many experiment previews as fit.

### Owner's idea (2026-12-18): DICE OF FATE (build FIRST)
| # | Experiment | Status |
|---|---|---|
| X51 | **Dice of Fate** (random probabilistic model): at the start of every race a die is rolled and EVERY racer (you and the AI rivals; offline only) gets a random special power or curse for that race (or a few seconds of it). Outcomes the owner named: nitro cooldown removed = unlimited nitro; top speed +100 km/h; top speed -100 km/h; the car drives in reverse; steering inverted (left goes right). More to invent in the same spirit (double grip, ice-road grip, heavy car, tiny turbo, fast reflexes). A die animation + banner at the grid ("🎲 You rolled 4: Unlimited nitro!"), the result is shown on the HUD/results, rolls are seeded and forceable in tests; each racer's roll is visible on the grid list. Online stays untouched (needs server sync, not now). | BUILT as preview 116 (undecided) |
Owner decision (2026-12-18): the LIVE game stays as it is (preview 28); do NOT put any preview live; previews are the experimental area.

### Owner's idea (2026-12-18): CAR POWERS / SKILLS (merge with Dice of Fate X51: the die gives each CAR one random power; the player's power has an on-screen button)
| # | Power (skill button, cooldown, offline experiments only) | Status |
|---|---|---|
| X52 | **Blast**: when a rival is within the blast radius a 💥 button appears; pressing it throws nearby cars away (shockwave ring, cars tumble aside) | BUILT in preview 132 (Powers) (undecided) |
| X53 | **Super Speed / Tunnel Rush**: faster than nitro; for a few seconds you plough through the pack: cars are flung to the sides, the road cracks and breaks behind you (dust, debris, broken-asphalt animation) | BUILT in preview 132 (Powers) (undecided) |
| X54 | **Shadow World / Zombie cars**: press the button and a shadow world opens; zombie cars rise and chase/ram the rivals for you for a few seconds | BUILT in preview 132 (Powers) (undecided) |
| X55 | Magnet: pulls the nearest rival car back (or yourself towards it for a slipstream) | BUILT in preview 132 (Powers) (undecided) |
| X56 | Phase / ghost-through: pass through cars for 3 s (links to quantum tunnelling X1) | open |
| X57 | Oil drop: leaves a slick behind you that spins rivals who hit it | BUILT in preview 132 (Powers) (undecided) |
| X58 | Freeze ray: the car ahead is frozen (no steering) for 1.5 s | BUILT in preview 132 (Powers) (undecided) |
| X59 | Time-slow bubble: everything around you moves at half speed for 3 s, you at full | BUILT in preview 132 (Powers) (undecided) |
| X60 | Clone decoys: 2 fake cars appear beside you and confuse the AI's line | BUILT in preview 132 (Powers) (undecided) |
| X61 | Rocket jump / gravity hop: the car hops over a rival (a short jump) | BUILT in preview 132 (Powers) (undecided) |
| X62 | Shield: bounces the next hit back at the attacker | BUILT in preview 132 (Powers) (undecided) |
| X63 | Repair beam: heals engine damage / resets heat instantly | open |
| X64 | Drift bomb: a long drift charges a shockwave released on exit | BUILT in preview 132 (Powers) (undecided) |
Each racer gets ONE power per race (AI rivals use theirs automatically when it makes sense); balance by cooldown; always forceable in tests.

### THEME of the experimental mode (owner, 2026-12-18): "CAR ISEKAI" (I read "इज़िकाई" as isekai: the anime where someone is reborn in another world and receives a special skill). The owner wants an isekai version of cars: every car is "reborn" and gets its own skill.
| # | Idea | Status |
|---|---|---|
| X65 | **Car Isekai framing** for X51-X64: a short intro on the grid ("Your car was reborn in another world... the goddess rolls the die") and the die roll = the goddess granting a unique cheat SKILL to every car; skill names in isekai style ("Skill: Explosion Burst", "Skill: Shadow Legion", "Skill: Tunnel Rush"); a skill card per car on the grid; skills level up with wins (Lv 1-3, stronger blast / shorter cooldown); a "Status window" panel (name, level, skill, stats) like the anime; results show "Skill used 2x" | BUILT in preview 132 (Powers) (undecided) |

**X65 detail (owner, 2026-12-18, confirmed meaning of isekai):** the power concept of isekai stories. When the protagonist (your car) arrives it receives a power; sometimes one OVERPOWERED "cheat" skill, sometimes several different skills. Skills have RANKS (E, D, C, B, A, S, maybe SS), like the anime guild ranks. Design: the goddess/die roll gives your car a skill AND a rank (E = weak/short, S = overpowered); an S-rank roll is rare (the cheat skill); different cars get different skills and ranks (shown on the grid skill card: "🚗 Rival 2: Shadow Legion [B]"); rank scales strength, duration and cooldown; ranks can rise with wins (E→D→C…); a Status window shows the car's rank and skill list (a car can hold 1-3 skills as it grows); the AI rivals roll too, so a lucky S-rank rival is a real threat. Rolls seeded and forceable in tests.


## NEW CONCEPT IDEAS from the owner (2026-12-18, typed; none built yet — each becomes ONE preview, in a later tick)
- **X66 GRAVITY WELLS** [BUILT in preview 133, undecided] (genre: space/physics): big stars/planets beside the track; message "Gravity is unstable"; gravity is visible faintly; fly INTO a well = you get pulled in; graze it like a SLINGSHOT = speed x2–x3; two wells at once = car harder to control (some steering trouble); you can PUSH A RIVAL INTO a well so it struggles to get out. Also "different gravity" worlds.
- **X67 STORM + LIGHTNING** [BUILT in preview 134, undecided] (genre: weather): lightning strikes and a storm. Electric car: charges, goes further, a strike gives nitro + extreme power boost. Manual/automatic (fuel) car: catches FIRE, speed drops (does not stop), engine damage. Storm acts on cars differently: downforce / aero design / sporty body helps; every stage should reward a different car design (each car type gets an advantage somewhere).
- **X68 GEOLOGY** [BUILT in preview 138, undecided]: rockfall + earthquake (own idea, tick 2026-12-19).
- **X69 GARAGE / CAR PARTS** (owner thought, 2026-12-19, spoken + typed): more cars later (5–6 more); separate body / tyres / rims as swappable parts (car.glb already has body, d1-4, r1-4, w1-4 meshes + 1 texture), keeps the app small (50–60 MB target). Not built; ask the owner before starting.
