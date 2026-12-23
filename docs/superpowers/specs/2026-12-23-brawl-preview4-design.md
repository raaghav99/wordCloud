# Brawl Arena, preview 4

Status: the owner gave a free hand on 2026-12-23 ("rebuild in whatever way", "make both brawl games good") and chose cartoon characters.

**Why.** Preview 3 looks and plays badly: capsule figures without animation, random obstacles, far camera, keyboard movement broken. Goal: a stranger picks a brawler and has fun within ten seconds, on a laptop and on a phone.

**What it is**
- Six brawlers, each with its own attack and super: Rowan (sword sweep / shield charge), Bruna (short wide burst / leap), Finn (long bolt / piercing bolt), Iris (throws over walls / storm that slows), Nyx (three knives / vanish), Mort (bouncing skull / calls a helper).
- Gem Grab, 3 v 3: hold 10 gems for 15 seconds. Last One Standing: 8 brawlers, the safe area shrinks, crates hold power cubes.
- Four designed maps with walls, crates, water (stops feet, not shots) and tall grass (hides you). Both sides get the same map, turned round.
- Bots that take cover, dodge, retreat to heal, protect a gem lead. Easy, Normal, Hard.
- KayKit characters (CC0), all on one skeleton: run, attack, hit, fall, cheer.

**Rules kept:** daylight only, no smoke puffs, no lens flare, no heavy full-screen effects, automatic graphics level, uncluttered screen, sounds judged by the owner, CC0 only.

**Approaches.** (1) Patch preview 3: the rules are mixed with drawing in one 741-line file, bots and online share it; every fix is slow and untestable. (2) Chosen: rules in a pure file (`sim.js`) that knows nothing of the screen; it can be tested in seconds and later run on the server for online play. (3) A game engine: a large download and a build step for nothing we need.

**Files** `maps.js`, `kits.js`, `sim.js`, `bots.js` (pure) · `actors.js`, `arena.js`, `fx.js`, `overlay.js`, `input.js`, `sound.js`, `ui.js`, `quality.js`, `game.js`.

**Done when:** pure tests pass (fair maps, every kit wins 35 to 65 % of bot matches, Hard beats Easy, no stuck bots); browser tests pass (keys, sticks, pause, both modes to the end, sizes); 60 fps on the laptop; at most 6 MB before the first match; memory flat over 20 matches.

**Not now:** online play (needs the owner's yes for Cloudflare), unlocks, coins, shops.
