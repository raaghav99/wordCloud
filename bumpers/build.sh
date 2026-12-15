#!/bin/sh
# Builds Bumper Rally preview N (default 1) from bumpers/previews/preview<N>/ into depth-arcade/bumpers/preview<N>/ (static files only).
# Mirrors arcade-hub/build-pages.sh: shared three.js is copied next to the game; the page gets a red PREVIEW badge and noindex.
set -e
ROOT="$(cd "$(dirname "$0")/.." && pwd)"; N="${1:-1}"; SRC="$ROOT/bumpers/previews/preview$N"; OUT="$ROOT/depth-arcade/bumpers/preview$N"
[ -d "$SRC" ] || { echo "no $SRC"; exit 1; }
rm -rf "$OUT"; mkdir -p "$OUT/vendor"
cp "$SRC/index.html" "$SRC/game.js" "$SRC/sim.js" "$OUT/"; cp "$ROOT/bumpers/CREDITS.txt" "$OUT/CREDITS.txt"
cp "$ROOT/vendor/three.module.js" "$ROOT/vendor/three.core.js" "$ROOT/vendor/LICENSE-three" "$OUT/vendor/"
python3 - "$OUT/index.html" "$N" <<'PY'
import sys, re
p, n = sys.argv[1], sys.argv[2]; s = open(p, encoding='utf-8').read()
s = s.replace('<head>', '<head>\n<meta name="robots" content="noindex, nofollow">', 1)
s = re.sub(r'<title>(.*?)</title>', r'<title>PREVIEW \1</title>', s, count=1)
badge = '<div style="position:fixed;left:50%;top:0;transform:translateX(-50%);z-index:99;font:700 10px system-ui;letter-spacing:.08em;color:#fff;background:rgba(200,40,40,.85);padding:1px 10px;border-radius:0 0 8px 8px;pointer-events:none">PREVIEW ' + n + '</div>'
open(p, 'w', encoding='utf-8').write(s.replace('</body>', badge + '</body>', 1))
PY
echo "built $OUT"
