# Depth Arcade: the work loop (set by the owner)

Every tick (every 30 min) runs ONE pass of this 5-step loop on ONE game:
1. **Brainstorm** ideas for that game (look at its backlog, the last test results, what feels weak).
2. **Develop** the best 1–3 ideas.
3. **Test** in headless Chromium (screenshots + console errors + a scripted play-through; two browsers for online).
4. **Fix** the bugs the tests found (re-test).
5. Write the new ideas into that game's backlog, commit + push, deploy to the game's PREVIEW Worker, then go back to step 1 on the next game.

## Which game gets the pass (decision)
Round-robin, so every game improves a little every cycle instead of one game racing ahead:
1. A game that is **not playable yet** comes first until it has a playable v0 (order: Dogfight → Brawl Arena → Carrom 3D → Road Rash bikes → Mutant Tactics).
2. After that, rotate: Sculta Racer (bug fixes only, see its HANDOFF rules) → Dogfight → Brawl Arena → Carrom → ... and the hub itself now and then.
3. If a game's last pass found a serious bug, it gets the next pass again.

## Rules
- Previews first: each game has a `*-preview` Worker (red badge, noindex). LIVE Workers change only when the owner says "launch".
- Sculta Racer's live game only gets bug fixes with passing tests (see HANDOFF.md); its experiments go to previews.
- Free assets only (CC0 / CC-BY / MIT), recorded in each game's CREDITS.txt. `.blend` → GLB with `pip install bpy` in a venv.
- Same look and quality bar as Sculta. No secrets in chat. No PRs unless asked.

## Status
| Game | State | Backlog |
|---|---|---|
| Sculta Racer | live (v65), owner's | /HANDOFF.md |
| Dogfight | live v1 + preview (real jets) | /dogfight/BACKLOG.md |
| Brawl Arena | not started (next) | — |
| Carrom 3D | idea | — |
| Road Rash bikes | idea | — |
| Mutant Tactics | idea (owner has no design yet) | — |
