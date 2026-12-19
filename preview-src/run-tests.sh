#!/usr/bin/env bash
# Runs the full test suite against the newest preview (PREVIEW 13; PREVIEW=previewN to pick another, with matching tests), without touching the live game files in the root of this repo.
# It copies the repo to a temporary folder, lays the preview game files over the root of that copy, puts the preview's tests in place and runs `npm test`.
# usage: preview-src/run-tests.sh [scope... | node --test arguments...]     (needs node_modules in the repo root: `npm install` once)
# Scopes (owner: "test by scope, not the whole 270 every time"): run sanity + the scope(s) a change touches; the full suite only before a big release.
#   sanity  smoke + ui + race (loads, HUD, buttons, a race start to finish)      ~2 min
#   mp      multiplayer: client, server, a real room with two browsers, the production Cloudflare entry (deploy.test; LIVE_URL=... for the live site)
#   drive   physics, driving, collisions, drift, race feel
#   look    graphics / effects: features, perf, LOD, vortex, crowns, camera
#   menu    menus, settings, results card, fixes
#   all     everything (npm test)
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"; REPO="$(cd "$HERE/.." && pwd)"; TMP="$(mktemp -d)"
cd "$REPO"
tar --exclude=./node_modules --exclude=./.git --exclude='./preview*' --exclude=./server/static.gen.js -cf - . | tar -xf - -C "$TMP"
PREVIEW="${PREVIEW:-preview140}"; export PREVIEW; cp -r "$REPO/$PREVIEW/." "$TMP/"
sed -i 's#"three": "../vendor/three.module.js"#"three": "./vendor/three.module.js"#' "$TMP/index.html"     # the preview shares three.js with the root; here root == preview
rm -rf "$TMP/tests"; cp -r "$HERE/tests" "$TMP/tests"
PV="$(grep -o "game.js?v=[0-9]*" "$REPO/$PREVIEW/index.html" | head -1 | grep -o "[0-9]*$")"; [ -n "$PV" ] && sed -i "s#\(audio\|game\|world\)\.js?v=[0-9][0-9]*#\1.js?v=$PV#g" "$TMP"/tests/*.mjs   # shared tests import audio.js?v=N: match the previewed build (so older previews such as 115 test cleanly)
ln -s "$REPO/node_modules" "$TMP/node_modules"
declare -A SC=( [sanity]="smoke ui race" [mp]="mp-client mp-server multiplayer deploy" [drive]="track29 track30 track31 track32 track33 perf34 track35 track36 track37 track38 track39 track41 track42 track43 track44 track45 track46 track47 track49 track50 track51 track52 track53 track54 track55 track56 track57 track58 track59 track60 track61 track62 track63 track64 track65 track66 track67 track68 track69 track70 track71 track72 track73 track74 track75 track76 track77 track78 track79 track80 track81 track82 track83 track84 track85 track86 track87 track88 track89 track90 track91 track92 track93 track94 track94b track95 track96 track97 track98 track99 track100 track101 track102 track103 track104 track105 track106 track107 track108 track109 track110 track111 track112 track113 track114 track115 track115b track115c track115d track115e track116 track120 track121 track122 track123 track132 track133 track134 track135 track136 track137 track138 track139 track140 perf40 physics drive collision drift20 feel14 ai track"
  [look]="features perf13 lod15 vortex21 crown24 cam17 lite19 assets audio" [menu]="menu fixes podium16 kbd28" )
ARGS=(); ALL=0; for a in "$@"; do if [ "$a" = all ]; then ALL=1; elif [ -n "${SC[$a]+x}" ]; then for f in ${SC[$a]}; do ARGS+=("tests/$f.test.mjs"); done; else ARGS+=("$a"); fi; done
[ "$ALL" = 1 ] && ARGS=()
set -- "${ARGS[@]+"${ARGS[@]}"}"
echo "running in $TMP"; cd "$TMP"
if [ "$#" -gt 0 ]; then NODE_PATH="$(npm root -g)" node --test --test-concurrency=1 "$@"; else NODE_PATH="$(npm root -g)" npm test; fi
