// Which suites belong to what was changed? Every suite remembers (preview-src/TESTED.json) the game it last passed on; it runs again only when something it looks at is different now.
//   node affected.mjs            the suites that are needed now            node affected.mjs why      the same, with the reason
//   node affected.mjs snap F     writes down the game as it is now         node affected.mjs record F <logs> <ms> <suite...>     the green ones among these suites passed on game F
// The map says for every part of the game which suites look at it. A file that is not in the map belongs to every suite: never guess.
import { readFileSync, readdirSync, writeFileSync, statSync } from 'node:fs'; import { createHash } from 'node:crypto'; import { pathToFileURL } from 'node:url';
const root = new URL('../../', import.meta.url);
export const ALWAYS = ['game202', 'monkey205'];   // the game starts, whole laps can be driven, random keys break nothing
const DRIVE = 'offroad205 hunt205 fps205 nolimit205 nos205 ram205 ko205 wild205', NET = 'mp-client dead205 edge205 bump205 netslow205 ready205 fast205 remove205', MENU = 'ui202 screens205 start205', LOOK = 'places lights205 weather205 smooth205';
export const PARTS = {
  '00-imports': 'boot205', '01-rules-settings': `${MENU} race205 nolimit205 resume205`, '02-cars-specs': `${DRIVE} ui202`, '03-topspeed-nolimit': `${DRIVE} start205 resume205`,
  '10-renderer': `${LOOK} boot205`, '11-picture-effects': LOOK, '12-air-effects': 'places smooth205', '13-graphics-level': `${LOOK} race205`, '14-particles': 'hit205 places wild205 smooth205', '15-winner-fireworks': 'ko205 race205', '16-car-model': `${LOOK} boot205`,
  '20-race-setup': 'race205 resume205 start205 ko205 wild205 nolimit205 places mp-client ready205', '21-hamburger': 'ui202 screens205 wild205 resume205 weather205 lights205', '22-keys': 'keylog ui202 wild205 nos205 resume205', '23-touch-gamepad': 'ui202 screens205 wild205', '24-tilt': 'ui202 wild205',
  '30-hud-basics': 'health205 ui202 screens205 ko205', '31-flip': 'hunt205 fps205 wild205', '32-player-step': DRIVE, '33-finish-results': 'ko205 race205 nolimit205 screens205 resume205 mp-client', '34-damage': 'health205 hunt205 ko205 wild205 ram205',
  '35-car-contact': 'hit205 ram205 bump205 ko205 hunt205 wild205', '36-knockout': 'ko205 wild205 wildsound205 ram205', '37-rivals': 'hit205 ko205 ram205 race205 wild205 hunt205', '38-player-look': 'hit205 lights205 fps205 wild205', '39-camera': 'fps205 ko205 places', '40-hud': 'health205 ui202 screens205 nolimit205 race205', '41-sounds-around': 'wildsound205 places events',
  '50-online': NET, '51-net-watch': 'netslow205 events mp-client', '60-loop': `${DRIVE} race205 start205 resume205 smooth205 mp-client`, '70-garage': 'ui202 screens205 ready205 health205', '71-pause': 'resume205 race205 wild205 ui202 screens205', '72-settings-help': `${MENU} nolimit205 wild205 weather205 smooth205`, '73-menu': `${MENU} race205 wild205 resume205`, '80-boot': `boot205 health205 ${MENU} resume205 smooth205`,
};
export const FILES = {
  'audio.js': 'wildsound205 places', 'binds.js': 'ui202 keylog', 'cull.js': 'smooth205 places', 'desert.js': 'places', 'events.js': 'events netslow205 who205 desk205', 'desk.js': `desk205 screens205`, 'fast.js': 'fast205 mp-client', 'flames.js': 'ko205 screens205 start205', 'keyboard.js': MENU, 'keylog.js': 'keylog', 'layouts.js': 'wild205 ui202 screens205', 'look.js': LOOK, 'mp.js': NET,
  'paddock.js': 'places', 'people.js': 'places smooth205', 'physics.js': `${DRIVE} bump205`, 'places.js': 'places', 'rail.js': 'wild205 hunt205', 'resume.js': 'resume205 mp-client', 'scenery.js': 'places smooth205', 'smooth.js': 'smooth205', 'spectators.js': 'places smooth205', 'storm.js': 'weather205 places', 'sw.js': 'boot205', 'manifest.json': 'boot205', 'trees.js': 'places smooth205', 'ui.js': `${MENU} health205 ready205 ko205`, 'wheels.js': 'places lights205', 'world.js': `${LOOK} boot205 fps205`,
  'index.html': `${MENU} buttons205 livehead health205 ready205 ko205 boot205`, 'ui.css': `${MENU} buttons205 health205 ready205 ko205`,
};
const SERVER = 'mp-room2 mp-room3 forget remove205 fast205 ready205', NOTHING = [/^preview205\/(game\.js|buttons\.(html|js|css|jpg))$/, /\.md$/];   // game.js is only the parts put together; buttons.html is a page of its own
// what one changed file needs: a list of suites, or null = the full set
export function suitesOf(file, full) {
  if (NOTHING.some(r => r.test(file))) return []; let m;
  if (m = file.match(/^preview-src\/game\/(.+)\.js$/)) return PARTS[m[1]]?.split(' ') ?? null;
  if (m = file.match(/^preview205\/(.+)$/)) return FILES[m[1]]?.split(' ') ?? null;
  if (m = file.match(/^preview-src\/tests\/(.+)\.test\.mjs$/)) return full.includes(m[1]) ? [m[1]] : [];
  if (/^preview-src\/tests\/(mp-helpers|edge-kit)\.mjs$/.test(file)) return `${NET} ${SERVER}`.split(' ');
  if (/^server\/(room|worker|gate|fast)[^/]*\.js$/.test(file)) return SERVER.split(' ');
  return null;
}
export const looksAt = (suite, file, full) => { const s = suitesOf(file, full); return !s || s.includes(suite) || (ALWAYS.includes(suite) && s.length > 0 && /^preview(205|-src\/game)\//.test(file)); };
export const pick = (changed, full) => full.filter(s => changed.some(f => looksAt(s, f, full)));
// every file that counts, with a short hash (line ends and the ?v= number do not count)
export const hashOf = (p, b) => createHash('sha256').update(/\.(m?js|html|css|json|md)$/.test(p) ? b.toString().replace(/\r\n/g, '\n').replace(/\bv=\d+/g, 'v=').replace(/p205-\d+/g, 'p205-') : b).digest('hex').slice(0, 8);
export function snapshot() {
  const o = {}, one = p => { o[p] = hashOf(p, readFileSync(new URL(p, root))); }, add = d => { for (const e of readdirSync(new URL(d, root), { withFileTypes: true })) if (e.isDirectory()) add(d + e.name + '/'); else one(d + e.name); };
  add('preview205/'); add('preview-src/game/'); add('preview-src/tests/'); one('server/room.js'); one('server/worker.js'); delete o['preview205/game.js']; return o;
}
export const differ = (a, b) => [...new Set([...Object.keys(a), ...Object.keys(b)])].filter(f => a[f] !== b[f]).sort();
export const fullList = () => readFileSync(new URL('preview-src/regress.sh', root), 'utf8').match(/\|\| set -- (.+)/)[1].trim().split(/\s+/);
// the memory: { games: { id: files }, passed: { suite: id }, full: id of the last game that passed everything in one run }
export function need(mem, now, full) { const why = {}; for (const s of full) { const old = mem.games?.[mem.passed?.[s]], c = old ? differ(old, now).filter(f => looksAt(s, f, full)) : ['never passed']; if (c.length) why[s] = c; } return why; }
export function remember(mem, game, green, full) {
  const id = createHash('sha256').update(JSON.stringify(Object.entries(game).sort())).digest('hex').slice(0, 12), m = { ...mem, games: { ...mem.games, [id]: game }, passed: { ...mem.passed } }; for (const s of green) if (full.includes(s)) m.passed[s] = id;
  if (full.every(s => green.includes(s))) m.full = id; for (const k of Object.keys(m.games)) if (k !== m.full && !Object.values(m.passed).includes(k)) delete m.games[k]; return m;
}
export const isGreen = log => /^ℹ fail 0$/m.test(log) && /^ℹ pass [1-9]/m.test(log) && !/^ℹ cancelled [1-9]/m.test(log);
const STAMP = new URL('preview-src/TESTED.json', root);
export const load = () => { try { return JSON.parse(readFileSync(STAMP, 'utf8')); } catch { return {}; } };
export const save = m => writeFileSync(STAMP, JSON.stringify({ ...m, date: new Date().toISOString().slice(0, 16) }) + '\n');
if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const [, , what, file, logs, since, ...suites] = process.argv, full = fullList();
  if (what === 'snap') writeFileSync(file, JSON.stringify(snapshot()));
  else if (what === 'record') {
    const all = readdirSync(logs, { recursive: true }).map(String), green = suites.filter(s => { const f = all.find(x => x.split(/[\\/]/).pop() === s + '.log'); return f && statSync(logs + '/' + f).mtimeMs >= +since && isGreen(readFileSync(logs + '/' + f, 'utf8')); });
    const m = remember(load(), JSON.parse(readFileSync(file, 'utf8')), green, full); save(m); const left = Object.keys(need(m, snapshot(), full)); console.log(`written down: ${green.length} of ${suites.length} suites passed; ${left.length ? 'still needed: ' + left.join(' ') : 'nothing more is needed'}`);
  } else { const why = need(load(), snapshot(), full), n = Object.keys(why); if (what === 'why') { console.log(`${n.length} of ${full.length} suites are needed`); for (const s of n) console.log(`  ${s}: ${why[s].map(f => f.split('/').pop()).join(', ')}`); } else console.log(n.join(' ')); }
}
