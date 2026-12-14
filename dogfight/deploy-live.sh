#!/bin/sh
# Deploys the current dogfight code to the LIVE Worker (depth-dogfight). Only after the preview was tested and the owner agreed.
set -e
cd "$(dirname "$0")"
node build.mjs && npx wrangler deploy
