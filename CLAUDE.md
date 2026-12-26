# Repository guide

**Sculta Racer** (the racing game: `preview-src/`, `preview202/` to `preview208/`, `server/`): read `preview-src/ARCHITECTURE.md` first, then `preview-src/MAP.md` to find a function, and `preview-src/ACCEPTANCE.md` for what must stay true. Edit the parts in `preview-src/game/`, never `preview205/game.js`; then `node preview-src/build.mjs`.

The other folders (`arcade-hub`, `brawl`, `carrom`, `depth-arcade`, `isekai`, `skybrawl`, `docs`, `pdf-flow` …) are separate projects, often edited by another session at the same time: leave them alone unless the task is about them, and never `git add -A`.

Live (Cloudflare) is only deployed after the owner said yes to that deploy. `preview204/` is never changed.

**Tests: only through `bash tools/test.sh`** (`run "<command>"` for one small test of any project, `changed` = only the Sculta suites related to the change, the normal way; `suites <names>`; `full` only before a live deploy). The owner works on this laptop, so the whole processor stays under 70 %, shared by all sessions (3 tests at once: 70 / 3 each). Exit 90 = the test tool is broken, not the game. Order: laptop (small), GitHub Actions (up to 1500 minutes a month), Claude Code on the web (up to 10 minutes), AWS last (costs money). Do not build another test setup. Details: `tools/TESTING.md`.
