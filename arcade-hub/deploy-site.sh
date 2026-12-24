#!/bin/sh
# Depth Arcade, the top games under one address: build, test on this computer, put on Cloudflare, test the live address.
# Needs NODE_PATH, WRANGLER and SITE_LIVE (the live address with / at the end). Each game is tested by its own suite before it lands in depth-arcade/.
set -e; cd "$(dirname "$0")/.."; : "${NODE_PATH:?set NODE_PATH}" "${WRANGLER:?set WRANGLER}" "${SITE_LIVE:?set SITE_LIVE}"
trap 'rm -rf arcade-hub/.site arcade-hub/.wrangler' EXIT; node arcade-hub/site/build.mjs arcade-hub/.site
node --test arcade-hub/tests/site.test.mjs
node "$WRANGLER" deploy -c arcade-hub/wrangler.jsonc
sleep 15; SITE_URL="$SITE_LIVE" node --test arcade-hub/tests/site.test.mjs
