# Testing: one pipeline for every Claude session

The owner's laptop must stay usable while Claude works: **never over 70 % of the processor, and always 1.5 GB of memory free**. So nobody starts tests directly and nobody builds an own test setup. Everything goes through `tools/test.sh`; a hook (`.claude/settings.json` here, `~/.claude/settings.json` for all projects on the laptop) refuses the rest.

| You want | Command | Where it runs |
|---|---|---|
| one small test, any project here | `bash tools/test.sh run "node --test carrom/tests/rules3.test.mjs"` | laptop |
| **Sculta after a change (the normal way, also before publishing the preview)** | `bash tools/test.sh changed` (`changed why` = which and why) | up to about 4 minutes of tests: laptop; more: GitHub |
| some Sculta suites | `bash tools/test.sh suites ram205 ko205` | laptop if calm, otherwise GitHub |
| Sculta's full set (once, before a live deploy) | `bash tools/test.sh full` | GitHub, then Claude Code on the web, then AWS |
| what was used this month | `bash tools/test.sh status` | |
| is the tool itself all right? | `bash tools/test.sh selfcheck` | laptop, about 1 minute |

Exit codes: **75** = the laptop is busy, or the test was stopped: use GitHub, do not try again and again. **90** or "TEST TOOL PROBLEM" = the tool is broken, not the game: run `selfcheck`, repair `tools/test/`, then test the game again. Anything else comes from the game or its test.

## The order and the limits (owner, 2026-12-26)

1. **Laptop**, small tests only. **The 70 % belong to all sessions together:** with n tests at once each gets 70 / n, and never more than a quarter of the threads (on 16 threads: 4, 4, 3). Sizes change by themselves when a test starts or ends. A fourth test waits. A test starts only if the whole computer stays under 70 % with it; over 70 % for 6 seconds, the test that started last goes on with half its threads, and gets them back when it is calm; only if that is not enough it is stopped. **Memory (owner, 2026-12-27):** tests may use what there is, but 1.5 GB always stay free: a test starts only with 2.5 GB free, and under 1.5 GB for 6 seconds the last one is stopped. Stopped means the whole family of programs ends. A test that had only half its threads says so at the end: a time-out in it may come from that, run it again first.
2. **GitHub Actions**, the full set, 8 machines side by side. At most **1500 test minutes a month**; 500 stay for the owner's own deploys and app builds, also when they only have their phone.
3. **Claude Code on the web**, at most 10 minutes for one test command. It uses the owner's Claude plan, so start the test, report the result, nothing else.
4. **AWS**, last, because it costs money: about Rs 3 to 4 a run. Rs 100 a month is the end; before going over Rs 50 ask the owner, then `YES_OVER_50=1`. Only from the owner's laptop.

## Good to know

- `full` sends the working copy to a branch `test/…` and deletes that branch afterwards. The repository is public: no secrets in it, ever. Live and preview do not change.
- **Only what is related (owner, 2026-12-26: "do not run tests that have nothing to do with the change").** `tools/test/affected.mjs` has the map: part of the game → suites that look at it. `preview-src/TESTED.json` remembers for every suite the game it last passed on. A suite runs again only when something it looks at has changed; after a red run only the red ones and those that look at the repair. `game202` and `monkey205` run after every change of the game.
- A new part or file: add it to the map (a test refuses to go on without it; an unknown file means every suite). A failure in a suite that the map had left out: add that connection to the map.
- `tools/publish205.sh` refuses a game with a suite still open (`node preview-src/stamp.mjs check`). A live deploy needs the full set in one run on exactly that game (`node preview-src/stamp.mjs check full`), because the map is written by hand and real players are there.
- A project's own test starter must not choose processor cores itself when `TEST_ON_LAPTOP` is set (FlareGames did, and so escaped the limit).
- Commit your test files; do not install anything new on the laptop for tests.
- Another project that wants GitHub too: add its command to `.github/workflows/tests.yml` and to `tools/test.sh`, not a second workflow.
- Parts, each with its own test: `tools/test/laptop.mjs` and `share.mjs` (the 70 % and the memory rule), `split.mjs` (equal groups by `times.json`), `run-linux.sh`, `collect.mjs` (checks the results), `hook.mjs`.
