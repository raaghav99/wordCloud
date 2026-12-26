#!/bin/sh
# The online rooms of Carrom and Brawl Arena on Cloudflare (Worker depth-rooms): rule tests first, then deploy, then see that the live address answers and lets only our pages in.
# Needs WRANGLER (path of wrangler.js) and ROOMS_LIVE (the live address, https://.../ with / at the end). Running matches break off for a second and come back by themselves.
set -e; cd "$(dirname "$0")/.."; : "${WRANGLER:?set WRANGLER}" "${ROOMS_LIVE:?set ROOMS_LIVE}"; trap 'rm -rf rooms/.wrangler' EXIT
node --test --test-concurrency=1 rooms/tests/*.test.mjs   # with net.test.mjs: how a match feels on bad networks
node "$WRANGLER" deploy -c rooms/wrangler.jsonc
sleep 10; code() { curl -s -o /dev/null -w '%{http_code}' "$@"; }
[ "$(code "$ROOMS_LIVE")" = 200 ] && [ "$(code "${ROOMS_LIVE}carrom/TEST1")" = 426 ] && [ "$(code -H 'Origin: https://example.com' "${ROOMS_LIVE}brawl/TEST1")" = 403 ] && echo "rooms are live"
