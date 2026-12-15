# Loop log (night of 2026-12-15 → 2026-12-16 10:00 IST)
One entry per round: ideas (with sources), preview links, tests, bugs found and fixed.

## Round 1 (2026-12-15 ~19:30 UTC)
**Brawl preview1** — https://raaghav99.github.io/wordCloud/depth-arcade/brawl/preview1/
Search found: aim assist + tunable shake + layered hit feedback + keeping the aim thumb free (gamedeveloper.com touch-controls articles, itch.io shake threads). Built: red arc toward whoever hit you, edge arrows for rivals just off screen (phones see less), phone buzz on hit/KO/death, Vibrate/Shake switches in the menu (remembered). Tests: 4 new (previews.test.mjs) pass.
**Carrom search**: swipe-anywhere striker launch is the most-liked fix in reviews; weak power on normal shots, aim guide for beginners (Carrom Mania/King listings). → next rounds.
**Dogfight search**: touch joystick beats tilt (Carleton/York study); tilt only optional → next: simplify visuals (owner priority).
## Round 1b (Dogfight, owner priority)
**Dogfight preview1** — https://raaghav99.github.io/wordCloud/depth-arcade/dogfight/preview1/ (old look: add `?clean=0`)
Owner: too much graphics makes it confusing → Brawl-style basics. Done: plain blue sky (no sun/moon), flat sea with a soft grid (speed/height cue), ~45 flat low-poly clouds instead of ~400 soft sprites, flat matte jets, rivals tinted red + white/red ring + distance on screen, pitch ladder / tapes / heading arc / G meter hidden. Tests: clean look + ?clean=0 (previews.test.mjs). Full suite 30 pass.
Next for Dogfight: play-test enemies' visibility at range, simpler controls check on phone, bugs.
