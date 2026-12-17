#!/bin/sh
# Assembles every games/<name>/index.html and copies it to depth-arcade/<name>/preview1/index.html (static, no dependencies). usage: sh games/build.sh [name ...]
set -e
ROOT="$(cd "$(dirname "$0")/.." && pwd)"; python3 "$ROOT/games/make.py" "$@"
for d in "$ROOT"/games/*/; do n=$(basename "$d"); [ -f "$d/meta.json" ] || continue; if [ $# -gt 0 ]; then case " $* " in *" $n "*) ;; *) continue;; esac; fi
  mkdir -p "$ROOT/depth-arcade/$n/preview1"; cp "$d/index.html" "$ROOT/depth-arcade/$n/preview1/index.html"; echo "built depth-arcade/$n/preview1"; done
