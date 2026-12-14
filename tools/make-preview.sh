#!/usr/bin/env bash
# Builds the hidden preview copy of the game (the experimental version) into <target>/preview/ .
# The real game (the files in the root of <target>) is not touched. The preview is reachable at /preview/ on the live site and on
# GitHub Pages, is not linked from anywhere, and asks search engines not to index it.
#   usage: tools/make-preview.sh /path/to/checkout-of-main [name]      name = preview (default), preview2, preview3 ... (several candidates side by side)
set -euo pipefail
SRC="$(cd "$(dirname "$0")/.." && pwd)"; TARGET="${1:?usage: make-preview.sh <target checkout> [name]}"; NAME="${2:-preview}"
OUT="$TARGET/$NAME"; rm -rf "$OUT"; mkdir -p "$OUT"
for f in index.html game.js world.js spectators.js mp.js audio.js manifest.json; do cp "$SRC/$f" "$OUT/$f"; done
cp -r "$SRC/vendor" "$OUT/"
# three.js itself (2 MB): share the real game's copy when it is the same file (the import map then points to ../vendor/)
if cmp -s "$SRC/vendor/three.module.js" "$TARGET/vendor/three.module.js" && cmp -s "$SRC/vendor/three.core.js" "$TARGET/vendor/three.core.js"; then
  rm "$OUT/vendor/three.module.js" "$OUT/vendor/three.core.js"; sed -i 's#"three": "./vendor/three.module.js"#"three": "../vendor/three.module.js"#' "$OUT/index.html"; echo "three.js shared with the real game"
fi
# assets: if the preview uses exactly the assets of the real game (nothing new), share them (saves ~6 MB per preview): the copied code then points to ../assets/
if [ -d "$TARGET/assets" ] && diff -rq "$SRC/assets" "$TARGET/assets" >/dev/null 2>&1; then
  sed -i 's#\./assets/#../assets/#g; s#url(assets/#url(../assets/#g' "$OUT/index.html" "$OUT/game.js"
  sed -i "s#'assets/valley/'#'../assets/valley/'#g" "$OUT/world.js"
  sed -i 's#"src": "assets/#"src": "../assets/#g' "$OUT/manifest.json"
  echo "assets shared with the real game"
else cp -r "$SRC/assets" "$OUT/"; echo "assets copied (they differ from the real game's)"; fi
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
