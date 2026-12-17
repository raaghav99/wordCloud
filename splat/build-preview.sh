#!/bin/sh
# Builds splat/previews/<name> into depth-arcade/splat/<name> (static; three.js copied from /vendor). usage: splat/build-preview.sh [preview1]
set -e
ROOT="$(cd "$(dirname "$0")/.." && pwd)"; NAME="${1:-preview1}"; SRC="$ROOT/splat/previews/$NAME"; OUT="$ROOT/depth-arcade/splat/$NAME"
[ -d "$SRC" ] || { echo "no $SRC"; exit 1; }
rm -rf "$OUT"; mkdir -p "$OUT/vendor"
cp "$SRC"/index.html "$SRC"/game.js "$SRC"/sim.js "$OUT/"
cp "$ROOT/vendor/three.module.js" "$ROOT/vendor/three.core.js" "$ROOT/vendor/LICENSE-three" "$OUT/vendor/"
cp "$ROOT/splat/CREDITS.txt" "$OUT/"
echo "built $OUT"
