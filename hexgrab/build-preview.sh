#!/bin/sh
# Builds Hexgrab preview N (default 1) into depth-arcade/hexgrab/previewN/ (static files; mirrors arcade-hub/build-pages.sh layout).
set -e
ROOT="$(cd "$(dirname "$0")/.." && pwd)"; N="${1:-1}"
SRC="$ROOT/hexgrab/previews/preview$N"; OUT="$ROOT/depth-arcade/hexgrab/preview$N"
[ -d "$SRC" ] || { echo "no $SRC"; exit 1; }
rm -rf "$OUT"; mkdir -p "$OUT/vendor"
cp "$SRC/index.html" "$SRC/game.js" "$SRC/rules.js" "$OUT/"
cp "$ROOT/vendor/three.module.js" "$ROOT/vendor/three.core.js" "$ROOT/vendor/LICENSE-three" "$OUT/vendor/"
cp "$ROOT/hexgrab/CREDITS.txt" "$OUT/"
echo "built $OUT"
