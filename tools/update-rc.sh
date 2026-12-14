#!/usr/bin/env bash
# Refreshes the release-candidate worktree from the dev branch: takes the game / test / asset files of the dev branch, then re-applies the SAFE defaults
# (Auto graphics = phone medium / computer high, phone pixel ratio <= 2). Then run `npm test` there, commit, push the branch `release-candidate`.
#   usage: tools/update-rc.sh /path/to/worktree-of-release-candidate [dev-branch]
set -euo pipefail
RC="${1:?usage: update-rc.sh <release-candidate worktree> [dev branch]}"; DEV="${2:-ccr-74ce5af6-qrvx8i}"
cd "$RC" && git checkout "$DEV" -- game.js world.js index.html audio.js spectators.js mp.js vendor assets tests tools server
sed -i "s/const AUTO_GFX = 'ultra';.*/const AUTO_GFX = mobile ? 'medium' : 'high';   \/\/ the safe automatic choice: phones medium, computers high (Ultra stays a manual choice in Settings)/" game.js
sed -i 's/const basePR = Math.min(devicePixelRatio, 3);.*/const basePR = Math.min(devicePixelRatio, mobile ? 2 : 3);   \/\/ phones: at most 2x (the frame-rate governor below lowers it further if needed)/' game.js
# trees cast shadows only on computers (a second pass over all trees is heavy on a phone)
sed -i 's/mesh.castShadow = true; mesh.frustumCulled = false; group.add(mesh);/mesh.castShadow = !mobile; mesh.frustumCulled = false; group.add(mesh);/' world.js
grep -n "const AUTO_GFX\|const basePR" game.js | cut -c1-120
