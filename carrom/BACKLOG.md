# Carrom 3D backlog
- Real textures/wood PBR, better lighting
- 2-4 player online rooms
- Tests (regression) for rules: queen cover, foul
- Sounds from CC0 samples

## v1 (2026-12-15, owner: fine-tune, better UI, how to play)
Done: How to play (English/हिंदी, auto on first PLAY); board now fits every screen (was cut off at the bottom, slider covered the striker); slider removed: drag the striker sideways, pull back anywhere to shoot; dotted aim guide with bank shot, ghost striker and the hit coin's direction (Full / Short / Off in the menu); striker can no longer be shot while on top of a coin; player cards with coin trays, queen state and turn glow; pause menu; end screen with stats; computer slides its striker and shows its aim before shooting.
Rule fixes: you can win when the OPPONENT covered the queen (before: impossible); sinking the opponent's last coin before the queen is gone returns it (before: endless game); timers die with the game.
v1.1 (owner: "line too light, make it black; controls hard for other people; AI cleared the whole board in one turn"): black dotted guide + blue coin direction; EASY controls (default): touch the board to aim, power bar, big SHOOT button, ◀ ▶ buttons (Slingshot still in the menu); AI hand error (Easy 0.05 / Normal 0.03 / Hard 0.016 rad) that grows 60% per extra turn in a row, fewer simulated shots on Easy.
Next ideas:
- Thumb-flick ("thumbing") and the rule that the striker must touch both baselines
- Points scoring over several boards (real carrom: 25 points)
- Undo last shot on Easy; replay of the last shot
- [x] Bright warm table (was near-black)
- [ ] sounds from CC0 samples
- [x] Pockets: depth gradient + net, gold rim

## v1.2
- [x] Striker position slider instead of ◀ ▶ buttons
