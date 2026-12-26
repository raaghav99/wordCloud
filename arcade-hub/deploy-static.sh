#!/bin/sh
# Puts a game without online rooms on Cloudflare as a site of its own (static files only), after its tests pass.
# usage: deploy-static.sh <game> <N> <worker-name>    needs NODE_PATH (playwright) and WRANGLER (path of wrangler.js)
# Example: deploy-static.sh carrom 3 depth-carrom
set -e; ROOT="$(cd "$(dirname "$0")/.." && pwd)"; cd "$ROOT"; G="${1:?game}"; N="${2:?number}"; W="${3:?worker name}"; : "${NODE_PATH:?set NODE_PATH}" "${WRANGLER:?set WRANGLER}"
sh arcade-hub/build-preview.sh "$G" "$N"
node --test --test-concurrency=2 $(ls "$G"/tests/*"$N".test.mjs)
if [ "$G" = brawl ]; then GAME=brawl node --test rooms/tests/net.test.mjs; fi   # how it feels on bad networks
node arcade-hub/tests/calm.mjs; node --test "arcade-hub/tests/$G$N.test.mjs"
if [ -f "arcade-hub/tests/$G$N-online.test.mjs" ]; then node arcade-hub/tests/calm.mjs; node --test "arcade-hub/tests/$G$N-online.test.mjs"; fi
OUT="$(mktemp -d "${TMPDIR:-/tmp}/dep-XXXXXX")"; trap 'rm -rf "$OUT"' EXIT; mkdir "$OUT/site"
cp -r "depth-arcade/$G/preview$N/." "$OUT/site/"; mkdir -p "$OUT/site/vendor"; cp -r "depth-arcade/$G/vendor/." "$OUT/site/vendor/"; sed -i 's#"\.\./vendor/#"./vendor/#g' "$OUT/site/index.html"
if grep -rl '\.\./vendor/\|\.\./models/' "$OUT/site" --include=*.js --include=*.html | grep -v '/vendor/\|/lib/'; then echo "still points outside its own folder"; exit 1; fi
printf '{ "name": "%s", "compatibility_date": "2026-08-01", "assets": { "directory": "./site" } }\n' "$W" > "$OUT/wrangler.json"
node "$WRANGLER" deploy -c "$OUT/wrangler.json"
