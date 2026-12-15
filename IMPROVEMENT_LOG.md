# Dodge Fight improvement log (preview branch claude/cool-ritchie-fvw1x3 only; production untouched)

## Iteration 1 (2026-12-15)
- Baseline: preview1 already has clean flat visuals, red rings on rivals, edge arrows for off-screen rivals, minimal HUD. Gap found: the incoming-missile warning was static text ("MISSILE LOCK") with no source or direction, so players were hit without knowing from where.
- Success criterion: a first-time player sees WHO fired, WHERE the missile is (on-screen marker, or edge arrow if off-screen/behind), how far, and what to do.
- Change (dogfight/previews/preview1/game.js): amber pulsing triangle + distance on the nearest incoming missile, amber edge arrow when off-screen, banner text "<SHOOTER> MISSILE — [BEHIND YOU —] FLARES + TURN".
- Tests: new previews.test.mjs case (6/7 pass; brawl preview1 "getting shot" test fails, not touched by this change, pre-existing, to investigate separately).
- Not yet done: human playtest on phone and laptop; this needs the user.
- Next candidates: first-run on-screen hint of the next action; touch control simplification; multiplayer readability (name tags/colors per player).
