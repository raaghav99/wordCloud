// The six brawlers. Distances in metres (one tile = 2), times in seconds. need = damage that fills the super.
export const KITS = {
  rowan: { name: 'Rowan', job: 'Tank', model: 'knight', hold: ['1H_Sword', 'Badge_Shield'], color: 0x4f86c6, hp: 6600, solo: 1900, speed: 7.4, ammo: 3, reload: 1.1, cd: 0.42, near: 2.4, need: 3700,
    attack: { type: 'swing', range: 4.2, arc: 2.2, dmg: 1350, text: 'Wide sword sweep' }, sup: { type: 'dash', range: 10, speed: 26, dmg: 1100, text: 'Shield charge: knocks everyone aside' } },
  bruna: { name: 'Bruna', job: 'Fighter', model: 'barbarian', hold: ['2H_Axe'], color: 0xd9773a, hp: 4900, solo: 2600, speed: 6.9, ammo: 3, reload: 1.4, cd: 0.45, near: 4, need: 4200,
    attack: { type: 'shot', n: 5, spread: 0.62, range: 7.6, speed: 25, dmg: 350, r: 0.34, look: 'chip', text: 'Short, wide burst. Best up close' }, sup: { type: 'leap', range: 10, time: 0.75, r: 3.4, dmg: 1200, text: 'Leaps over walls and slams down' } },
  finn: { name: 'Finn', job: 'Sharpshooter', model: 'rogue', hold: ['2H_Crossbow'], color: 0x5da05a, hp: 3000, solo: 3000, speed: 6.6, ammo: 3, reload: 1.8, cd: 0.5, near: 11.5, need: 4000,
    attack: { type: 'shot', n: 1, spread: 0, range: 14.5, speed: 34, dmg: 1200, r: 0.32, look: 'bolt', text: 'One long, fast bolt' }, sup: { type: 'shot', n: 1, spread: 0, range: 21, speed: 46, dmg: 1900, r: 0.6, pierce: true, look: 'bigbolt', text: 'Giant bolt that goes through everyone' } },
  iris: { name: 'Iris', job: 'Thrower', model: 'mage', hold: ['2H_Staff'], color: 0x9a6ad6, hp: 3300, solo: 4700, speed: 6.8, ammo: 3, reload: 1.4, cd: 0.5, near: 8.5, need: 3400,
    attack: { type: 'lob', range: 11.5, r: 2.4, time: 0.66, dmg: 1120, look: 'orb', text: 'Throws over walls' }, sup: { type: 'storm', range: 11, r: 4, time: 3, dmg: 330, text: 'A storm that hurts and slows' } },
  nyx: { name: 'Nyx', job: 'Assassin', model: 'rogue_hooded', hold: ['Knife', 'Knife_Offhand'], color: 0x3f9a93, hp: 3400, solo: 3500, speed: 7.7, ammo: 3, reload: 1.3, cd: 0.4, near: 5.5, need: 3800,
    attack: { type: 'shot', n: 3, spread: 0.3, range: 9.5, speed: 30, dmg: 480, r: 0.3, look: 'knife', text: 'Three quick knives' }, sup: { type: 'vanish', time: 4, boost: 1.3, heal: 900, text: 'Vanish, heal and run faster' } },
  mort: { name: 'Mort', job: 'Summoner', model: 'skeleton_mage', hold: [], color: 0xcfc6ae, hp: 3500, solo: 4700, speed: 6.8, ammo: 3, reload: 1.45, cd: 0.45, near: 8, need: 3900,
    attack: { type: 'shot', n: 1, spread: 0, range: 14, speed: 26, dmg: 1120, r: 0.42, bounce: 2, look: 'skull', text: 'A skull that bounces off walls' }, sup: { type: 'summon', text: 'Calls a skeleton that fights for you' } } };
export const KIT_IDS = Object.keys(KITS);
export const MINION = { name: 'Skeleton', job: '', model: 'skeleton_minion', hold: [], color: 0xcfc6ae, hp: 2000, speed: 7.4, ammo: 1, reload: 0.9, cd: 0.9, near: 1.6, need: 1e9, life: 14, attack: { type: 'swing', range: 2.6, arc: 1.9, dmg: 480 }, sup: { type: 'none' } };
