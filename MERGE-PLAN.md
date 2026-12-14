# Merge plan: from the experimental build (dev branch / /preview5/) to the real game

Status of the work (2026-12-14): the real game (root of `main`, version 55) has only bug fixes. Everything below lives on the dev branch
`ccr-74ce5af6-qrvx8i` and is visible at https://sculta-racer.temp66081.workers.dev/preview5/ (hidden: not linked, `noindex`).
Older candidates: /preview2/ (max graphics + HUD v2), /preview4/ (+ photo textures). Dev tests: 185/185.

## Ready-made release candidate
* Branch **`release-candidate`** (on GitHub) = the real game (v55) + all the improvements below, with the SAFE automatic graphics choice (phone = Medium, computer = High; Ultra only if chosen in Settings; phone pixel ratio <= 2). Tests: 185/185.
* Live test copy of exactly that build: https://sculta-racer.temp66081.workers.dev/preview6/ (hidden). /preview5/ is the same code with Auto = Ultra everywhere (for your laptop).
* To go live after you are happy with /preview6/: `git checkout main && git merge release-candidate`, then `npm run deploy`, then check the site and push `main`.

## What is in the experimental build (each item can be merged on its own)
| # | Feature | Files | Phone cost | Risk | Recommendation |
|---|---|---|---|---|---|
| 1 | Graphics levels Low / Medium / High / Ultra + Settings switch (`?gfx=` overrides). Post-processing: soft glow, ambient occlusion, colour grade, MSAA, god rays + radial motion blur (Ultra), 4096 shadows (Ultra), dust motes (Ultra) | game.js (top), index.html (Settings row), `vendor/postprocessing`, `vendor/shaders`, `vendor/math` | Medium: light. High: heavy. Ultra: very heavy | Effects fail -> automatic fallback to the plain render (tested); GPU context loss handled; passes are disposed (leak test) | Merge, but set `AUTO_GFX` to `mobile ? 'medium' : 'high'` (it is `'ultra'` in the experiment) and keep the frame-rate governor on phones |
| 2 | HUD v2: glass panel, big position, live timing tower, speed ring | index.html (CSS), game.js `updateHud`, `liveBoard` | Light | Low (tests updated) | Merge |
| 3 | Closer chase camera + side swing in slides + finish-line orbit | game.js `updateCamera` | None | Feel: check on a phone | Merge |
| 4 | Slipstream (local races only): +7 % top speed / +25 % pull right behind a rival, "SLIPSTREAM" pill | game.js `updateDraft`, index.html | None | Gameplay change: AI-race times shift slightly; not active online (server speed limits) | Merge if you like the feel |
| 5 | Better crash sound (layered) | audio.js | None | Subjective (could not be listened to here) | Listen first |
| 6 | Smoke / dust / rain-spray particles (bigger pools, puffy shader), 1400 darker skid marks | game.js | Light-medium | Low | Merge |
| 7 | Worn road (rubber lines, patches, dusty edges), dirt verge, ground detail, tree wind + shadows, sun disc | world.js | Light | Low | Merge |
| 8 | Photo textures (ambientCG CC0): asphalt, grass, soil, gravel (+ normal / roughness maps) | `assets/valley/pbr/*` (3 MB), world.js | Medium (bigger textures) | Licence is CC0 (note in the folder) | Merge; maybe halve the JPEG sizes |
| 9 | Weather: Clear / Sunset / Rain (☰ list, `?weather=`), headlights on, rain spray | world.js, game.js | Rain: medium (2200 streaks) | Offline only (not changed mid-race online) | Merge |
| 10 | Garage: explanations fold away (tap a title), clear-coat car paint | index.html, game.js | None | Low | Merge |

## How to merge safely (suggested order)
1. Merge item 1 (graphics levels) first with `AUTO_GFX` conservative; ship; watch phone reports.
2. Then 2, 3, 6, 7 together (visual polish, low risk).
3. Then 8 and 9 (assets / weather).
4. 4 and 5 last (gameplay / sound feel).
For each step: copy the code from the dev branch (`git diff 8aeb958 ccr-74ce5af6-qrvx8i -- <files>`), run `npm test` (all must pass), deploy with `npm run deploy`, check https://sculta-racer.temp66081.workers.dev, push `main`.

## Known limits
* Ultra renders at the full device pixel ratio with 8x MSAA: a phone will get hot and lag. That is why Auto must not pick Ultra on phones.
* The sound change and the phone frame rate could not be judged in this cloud session (no speakers / no phone): please test on your phone.
* Cloudflare refuses a deploy if the gzipped source map is over 15 MiB: `wrangler.deploy.jsonc` has `upload_source_maps: false`; a preview with new assets adds about 7 MB to the bundle.

## Measured cost (software renderer, one frame incl. the shadow pass)
| Scene | Draw calls | Triangles |
|---|---|---|
| Green Valley, phone, Medium | ~206 | ~356 k |
| Eifel Ring, phone, Medium | ~126 | ~254 k |
| Eifel Ring, computer, High | ~247 | ~737 k |
The release candidate lets trees cast shadows only on computers (a second pass over all trees is heavy on a phone). If a phone still stutters: set Graphics to Low in Settings, or lower `th.treesNear` counts in world.js.
