#!/usr/bin/env bash
# The regression set before a release (see ACCEPTANCE.md): two lanes side by side, about 7 minutes.
#   bash preview-src/regress.sh                 everything, on preview205
#   PREVIEW=preview208 bash preview-src/regress.sh ko205 ram205     only these suites, on another folder
HERE="$(cd "$(dirname "$0")" && pwd)"; OUT="$(mktemp -d)"; export PREVIEW="${PREVIEW:-preview205}"
A=(ko205 wild205 nolimit205 nos205 ram205 race205 resume205 wildsound205 places keylog); B=(hunt205 monkey205 start205 lights205 weather205 game202 mp-room2 events)
if [ "$#" -gt 0 ]; then A=(); B=(); i=0; for t in "$@"; do if [ $((i++ % 2)) = 0 ]; then A+=("$t"); else B+=("$t"); fi; done; fi
lane() { for t in "$@"; do timeout 400 bash "$HERE/run-tests.sh" "tests/$t.test.mjs" > "$OUT/$t.log" 2>&1; if grep -q '^ℹ fail 0' "$OUT/$t.log"; then echo "ok    $t ($(grep -c '^✔' "$OUT/$t.log") tests)"; else echo "FAIL  $t: $OUT/$t.log"; grep -m4 -E '^✖|rror:' "$OUT/$t.log" | cut -c1-200; touch "$OUT/failed"; fi; done; }
lane "${A[@]}" & lane "${B[@]}" & wait
if [ -e "$OUT/failed" ]; then echo "NOT ready for a release"; exit 1; fi; rm -r "$OUT"; echo "all good"
