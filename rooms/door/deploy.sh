#!/bin/sh
# The Delhi entry (Cloudflare Pages, depth-door.pages.dev) to the rooms of Sky Brawl, Brawl Arena and Carrom. Needs WRANGLER. Deploy the room Workers first.
# Never with the project name depth-rooms: that is the live Worker.
set -e; cd "$(dirname "$0")"; : "${WRANGLER:?set WRANGLER}"; trap 'rm -rf .wrangler' EXIT
node "$WRANGLER" pages deploy --branch main --commit-dirty=true; sleep 5
code() { curl -s -o /dev/null -w '%{http_code}' "$@"; }
[ "$(code https://depth-door.pages.dev/)" = 200 ] && [ "$(code https://depth-door.pages.dev/x)" = 404 ] && echo "the door is live"
