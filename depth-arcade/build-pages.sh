#!/bin/sh
# Builds the GitHub Pages copy of Depth Arcade into the folder given as $1 (static files only; online rooms use the Cloudflare Worker).
set -e
ROOT="$(cd "$(dirname "$0")/.." && pwd)"; OUT="${1:?usage: build-pages.sh <out-dir>}"
mkdir -p "$OUT/dogfight/models" "$OUT/dogfight/vendor/math" "$OUT/dogfight/vendor/loaders" "$OUT/dogfight/vendor/utils"
cp "$ROOT/dogfight/public/index.html" "$ROOT/dogfight/public/game.js" "$ROOT/dogfight/public/CREDITS.txt" "$OUT/dogfight/"
cp "$ROOT/dogfight/public/models/"*.glb "$OUT/dogfight/models/"
cp "$ROOT/vendor/three.module.js" "$ROOT/vendor/three.core.js" "$ROOT/vendor/LICENSE-three" "$OUT/dogfight/vendor/"
cp "$ROOT/vendor/math/SimplexNoise.js" "$OUT/dogfight/vendor/math/"; cp "$ROOT/vendor/loaders/GLTFLoader.js" "$OUT/dogfight/vendor/loaders/"
cp "$ROOT/vendor/utils/BufferGeometryUtils.js" "$ROOT/vendor/utils/SkeletonUtils.js" "$OUT/dogfight/vendor/utils/"
sed -e 's#href="/sculta"#href="https://raaghav99.github.io/wordCloud/"#' -e 's#href="/dogfight"#href="dogfight/"#' "$ROOT/depth-arcade/hub.html" > "$OUT/index.html"
touch "$OUT/.nojekyll"
echo "built $OUT"
