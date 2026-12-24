#!/usr/bin/env bash
# The regression set before a release (see ACCEPTANCE.md): all suites side by side in one copy.
#   bash preview-src/regress.sh                 everything, on preview205
#   PREVIEW=preview208 bash preview-src/regress.sh ko205 ram205     only these suites, on another folder
#   POOL=4 …    room for 4 game windows at once (default: by free memory)     GPU=1 …    with the real graphics card
HERE="$(cd "$(dirname "$0")" && pwd)"; export PREVIEW="${PREVIEW:-preview205}"; if [ "$PREVIEW" = preview205 ]; then node "$HERE/build.mjs" --check || exit 1; fi
T=/tmp/sculta-tests; [ -d /d/Cache ] && T=/d/Cache/sculta-tests; mkdir -p "$T"; W() { cygpath -m "$1" 2>/dev/null || echo "$1"; }
export POOL_OUT="$(W "$T/last-logs")" POOL_TIMES="$(W "$T/times.json")"
[ "$#" -gt 0 ] || set -- ko205 wild205 nolimit205 nos205 ram205 race205 resume205 wildsound205 places keylog boot205 fps205 hunt205 monkey205 start205 lights205 weather205 game202 mp-room2 events
F=(); for t in "$@"; do F+=("tests/$t.test.mjs"); done; exec bash "$HERE/run-tests.sh" "${F[@]}"
