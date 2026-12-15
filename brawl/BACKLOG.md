# Brawl Arena backlog
v0 (done): Showdown vs 3-9 bots, shrinking zone, crates → power cubes, bushes, super, WASD+mouse / dual-stick touch, shadows, day only.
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
