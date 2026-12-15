#!/bin/sh
# Builds fuse/previews/<name> into depth-arcade/fuse/<name> (static; three.js copied from /vendor). usage: fuse/build-preview.sh [preview1]
set -e
ROOT="$(cd "$(dirname "$0")/.." && pwd)"; NAME="${1:-preview1}"; SRC="$ROOT/fuse/previews/$NAME"; OUT="$ROOT/depth-arcade/fuse/$NAME"
[ -d "$SRC" ] || { echo "no $SRC"; exit 1; }
rm -rf "$OUT"; mkdir -p "$OUT/vendor"
cp "$SRC"/index.html "$SRC"/game.js "$SRC"/rules.js "$SRC"/ai.js "$OUT/"
cp "$ROOT/vendor/three.module.js" "$ROOT/vendor/three.core.js" "$ROOT/vendor/LICENSE-three" "$OUT/vendor/"
cp "$ROOT/fuse/CREDITS.txt" "$OUT/"
echo "built $OUT"
