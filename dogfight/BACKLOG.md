# Dogfight: work loop (owner: "recursively: brainstorm → build → test → improve quality")

Rules (from the owner)
- New work goes to the PREVIEW Worker first: `./deploy-preview.sh` → https://depth-dogfight-preview.temp66081.workers.dev (red PREVIEW badge, noindex).
- The LIVE Worker (`./deploy-live.sh`, https://depth-dogfight.temp66081.workers.dev, linked from the Depth Arcade hub) is updated only when the owner says "launch".
- Free assets only (CC0 / CC-BY / MIT): OpenGameArt, Quaternius, Poly Haven, Freesound (CC0). Convert .blend with `pip install bpy` in a venv (works here). Record every asset in `public/CREDITS.txt`.
- Match Sculta's visual quality. Test every step in headless Chromium (swiftshader: no GPU, so judge relative speed only). No secrets in chat.

Done
- v1 live: AI practice, online rooms (relay DO), homing missiles, day/sunset/night + moon/stars, aerobatics (double-tap), gamepad, touch.
- preview: real CC0 jet models (Phantom-type + MiG-15) replacing the procedural jet.

Ideas / backlog (pick the next unchecked, build, test, deploy to preview, tick it)
- [ ] Engine / gun / missile / explosion sounds from real CC0 samples (OpenGameArt/Freesound) instead of the WebAudio synth
- [ ] Paint the jets: textures/decals per team (the GLBs are untextured grey); separate canopy material
- [ ] Wingtip vapour trails at high G; afterburner cone; damage smoke + fire from the engine; debris on death
- [ ] Better terrain look: Sculta's PBR textures (ambientCG CC0), snow line, more trees LOD, water foam
- [ ] Game modes: deathmatch (done), team deathmatch, "first to N kills" end screen + rematch
- [ ] Flares / chaff against missiles; missile warning tone; lock-on beep
- [ ] AI levels (Easy/Normal/Hard are only a response scale now); AI wingmen; difficulty tuning
- [ ] Controls: touch flick detection tuning, gyro option, sensitivity setting, invert saved in localStorage
- [ ] Online: server-side hit validation (anti-cheat), room list/invite QR (reuse Sculta's qrcode-generator), reconnect
- [ ] Performance: instanced trees LOD, particle cap on phones, resolution scale setting
- [ ] Tests: Playwright smoke test for menu → practice → fire → missile → maneuvers (like Sculta's tests/)
- [ ] Then: Brawl Arena (game 3), Carrom 3D, Road Rash-style bikes, Mutant Tactics

## Owner's reference screenshot (reference/target-look.png) = the look to aim for
Photoreal grey jet (twin afterburner flames, wingtip nav lights red/green), dramatic clouds, bright moon + stars, mountains + lake with moon reflection, HUD: radar left, stats box, scoreboard, BOOST/MISSILE/FIRE touch buttons.
(Owner currently wants DAY only: night is too dark. Keep SKIES_ON = ['day'] until told. When night returns: brighter ambient, moon-lit water.)
- [x] twin flames + red/green nav lights (preview)
- [x] phone layout: scoreboard no longer under the BOOST button on short screens
- [ ] textured/painted jets (the reference has panel lines, roundels, pylons/missiles under wings)
- [ ] water reflections of the sun/moon, richer clouds (layered, darker undersides), volumetric-looking light shafts (cheap)
- [ ] afterburner flame cones (not just glow) + heat shimmer
- [x] Jet paint: gunmetal grey (was bright team blue)
- [ ] Jet is still small/flat vs reference: needs textured F/A-18 style model, bigger in frame, afterburner cones
- [ ] Mountains too smooth/grey: rock texture + steeper ridges
- [ ] Water: reflections of sun/moon
- [x] Jets 40% bigger; darker layered rock colouring on steep slopes (still looks light under sun: needs real rock normal-map texture)
- [x] Sea glossier/deeper blue (no sun glint seen yet from this angle)
- [x] Procedural bump map on terrain (subtle from altitude; needs close-up check, real rock PBR still better)
- [x] Jet now light grey, less metal (sky reflection made it navy)
- [x] Afterburner flame cones (scale with speed/boost). Still to do: blue inner core, heat shimmer

## v2 — owner's reference UI (reference/target-ui.png) + owner's jet GLBs
- [x] Jets: owner's models (Hornet = twin-tail fighter, Spectre = stealth); pick in the menu, enemies fly the other one
- [x] World: mountains/land/trees removed (owner: sky only for now) — open sky, clouds above/below, sea as the floor
- [x] Menu shows the jet in the sky (showcase), not the terrain orbit
- [x] HUD like the reference: radar with N/E/S/W + sweep, HULL bar + event log (+HIT, TARGET LOCKED, MACHINE GUN DAMAGE), SCORE | timer | KILLS x/12, COMBO, heading arc, pitch ladder, speed (KTS) / altitude (FT) tapes, G meter, LOCK-ON box (name, DIST, 20MM CANNON LEAD), off-screen arrows with km
- [x] Controls like the reference: fixed STEER stick, FLARES (count), EVADE (barrel roll), BOOST (fuel ring), BRAKE, MISSILE (count, glows red when locked), FIRE (gatling spins), CAM, TGT SWITCH, PAUSE; press animations + cooldown sweeps; keyboard animates the same buttons
- [x] Flares decoy missiles; brake = tighter turns; 5:00 match, first to 12 kills; end screen with score/accuracy/best
- [ ] Next (owner decides): islands/terrain back? night sky? real engine sounds
