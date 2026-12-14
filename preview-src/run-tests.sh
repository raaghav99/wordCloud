#!/usr/bin/env bash
# Runs the full test suite against the PREVIEW 12 code, without touching the live game files in the root of this repo.
# It copies the repo to a temporary folder, lays the preview-12 game files over the root of that copy, puts the preview's tests in place and runs `npm test`.
# usage: preview-src/run-tests.sh [node --test arguments...]     (needs node_modules in the repo root: `npm install` once)
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"; REPO="$(cd "$HERE/.." && pwd)"; TMP="$(mktemp -d)"
cd "$REPO"
tar --exclude=./node_modules --exclude=./.git --exclude='./preview*' --exclude=./server/static.gen.js -cf - . | tar -xf - -C "$TMP"
cp -r "$REPO/preview12/." "$TMP/"
sed -i 's#"three": "../vendor/three.module.js"#"three": "./vendor/three.module.js"#' "$TMP/index.html"     # the preview shares three.js with the root; here root == preview
rm -rf "$TMP/tests"; cp -r "$HERE/tests" "$TMP/tests"
ln -s "$REPO/node_modules" "$TMP/node_modules"
echo "running in $TMP"; cd "$TMP"
if [ "$#" -gt 0 ]; then NODE_PATH="$(npm root -g)" node --test --test-concurrency=1 "$@"; else NODE_PATH="$(npm root -g)" npm test; fi
