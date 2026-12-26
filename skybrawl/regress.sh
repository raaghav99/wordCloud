#!/bin/sh
# Every Sky Brawl 3 test in one command. deploy.sh runs it and stops if anything fails. Add a test here for every bug that is found.
# Needs NODE_PATH (a node_modules folder with playwright) and WRANGLER (path of wrangler.js).   Logs: $OUT
cd "$(dirname "$0")/.."; OUT="${OUT:-$(mktemp -d)}"; mkdir -p "$OUT"; : "${NODE_PATH:?set NODE_PATH}" "${WRANGLER:?set WRANGLER}"
sh arcade-hub/build-preview.sh skybrawl 3 >/dev/null || exit 1
# rules, engine, room and balance only compute: together. The browser suites draw, so one after the other: together they would slow each other down.
bad=0   # one after the other, and at most two test files at once: the laptop must stay cool
node --test --test-concurrency=2 skybrawl/tests/sim3.test.mjs skybrawl/tests/room3.test.mjs skybrawl/tests/session3.test.mjs skybrawl/tests/session3-6.test.mjs skybrawl/tests/session3-8.test.mjs > "$OUT/rules.txt" 2>&1 || bad=1
GAME=sky node --test rooms/tests/net.test.mjs > "$OUT/network.txt" 2>&1 || bad=1   # how it feels on bad networks: stops, speed, jumps
node --test skybrawl/tests/balance3.test.mjs > "$OUT/balance.txt" 2>&1 || bad=1
node arcade-hub/tests/calm.mjs; node --test arcade-hub/tests/skybrawl3.test.mjs > "$OUT/browser.txt" 2>&1 || bad=1
node arcade-hub/tests/calm.mjs; node --test arcade-hub/tests/skybrawl3-online.test.mjs > "$OUT/online.txt" 2>&1 || bad=1
grep -E '  longest stop ' "$OUT/network.txt"; for f in rules network balance browser online; do echo "$f: $(grep -E '^ℹ (pass|fail) ' "$OUT/$f.txt" | tr -d 'ℹ' | tr '\n' ' ')"; grep -E '^ *✖ ' "$OUT/$f.txt" | sort -u; done
[ $bad = 0 ] && echo "ALL PASS" || { echo "FAILED, see $OUT"; exit 1; }
