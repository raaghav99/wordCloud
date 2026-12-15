# Depth Arcade: the work loop (set by the owner)

## TONIGHT'S LOOP (owner, 2026-12-15 night → runs until 2026-12-16 10:00 IST = 04:30 UTC, or until the owner says stop)
Main question for every round: **"How do we make this game better on phone AND laptop?"**
Three games → three directions each round: Brawl Arena, Carrom 3D, Dogfight (one idea track per game).

Each round, five stages:
1. **Brainstorm + search** (together): ideas for the main question, and web search for what similar games / players / guides do. Pick the best ideas per game.
2. **Build + write tests**: build the ideas, and write a test for each new thing (arcade-hub/tests/, Playwright).
3. **Deploy to a PREVIEW, never the live game**: `https://raaghav99.github.io/wordCloud/depth-arcade/<game>/preview<N>/`.
   - Source lives in `<game>/previews/preview<N>/` (start one with `cp -r <game>/public <game>/previews/preview<N>`, minus vendor/models).
   - Build: `sh arcade-hub/build-preview.sh <game> <N>` → `depth-arcade/<game>/preview<N>/` (red PREVIEW badge, noindex).
   - Ideas that build on each other keep going into the SAME preview (preview1 keeps growing). Open a new preview (preview2, 3…) only for a separate / risky idea that must not spoil a preview that already has a lot of work.
   - The live game (`<game>/public`, `depth-arcade/<game>/index.html`) is NOT changed by this loop. Brawl online: a preview that changes the room protocol must use its own Worker (`depth-brawl-preview`), never the live `depth-brawl`.
4. **Run the tests** against the preview (and the full `npm run test:arcade` so nothing live broke).
5. **AI manual bug check**: actually play the preview in headless Chromium (laptop size + phone touch), screenshots, console errors, stalls. Every bug found (or failed test) → fix it → add it to the regression suite → back to stage 1.

**Each game has its OWN loop and its OWN main question (owner, 2026-12-15 19:20 UTC):**
- **Dogfight — PRIORITY.** Question: *how do we make it visually playable?* It is not playable now; too much graphics makes it confusing/weird. Bring it to Brawl-style graphics: very basic, clean, clear (flying should be fun, no confusion). Think how the user interacts. After that: bugs + improvements.
- **Brawl Arena.** Already a good game. Question: *what more can we improve and add?*
- **Carrom.** Already good. Questions: *can 5 or 8 people play — is it mathematically possible, and how?* Bugs/issues. **UI is Carrom's main USP: focus most on UI** so anyone who sees it is delighted.
- **Depth Arcade overall.** Find and build NEW simple games that suit Depth Arcade: a light mock-level, simple game, vs AI only (no multiplayer yet). Add them to the hub (as preview first).
Rounds rotate over these loops, Dogfight first and most often.

Every round ends with: commit, push branch, fast-forward main (Pages), one entry in `arcade-hub/LOOP-LOG.md` (what was tried, preview links, test results, bugs found). Owner reads the log in the morning.

---

## Older loop notes (earlier nights)

Every tick (every 30 min) runs ONE pass of this 5-step loop on ONE game:
1. **Brainstorm** ideas for that game (look at its backlog, the last test results, what feels weak).
2. **Develop** the best 1–3 ideas.
3. **Test** in headless Chromium (screenshots + console errors + a scripted play-through; two browsers for online).
4. **Fix** the bugs the tests found (re-test).
5. Write the new ideas into that game's backlog, commit + push, deploy to the game's PREVIEW Worker, then go back to step 1 on the next game.

## OVERNIGHT PRIORITY (owner, 2026-12-14 night) — replaces the order below until it is done
**Goal: Dogfight must look EXACTLY like the owner's reference (dogfight/reference/target-look.png): photoreal jet, dramatic clouds, moon/sun, detailed terrain and water. "Ultra" graphics, whatever it takes (download free assets, bpy, HDRIs, PBR textures); no visible difference in quality.** Then the same quality bar for every other game.
The loop for this work (owner's words):
1. Write tests (Playwright, in dogfight/tests/) for what exists and for each new feature.
2. Run them. 3. When tests fail: find the bugs, fix them. 4. Add every fixed bug to the regression suite as a permanent test.
5. Compare the game with the reference screenshot (and Sculta's quality): list what is still missing or worse → into BACKLOG.md → build the top items → back to step 1.
- Ultra is allowed to be heavy, but ship a graphics level (`?gfx=ultra|high|low`, auto-lower on phones / slow frame rate) so it still runs.
- Sky: day only until the owner says otherwise (night was too dark; the reference is a well-lit night: when night returns it must look like that).
- Previews only; live changes only on the owner's word.

## OWNER'S ORDER (2026-12-14 late): build ALL the games, QUALITY = PEAK
Games to build: Dogfight (v1 done, now to reference quality), **Brawl Arena**, **Carrom 3D** (both are simple games: build them next, with AI/bot mode first, online later), Mutant (Year Zero-like tactics: the owner said "tomorrow"; it needs more thought, start only after the other three are playable).
Every game must reach "peak" quality (the owner's word): photoreal / polished look like the reference screenshot, smooth controls, good sound, touch + keyboard. No placeholder look.
Hosting: GitHub Pages first, as a SEPARATE project at https://raaghav99.github.io/wordCloud/depth-arcade/ (folder `depth-arcade/` on main = built static site; sources in `arcade-hub/` and `dogfight/`). It must never change Sculta Racer (separate folder; Sculta's files are not touched). Build the Pages copy with `arcade-hub/build-pages.sh depth-arcade` and push to main. Cloudflare is used only later, for online multiplayer.

- **DAY ONLY in every game** (owner: night is hard to see). No night/dusk scenes unless he asks.
- Models: use GLB (download free CC0/CC-BY ones, or make them: Blender `bpy` venv, Sculta tool). Whatever gives peak quality.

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
| Brawl Arena | v1 on Pages: phone controls, how to play, UI pass, tests | /brawl/BACKLOG.md |
| Carrom | v1 on Pages: rule fixes, aim guide, how to play, UI pass, tests | /carrom/BACKLOG.md |
| Road Rash bikes | idea | — |
| Mutant Tactics | idea (owner has no design yet) | — |

## Lessons from Sculta's notes (NOTES.md / HANDOFF.md) that apply to every game
- Owner's laptop lagged / looked blurry with heavy post-processing (GTAO, bloom, MSAA, resolution governor) → Sculta live is Low-only. Keep our games light: no heavy post FX, give every game a graphics level (`?gfx=`), cap pixel ratio, measure triangles.
- Phone first (Android Chrome landscape, touch buttons, optional tilt) and keyboard; menus must fit a short screen without scrolling.
- Owner-rejected effects (do not re-propose): exhaust smoke puffs, lens flare/sun rays. Owner prefers his own assets when he supplies them (trees); ask before replacing.
- Sound: real loops need the OWNER to listen (labels of the muted.io pack were guesses; `/preview-sounds/` page in Sculta). Do not guess labels.
- Every round: tests first (Playwright, node:test, fake clock), bump `?v=N` cache-buster, check bundle size (warn 24 MiB, stop 60 MiB), `upload_source_maps:false`.
- Real-brand look-alikes and models with unknown licence are not for a public release; record licences in CREDITS.txt.
- Owner writes Hindi/Hinglish through speech-to-text (often garbled): answer in simple Hindi.

## Tests
`NODE_PATH=$(npm root -g) node arcade-hub/tests/smoke.mjs` — loads each built game from depth-arcade/, starts it, fails on any console error; checks hub links. Run before every push. Add a test here for every fixed bug.

## Parallel session note (2026-12-15)
Another Claude session (branches claude/epic-davinci-*) also commits to main: it shipped Dogfight v2 (owner's hornet/stealth jets, sky-only world, new HUD, how-to-fly, missions), Brawl practice tutorial and Carrom easy controls. Before any change: `git fetch origin main && git merge origin/main`, look at a fresh screenshot, and do NOT overwrite its work (esp. Dogfight HUD/models). Rebuild depth-arcade after merging; run arcade-hub/tests/smoke.mjs.
