# Old previews: what was in each one

On 2026-12-23 these 127 preview folders were taken off GitHub because the Pages site had grown to 1.27 GB (GitHub's guideline is 1 GB).

- **Full copies** are kept on the owner's computer in `old-previews/`, next to this repository. To play one: `node serve.cjs` in that folder, then open `http://127.0.0.1:8790/preview140/`.
- **They are also still in the history of this repository.** The last commit that has all of them is `18874fc`. To bring one back: `git checkout 18874fc -- preview140`.
- Kept online: preview202 (an earlier build of the live game; preview205 uses its cars and trees) and preview205.

The text is the title of the commits that made or changed that preview. More detail: FEATURE-LOG.md and IMPROVEMENT_LOG.md.

| Preview | Date | What is in it | First commit |
|---|---|---|---|
| 5 | 2026-12-14 | restore preview5 for GitHub Pages; Cloudflare skips it (.assetsignore) | `e824a07` |
| 6 | 2026-12-14 | Release candidate: what was meant to go live then (Auto graphics: phone medium, computer high) | `faec53f` |
| 7 | 2026-12-14 | preview7: RC v62, Auto graphics = Low | `ba60722` |
| 8 | 2026-12-14 | preview8: hidden preview with dead engine, AI levels, speed lines, smoke/nitro, room code + QR, Kenney people | `f4713ba` |
| 9 | 2026-12-14 | preview8 (no new trees) + preview9 (natural trees near the start): sparks, no exhaust smoke, sun rays off, drift blend, particle textures, HDRI | `79c45e0` |
| 10 | 2026-12-14 | preview10: preview9 + kerb rumble (camera shake and phone tap on the kerb) | `fc0b8e1` |
| 11 | 2026-12-14 | preview11: new speedometer dial + lively grass all around the lap | `4c84d53` |
| 12 | 2026-12-14 | preview12: 8 tree designs + level of detail (?trees=max shows every tree in full detail) | `76e4dc3` |
| 13 | 2026-12-14 | preview13: frame-rate work, same picture (forest + grass cells frustum-culled, idle particle pools skipped, cached minimap outline, cheaper speed lines, sky HDRI 512x256 read once, LOD slots to the nearest trees), tests, v78 | `7b9fc8c` |
| 14 | 2026-12-14 | preview14: race feel (start lights, lap banner with split, position pop-up, gearing top-speed warning, vibration setting), v79; preview13: speed-line streak as thick as before | `29f3a06` |
| 15 | 2026-12-14 | preview15: light vertex-coloured car body for far rivals (~4k vs ~28k triangles, same livery shader), tests + tools, v80 | `8fb40f5` |
| 16 | 2026-12-14 | preview16: podium on the results card, braking boards before the corners, tests, v81 | `398966d` |
| 17 | 2026-12-14 | preview17: camera choice (Chase / Far / Bumper), save difficulty + vibration | `ac87401` |
| 18 | 2026-12-15 | preview18: higher default speed (cruise ~172 km/h, was ~159) | `8b09942` |
| 19 | 2026-12-15 | preview19: light scene budget on built-in laptop GPUs, steadier resolution governor, diagnostics panel | `daf79b1` |
| 20 | 2026-12-15 | preview20: drift look, air lines along the body, tyre rubber, idle rev needle | `36f24df` |
| 21 | 2026-12-15 | preview21: wing-tip vortex trails (daytime-visible wisps from the rear wing tips at speed) | `23d6b10` |
| 22 | 2026-12-15 | preview22: only the two rear-wing light trails (tail-light style); speed streaks and air lines off | `351db7a` |
| 23 | 2026-12-15 | preview23: built on 22; no trophy picture over the 1st-place finish, so the camera circling the car stays visible (v90) | `1983f50` |
| 24 | 2026-12-15 | preview24: built on 23; finish crowns over the car (1st gold + fireworks, 2nd silver, 3rd bronze), orbit camera keeps the car in the free part of the screen (v91) | `408c1da` |
| 25 | 2026-12-15 | preview25: built on 24; phone sliders instead of arrow buttons (left-right steering, up-down gas/brake, analog), speedometer bottom middle (v92) | `0b7ed76` |
| 26 | 2026-12-15 | preview26: built on 25; cleaner sliders (glass track, fill, 3D knob, glow) and lighter phone controls (smaller, faded until touched, Tilt/Auto in Settings only, smaller speedometer) (v93) | `93c86da` |
| 27 | 2026-12-15 | preview27: built on 26; slim sliders (big knob on a thin line), NOS above DRIFT, speedometer under the map on phones (v94) | `230e008` |
| 28 | 2026-12-15 | preview28: back to preview 24 (no sliders, owner), only the left/right steering buttons bigger (v95) | `da19d34` |
| 29 | 2026-12-16 | wrong-way warning, back on track (T / button), results delta vs your best; IDEAS.md loop 1 | `53e5764` |
| 30 | 2026-12-16 | race summary (top speed, off-road), haptics on shift/lap, online T test | `da9dc40` |
| 31 | 2026-12-16 | the game opens on the track you raced last | `3678ca8` |
| 32 | 2026-12-16 | clean-lap badge and lap list on the results | `2a743f5` |
| 33 | 2026-12-16 | grid tips during the countdown; full suite 279/279 | `057283a` |
| 34 | 2026-12-16 | performance, the HUD builds the race order once per frame instead of three times | `b9fd94f` |
| 35 | 2026-12-16 | gap in seconds to the car ahead and behind | `0c064a2` |
| 36 | 2026-12-16 | previews 36-37: review fixes (badge number, reset pill) and a pause menu | `c076429` |
| 37 | 2026-12-16 | previews 36-37: review fixes (badge number, reset pill) and a pause menu | `c076429` |
| 38 | 2026-12-16 | previews 38-39: hold R to restart in a race, rain on the roof; full suite on 38: 284/284 | `f384d53` |
| 39 | 2026-12-16 | previews 38-39: hold R to restart in a race, rain on the roof; full suite on 38: 284/284 | `f384d53` |
| 40 | 2026-12-16 | previews 40-41: HUD/minimap performance, final-lap banner, stuck hint; loop 2 idea list | `488ac58` |
| 41 | 2026-12-16 | previews 40-41: HUD/minimap performance, final-lap banner, stuck hint; loop 2 idea list | `488ac58` |
| 42 | 2026-12-16 | previews 42-43: calm camera, mph, how-to-play card; full suite 290/290 | `4c9f23a` |
| 43 | 2026-12-16 | previews 42-43: calm camera, mph, how-to-play card; full suite 290/290 | `4c9f23a` |
| 44 | 2026-12-16 | previews 44-45: minimal HUD switch, profile stats on the start menu | `2a32852` |
| 45 | 2026-12-16 | previews 44-45: minimal HUD switch, profile stats on the start menu | `2a32852` |
| 46 | 2026-12-16 | previews 46-47: lap pace colour, steering sensitivity | `d3b3afa` |
| 47 | 2026-12-16 | previews 46-47: lap pace colour, steering sensitivity | `d3b3afa` |
| 48 | 2026-12-16 | previews 48-49: How-to-play key fix + test, HUD size; full suite on 48: 295/295 | `520ab44` |
| 49 | 2026-12-16 | previews 48-49: How-to-play key fix + test, HUD size; full suite on 48: 295/295 | `520ab44` |
| 50 | 2026-12-16 | previews 50-51: options row in the panel, gamepad support | `92941cc` |
| 51 | 2026-12-16 | previews 50-51: options row in the panel, gamepad support | `92941cc` |
| 52 | 2026-12-16 | previews 52-53: volume steps, shape minimap dots; full suite 300/300 | `bcb2876` |
| 53 | 2026-12-16 | previews 52-53: volume steps, shape minimap dots; full suite 300/300 | `bcb2876` |
| 54 | 2026-12-17 | optional corner alert (idea 24); drop ideas 25, 29 | `0d85f2b` |
| 55 | 2026-12-17 | Calm cam also disables camera shake (idea 7) | `fb67795` |
| 56 | 2026-12-17 | pause menu shows lap/position/time (idea 42); new idea list 41-60 | `423607e` |
| 57 | 2026-12-17 | aria-labels on touch buttons + keyboard focus ring (ideas 57, 59) | `cfc7186` |
| 58 | 2026-12-17 | record-lap buzz, restart clears corner cooldown (ideas 46, 50); full suite 306/306 | `e0b8fee` |
| 59 | 2026-12-17 | fastest lap starred on results (idea 45); drop 51, 53 | `c5cf90b` |
| 60 | 2026-12-17 | camera reuses a vector, no per-frame allocation (idea 49); drop 43 | `ae6daf6` |
| 61 | 2026-12-17 | key hint on desktop start menu (idea 56); drop 41 | `ca7f9d4` |
| 62 | 2026-12-17 | idle start menu stops drawing after 60 s (idea 47); drop 54, 55 | `cc50c13` |
| 63 | 2026-12-17 | auto-pause on hidden tab, live tab title (ideas 61, 62); new list 61-80; full suite 313/313 | `5ae7f8d` |
| 64 | 2026-12-17 | pause menu shows track/difficulty and a music toggle (ideas 65, 66) | `8df589e` |
| 65 | 2026-12-17 | warn when the browser blocks saving (idea 69) | `b6a9bc3` |
| 66 | 2026-12-17 | difficulty on results, leave-page guard mid-race (ideas 64, 67) | `1162b30` |
| 67 | 2026-12-17 | controller connected toast and rumble (ideas 77, 78) | `df976ac` |
| 68 | 2026-12-17 | screen wake lock while racing (idea 63); full suite 320/320 | `4d53e26` |
| 69 | 2026-12-17 | soft click on menu buttons (idea 79); drop 70 | `22ea79f` |
| 70 | 2026-12-17 | copy-result button on results (idea 68); drop 71 | `f36a799` |
| 71 | 2026-12-17 | reset comfort options button (idea 72) | `edb723e` |
| 72 | 2026-12-17 | slow-frame hint in rain (idea 60) | `031ed77` |
| 73 | 2026-12-17 | tooltips on option buttons (idea 73); full suite 326/326 | `c52e5ce` |
| 74 | 2026-12-17 | reduced-motion default, Esc closes panel, no idle wake timer (ideas 94, 99, 100); new list 81-100 | `b10771a` |
| 75 | 2026-12-17 | pause menu best lap, Menu button, compact card (ideas 86, 95, 97) | `4e85fa8` |
| 76 | 2026-12-17 | manual review fix, grid tip no longer runs under the left panel | `651cef2` |
| 77 | 2026-12-17 | haptic tick on countdown (idea 92) | `e9f56c9` |
| 78 | 2026-12-17 | hits and perfect-race on results (ideas 90, 91); full suite 334/334 | `2123702` |
| 79 | 2026-12-17 | panel opens at top, lap block pulse (ideas 96, 98) | `e6713f1` |
| 80 | 2026-12-17 | place gained/lost toast (idea 82) | `36885f5` |
| 81 | 2026-12-17 | gap to the winner on results (idea 93) | `a7757ac` |
| 82 | 2026-12-17 | best laps on the start menu (idea 85) | `28400b5` |
| 83 | 2026-12-17 | GO and finish stingers (idea 81); full suite 340/340 | `811003f` |
| 84 | 2026-12-17 | FPS option for phones (idea 89); idea 88 measured and dropped | `33997a3` |
| 85 | 2026-12-17 | one-time first-run hint (idea 84) | `043c7ae` |
| 86 | 2026-12-17 | F fullscreen key (idea 83); drop 44, 80, 87 | `645a138` |
| 87 | 2026-12-17 | manual-play fixes (phone countdown overlap, idle menu wake on rotate) | `39622ac` |
| 88 | 2026-12-17 | Overtakes on results, share sheet on phones, FPS button sync fix; new idea list 101-120 | `6366e68` |
| 89 | 2026-12-17 | N/Esc on results, results tab title, Resume focus on pause | `2a0b1e6` |
| 90 | 2026-12-17 | nitro-full ping, wrong-way beep, weather icon on pause card | `1dca8a0` |
| 91 | 2026-12-17 | best drift on results, top-speed record on menu | `5d80b0d` |
| 92 | 2026-12-17 | new top speed toast, higher last countdown beep | `67ba5d1` |
| 93 | 2026-12-17 | HUD write cache (-28% updateHud), fix profile top:0 from 91 | `c39a4ec` |
| 94 | 2026-12-17 | average speed on results, final-lap buzz, paused tab title; idea list 121-140 | `f5b7b4c` |
| 95 | 2026-12-17 | lap coaching line on results, richer copied result text | `65ed218` |
| 96 | 2026-12-17 | laps on the pause card, M mute hint | `c22a7ce` |
| 97 | 2026-12-17 | manual-play fixes (grid tip vs start lights, phone countdown track name, share cancel) | `194996e` |
| 98 | 2026-12-17 | last race on the start menu, H/? controls card | `262bc40` |
| 99 | 2026-12-18 | gamepad A/X/B on the results screen | `b620143` |
| 100 | 2026-12-18 | fullscreen Esc pause, fullscreen toast, best-lap target on countdown; idea list 141-160 | `c06c39c` |
| 101 | 2026-12-18 | next goal and wall-hit tip on results, Retry key hint | `53fbd2f` |
| 102 | 2026-12-18 | win streak, pass buzz, engine health on pause card | `cb1c99b` |
| 103 | 2026-12-18 | pause reason note, reduced-motion tip | `f5542ad` |
| 104 | 2026-12-18 | Calm podium/confetti, Enter starts a race from the menu | `a56523b` |
| 105 | 2026-12-18 | countdown pulse, menu Local race nudge (Calm-aware) | `7e18d7c` |
| 106 | 2026-12-18 | difficulty on the Local race button, Esc/H hints; idea list 161-180 | `8bbfcd0` |
| 107 | 2026-12-18 | manual-play fix (phone start menu overflow) | `40b2d3e` |
| 108 | 2026-12-18 | results show Hits 0 in green when off-road (idea 171) | `1d9f5dc` |
| 109 | 2026-12-18 | Local race subtitle names the weather (idea 166) | `922bc80` |
| 110 | 2026-12-18 | best lap on the track buttons (idea 173) | `0d9f599` |
| 111 | 2026-12-18 | desktop cursor hides during a race (idea 175) | `8081fc2` |
| 112 | 2026-12-18 | consistency line on results (idea 163) | `75365a7` |
| 113 | 2026-12-18 | hamburger pulses after the first race (idea 176) | `d0039cc` |
| 114 | 2026-12-18 | pause Restart needs a second tap (idea 168) | `a29b7e4` |
| 115 | 2026-12-18 | lap gaps to best lap on results (idea 162)<br>review fixes (F3 in inputs, results card touch scroll, paint fallback, build label) v186; run-tests aligns ?v= for older previews<br>skid-mark id online, restart clears timers, tilt message, no idle sunfx canvas, pause card scroll, minimap vs gauge at 640x300; docs<br>menu pauses an offline race, full-screen horizontal menu on phones, Garage & Settings page before Race; tests adjusted<br>'Race paused' note while the menu pauses an offline race<br>final review fixes (menu pause states, help pauses, online from a race, scrolling menu, garage on phones) and a clean phone race screen with bigger two-thumb buttons; test track115e; docs | `426d299` |
| 116 | 2026-12-18 | EXPERIMENT Dice of Fate (X51), always on, offline races only | `d0c59d1` |
| 120 | 2026-12-18 | EXPERIMENT Car Isekai (X65), always on, offline only | `32b9968` |
| 121 | 2026-12-18 | EXPERIMENT Nitro market (X15), always on, offline only | `9391371` |
| 122 | 2026-12-18 | EXPERIMENT Music-driven world (X16), always on, offline only | `96cb29a` |
| 123 | 2026-12-18 | EXPERIMENT Physics Lab (X1), always on, offline only | `21cbbbd` |
| 132 | 2026-12-18 | CONCEPT Powers (all 11 powers in one preview, Powers panel, testing mode); old single-power previews 117-119,124-131 merged and removed; FEATURE-LOG.md added<br>Powers panel fits phones (2 columns), manual play note | `16c1bf0` |
| 133 | 2026-12-19 | CONCEPT Gravity wells (stars pull, slingshot, unstable gravity, rivals sucked in, pause-card option) | `bc3838a` |
| 134 | 2026-12-19 | CONCEPT Storm + lightning (3 lap stages, electric charges / fuel burns, wing and body matter, pause-card options) | `0cb5d47` |
| 135 | 2026-12-19 | CONCEPT Network / computing (lag spikes, TCP slow-start, memory leak, pause-card switches and test mode) | `9e40b9a` |
| 136 | 2026-12-19 | CONCEPT Biology / the driver's body (adrenaline, fatigue shake, heartbeat, pause-card options) | `749186e` |
| 137 | 2026-12-19 | CONCEPT Chemistry - tyre temperature + entropy (cold/optimal/hot grip, loose patches each lap, pause-card options) | `1620339` |
| 138 | 2026-12-19 | CONCEPT Geology (rockfall boulders, earthquake, pause-card switches and test mode) | `424a965` |
| 139 | 2026-12-19 | CONCEPT Deals - betting and slipstream pact (coins, top-3 / win bet, pact offers with round buttons, betrayal, pause-card options)<br>drop pact flash text that overlapped phone buttons; HANDOFF manual play #3 | `80ef226` |
| 140 | 2026-12-19 | CONCEPT Astronomy - day-night cycle and tides (dark overlay, stars, slippery half of the road, pause-card options) | `2d02883` |
| 200 | 2026-12-21 | copy of preview 115 with 8 extra cars (experiment)<br>own handling and factory colours for each car; rivals drive three different cars each race<br>one tabbed garage with car picker and stats, distinct handling per car, floor sparks, wheel rims, ground clearance fixes<br>each car accelerates differently; low-downforce cars can flip at very high speed<br>replace the barrel roll with a real wreck above about 200 km/h<br>counter-steer in the air to save the car with no damage and no speed lost | `8d8d0aa` |
| 201 | 2026-12-22 | title screen and new menus, exhaust pops, speed feel, motel, grass, driver, and a train that crosses the road<br>remove train, lighter scene, sharper picture, loading screens, clean Toro V12, six more cars<br>progressive rollover, damage on the other car, wing-tip lines per car | `8e3c4e5` |
