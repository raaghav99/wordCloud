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
mkdir -p "$OUT/brawl/vendor"
cp "$ROOT/brawl/public/index.html" "$ROOT/brawl/public/game.js" "$OUT/brawl/"; cp "$ROOT/vendor/three.module.js" "$ROOT/vendor/three.core.js" "$OUT/brawl/vendor/"
mkdir -p "$OUT/carrom/vendor"
cp "$ROOT/carrom/public/index.html" "$ROOT/carrom/public/game.js" "$OUT/carrom/"; cp "$ROOT/vendor/three.module.js" "$ROOT/vendor/three.core.js" "$OUT/carrom/vendor/"
sed -e 's#href="/carrom"#href="carrom/"#' -e 's#href="/brawl"#href="brawl/"#' -e 's#href="/sculta"#href="https://raaghav99.github.io/wordCloud/"#' -e 's#href="/dogfight"#href="dogfight/"#' "$ROOT/arcade-hub/hub.html" > "$OUT/index.html"
sed -i 's#</main>#</main><p style="text-align:center;opacity:.55;font-size:.8rem;margin:28px 0">Depth Arcade is a separate project from Sculta Racer (<a style="color:inherit" href="../">Sculta Racer</a>): own folder, own games, nothing shared.</p>#' "$OUT/index.html"
# Catalogue cards for the preview games (Pages only: the Cloudflare hub does not serve these folders)
CARDS="$(tr -d '\n' < "$ROOT/arcade-hub/pages-cards.html" | sed -e 's/[&#\\]/\\&/g')"
sed -i "s#<div class=\"card soon\">#$CARDS<div class=\"card soon\">#" "$OUT/index.html"
touch "$OUT/.nojekyll"
echo "built $OUT"
