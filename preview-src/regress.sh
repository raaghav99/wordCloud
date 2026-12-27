#!/usr/bin/env bash
# The regression set before a release (see ACCEPTANCE.md): all suites side by side in one copy.
#   bash preview-src/regress.sh                 everything, on preview205
#   PREVIEW=preview208 bash preview-src/regress.sh ko205 ram205     only these suites, on another folder
#   bash preview-src/regress.sh --list          only the names of the full set
#   POOL=4 …    room for 4 game windows at once (default: by free memory)     GPU=1 …    with the real graphics card
HERE="$(cd "$(dirname "$0")" && pwd)"; export PREVIEW="${PREVIEW:-preview205}"; if [ "$PREVIEW" = preview205 ]; then node "$HERE/build.mjs" --check || exit 1; fi
T=/tmp/sculta-tests; [ -d /d/Cache ] && T=/d/Cache/sculta-tests; mkdir -p "$T"; W() { cygpath -m "$1" 2>/dev/null || echo "$1"; }
export POOL_OUT="$(W "$T/last-logs")" POOL_TIMES="$(W "$T/times.json")"
FULL=0; [ "$#" -gt 0 ] || FULL=1; LIST=0; [ "${1:-}" != --list ] || { LIST=1; FULL=1; }; [ "$FULL$LIST" != 10 ] || node "$HERE/rules.mjs" || exit 1; [ "$FULL" = 0 ] || set -- ko205 wild205 nolimit205 nos205 ram205 hit205 race205 resume205 wildsound205 places keylog boot205 fps205 hunt205 monkey205 start205 lights205 weather205 game202 ui202 screens205 mp-room2 mp-room3 mp-client dead205 edge205 bump205 netslow205 ready205 fast205 health205 buttons205 offroad205 livehead smooth205 events remove205 who205 desk205 forget
[ "$LIST" = 0 ] || { echo "$@"; exit 0; }
F=(); for t in "$@"; do F+=("tests/$t.test.mjs"); done; H0="$(node "$HERE/stamp.mjs" hash)"; bash "$HERE/run-tests.sh" "${F[@]}" || exit 1
# the "tested" stamp: only after the full set, and only if nothing changed while it ran
[ "$FULL" = 0 ] || [ "$PREVIEW" != preview205 ] || node "$HERE/stamp.mjs" write "$H0" "$#"
