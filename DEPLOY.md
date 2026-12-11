# Deploying Sculta Racer to Cloudflare

This page explains how the game is deployed to Cloudflare Workers, and how the
online multiplayer server runs. The game itself is plain static files; there is
no bundler for the browser code.

## What gets deployed

- **Static game files** (`index.html`, `game.js`, `world.js`, `audio.js`, `mp.js`,
  `vendor/`, `assets/`), bundled into the Worker itself.
- **Multiplayer server** (`server/`): one Durable Object per room code, reached at
  `/room/<CODE>` over WebSocket.

Two Wrangler configs exist on purpose:

| File | Used for |
| --- | --- |
| `wrangler.deploy.jsonc` | Production deploy (`npm run deploy`). Static files are bundled into the Worker. |
| `wrangler.jsonc` | Local development (`npx wrangler dev`). Static files are served through the `ASSETS` binding. |

Why the bundling step exists: uploading assets as a separate step failed in the
build environment with a `401 Unauthorized` on `/workers/assets/upload`. Bundling
everything into the Worker avoids that upload step.

## Files involved

- `server/build-static.mjs`: reads the repo root (skipping anything in
  `.assetsignore`) and writes `server/static.gen.js`. The generated file is
  git-ignored.
- `server/deploy.js`: production entry point. Serves the bundled files and hands
  `/room/...` to the Durable Object.
- `server/worker.js`: shared request routing (used by local dev and by deploy).
- `server/room.js`: the `RaceRoom` Durable Object (lobby, race, results).
- `.assetsignore`: files that must never be deployed (tests, server code, node
  modules, git files, docs).

## One-time setup

1. Install dependencies:

   ```bash
   npm install
   ```

2. Create a Cloudflare API token with permission to edit Workers scripts and
   Durable Objects for your account. Keep it secret: do not commit it, and do not
   paste it into chat or into a repo file.

3. Find your account ID in the Cloudflare dashboard (right-hand side of the
   Workers & Pages overview page).

## Deploy

Set the two environment variables for the current shell, then run the deploy script:

```bash
export CLOUDFLARE_API_TOKEN=<your-token>
export CLOUDFLARE_ACCOUNT_ID=<your-account-id>
npm run deploy
```

`npm run deploy` does two things:

1. `node server/build-static.mjs`: regenerates `server/static.gen.js` from the
   current files. Run it again after every change to the game files.
2. `wrangler deploy -c wrangler.deploy.jsonc`: uploads the Worker, including the
   bundled game and the Durable Object class.

On success, Wrangler prints the public URL, in this form:

```
https://sculta-racer.<your-subdomain>.workers.dev
```

Check it after each deploy:

- The page loads and shows the start menu.
- `Online` → create a room → the room code appears.
- Open the same room in a second browser and join it with the code.

## Local testing before a deploy

```bash
npm test                      # full regression suite (needs a Chromium with Playwright)
npx wrangler dev -c wrangler.jsonc --ip 127.0.0.1 --port 8787
```

Then open `http://127.0.0.1:8787/`. `wrangler dev` serves the files directly and
runs the Durable Object locally, so online play works there too.

## Config notes

- `wrangler.deploy.jsonc` declares the `RACE_ROOM` Durable Object binding and a
  `new_sqlite_classes` migration for `RaceRoom`. Do not rename the class without
  adding a new migration tag.
- `compatibility_date` is set in the config; change it only on purpose.
- Observability logs are enabled.

## GitHub Pages (static copy)

The game is also published on GitHub Pages from the `main` branch. Pages can only
serve the static files: it has no WebSocket server, so online play is not
available there. The Online buttons on the Pages copy send players to the
Cloudflare URL instead. The Pages copy and the Cloudflare deploy are updated
separately: pushing to `main` updates Pages; `npm run deploy` updates Cloudflare.

## Automatic deploys (not set up yet)

To deploy on every push to `main`, add a GitHub Actions workflow that runs
`npm ci && npm run deploy`, with these repository secrets:

- `CF_API_TOKEN`: the Cloudflare API token.
- `CF_ACCOUNT_ID`: the Cloudflare account ID.

The workflow file is not in the repo yet.

## Troubleshooting

| Symptom | Likely cause |
| --- | --- |
| `401 Unauthorized` during deploy | Token missing, expired, or lacking Workers permissions. |
| Page loads but Online says the server is unreachable | Opened on GitHub Pages or a plain static host. Use the Cloudflare URL. |
| Old game version still shows | Run `node server/build-static.mjs` again before `wrangler deploy`, and hard-reload the browser. |
| Room code not found after a redeploy | Rooms live in Durable Object storage. A new deploy does not delete them, but a room with no players is reset automatically. |
