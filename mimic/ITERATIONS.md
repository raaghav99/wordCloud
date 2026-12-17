# Mimic: iterations

## Step 1: research and shortlist
Search (WebSearch, inspiration only): social-deduction / hunter-vs-hider design. Takeaways: hidden information is the core of asymmetric games; "social stealth" works when the hunter's attention budget is limited and tells are readable but not trivial (Assassin's Creed competitive, Guess Who on s&box, Hidden in Plain Sight, Deceit). Sources: gamesradar.com social-stealth article, gamedeveloper.com asymmetric-patterns article, wikipedia social deduction.

Shortlist (all original rules, none duplicates Dodge Fight / Brawl / Carrom / Ludo / Tambola or the other agents' Crumble, racing, territory, reaction games):
1. **Mimic** (hunter vs crowd): 1 Hunter, 5-7 Hiders disguised among ~20 look-alike wanderers. Hiders must stand still on glowing beacons to charge them (stillness is the tell); Hunter has a slow shot and is stunned if he shoots an innocent. One sentence: "Blend into the crowd, charge three beacons, and don't get picked off by the Hunter."
2. **Mole Heist** (traitor): 6-8 thieves carry loot to a van while one secret saboteur drops alarms. Strong social talk but needs voice/chat to work; weak on one screen, hard for AI.
3. **Last Lantern** (co-op waves with roles): each player has a role (builder, shooter, healer) defending a base. Fun but resembles existing wave/defence games and needs lots of content.

Pick: **Mimic**. Reasons: one-sentence rules; the hidden information is positional and visible on one shared screen (no chat needed); readable at phone size; the rules are a tiny deterministic simulation (trivially relayed over mp.js); AI can play both roles from public information only; 6-8 players fit naturally (1 vs 5-7); roles rotate each round so everyone hunts.

## Round log
- Round 1: prototype (rules.mjs, ai.mjs, game.js), see bottom of file for test and screenshot notes.

### Round 1 results
- Built: rules.mjs (pure deterministic step), ai.mjs (hunter AI uses only public entities; hider AI mimics NPC pauses), game.js (three.js renderer, WASD/joystick, click/tap to shoot), build-preview.sh.
- Balance bug found by AI-vs-AI sim: with additive charging hiders won 30/30 in ~18 s. Fixed: beaconNeed 10 s, helpers add +50% (max x2), hider AI flees the hunter (hunter wins 7/30 now; hiders favoured, human hunter is expected to be weaker than AI hunter, to re-tune with real play).
- Screenshot playtest (phone 390x844, laptop 1280x720): phone arena was tiny/dark (fog, fixed fov) -> portrait uses wider fov + steeper camera, fog removed, figures x1.35, self ring bigger.
- Bug: on phones the stick zone (whole bottom-left) swallowed hunter taps -> stick only reacts on the stick circle; regression in tests/smoke.mjs ("bottom-left tap shoots").
### Round 2/3 ideas (not done)
Online over mp.js (hunter authoritative step on room host), hunter "sweep" ability, sound, hider emotes, per-round score across rotating hunters.

### Round 2 (done): hit radius 0.9, hunter SCAN (flags still figures, 9 s cooldown), AI hunter level 4 gives 33/27 hunter/hider over 60 seeds; synthesised sounds + mute (M); role-reveal card; YOU arrow; 3-round series with role rotation and roundPoints(); restart-mid-round stale result card fixed (gen counter) with regression in smoke.mjs.
### Next steps
1. Run the rules over mp.js (host-authoritative step, hunter = one seat, rest bots) and test with 6-8 real clients.
2. Tune with real human play (hunter shot radius / scan cooldown / round time); add AI difficulty selector.
3. Real-phone perf and sound check; haptics; per-seat score table for the online series.

### Round 3 (continuous window, full cycle 2026-12-16)
Ideas: (1) Hunter-bot difficulty Easy / Normal / Hard on the menu, saved in localStorage, DONE (note for the AI: `level` is the shoot-threshold, so Easy = 9, Normal = 4, Hard = 1; the hunter wins 6 / 33 / 51 of 60 sim rounds); (2) per-seat points table for the series, deferred; (3) hider emotes / hunter sweep, deferred; (4) mp.js host-authoritative online, needs your approval; (5) tuning from real human play, owner. Tests: rules 14/14 (new monotone difficulty test), browser smoke OK on phone and laptop (new difficulty chip check).

## Tick 2026-12-16 pair 4 (light): series result shows your best series total per difficulty (First record / New best / Best: N). Smoke OK, rules 14/14.

## Tick 2026-12-16 set B (light): HUD timer shows round and running points (1:12 · R2/3 · 14 pts). Smoke OK.

## Tick 2026-12-16 set B (light): on phones 'You were shot!' buzzes (smoke OK).

## Tick 2026-12-16 set B (light): Enter or N on the result card goes to the next round. Smoke OK.

## Tick 2026-12-16 set B (light): P pauses and resumes the round. Smoke check added (ok pause).

## Tick 2026-12-16 set B (light): series log shows a win/loss mark per round (R1 hunter 12 ✓). Smoke OK.

## Tick 2026-12-17 set B (light): R pressed twice within 2 s restarts the current round (a single press only asks). Smoke check added.
