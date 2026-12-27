# Sculta Racer: user stories and acceptance criteria

Read this before you change the game. It says what the owner wants, in rules that can be checked. The tests are named after the rules.

## How to work with this file
1. A wish or a bug report first becomes a rule here (what must happen, what must never happen, the edges). Then the test. Then the code.
2. A bug fix needs a test that **fails on the old version** and passes on the new one.
3. Test **combinations**, not only each rule in its ideal case. The bug of 2026-12-24 (after a crash every turn braked the car, 340 to 222 km/h) passed every test, because
   turns were only tested at top speed and damage only on a straight. `hunt205.test.mjs` now tries all combinations.
   Write the number of the rule into the name of the test (`it('DR9: …')`): `rules.mjs` refuses a rule whose suite does not name it, or whose suite is not in the regression set.
4. Before a release: the suites of the regression set below, on the exact files that go out, then the same check on the published page.
5. `[+]` works as wanted, `[-]` must not happen, `[~]` edge case. **GAP** = no test yet.

## The things that can combine
| Thing | Values |
|---|---|
| Mode | normal, realistic, No limit; alone, online |
| Speed | standing, slow, own top, above own top, 400+ km/h |
| Car | whole, engine 60 %, engine 10 %, one or two wheels gone, in the air, overheated |
| Ground | road, kerb, grass, sand, wet road, at the rail |
| Keys | gas, nothing, left, right, drift, nitro, brake, several at once, let go in the middle |
| Around | alone, beside a rival, rival in the air, rival out, friend with a weak net |
| Moment | countdown, first lap, last lap, after the finish, paused, tab in the background, page reloaded |
| Device | computer, phone upright, phone sideways, weak or hot processor, little memory |

## 1. Driving (DR)
*As a player I steer, and the car does what my keys say: easy, fast, never surprising.*
- DR1 `[-]` Nothing but the driver's key turns the car. No key, no turn: any speed, damage, ground, mode. *(hunt205, game202)*
- DR2 `[+]` Left and right are mirror images: same turn, same speed. *(hunt205)*
- DR3 `[-]` A turn with the gas held never brakes hard, whatever happened before (crash, damage, drift, nitro just ended). *(hunt205, nolimit205)*
- DR4 `[-]` No cliff: 20 km/h more at the start never gives a completely different speed two seconds later, and never less. A drift may: started faster it slides wider and ends up to 20 km/h slower. *(hunt205)*
- DR5 `[+]` Drift (Shift or X) slides and keeps most of the speed, to both sides. *(game202)*
- DR6 `[+]` Nitro is never slower than no nitro; gas is never slower than no gas; the brake always brakes. *(hunt205)*
- DR7 `[~]` Gas and brake together brake. *(game202)*
- DR8 `[-]` Never a number that is not a number, a flip at normal speed, or a hit without anything to hit. *(hunt205, monkey205)*
- DR9 `[+]` The rear lights are on while braking and while drifting, off again within half a second; friends see it too. *(lights205)*
- DR10 `[+]` The same keys give the same drive on every computer and screen, 20 to 144 pictures a second, also along and into a wall. *(fps205)*
- DR11 `[-]` Fast screens never see the car or a rival jump or stutter: from picture to picture everything moves evenly. *(fps205)*
- DR12 `[-]` The gas never goes off while its key is held: not after a short loss of the keyboard (another window, a Windows question) and a tap on the brake later, not after a pause. `[~]` Keyboard gone for more than 3 s: the gas goes off and the game says so. Key let go while the keyboard was away: a tap on the brake in the first 5 s ends the gas. *(game202)*
- DR13 `[-]` The kerb never brakes the car, however low it is set in the garage: with the gas held it is at most 15 km/h slower than on the road. `[~]` On the grass in Realistic a low car is slower than a high one, but not by more than a third. *(game202)*
- DR14 `[+]` Grass in a normal race with Normal driving costs 13 % of the speed every second with the gas held: 200, 174, 151, 132 km/h, and never less than 120 (speed left over from nitro fades on top of that, as on the road); from standing the car gets to 120. The earned top speed goes down by the same share, so a short slip costs little. `[-]` It is always slower than the road, also with nitro, and the brake still brakes. The rivals lose the same. `[~]` The same on slow and fast computers and for low cars. Realistic and No limit are as before. *(offroad205)*

## 2. Crashes and damage (CR)
*As a player I want crashes that look and sound big, but that do not ruin the race.*
- CR1 `[+]` Rail and rivals: dents, parts fly off, engine loses power, the car stays inside the rail. *(game202)*
- CR2 `[~]` Normal race: engine never below 60 %, and the car still reaches 155 km/h with a wheel gone. *(game202)*
- CR3 `[+]` A new race starts with whole cars, a whole wall and all rivals. *(wild205, ko205)*
- CR4 `[-]` A damaged car is never faster than a whole one. *(hunt205)*
- CR5 `[+]` Driving into a rival from behind is a crash at every speed, also a little to the side and also on a slow computer (20 pictures a second). `[-]` It never slips through or past. *(ram205)*
- CR6 `[+]` **A rival you hit is in trouble for a while:** it slides, smokes, swings left and right, is slower and gets its speed back little by little. A hard hit (50 km/h faster) costs it 4 to 10 seconds, a light touch less than 3. Then it races as before. `[-]` Rivals that touch each other do not get this: the race stays as fast as it was. *(hit205)*

## 3. No limit (NL)
*As a player I want a mode without a top speed, where everything is over the top.* Alone only, never online. A normal race must not change because of it.
- NL1 `[+]` Your top rises about 1 km/h every 2 s while you hold it; nitro raises it by three quarters of what it added. *(nolimit205)*
- NL12 `[+]` Below your top, nitro brings you back to it at once: about half a second from any speed, also in a turn, on dirt and with a damaged engine. `[-]` It stops exactly at your top (from there on NL1), so slowing down and pressing nitro never earns extra top speed. `[~]` No nitro left, the brake held or a drift: no jump. In a normal race nitro is unchanged. *(nos205)*
- NL2 `[-]` No drift, turn, brake or crash takes the top away; they only cost time. A drift costs 25 km/h at most. *(nolimit205, hunt205)*
- NL3 `[+]` Damage does not weaken the acceleration or the nitro. It only makes the top rise more slowly. *(nolimit205)*
- NL4 `[+]` The engine can go down to 10 %, not lower, also after many crashes or a wrong gear. *(ko205)*
- NL5 `[+]` Dirt and grass cost almost no speed (about 10 km/h per second at 300 km/h); the dust stays. The top does not rise there. *(ko205)* `[-]` In a normal race grass still slows the car. *(ko205)*
- NL6 `[+]` From 400 km/h on the car is on fire. `[~]` 399: no fire. *(wild205)*
- NL7 `[+]` **Knock-out:** driving into a rival at 400 km/h or more throws it out of the stadium, burning, with parts flying off and an explosion far away. It is out for the rest of the race. *(ko205)*
- NL8 `[+]` You lose little: 8 % engine at most and almost no speed. *(ko205)*
- NL9 `[~]` Below 400 a hit is a normal crash. *(wild205)*
- NL13 `[+]` **You can be knocked out too:** a rival at 400 km/h or more that drives into you throws you out, whatever your own speed: your car flies, burns and bursts, then the result says Knocked out. Who drives into whom decides, not who is faster. `[~]` Place: behind everybody still driving, ahead of those who went out before you. No best time, no win. The next race starts whole. `[-]` Not within 2 s after "Back on track", and never by a rival below 400. *(ko205)*
- NL14 `[+]` **Last one standing:** all rivals out: the race stops after the last explosion and you have won. `[~]` It counts as a win, but its time is not a best time. A rival that has already finished: the race goes on to the line. *(ko205)*
- NL15 `[+]` No limit looks dangerous before you start it: fire comes out of its button, moving warning tape on it and on its track screen, and the countdown says the rule in one line. `[-]` None of it in a normal race. The fire is never in the way of a tap, never hides the words, and stops when the menu is closed. `[~]` A device set to less motion: one still picture. *(ko205)*
- NL10 `[~]` A rival that is out: marked OUT in the list and the result, behind everybody who still drives; not on the small map; cannot be hit, heard or overtaken; the race and the lap choice go on until all are out (NL14). Who goes out later is placed higher. After a page reload it is still out. *(ko205)*
- NL11 `[-]` None of this in a normal race or online. *(ko205)*

## 4. A race (RA)
- RA1 `[+]` Choose track, laps and car, then start; the countdown waits for the loading screen. *(start205, ui202)*
- RA2 `[+]` The chosen number of laps ends the race, with place, time and best lap. *(game202, ui202)*
- RA3 `[~]` Laps can go up during a race, never below what somebody has driven. *(race205)*
- RA4 `[~]` Reload the page: the same race waits, paused: lap, place, engine, top speed, rivals. *(resume205)*
- RA5 `[-]` Pausing, menus, changing tracks or cars over and over never lose the race, raise an error or pile up memory. *(monkey205, places, weather205)*

## 5. Online with friends (ON)
- ON1 `[+]` Make a room, send the link, friends type only a name, race together. *(mp-matrix, ui202)*
- ON2 `[~]` Connection lost, page reloaded, other browser: back in the same race at the same place. *(mp-room2, mp-matrix)*
- ON3 `[~]` Somebody finishes or leaves: the race goes on for the others. *(mp-room2)*
- ON4 `[-]` A friend's car is never more than about 5 m from where it really is at 160 km/h. *(netlive.cjs, by hand)*
- ON6 `[+]` **Ready:** everybody presses Ready, the host presses Start last. The race starts only when every connected player is ready. `[-]` It never starts without somebody, and never by itself. `[~]` Who leaves or loses the connection does not hold the others up; who comes in while the start waits is asked too; after a race everybody presses Ready again. *(mp-room3, ready205)*
- ON7 `[+]` **The friendly note:** the host presses Start and somebody is not ready: that player gets a note with a Ready button, wherever they are (room, garage, settings). `[-]` Never twice within a minute to the same player, also after a reconnect. The host reads who was asked, or who knows already and when they can be asked again. The second note says that everyone is waiting. *(mp-room3, ready205)*
- ON8 `[-]` **Garage:** the race never starts while somebody is in the garage, no car drives without its driver. Going in takes Ready back, coming out gives it back. `[~]` Going in at the very moment of the start stops the start. A race that starts all the same (back after a reload) closes the garage and keeps the chosen car. *(mp-room3, ready205)*
- ON9 `[+]` **The fast line:** car reports go straight from player to player when the network allows it, and always through the room too; the first to arrive counts. `[-]` Blocked, slow or lost, it never delays a start, never shows a message and never stops a race. `[-]` Nobody sees another player's address unless both games may use a direct line (ON11), and a report counts only for the player it came from. *(fast205, mp-room3)*
- ON11 `[+]` **The best connection, found by itself:** no switch and no question. While friends gather in the room the game says "Checking for the best connection…" (8 seconds at most, usually about 3) and then which way it found. For each two players it tries a line from device to device, free and without a server; each report counts from whichever way brings it first. `[-]` Nobody waits for the check: Ready and Start work all the time. `[-]` Nothing is opened to a game that did not say it may (older versions). `[~]` No direct way, line lost, page reloaded, or all fast lines switched off on the server: the room carries on alone. *(fast205)*
- ON12 `[+]` **Dead reckoning:** between two messages a friend's car drives on, along its bend, at its last speed. `[-]` On a good network it is never more than about 1 m off in bends, with nitro, braking or at the wall (95% of the pictures), it never stands or drives backwards while the friend drives, and never goes into the guard rail. `[-]` No stop and go: gaps up to 0.5 s are not seen. `[~]` Longer silence: it rolls out evenly and stands after 2 seconds; when the friend is heard again it catches up, without a jump. `[~]` Put back on the track, or this device hung for a moment: the car is there at once, no gliding. `[~]` Slow or fast screens (20 to 144 pictures a second), menus open, another tab: the same. *(dead205, edge205; any network: edge.mjs)*
- ON13 `[+]` **A bump is felt by both**, at the same moment and equally hard: whoever feels it tells the other game at once, over both ways; the friend's car reacts on your screen immediately, not with its next message. `[-]` One bump is felt once (it was felt again in every picture, almost twice as hard; and a third harder when the other game told of it first), never from a car that is not next to you, never harder than 45 m/s, never from another race. `[-]` The friend's car does not stop or jump back after it. *(bump205, mp-client MP-12, fast205)*
- ON14 `[+]` **Slow network:** a ping over 200 ms for some seconds (or an answer more than 1.2 s overdue): "Slow network detected" with the number, in the room and in the race; when it is a friend's network, their name instead. `[-]` At most once a minute and three times in a race; never when all friends are on a good direct line; never because of one slow answer. `[+]` The log then says for every race how the network was and whose fault each jump was: my network, the friend's, my device, or the game. `[-]` No names, no room codes, no addresses in the log. *(netslow205, events)*
- ON16 `[+]` **Remove a player:** the host taps the cross behind a name, then "Remove?": that player is out, is told why, and cannot come back into this room under another name. `[-]` Nobody but the host sees the cross; one tap alone removes nobody; the cross is only there when the room server knows how to do it; the mark that keeps somebody out is a different one in every room. *(remove205)*
- ON17 `[-]` **A room keeps no names for long:** one day after the last player has gone, names, results and keys of the room are deleted. `[~]` Used again before that: nothing is lost, and the day starts anew. The code works afterwards as a new room. *(forget)*
- ON10 `[~]` The door in Delhi (pages.dev) does not answer: the game takes the other one by itself. *(ready205)*
- ON15 `[~]` **A late start message:** the moment of GO reaches one player 0.15 s late (bad Wi-Fi, mobile data) and there is no fast line: both still see each other in the right place, not metres ahead or behind. A friend with an older version of the game: as before. *(edge205)*
- ON5 `[~]` 8 players race, the 9th gets a clear message. *(full8.cjs, by hand)*

## 6. Smooth and good looking (SM)
- SM1 `[+]` Weak or hot processor: the game leaves scenery out within seconds and brings it back later. Car, road, rails and rivals always stay. *(smooth205)* `[-]` It never happens on a computer that keeps up, and it never flips back and forth.
- SM7 `[+]` **A phone that is a little too slow, or gets hot:** also a light stutter (55 instead of 60 pictures a second, or one picture in ten late) makes the picture a little less sharp within about 5 seconds, until it runs evenly. The next race starts with what worked in the last one, so it does not stutter at the start; with room to spare it gets sharper again. `[-]` Nothing changes on a device that keeps up, and a screen that simply shows 50 pictures a second is left as it is. *(smooth205)*
- SM8 `[+]` **The very first race on a device is smooth too:** while the loading bar is still there the game draws some pictures, times the graphics chip and begins with the sharpness it can hold. `[-]` Only when nothing is known about the device yet, never longer than about a second, and a chip that keeps up starts with everything. *(smooth205)*
- SM9 `[+]` **App:** the car on the home screen turns more and more slowly and stands still 20 seconds after the last touch; then nothing is drawn. Any touch wakes it at once. *(smooth205; on the phone by hand)*
- SM10 `[-]` The distance boards never show mirrored numbers: from behind they are plain. *(smooth205)*
- SM11 `[-]` The car in the garage and on the app's home screen is never blurry: there it is always drawn at full sharpness, whatever the races on this device need. *(smooth205)*
- SM2 `[-]` Shadows never flicker: they are drawn in every picture. *(race205)*
- SM3 `[-]` Nothing piles up: shapes, pictures, sounds, also after 50 track changes. *(places, weather205, wildsound205)*
- SM5 `[-]` Nothing piles up while driving in real time: memory, sounds, page elements. *(tools/leak.cjs by hand; tests run faster than sound, there it does pile up)*
- SM6 `[+]` **Tyre smoke goes over and around cars:** a car that drives into the smoke of another one parts it: over the bonnet and the roof, or past the sides. `[-]` No puff stands inside a car. `[+]` A rival that slides makes smoke and skid marks too, so you see it from behind. *(hit205)*
- SM4 `[+]` The first start freezes less than 3 s on a normal computer. *(boot205; time by hand)*

## 7. Screens and controls (UI)
- UI1 `[+]` Every button is on the screen, not over another one, on computer, upright and sideways phone. *(start205, wild205)*
- UI4 `[-]` No page of the game is mangled: at twelve sizes (computers, Android phones upright and sideways, tablet) no button is outside, covered, on top of another one or has its text cut off. *(screens205; pictures to look at: tools/screens.cjs)*
- UI2 `[+]` Own keys can be chosen and are kept. Fixed keys are refused. *(ui202)*
- UI5 `[+]` Phone buttons: left and right under the left thumb, drift, nitro, brake and gas under the right one, also with automatic gas. Other places only when the player chooses them. `[-]` A miss beside a button never steers. *(wild205)*
- UI6 `[+]` **Car health** is seen at a glance: a car and a bar, large enough on a phone, green, yellow, red; it jumps when you are hit. `[~]` Whole car: full and quiet; the weakest an engine can get in this mode: almost empty. *(health205)*
- UI7 `[+]` The loading screens say what is loading ("Cars are loading", "Tracks are loading"), no counting. *(health205)*
- UI9 `[+]` The phone's driving buttons are told apart by picture and word, not only by colour, and can be read on any ground (sand, snow, night): the picture has at least 3:1 and the word 4.5:1 contrast. The ring round Nitro is the tank. A pressed button is filled with its colour. `[-]` The look never moves or shrinks a button. `[~]` Tank empty: the nitro button is dim, but still there. *(buttons205)*
- UI3 `[-]` No screen without a way back. *(wild205, monkey205)*
- UI8 `[~]` The live page may be found by search engines and shows title, sentence and picture when its link is shared. `[-]` A preview never is. *(livehead)*
- UI11 `[+]` **Bug or idea:** a page in the settings with one text box. Sent with the game's own facts (version, track, car); our answer (fixed, not a bug, planned, a sentence) appears on the same page later. `[~]` No connection: the text stays, the game says so. `[-]` Never a name or an address; the text of a player is never page code; at most 5 reports in ten minutes from one place; the game and the rooms do not depend on it. *(desk205)*
- UI10 `[+]` **Counting players:** every note to our server says on how many different days this browser has played (1 = new) and is marked `test` when it comes from a test program or a device opened once with `?mine=1`. `[-]` Never a name, an address or a number that follows a person; with blocked storage the game runs as always and the note simply says less. *(who205)*

## Regression set before a release
Preview: `bash tools/test.sh changed` (only the suites that look at what was changed; `tools/TESTING.md`). Live: once `bash tools/test.sh full` as well. When `node preview-src/stamp.mjs check` says "tested", `tools/publish205.sh "what is new"` publishes preview 205 (it refuses anything else).

Driving: `hunt205 fps205 ram205 hit205 nolimit205 nos205 ko205 game202 wild205`. Race: `start205 race205 resume205 monkey205`. Looks: `lights205 weather205 places health205 smooth205`. Notes and reports: `who205 desk205`. Online: `mp-room2 mp-room3 mp-client dead205 ready205 fast205 remove205 forget`, then `tools/mp-matrix.cjs … race,reload` on the published page.
