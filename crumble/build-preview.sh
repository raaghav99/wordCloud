#!/bin/sh
# Builds Crumble preview1 into <out> (default: depth-arcade/crumble/preview1). Static files only.
set -e
ROOT="$(cd "$(dirname "$0")/.." && pwd)"; OUT="${1:-$ROOT/depth-arcade/crumble/preview1}"
mkdir -p "$OUT/vendor"
cp "$ROOT/crumble/previews/preview1/"index.html "$ROOT/crumble/previews/preview1/"game.js "$ROOT/crumble/previews/preview1/"sim.js "$ROOT/crumble/previews/preview1/"ai.js "$ROOT/crumble/previews/preview1/"sfx.js "$OUT/"
cp "$ROOT/crumble/CREDITS.txt" "$OUT/"
cp "$ROOT/vendor/three.module.js" "$ROOT/vendor/three.core.js" "$ROOT/vendor/LICENSE-three" "$OUT/vendor/"
echo "built $OUT"
