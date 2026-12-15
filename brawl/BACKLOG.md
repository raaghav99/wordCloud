# Brawl Arena backlog
v0 (done): Showdown vs 3-9 bots, shrinking zone, crates → power cubes, bushes, super, WASD+mouse / dual-stick touch, shadows, day only.
v1 (2026-12-15, owner: "hard is fine, but how to play is unclear; phone must be as good as keyboard+mouse; fine-tune UI"):
- Fixed: holding fire emptied all 3 shots in 3 frames (now 0.3 s between shots); touch fired the moment the right stick was touched; touchscreen laptops lost the mouse; stale end-game timer could end a new match; dead `hp` regen line.
- Phone: floating sticks (left half = move, right half = drag to aim + aim line, lift = shoot, tap = auto-aim nearest enemy), SUPER button fills like a ring, tap = auto-aim or drag to aim.
- UI: How to play (English/हिंदी, auto on first PLAY), pause menu (Esc / ⏸, auto-pause on tab switch), end screen with stats + best rank, striped storm on the ground + warning + red vignette, minimap, damage numbers, ammo reload fill, desktop HP/super bar.
- Gameplay: HP heals after 3 s without hits/shots; shooting reveals you in a bush for 0.9 s; low-HP bots back off.
- Tests: arcade-hub/tests/games.test.mjs (`npm run test:arcade`).
v1.1 (owner: "still tricky, movement not swift, laptop lagged; needs a demo for phone and laptop"): PRACTICE mode (6 guided steps, phone or mouse wording, EN/HI, arrow + finger hints), speed 6.2 → 7.4, mouse aim assist (~13°), adaptive resolution (?gfx=low|high|auto) against laptop lag, puff cap.
- [ ] PEAK look: real character models (CC0 GLB, e.g. Kenney Blocky Characters in Sculta's assets/people, or bpy-made), toon outline shader, animated attack/hit/death, water + props, better bullets/FX, nicer UI (Brawl-Stars-like HUD)
- [ ] Brawler choice (several kits: shotgun, sniper, thrower), per-kit super
- [ ] Sound: real CC0 SFX (OpenGameArt "100 CC0 SFX") instead of synth
- [ ] Online rooms (Durable Object relay like Dogfight's room.js) + 3v3 modes (gem grab) — Cloudflare only when needed
- [ ] Tests: Playwright (menu→play→bots fight→win/lose screen), regression tests for every fixed bug
- [ ] Bot AI: use bushes, dodge bullets, retreat when low HP, target crates smarter
- [ ] Phone performance: shadow map size / pixel ratio by `?gfx=`
- [x] Camera closer (brawlers bigger)
- [ ] Brawlers still simple capsules: real character GLB + outline
- [ ] Ground is flat checker lawn: add flowers/props, water outside the ring
- [x] Flowers on lawn
- [x] Toon outline on brawlers (inverted hull). Real GLB characters still open: only Kenney crowd body (6 boxes) found in repo, too crude.

## v1.2 (phone)
- [x] Fixed joysticks: touch must start on the stick, origin stays at its home
- [x] Screen-correct aim (no "curved" shots from the tilted camera), faster bullets, assist on drag shots
- [x] Phone performance: pixel ratio 1.25, smaller shadows, governor clamps long frames, sound throttle
- [ ] Brawler / weapon choice

## v1.3 (owner: aim stick = shoot stick)
- [x] Right joystick has 2 concentric circles: inside = aim only (white line), knob touching the outer red FIRE circle = keeps shooting (red line); pull back in = stop. No tap / release shot.
- [x] 6 shots (was 3), reload 1.0 s per shot (was 1.15); joysticks bigger

## v1.4 hang / leak fix (found by a 3.5-min real-time soak: arcade-hub/tests/brawl-soak.cjs)
- [x] GPU geometry leak: every match made ~50 new brawler geometries that were never freed (62 → 446 after 7 matches). Now shared + per-match materials disposed: flat at 20.
- [x] Smoke puffs made + disposed a material each: the shader was deleted and recompiled again and again (stall). Now a fixed pool of 140 sprites.
- [x] HUD rewrote innerHTML / text / styles every frame (~4700 layouts in 200 s, thousands of DOM nodes/s). Now only on change (~200 layouts).
- [x] Storm damage spawned smoke + a damage number + sound every frame; now every 0.4 s with the summed damage.

## v1.5 (2026-12-15)
- Touch auto-aim: an enemy within ~26° of the right stick's direction gets the aim (the aim line snaps to it). Mouse keeps the small 13° assist.
- A shot that misses everyone (no brawler, no crate) comes back to you; hits and super shots do not.
- Frame-stall recorder (>0.7 s) in the red error strip + ba-errlog; quality governor no longer see-saws.
- Owner's phone showed "Stall 1626ms, nobody near, 0 bullets, 0 puffs, pr 1": not combat. Phones now keep a fixed 1x resolution (no mid-game canvas re-allocation); the stall report now splits the time into logic / 3D / HUD and says when the resolution last changed.
- **THE HANG, found (v14):** owner noticed it always hit at Shelly's spawn. The dashed storm circle on the HUD canvas: with the player near z -8.6 a circle point sits at the camera plane and projects millions of px away (measured 6.9e7 px, ~10^5+ dashes per frame) -> phone freeze / crash. Now points behind/too close to the camera or far off screen are skipped. Regression test added.

## v2.0 ONLINE (2026-12-15) — owner: "make the brawl arena multiplayer, use Sculta's multiplayer"
- Server: `brawl/room.js` (Durable Object BrawlRoom) + `brawl/worker.js`, Worker **depth-brawl** (https://depth-brawl.temp66081.workers.dev, deploy: `cd brawl && npx wrangler deploy -c wrangler.jsonc`). Same design as Sculta's RaceRoom (Sculta's own server is untouched): lobby, first player = host, host starts, token-bucket flood limit, name cleaning, seat key to re-join, teleport check.
- Every brawler has one owner client (you own yours; the host owns the bots, and a new host takes them over if the host leaves). The map comes from the room's seed. Shots are sent as origin + angles; the SHOOTER's screen decides a hit (others are seen ~0.1 s late) and the victim's owner applies the HP. Crate hits from the shooter; power cubes: first claim at the room wins. The room ends the match when one is left.
- Client: menu "PLAY ONLINE": create room (5-letter code) / join code / invite link `?room=CODE`; lobby with players + bots (0–8) + START; online the pause menu does not stop the match. `?server=host:port` points at a local `wrangler dev`.
- Tests: `arcade-hub/tests/brawl-online.cjs`, `brawl-online-host.cjs` (two browsers through `wrangler dev`, manual).
- Ideas next: re-join a running match after a drop; ping display; team mode (2v2); emotes; host chooses map size.
- v2.1: re-join a running match: a dropped brawler waits 25 s (room alarm, then knocked out); heartbeat (no answer 7 s = reconnect at once, the browser can take minutes to notice); a short drop just carries on, a reloaded page rebuilds the match from the room (seed, crate hits, knock-outs, taken cubes, last positions). Online match clock = real time from the room's start (slow phones kept a slower clock = storm in a different place). Ping (📶 ms) in the top bar. Bots get colours no player has. Test: `arcade-hub/tests/brawl-online-rejoin.cjs`.
