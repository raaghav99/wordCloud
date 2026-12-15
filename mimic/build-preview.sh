#!/bin/sh
# Builds mimic preview N (default 1) into depth-arcade/mimic/previewN/ (static files + vendored three.js). Usage: mimic/build-preview.sh [N]
set -e
ROOT="$(cd "$(dirname "$0")/.." && pwd)"; N="${1:-1}"; SRC="$ROOT/mimic/previews/preview$N"; OUT="$ROOT/depth-arcade/mimic/preview$N"
rm -rf "$OUT"; mkdir -p "$OUT/vendor"
cp "$SRC/index.html" "$SRC/game.js" "$SRC/rules.mjs" "$SRC/ai.mjs" "$ROOT/mimic/CREDITS.txt" "$OUT/"
cp "$ROOT/vendor/three.module.js" "$ROOT/vendor/three.core.js" "$ROOT/vendor/LICENSE-three" "$OUT/vendor/"
sed -i -e 's|<title>|<meta name="robots" content="noindex"><title>PREVIEW · |' -e 's|<div id="menu"|<div style="position:fixed;right:0;top:0;z-index:9;background:#c0202a;color:#fff;font:700 11px system-ui;padding:3px 10px;border-radius:0 0 0 8px;pointer-events:none">PREVIEW '"$N"'</div><div id="menu"|' "$OUT/index.html"
echo "built $OUT"
