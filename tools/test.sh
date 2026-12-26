#!/usr/bin/env bash
# THE way to run game tests, for every Claude session. Read tools/TESTING.md. It picks the place itself:
#   bash tools/test.sh run "<command>"      any small test of any project, in the folder you are in: on the laptop, never over 70 % (75 = too busy: use GitHub)
#   bash tools/test.sh suites ram205 ko205  some Sculta suites: laptop if it is calm, otherwise GitHub
#   bash tools/test.sh changed              THE NORMAL WAY for Sculta: only the suites that look at what was changed since they last passed (changed why = which and why)
#   bash tools/test.sh full                 only before a live deploy. Sculta's full set: GitHub -> Claude Code on the web -> AWS (asks); stamps the game when green
#   bash tools/test.sh github [suites]      GitHub only            bash tools/test.sh web     Claude Code on the web only
#   bash tools/test.sh aws                  AWS only (costs about Rs 3 to 4; YES_OVER_50=1 only after the owner said yes)
#   bash tools/test.sh status               what was used this month
#   bash tools/test.sh selfcheck            is the test TOOL itself all right? (exit 90 or "TEST TOOL PROBLEM" = the tool, not the game)
# In Claude Code on the web everything runs right there, at most 10 minutes.
set -uo pipefail; CALLER="$(pwd -W 2>/dev/null || pwd)"; cd "$(dirname "$0")/.."
P=/tmp/pwfull/node_modules; if [ -z "${NODE_PATH:-}" ] && [ -d $P ] && command -v cygpath >/dev/null; then export NODE_PATH="$(cygpath -w $P)"; [ -d /d/Cache/ms-playwright ] && export PLAYWRIGHT_BROWSERS_PATH='D:\Cache\ms-playwright'; fi   # the test browser of the owner's laptop
MAX_MIN=1500                                                        # GitHub minutes a month for tests; the other 500 of 2000 stay for the owner's deploys and app builds
MAX_RS=100; ASK_RS=50; LEDGER="${TEST_LEDGER:-/d/Cache/test-ledger.txt}"   # AWS: date place rupees
WHAT="${1:-help}"; shift || true; REMOTE="${CLAUDE_CODE_REMOTE:-}"; HASH() { node preview-src/stamp.mjs hash; }; LIST() { bash preview-src/regress.sh --list | tail -1; }; FEWEST=32; WIN() { cygpath -m "$1" 2>/dev/null || echo "$1"; }; SNAP="$(mktemp)"; trap 'rm -f "$SNAP"' EXIT   # (a full set with fewer suites than this is a mistake, never a success)
minutes() { local s=0 m id; for id in $(gh api --paginate "repos/{owner}/{repo}/actions/workflows/tests.yml/runs?created=%3E%3D$(date -u +%Y-%m-01)&per_page=100" --jq '.workflow_runs[].id' 2>/dev/null | grep -E '^[0-9]+$'); do m="$(gh api "repos/{owner}/{repo}/actions/runs/$id/jobs?filter=all&per_page=100" --jq '[.jobs[]|select(.completed_at!=null and .started_at!=null)|(((.completed_at|fromdate)-(.started_at|fromdate))/60|ceil)]|add // 0' 2>/dev/null | grep -E '^[0-9]+$')"; s=$((s + ${m:-0})); done; echo "$s"; }
rupees() { [ -f "$LEDGER" ] || { echo 0; return; }; awk -v m="$(date +%Y-%m)" 'index($1,m)==1{s+=$3} END{printf "%d", s+0.5}' "$LEDGER"; }
here() { [ -d /tmp/test-tools/node_modules/playwright ] || bash tools/test/setup-linux.sh || return 1; H0="$(HASH)"; timeout 600 bash tools/test/run-linux.sh "$@"; local c=$?; [ $c != 124 ] || echo "STOPPED after 10 minutes"; echo "RESULT of game $H0:"; node tools/test/collect.mjs /tmp/sculta-tests "$H0" ${*:-$(LIST)}; }
part() { local k="${1%/*}" n="${1#*/}"; node tools/test/split.mjs "$n" $(LIST) | node -e "process.stdout.write(JSON.parse(require('fs').readFileSync(0,'utf8'))[$k-1].suites)"; }   # one of n equal parts of the full set
branch() {   # branch <name> [suites]: sends the working copy of the game to a branch of its own; prints the commit
  local C; C="$(export GIT_INDEX_FILE="$(git rev-parse --absolute-git-dir)/test-branch.index" GIT_AUTHOR_NAME=Claude GIT_AUTHOR_EMAIL=noreply@anthropic.com GIT_COMMITTER_NAME=Claude GIT_COMMITTER_EMAIL=noreply@anthropic.com
    git read-tree origin/main && git add -A -- preview205 preview-src server .github/workflows/tests.yml tools/test tools/test.sh tools/TESTING.md CLAUDE.md .claude/settings.json 2>/dev/null
    [ -z "${2:-}" ] || git update-index --add --cacheinfo "100644,$(echo "$2" | git hash-object -w --stdin),.github/test-job.txt"
    git commit-tree "$(git write-tree)" -p origin/main -m "Test run (not a release)"; rm -f "$GIT_INDEX_FILE")"
  [ -n "$C" ] && git push -q origin "$C:refs/heads/$1" 2>/dev/null; }
on_laptop() { local c t0; t0="$(date +%s)000"; node tools/test/affected.mjs snap "$(WIN "$SNAP")"; node tools/test/laptop.mjs "bash preview-src/regress.sh $*"; c=$?; [ $c = 75 ] || [ $c = 90 ] || [ "${PREVIEW:-preview205}" != preview205 ] || node tools/test/affected.mjs record "$(WIN "$SNAP")" "$(WIN "$( [ -d /d/Cache ] && echo /d/Cache/sculta-tests || echo /tmp/sculta-tests )/last-logs")" "$t0" "$@"; return $c; }
github() { local used H0 S B C ID ST DIR ALL; used="$(minutes)"; [ "$used" -lt "$MAX_MIN" ] || { echo "GITHUB: $used of $MAX_MIN test minutes used this month: no more tests there"; return 70; }
  node --test tools/test/share.test.mjs tools/test/hook.test.mjs tools/test/collect.test.mjs >/dev/null 2>&1 || { echo "TEST TOOL PROBLEM (not the game): bash tools/test.sh selfcheck shows it"; return 90; }
  node preview-src/build.mjs --check && node preview-src/rules.mjs || return 1; H0="$(HASH)"; S="$*"; ALL="${S:-$(LIST)}"; [ -n "$S" ] || [ "$(echo $ALL | wc -w)" -ge $FEWEST ] || { echo "the list of suites is incomplete"; return 1; }; B="test/$(date +%m%d-%H%M%S)-$H0"; git fetch -q origin || return 71
  node tools/test/affected.mjs snap "$(WIN "$SNAP")"; branch "$B" "$S" || { echo "GITHUB: could not send the game"; return 71; }; echo "GITHUB: sent $B ($used of $MAX_MIN minutes used before)"
  for _ in $(seq 20); do ID="$(gh run list --workflow tests.yml --branch "$B" -L 1 --json databaseId -q '.[0].databaseId' 2>/dev/null)"; [ -n "$ID" ] && break; sleep 3; done
  if [ -z "$ID" ]; then git push -q origin --delete "$B"; echo "GITHUB: did not start"; return 71; fi; echo "GITHUB: run $ID"
  for _ in $(seq 100); do ST="$(gh run view "$ID" --json status -q .status 2>/dev/null)"; [ "$ST" = completed ] && break; sleep 10; done; [ "$ST" = completed ] || gh run cancel "$ID" >/dev/null 2>&1
  DIR="$( [ -d /d/Cache ] && echo /d/Cache/sculta-tests || echo /tmp/sculta-tests )/github"; rm -rf "$DIR"; mkdir -p "$DIR"; gh run download "$ID" -D "$(cygpath -m "$DIR" 2>/dev/null || echo "$DIR")" 2>&1 | tail -2; git push -q origin --delete "$B"
  gh run view "$ID" --json jobs -q '.jobs[]|"  \(.name): \(.conclusion), \(((.completed_at // .completedAt)|fromdate)-((.started_at // .startedAt)|fromdate)) s"' 2>/dev/null
  node tools/test/collect.mjs "$(WIN "$DIR")" "$H0" $ALL; local c=$?; [ $c = 90 ] || node tools/test/affected.mjs record "$(WIN "$SNAP")" "$(WIN "$DIR")" 0 $ALL; [ $c = 0 ] || { echo "logs: $DIR"; return $c; }
  [ "$(gh run view "$ID" --json conclusion -q .conclusion)" = success ] || { echo "GITHUB: the run itself was not a success"; return 1; }
  [ -n "$S" ] || node preview-src/stamp.mjs write "$H0" "$(echo $ALL | wc -w)"; }
web() {   # opens one terminal window per half of the set (claude --cloud needs a real window), so that no session needs more than 10 minutes. Only the owner answers "Trust this folder?", once.
  # The answer comes in the cloud sessions: read it there (ListAgents, then list_events). Both halves green: node preview-src/stamp.mjs write <game> 32, then delete the branch web/…
  command -v claude >/dev/null && command -v powershell >/dev/null || return 72; local B D k H0 P F; H0="$(HASH)"; B="web/$(date +%m%d-%H%M%S)-$H0"; branch "$B" || return 72; D=/d/Cache/web-tests; rm -rf "$D"; git clone -q --depth 1 --filter=blob:none --sparse -b "$B" "$(git remote get-url origin)" "$D" || return 72; echo "WEB: sent $B (game $H0)"
  for k in ${1:-1/2 2/2}; do P="Only run a test and report. Do exactly this and nothing else: 1) git fetch origin $B, then git checkout -f FETCH_HEAD   2) in ONE shell command with a timeout of 600000 ms: bash tools/test.sh full $k 2>&1 | tail -40   3) answer with the last 25 lines of its output, word for word. Do not fix, change, commit or push anything, do not read other files, do not try again when it fails."
    F="$D/.git/start-${k%/*}.ps1"; echo "Set-Location '$(cygpath -w "$D")'; claude --cloud '$P'; Start-Sleep 30" > "$F"; powershell -NoProfile -Command "Start-Process powershell -ArgumentList '-NoProfile','-ExecutionPolicy','Bypass','-File','$(cygpath -w "$F")'" || return 72; echo "WEB: window for part $k is open"; done; }
aws_run() { local r; r="$(rupees)"; [ $((r + 4)) -le $MAX_RS ] || { echo "AWS: Rs $r used this month, limit $MAX_RS: refused"; return 73; }; [ $((r + 4)) -le $ASK_RS ] || [ -n "${YES_OVER_50:-}" ] || { echo "AWS: Rs $r used this month. Ask the owner before going over Rs $ASK_RS, then YES_OVER_50=1"; return 73; }
  [ -f "${AWS_TESTS:=/d/Cache/sculta-204/aws/full.sh}" ] || { echo "AWS: only on the owner's laptop"; return 73; }; echo "AWS: Rs $r used so far this month"; H0="$(HASH)"; LEDGER="$LEDGER" bash "$AWS_TESTS" || return 1; [ "$(LIST | wc -w)" -ge $FEWEST ] || return 1; node tools/test/collect.mjs "$(cygpath -m "$(dirname "$AWS_TESTS")/logs")" "$H0" $(LIST) && node preview-src/stamp.mjs write "$H0" "$(LIST | wc -w)"; }
case "$WHAT" in
  run) [ -z "$REMOTE" ] || { cd "$CALLER"; timeout 600 bash -c "$*"; exit $?; }; exec node tools/test/laptop.mjs "$*" "$CALLER";;
  suites) [ $# -gt 0 ] || { echo "which suites? $(LIST)"; exit 2; }; if [ -n "$REMOTE" ]; then here "$@"; exit $?; fi; on_laptop "$@"; c=$?; [ $c = 75 ] || exit $c; github "$@";;
  changed) if [ "${1:-}" = why ]; then node tools/test/affected.mjs why; exit; fi; S="$(node tools/test/affected.mjs)" || exit 90; [ -n "$S" ] || { echo "nothing to test: every suite has passed on this game"; exit 0; }; node tools/test/affected.mjs why
    T="$(node -e "const t=JSON.parse(require('fs').readFileSync('tools/test/times.json'));console.log(process.argv.slice(1).reduce((a,s)=>a+(t[s]||40),0))" $S)"; if [ -n "$REMOTE" ]; then here $S; exit $?; fi   # (up to about 4 minutes of tests: on the laptop, costs nothing; more: GitHub)
    if [ "$T" -le 240 ]; then on_laptop $S; c=$?; [ $c = 75 ] || exit $c; fi; github $S;;
  full) if [ -n "$REMOTE" ]; then case "${1:-}" in [1-9]/[1-9]) here $(part "$1");; *) here;; esac; exit $?; fi; github; c=$?; [ $c -ge 70 ] && [ $c != 90 ] || exit $c; echo "GitHub not possible, next: Claude Code on the web"; web; c=$?; [ $c != 0 ] || { echo "started, NOT finished: read the answers in the two cloud sessions"; exit 74; }; echo "Web not possible. Last choice is AWS, it costs money: bash tools/test.sh aws"; exit $c;;
  github) github "$@";; web) web "$@";; aws) aws_run;;
  selfcheck) if TEST_ON_LAPTOP=1 node --test --test-concurrency=1 --test-reporter=spec tools/test/*.test.mjs; then echo "THE TOOL IS FINE: a red test comes from the game or its test"; else echo "TEST TOOL PROBLEM: repair tools/test first, results of games do not count until then"; exit 90; fi;;
  status) echo "GitHub tests: $(minutes) of $MAX_MIN minutes this month"; echo "AWS tests: about Rs $(rupees) of $MAX_RS this month (asks at $ASK_RS)"; node -e "const os=require('os'),n=()=>os.cpus().reduce((a,c)=>[a[0]+Object.values(c.times).reduce((x,y)=>x+y),a[1]+c.times.idle],[0,0]),a=n();setTimeout(()=>{const b=n();console.log('This computer: '+Math.round(100-(b[1]-a[1])/(b[0]-a[0])*100)+' % busy')},3000)";;
  *) sed -n '2,12p' "$0";;
esac
