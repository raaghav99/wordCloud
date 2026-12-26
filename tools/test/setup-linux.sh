#!/usr/bin/env bash
# a fresh Linux machine (GitHub, Claude Code on the web): the browser and the tools of the tests, same versions as on the laptop
set -eo pipefail; T="${TEST_TOOLS:-/tmp/test-tools}"; mkdir -p "$T"; cd "$T"
# Claude Code on the web brings an older node: the version of the laptop goes next to the tools (run-linux.sh finds it there)
case "$(node -v)" in v26.*) ;; *) [ -x node26/bin/node ] || { mkdir -p node26; curl -fsSL https://nodejs.org/dist/v26.13.1/node-v26.13.1-linux-x64.tar.xz | tar -xJ --strip-components=1 -C node26; }; export PATH="$T/node26/bin:$PATH";; esac
[ -f package.json ] || echo '{"private":true}' > package.json
[ -d node_modules/playwright ] && [ -d node_modules/wrangler ] || npm i --no-audit --no-fund playwright@1.66.1 wrangler@4.176.2 typescript@6.0.3 2>&1 | tail -2
# (no download allowed there: the Chrome of the machine does it)
if ! npx playwright install --with-deps chromium > pw.txt 2>&1; then tail -3 pw.txt; C="${CHROME_PATH:-$(command -v google-chrome || command -v chromium || true)}"; [ -x "$C" ] || { echo 'no browser on this machine'; exit 1; }; echo "$C" > browser.txt; echo "browser: $("$C" --version)"; fi
# one and the same font for the game on every machine: images differ, and a wider one cuts texts that fit on real phones
mkdir -p ~/.config/fontconfig; cat > ~/.config/fontconfig/fonts.conf <<'XML'
<?xml version="1.0"?><!DOCTYPE fontconfig SYSTEM "fonts.dtd"><fontconfig>
<match target="pattern"><test name="family" qual="any"><string>system-ui</string></test><edit name="family" mode="assign" binding="strong"><string>Liberation Sans</string></edit></match>
<match target="pattern"><test name="family" qual="any"><string>sans-serif</string></test><edit name="family" mode="prepend" binding="strong"><string>Liberation Sans</string></edit></match></fontconfig>
XML
fc-cache -f >/dev/null 2>&1 || true; echo "font: $(fc-match system-ui)"; echo "ready: node $(node -v), $(nproc) cores, $(free -g | awk '/Mem/{print $2}') GB"
