#!/usr/bin/env bash
# the suites named (or the full set) on a Linux machine after setup-linux.sh; results in /tmp/sculta-tests
cd "$(dirname "$0")/../.."; T="${TEST_TOOLS:-/tmp/test-tools}/node_modules"; B="${TEST_TOOLS:-/tmp/test-tools}"; [ ! -x "$B/node26/bin/node" ] || export PATH="$B/node26/bin:$PATH"; [ ! -s "$B/browser.txt" ] || export TEST_BROWSER="$(cat "$B/browser.txt")"; export NODE_PATH="$T" TS="$T/typescript" WRANGLER_JS="$T/wrangler/bin/wrangler.js" CI=1 WRANGLER_SEND_METRICS=false POOL="${POOL:-$(( $(nproc) * 2 / 3 ))}"
mkdir -p /tmp/sculta-tests; cp -n tools/test/times.json /tmp/sculta-tests/ 2>/dev/null; node preview-src/stamp.mjs hash > /tmp/sculta-tests/hash.txt; bash preview-src/regress.sh "$@"
