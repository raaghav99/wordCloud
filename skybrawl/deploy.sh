#!/bin/sh
# Puts Sky Brawl 3 (game and rooms) on Cloudflare, only when every test passes; then plays one real online match against the live address.
set -e; cd "$(dirname "$0")/.."; sh skybrawl/regress.sh
node "$WRANGLER" deploy -c skybrawl/wrangler.jsonc
URL="${SKY_LIVE:?set SKY_LIVE to the live address, with / at the end}"
# a new address or version needs a moment before every file is served
n=0; until curl -sf -m 20 -o /dev/null "$URL" && curl -sf -m 20 -o /dev/null "${URL}chars/moves.glb"; do n=$((n+1)); [ $n -lt 20 ] || { echo "live address does not answer"; exit 1; }; sleep 3; done; sleep 10
SKY_URL="$URL" node --test --test-name-pattern="make a room|wrong turns" arcade-hub/tests/skybrawl3-online.test.mjs
