#!/bin/sh
# Deploys the CURRENT dogfight code as the hidden preview Worker (https://depth-dogfight-preview.<subdomain>.workers.dev).
# The live game (depth-dogfight) is only updated with ./deploy-live.sh after the owner's OK.
set -e
cd "$(dirname "$0")"
PREVIEW=1 node build.mjs && npx wrangler deploy --name depth-dogfight-preview
