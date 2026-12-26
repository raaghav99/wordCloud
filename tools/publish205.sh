#!/usr/bin/env bash
# Publishes preview 205 to GitHub Pages: bash tools/publish205.sh "what is new"     (DRY=1: only show what would go out)
# LIGHT_OK="why": only when the owner asked for a quick version with light tests; run the full set right afterwards.
# Refuses a game that has not passed the full regression set (preview-src/TESTED.json). Takes only the racing game's own files; the other projects in this repository are never touched.
set -euo pipefail; cd "$(dirname "$0")/.."; MSG="${1:?what is new?}"; export MSYS_NO_PATHCONV=1
node preview-src/build.mjs --check; node preview-src/rules.mjs; node preview-src/stamp.mjs check || { [ -n "${LIGHT_OK:-}" ] || exit 1; echo "published after light tests only: $LIGHT_OK"; }
V="$(grep -o 'game.js?v=[0-9]*' preview205/index.html | head -1 | grep -o '[0-9]*$')"; MINE=(preview205 preview-src CLAUDE.md tools/leak.cjs tools/screens.cjs tools/publish205.sh tools/test.sh tools/test tools/TESTING.md .github/workflows/tests.yml .claude/settings.json)
git fetch -q origin; OLD="$(git show origin/main:preview205/index.html | grep -o 'game.js?v=[0-9]*' | head -1 | grep -o '[0-9]*$')"; [ "$V" -gt "$OLD" ] || { echo "v$V is not newer than the published v$OLD"; exit 1; }
# a separate index: the working copy and its staged files stay as they are
GIT_INDEX_FILE="$(git rev-parse --absolute-git-dir)/publish205.index"; export GIT_INDEX_FILE; trap 'rm -f "$GIT_INDEX_FILE"' EXIT
git read-tree origin/main; git add -A -- "${MINE[@]}" 2>/dev/null
OUT="$(git diff --cached --name-only origin/main | grep -vE '^(preview205/|preview-src/|CLAUDE\.md$|tools/(leak\.cjs|screens\.cjs|publish205\.sh|test\.sh|TESTING\.md|test/.*)$|\.github/workflows/tests\.yml$|\.claude/settings\.json$)' || true)"; [ -z "$OUT" ] || { echo "files of other projects: $OUT"; exit 1; }
git diff --cached --stat origin/main | tail -30; GONE="$(git diff --cached --diff-filter=D --name-only origin/main)"; [ -z "$GONE" ] || [ -n "${DELETE_OK:-}" ] || { printf 'these files would be deleted (DELETE_OK=1 if that is right):\n%s\n' "$GONE"; exit 1; }
[ -z "${DRY:-}" ] || { echo "only a look: nothing published"; exit 0; }
export GIT_AUTHOR_NAME=Claude GIT_AUTHOR_EMAIL=noreply@anthropic.com GIT_COMMITTER_NAME=Claude GIT_COMMITTER_EMAIL=noreply@anthropic.com
C="$(git commit-tree "$(git write-tree)" -p origin/main -m "Preview 205 v$V: $MSG")"; git push -q origin "$C:refs/heads/main"; git tag "preview205-v$V" "$C"; git push -q origin "refs/tags/preview205-v$V"; echo "published v$V: $C"
B=https://raaghav99.github.io/wordCloud/preview205; for _ in $(seq 40); do curl -s "$B/index.html?x=$RANDOM" | grep -q "game.js?v=$V" && break; sleep 5; done
bad=0; for f in $(cd preview205 && find . -type f | sed 's#^\./##'); do a="$(curl -s "$B/$f?x=$RANDOM" | tr -d '\r' | md5sum)"; b="$(tr -d '\r' < "preview205/$f" | md5sum)"; [ "$a" = "$b" ] || { bad=$((bad+1)); echo "differs on the page: $f"; }; done; echo "page checked: $bad files differ"; [ "$bad" = 0 ]
