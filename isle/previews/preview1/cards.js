// The cards. c = energy, n = how many, hp, dmg, hit = seconds per blow, r = reach, sp = speed, area = radius of the blow, air = flies, up = can hit flyers, b = goes only for buildings.
// good / bad: what the player reads. look = figure, size, tint. Every card must have both a strength and a weakness.
export const CARDS = {
  titan: { name: 'Titan', c: 5, hp: 3300, dmg: 210, hit: 1.5, r: 0.9, sp: 0.95, b: 1, rad: 0.9, good: 'Huge health, goes straight for buildings', bad: 'Never fights troops', look: ['barbarian', 2.1, 0xffc9a0] },
  guard: { name: 'Guard', c: 3, hp: 1400, dmg: 160, hit: 1.1, r: 0.8, sp: 1.2, good: 'Tough and cheap', bad: 'Overrun by many, cannot hit flyers', look: ['knight', 1.25, 0xffffff] },
  slasher: { name: 'Slasher', c: 4, hp: 1100, dmg: 540, hit: 1.8, r: 0.8, sp: 1.7, good: 'Enormous single blows', bad: 'One target at a time: many small ones stop it', look: ['skeleton_warrior', 1.3, 0xb9c6ff] },
  whirl: { name: 'Whirl', c: 4, hp: 1550, dmg: 180, hit: 1.5, r: 0.9, sp: 1.2, area: 1.7, good: 'Hits everyone around', bad: 'Weak against one big one, cannot hit flyers', look: ['barbarian', 1.3, 0xffffff] },
  lancer: { name: 'Lancer', c: 5, hp: 1350, dmg: 290, hit: 1.4, r: 1.2, sp: 1.2, charge: 1.8, good: 'Runs up, first blow hits hard', bad: 'Anything in the way breaks the run', look: ['knight', 1.45, 0xffdf80] },
  dlancer: { name: 'Dark Lancer', c: 4, hp: 950, shield: 180, dmg: 165, hit: 1.3, r: 1, sp: 1.2, charge: 1.8, area: 1.3, good: 'Runs up and hits a group, has a shield', bad: 'Little damage to one big one', look: ['knight', 1.35, 0x8088b8] },
  bull: { name: 'Bull', c: 4, hp: 1450, dmg: 255, hit: 1.5, r: 0.9, sp: 2.4, b: 1, rad: 0.6, good: 'Very fast, straight to buildings', bad: 'Never fights troops', look: ['bull', 1, 0xffffff] },
  imps: { name: 'Imps', c: 2, n: 3, hp: 170, dmg: 100, hit: 1.1, r: 0.6, sp: 2.2, rad: 0.32, good: 'Cheap, quick damage', bad: 'One area blow ends them', look: ['rogue_hooded', 0.85, 0x9be36b] },
  bones: { name: 'Bone Army', c: 4, n: 15, hp: 67, dmg: 67, hit: 1, r: 0.6, sp: 1.7, rad: 0.28, good: 'Surrounds a big one', bad: 'Any area damage ends them', look: ['skeleton_minion', 0.85, 0xffffff] },
  spears: { name: 'Spear Imps', c: 2, n: 3, hp: 110, dmg: 52, hit: 1.3, r: 5, sp: 2.1, up: 1, rad: 0.32, shot: 'spear', good: 'Cheap, from a distance, also at flyers', bad: 'Fall over at a touch', look: ['rogue_hooded', 0.85, 0x6fd0a0] },
  archers: { name: 'Bow Twins', c: 3, n: 2, hp: 270, dmg: 90, hit: 1.2, r: 5, sp: 1.2, up: 1, shot: 'arrow', good: 'Two shooters, also at flyers', bad: 'Fire and rocks take both', look: ['rogue', 1.1, 0xffb0c8] },
  gunner: { name: 'Gunner', c: 4, hp: 600, dmg: 168, hit: 1.1, r: 6, sp: 1.2, up: 1, shot: 'ball', good: 'Strong from afar, also at flyers', bad: 'Alone against many she is lost', look: ['rogue', 1.25, 0xffffff] },
  fire: { name: 'Fire Mage', c: 5, hp: 640, dmg: 230, hit: 1.7, r: 5, sp: 1.2, up: 1, area: 1.5, shot: 'fire', good: 'Burns whole groups, also flyers', bad: 'Expensive and not tough', look: ['mage', 1.25, 0xffb090] },
  frost: { name: 'Frost Mage', c: 3, hp: 580, dmg: 66, hit: 1.7, r: 5.5, sp: 1.2, up: 1, area: 1.5, slow: 1, shot: 'ice', good: 'Slows everyone he hits', bad: 'Hardly any damage of his own', look: ['mage', 1.2, 0xa8e4ff] },
  bomber: { name: 'Bomber', c: 3, hp: 311, dmg: 270, hit: 1.9, r: 4.5, sp: 1.2, area: 1.5, shot: 'bomb', good: 'Big blasts against groups', bad: 'Thin, cannot hit flyers', look: ['skeleton_mage', 1, 0xffd9a0] },
  far: { name: 'Far Archer', c: 3, hp: 216, dmg: 95, hit: 3, r: 7, sp: 1.2, up: 1, area: 1.8, shot: 'volley', good: 'Longest reach of all troops', bad: 'One hit and she is gone; slow to shoot', look: ['rogue_hooded', 1.15, 0xffa0e0] },
  witch: { name: 'Bone Witch', c: 5, hp: 620, dmg: 62, hit: 0.8, r: 5, sp: 1.2, up: 1, area: 1.1, shot: 'orb', makes: ['bone', 3, 7], good: 'Keeps calling skeletons', bad: 'Slow to grow, thin herself', look: ['skeleton_mage', 1.3, 0xd0a0ff] },
  gunners: { name: 'Three Gunners', c: 9, n: 3, hp: 600, dmg: 168, hit: 1.1, r: 6, sp: 1.2, up: 1, shot: 'ball', good: 'Melts everything if left alone', bad: 'Nearly all your energy; a fire rock hurts all three', look: ['rogue', 1.25, 0xffffff] },
  bats: { name: 'Bats', c: 3, n: 3, hp: 185, dmg: 78, hit: 1, r: 1.6, sp: 1.7, up: 1, air: 1, rad: 0.35, good: 'Fly over those who cannot hit up', bad: 'Arrows end them', look: ['bat', 1, 0xffffff] },
  whelp: { name: 'Little Dragon', c: 4, hp: 1060, dmg: 128, hit: 1.6, r: 3.5, sp: 1.6, up: 1, air: 1, area: 1.4, rad: 0.6, shot: 'fire', good: 'Flies and burns groups', bad: 'Weak against one strong shooter', look: ['dragon', 1, 0xffffff] },
  cannon: { name: 'Cannon', c: 3, hp: 900, dmg: 127, hit: 0.8, r: 5.5, sp: 0, life: 30, rad: 0.8, shot: 'ball', good: 'Pulls bulls and titans to itself', bad: 'Stays where it is, falls apart after 30 s', look: ['cannon', 1, 0xffffff] },
  grave: { name: 'Grave', c: 3, hp: 440, dmg: 0, hit: 9, r: 0, sp: 0, life: 40, rad: 0.7, makes: ['bone', 1, 2.8], last: ['bone', 4], good: 'Distracts, again and again', bad: 'Useless against area damage', look: ['grave', 1, 0xffffff] },
  hut: { name: 'Imp Hut', c: 4, hp: 850, dmg: 0, hit: 9, r: 0, sp: 0, life: 45, rad: 1, makes: ['spear1', 1, 3.8], good: 'A steady trickle of spears', bad: 'Slow; you are weak right after placing it', look: ['hut', 1, 0xffffff] },
  greatbow: { name: 'Great Bow', c: 6, hp: 1200, dmg: 27, hit: 0.25, r: 10, sp: 0, life: 35, rad: 0.9, wind: 3, shot: 'arrow', good: 'Reaches the neighbour castle from your land', bad: 'Needs 3 s to set up, any tough troop breaks it', look: ['greatbow', 1, 0xffffff] },
  arrows: { name: 'Arrow Rain', c: 3, spell: 1, dmg: 245, area: 3.8, wait: 1, good: 'Clears small ones in a wide circle', bad: 'Big ones laugh about it' },
  rock: { name: 'Fire Rock', c: 4, spell: 1, dmg: 570, area: 2.4, wait: 1.2, good: 'Hard hit from the sky', bad: 'Lands late, small circle' },
  spark: { name: 'Spark', c: 2, spell: 1, dmg: 160, area: 2.4, wait: 0.15, stun: 0.6, good: 'At once, stops runs and blows', bad: 'Little damage' },
  barrel: { name: 'Imp Barrel', c: 3, spell: 1, wait: 1.6, drops: ['imps', 3], good: 'Three imps right at a castle', bad: 'A cheap area answer and nothing is left' },
  twin: { name: 'Twin', c: 1, twin: 1, good: 'Plays your last card again', bad: 'Costs one more than that card' } };
/** come only from other cards */
export const MADE = { bone: { name: 'Bone', hp: 67, dmg: 67, hit: 1, r: 0.6, sp: 1.7, rad: 0.28, look: ['skeleton_minion', 0.85, 0xffffff] }, spear1: { name: 'Spear Imp', hp: 110, dmg: 52, hit: 1.3, r: 5, sp: 2.1, up: 1, rad: 0.32, shot: 'spear', look: ['rogue_hooded', 0.85, 0x6fd0a0] } };
export const IDS = Object.keys(CARDS), kind = id => CARDS[id] || MADE[id];
export const DECKS = [
  ['Balanced', ['titan', 'guard', 'gunner', 'fire', 'bones', 'arrows', 'rock', 'cannon']],
  ['Quick', ['bull', 'imps', 'guard', 'archers', 'spark', 'rock', 'cannon', 'bats']],
  ['Flyers', ['whelp', 'bats', 'titan', 'frost', 'bomber', 'grave', 'arrows', 'barrel']],
  ['Riders', ['lancer', 'dlancer', 'archers', 'bones', 'spark', 'rock', 'guard', 'frost']],
  ['Bones', ['witch', 'bones', 'slasher', 'whirl', 'spears', 'grave', 'arrows', 'whelp']],
  ['Siege', ['greatbow', 'cannon', 'frost', 'far', 'guard', 'bones', 'rock', 'spark']],
  ['Swarm', ['imps', 'spears', 'barrel', 'bones', 'slasher', 'whirl', 'arrows', 'twin']],
  ['Big', ['gunners', 'titan', 'hut', 'grave', 'spark', 'whirl', 'bats', 'arrows']]];
/** a deck that can be played: eight different known cards */
export const okDeck = d => Array.isArray(d) && d.length === 8 && new Set(d).size === 8 && d.every(c => Object.hasOwn(CARDS, c)) && d.some(c => !CARDS[c].spell && !CARDS[c].twin);
