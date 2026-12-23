// Four maps, 21 x 29 tiles. Only the top half and the middle row are written: the bottom half is the top turned round, so both teams get the same ground.
// # wall  b crate  ~ water (stops feet, not shots)  g tall grass  S team start  o start in Last One Standing  M gem mine
export const TILE = 2, W = 21, H = 29;
const HALF = {
  garden: { name: 'Garden', look: 'grass', rows: [
    'o.......S.S.S.......o', '.....................', '..gg...##...##...gg..', '..gg...#.....#...gg..', '..gg.............gg..', '.......bb...bb.......', '.##...............##.', '.#....gg.....gg....#.',
    '......gg.....gg......', 'o..b.............b..o', '...##...#...#...##...', 'ggg.....#ggg#.....ggg', 'ggg......ggg......ggg', '....b...........b....', '..~~....#.M.#....~~..'] },
  river: { name: 'River', look: 'meadow', rows: [
    'o.......S.S.S.......o', '.....................', '...##...........##...', '...#..gg.....gg..#...', '......gg.....gg......', 'gg.......bbb.......gg', 'gg...#.........#...gg', '.....#.........#.....',
    'o........ggg........o', '..bb.....ggg.....bb..', '.....##.......##.....', '.....................', '~~~~...~~~~~~~...~~~~', '~~~~...~~...~~...~~~~', '~~~.......M.......~~~'] },
  fort: { name: 'Old Fort', look: 'stone', rows: [
    'o.......S.S.S.......o', '.....................', '.###.............###.', '.#.g..##.....##..g.#.', '.#.g..#.......#..g.#.', '.....................', '...bb..gg...gg..bb...', '#......gg...gg......#',
    '#....#....#....#....#', 'o....#....#....#....o', '.....#....b....#.....', '..g...............g..', '..gg...##...##...gg..', '..g....#.....#....g..', 'b....g....M....g....b'] },
  canyon: { name: 'Canyon', look: 'sand', rows: [
    'o.......S.S.S.......o', '.....................', '....##.........##....', '.....................', '.gg...b.......b...gg.', '.gg.......#.......gg.', '.......#######.......', '...~~...........~~...',
    'o..~~...........~~..o', '........b...b........', '##.................##', '.....gg..###..gg.....', '.....gg.......gg.....', '..b...............b..', '..b..#....M....#..b..'] } };
export const MAPS = Object.fromEntries(Object.entries(HALF).map(([id, m]) => [id, { id, name: m.name, look: m.look, rows: [...m.rows, ...m.rows.slice(0, 14).reverse().map(r => [...r].reverse().join(''))] }]));
export const cx = c => (c - (W - 1) / 2) * TILE, cz = r => (r - (H - 1) / 2) * TILE, col = x => Math.round(x / TILE + (W - 1) / 2), row = z => Math.round(z / TILE + (H - 1) / 2);
/** { g: tiles, starts: [bottom team, top team], ring: starts for eight, mine } */
export function readMap(id) {
  const g = [...MAPS[id].rows.join('')], starts = [[], []], ring = []; let mine = null;
  g.forEach((ch, i) => { const p = { x: cx(i % W), z: cz(i / W | 0) }; if (ch === 'S') starts[p.z > 0 ? 0 : 1].push(p); if (ch === 'o') ring.push(p); if (ch === 'M') mine = p; if ('SoM'.includes(ch)) g[i] = '.'; });
  return { id, g, starts, ring, mine };
}
