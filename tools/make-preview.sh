#!/usr/bin/env bash
# Builds the hidden preview copy of the game (the experimental version) into <target>/preview/ .
# The real game (the files in the root of <target>) is not touched. The preview is reachable at /preview/ on the live site and on
# GitHub Pages, is not linked from anywhere, and asks search engines not to index it.
#   usage: tools/make-preview.sh /path/to/checkout-of-main [name]      name = preview (default), preview2, preview3 ... (several candidates side by side)
set -euo pipefail
SRC="$(cd "$(dirname "$0")/.." && pwd)"; TARGET="${1:?usage: make-preview.sh <target checkout> [name]}"; NAME="${2:-preview}"
OUT="$TARGET/$NAME"; rm -rf "$OUT"; mkdir -p "$OUT"
for f in index.html game.js world.js spectators.js mp.js audio.js manifest.json; do cp "$SRC/$f" "$OUT/$f"; done
cp -r "$SRC/vendor" "$SRC/assets" "$OUT/"
python3 - "$OUT/index.html" "$NAME" <<'PY'
import sys, re
p = sys.argv[1]; name = sys.argv[2].upper(); s = open(p, encoding='utf-8').read()
s = s.replace('<head>', '<head>\n<meta name="robots" content="noindex, nofollow">', 1)
s = re.sub(r'<title>(.*?)</title>', r'<title>\1 (' + sys.argv[2] + ')</title>', s, count=1)
badge = '<div style="position:fixed;left:50%;bottom:4px;transform:translateX(-50%);z-index:99;font:600 11px system-ui,sans-serif;letter-spacing:.08em;color:#fff;background:rgba(200,40,40,.8);padding:2px 10px;border-radius:9px;pointer-events:none">' + name + ' BUILD</div>'
s = s.replace('</body>', badge + '\n</body>', 1)
open(p, 'w', encoding='utf-8').write(s)
PY
printf 'User-agent: *\nDisallow: /preview\n' > "$TARGET/robots.txt"   # (a prefix: also /preview2, /preview3 ...)
echo "preview built in $OUT ($(du -sh "$OUT" | cut -f1))"
