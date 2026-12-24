# Repository guide

**Sculta Racer** (the racing game: `preview-src/`, `preview202/` to `preview208/`, `server/`): read `preview-src/ARCHITECTURE.md` first, then `preview-src/MAP.md` to find a function, and `preview-src/ACCEPTANCE.md` for what must stay true. Edit the parts in `preview-src/game/`, never `preview205/game.js`; then `node preview-src/build.mjs`.

The other folders (`arcade-hub`, `brawl`, `carrom`, `depth-arcade`, `isekai`, `skybrawl`, `docs`, `pdf-flow` …) are separate projects, often edited by another session at the same time: leave them alone unless the task is about them, and never `git add -A`.

Live (Cloudflare) is only deployed after the owner said yes to that deploy. `preview204/` is never changed.
