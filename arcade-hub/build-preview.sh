#!/bin/sh
# Builds one QA preview of a Depth Arcade game into depth-arcade/<game>/preview<N>/ (served on Pages next to the live game).
# Source of a preview: <game>/previews/preview<N>/ (index.html + game.js; anything else in that folder is copied too).
# The preview reuses the live game's vendor/ folder (../vendor) and gets a red PREVIEW badge + noindex. Games that are out (OUT_NOW) get no badge.
set -e
ROOT="$(cd "$(dirname "$0")/.." && pwd)"; G="${1:?usage: build-preview.sh <game> <N> [out-root]}"; N="${2:?usage: build-preview.sh <game> <N> [out-root]}"; OUTR="${3:-$ROOT/depth-arcade}"
SRC="$ROOT/$G/previews/preview$N"; OUT="$OUTR/$G/preview$N"
[ -d "$SRC" ] || { echo "no $SRC (create it with: cp -r $G/public $SRC)"; exit 1; }
rm -rf "$OUT"; mkdir -p "$OUT"; cp -r "$SRC/." "$OUT/"; rm -rf "$OUT/vendor" "$OUT/models"
OUT_NOW=" skybrawl3 carrom3 brawl4 isle1 party1 "
sed -i -e 's#"\./vendor/#"../vendor/#g' -e 's#<head>#<head><meta name="robots" content="noindex">#' "$OUT/index.html"
case "$OUT_NOW" in *" $G$N "*) ;; *) sed -i "s#</body>#<div style=\"position:fixed;left:6px;bottom:6px;z-index:9999;background:\#d22;color:\#fff;font:700 11px system-ui;padding:3px 7px;border-radius:5px;pointer-events:none;opacity:.85\">PREVIEW $N</div></body>#" "$OUT/index.html" ;; esac
[ -d "$ROOT/$G/public/models" ] && sed -i 's#\(["'"'"']\)models/#\1../models/#g' "$OUT/game.js" || true
echo "built $OUT"
