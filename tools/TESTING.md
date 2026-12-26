# Testing: one pipeline for every Claude session

The owner's laptop must stay usable while Claude works: **never over 70 % of the processor**. So nobody starts tests directly and nobody builds an own test setup. Everything goes through `tools/test.sh`; a hook (`.claude/settings.json`) refuses the rest.

| You want | Command | Where it runs |
|---|---|---|
| one small test, any project here | `bash tools/test.sh run "node --test carrom/tests/rules3.test.mjs"` | laptop |
| some Sculta suites | `bash tools/test.sh suites ram205 ko205` | laptop if calm, otherwise GitHub |
| Sculta's full set (before publishing) | `bash tools/test.sh full` | GitHub, then Claude Code on the web, then AWS |
| what was used this month | `bash tools/test.sh status` | |

Exit code 75 means "the laptop is busy, or the test was stopped": use GitHub, do not try again and again.

## The order and the limits (owner, 2026-12-26)

1. **Laptop**, small tests only. At most a quarter of the threads, low priority, one test at a time over all sessions, starts under 45 % load, stops itself after 6 seconds over 70 %.
2. **GitHub Actions**, the full set, 8 machines side by side. At most **1500 test minutes a month**; 500 stay for the owner's own deploys and app builds, also when they only have their phone.
3. **Claude Code on the web**, at most 10 minutes for one test command. It uses the owner's Claude plan, so start the test, report the result, nothing else.
4. **AWS**, last, because it costs money: about Rs 3 to 4 a run. Rs 100 a month is the end; before going over Rs 50 ask the owner, then `YES_OVER_50=1`. Only from the owner's laptop.

## Good to know

- `full` sends the working copy to a branch `test/…` and deletes that branch afterwards. The repository is public: no secrets in it, ever. Live and preview do not change.
- The "tested" stamp (`preview-src/TESTED.json`) comes only when all suites passed on exactly the game that is here now. `tools/publish205.sh` refuses a game without it.
- Commit your test files; do not install anything new on the laptop for tests.
- Another project that wants GitHub too: add its command to `.github/workflows/tests.yml` and to `tools/test.sh`, not a second workflow.
- Parts: `tools/test/laptop.mjs` (the 70 % rule), `split.mjs` (equal groups by `times.json`), `run-linux.sh`, `collect.mjs` (checks the results), `hook.mjs` (with `hook.test.mjs`).
