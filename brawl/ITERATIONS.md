# Brawl iteration record

## Iteration 1: preview2 (built on preview1: hit marks, edge arrows, haptics), 2026-12-15
Experiment: replayability through brawler kits and a fast rule set (offline only).
1 Research: problem = one brawler kit, every match plays the same. Brawl Stars's long life comes from brawler classes (marksmen, damage dealers/shotgun, artillery, tanks) with different range/ammo/speed trade-offs, and short (~2 min) Showdowns. Sources: pockettactics.com/brawl-stars/brawlers, medium.com/game-design-fundamentals/brawl-stars-is-it-balanced-24624201d7b7, redbull.com/au-en/competitive-analysis-brawl-stars. Benefit: high; complexity: low-medium; risk: balance, online sync (kept offline only).
2 Decision: selected = 3 kits + Blitz rules. Deferred = per-kit supers, 3v3 / gem grab, online kits (need protocol change in room.js), emotes. Acceptance: Blaster numbers identical to before; Sniper 3 ammo / 19 range / 46 dmg / slower / 85% HP; Scatter 4 ammo / 3 pellets x17 / 9 range / faster / 110% HP; bots get random kits; choice remembered; Blitz = storm starts 6 s, ends 65 s, 12 dps (classic 12/130/9); online always Blaster + Classic; ammo bar, aim line, reload, AI distance follow the kit. Phone/laptop: menu selects usable by touch and mouse.
3 Implementation: KITS/RULES tables, per-unit u.k used by shoot/reload/speed/HP/aim range/AI/HUD ammo bar; menu selects #kit, #rules. Files: brawl/previews/preview2/{game.js,index.html}; tests in arcade-hub/tests/previews.test.mjs.
4 Preview: depth-arcade/brawl/preview2/ (built with sh arcade-hub/build-preview.sh brawl 2). Scoped tests (node --test --test-name-pattern "brawl preview2|preview: brawl preview"): 4 pass, 0 fail, 0 skipped. First run: 1 failure was my test threshold (Blitz zone 20.16 vs assert 20), fixed. Brawl preview1 tests were not re-run (not touched).
5 QA: Playwright Chromium, phone 740x360 and laptop 1280x720 screenshots: no page errors, ammo bar shows kit ammo, menu fits (one extra row; on a 360 px tall phone the menu scrolls slightly more). Not done: human playtest, balance tuning (kit numbers are first guesses), bot-vs-bot balance sim.
Decision: continue in preview2. Next: balance sim of kits, show kit icon over bots, kit pick in online lobby (room.js change), per-kit supers.

## Iteration 2: preview2 (same preview, same idea), 2026-12-15
- Balance sim (bot-only 10-brawler matches, hardest bots, kits rotated per match, in Chromium via __ba.sim; 120 matches per rules): before tuning (60 matches) classic wins B17/Sn24/Sc19, blitz B26/Sn20/Sc14. Tuned Sniper dmg 46 -> 43, Scatter dmg 17 -> 18 and speed 1.08 -> 1.1. After (120 matches): classic B38/Sn45/Sc37, blitz B39/Sn46/Sc35; mean death order within ~0.5 of each other. Even within noise (SE about 4 wins); bots do not exploit kits like humans, so human balance is still untested.
- Kit icon before every brawler's name (offline only); kit labels shortened ("Sniper (far, slow)").
- Menu fix: the 360 px tall menu needed 481 px (scrolled). Now play/online and practice/how/vibrate/shake are two compact rows, tag + chips hidden on short screens: fits 360 (also 640x360, 915x412, 1280x720). Regression test added (menu fits 360 px tall, every brawler has a kit icon).
- Tests (scoped, node --test --test-name-pattern "brawl preview2|preview: brawl preview"): 5 pass, 0 fail, 0 skip. Screenshots phone 740x360 + laptop 1280x720 checked, no page errors.
- Next: human balance feedback; online kit pick (room.js); per-kit supers.

## Iteration 3: preview2 (same preview), 2026-12-15
1 Per-kit supers (charged by damage dealt as before; HUD bar + the round phone button now show the super's name and glow when ready): Blaster FAN (7-shot fan, range 15.5, unchanged); Sniper RAIL (one shot, 3.6x damage, range 24); Scatter NOVA (ring of 12 pellets, range 7.5). The aim line previews each (fan rays / one thick ray / a ground ring). Bots use all three (nova at <= 7 m).
2 CORRECTION of the iteration 2 balance numbers: the sim was invalid. When the first brawler (the human slot) died, the game sets G.over (match over for the player) and stops all damage, so many sim matches were "decided" by unit order; kit rotation hid it (exactly 10/10/10). Fixed the sim (G.over reset each step) and re-tuned. Real numbers showed Scatter far too weak (10% wins). Tuning: Scatter range 9 -> 10.5, dmg 17 -> 20, cooldown 0.45 -> 0.4, HP x1.1 -> x1.25, speed x1.1; Sniper dmg 46 -> 40. Final sim (150 bot matches per rules, all supers on): classic wins B57/Sn54/Sc39, blitz B51/Sn44/Sc55 (noise about +-6). Human balance untested.
3 AI review of the diff: death during super (sup() needs alive; dead brawler cannot fire: tested), pause (doSuper needs playing(): tested), restart/online (kits only offline; online = blaster, classic), refund (super shots flagged so a missing sniper rail is not refunded: tested), bots with supers (found a REAL bug: scatter bots never used NOVA because the use distance was range-2 = 5.5 m but they keep 4.5 m and rarely got that close; fixed for ring supers; regression test "bots with supers use them (all three kits)"), tutorial uses the selected kit's super (step done when charge spent: works for all).
4 Tests (scoped: "brawl preview2|preview: brawl preview"): 7 pass, 0 fail, 0 skip. Screenshots phone 740x360 (RAIL button fits and glows) and laptop 1280x720 viewed; the red error strip in the laptop shot is the stall recorder reacting to my script's sim(200) jump, not gameplay.
5 Mode research: Gem Grab (brawlstars.fandom.com/wiki/Gem_Grab, pocketgamer.com Gem Grab guide, theriagames.com): 3v3, a central mine spawns a gem every ~7 s, carrying brawlers drop their gems when knocked out, a team holding 10 gems starts a ~15 s countdown that resets if they fall below 10, respawn after a few seconds. DECISION: not built in this round. It needs teams, respawn (the whole kill / rank / end-game flow assumes permanent death), a new HUD and online protocol, so it would not fit cleanly next to classic. PLAN (preview3, solo "Gem Rush" free-for-all first, offline): mine in the centre spawns a gem every 5 s (cap 12 on the ground); a brawler holds gems; knocked-out brawlers drop them and respawn after 3 s with 2 s protection; no storm (or a very slow one); first to hold 10 gems for 10 s wins; reaching 10 shows a big countdown and a marker on the leader on the minimap and edge arrows. Acceptance: classic and blitz unchanged (existing tests pass); a bot-only sim ends every match in < 4 min; dying never ends the match for the player; countdown resets when the holder drops under 10; phone HUD shows gems + countdown without covering the sticks; no errors. Needs its own tests (respawn, drop on KO, countdown reset, win).
Decision: continue in preview2. Next: preview3 Gem Rush, per the plan; human feedback on kits.

## Next steps (3 lines)
1. Get human playtest feedback on the three kits and supers; re-tune with the (fixed) bot sim only after that.
2. Build preview3 "Gem Rush" per the plan above (respawn, gems, hold countdown), classic/blitz untouched.
3. Online kit pick needs a brawl/room.js change; per-kit sync is not done.

## Cycle 2026-12-16 (sequential loop, full cycle): Brawl
### 1. All ideas (benefit / effort / risk)
1. Gem Rush mode: respawn FFA, gems every 5 s, hold 10 gems for 10 s to win. Big replayability gain (nobody is out for the rest of the match) / large / medium. SHIPPED as preview3.
2. Gems visible on the minimap, holder always marked / small / low. SHIPPED.
3. Spawn protection (2 s) after respawn so nobody is killed on spawn / small / low. SHIPPED.
4. Bots chase gems when no enemy is in sight / small / low. SHIPPED (6 of 6 bot-only matches finished in 98-181 s, every one by a hold win).
5. Gem-specific end screen (gems, knock-outs, damage) and winner text / small / low. SHIPPED.
6. HUD for the mode: gems x/10, leader, timer, HOLD countdown, big messages when someone reaches 10 / small / low. SHIPPED.
7. Gem Rush respawn/drop/hold/finish tests, bot-only match must finish / small / low. SHIPPED (2 tests).
8. Online kit pick and Gem Rush online / large (needs brawl/room.js on the live Worker) / high. SKIPPED: touches production server code; owner approval needed.
9. Human playtest of kit balance (Scatter still weak in classic in the bot sim) / needs a person. SKIPPED: cannot be done headless; left for the owner.
10. Off-screen arrows pointing to the nearest gem and to the holder / medium / low. DEFERRED to the next cycle (minimap covers it for now).
11. Per-kit sounds and kit icons on the HUD ammo bar / small / low. DEFERRED.
### 2. Shipped
Items 1-7 in brawl/previews/preview3 (copy of preview2 + the "Gem Rush" rule). preview2 unchanged.
### 3. Fine-tuned
Screenshot playtest (740x360 phone, 1280x720 laptop): HUD fits, gem diamonds visible on the minimap. Added the minimap markers after the first screenshot showed no way to see where gems were. Bot-only matches end in 98-181 s, below the 4:00 limit.
### 4. Tests
brawl preview3: 3/3 pass (loads, gem mechanics, end rules). Rule 'gems' is offline only; classic and Blitz code paths untouched.
### Next steps
1. Arrows to gems/holder; 2. human playtest of Gem Rush pacing (is 10 gems / 10 s tense?); 3. kit sounds; 4. online only with owner approval of a room.js change.
- Flaky (pre-existing, preview1 untouched): 'brawl preview1: getting shot' failed once in a 13-test run and passes alone and in the earlier 29-test run; a timing issue to look at in a later Brawl cycle.

## Cycle round 4 (preview3 Gem Rush): arrows, kit sounds, last-10 s emphasis
### 1. All ideas (benefit / effort / risk)
1. Edge arrows to the nearest gem (cyan) and the gem holder / biggest carrier (gold, with gem count and distance), Gem Rush only, drawn on the HUD canvas, sliding along the edge away from the top bar, minimap, pause/sound buttons, kill feed, joysticks, super button and bottom bar / medium / medium (many HUD parts to avoid). SHIPPED.
2. Per-kit synthesised shots (Blaster tick, Sniper crack, Scatter thump) and supers (FAN sweep, RAIL zap, NOVA boom), gem chime that rises with the gem count, hold-countdown ticks (1/s, 2/s in the last 3 s), "someone reached 10" sting / medium / low. SHIPPED.
3. On-screen sound button (the M key was the only mute); choice remembered / small / low. SHIPPED.
4. Last-10 s emphasis: flashing top bar, banner "NAME WINS IN Ns - KNOCK THEM OUT", pulsing red/gold ring on the holder in the minimap (also when it is you), faster in the last 3 s; the same flash + banner + ticks for the last 10 s of the match clock / medium / low. SHIPPED.
5. Phone layout fixes found in screenshots (390x844): the top bar ran under the pause/sound buttons, the centre message ran off screen / small / low. SHIPPED (compact top bar, wrapping message, short banner).
6. Arrows for every rival / pickups of other kinds / low (minimap and the existing rival arrows cover it). SKIPPED.
7. Positional (stereo) sound / medium / medium, little gain with a top-down camera. SKIPPED.
8. Online (room.js) / large / high. STILL SKIPPED, needs owner approval.
### 2. Shipped
Items 1-5 in brawl/previews/preview3 (game.js, index.html). Classic, Blitz and every other file untouched.
### 3. Fine-tuned
Screenshots at 390x844 and 1280x720: first run showed the two arrows stacked on each other and their labels overlapping, so arrows keep 72 px apart; the phone top bar overlapped the buttons, so it is now left-aligned and compact with the HOLD text moved to the banner.
### 4. Tests
Four new "brawl preview3" tests appended (arrows, sounds + mute, last-10 s emphasis, classic has none).
