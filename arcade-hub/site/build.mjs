// Puts the top games under one roof: <out>/<game>/ with short addresses, and the front page. The owner wants only these four here; the many small ones stay on GitHub Pages. usage: node build.mjs <out>
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), ARC = path.join(HERE, '../../depth-arcade'), OUT = path.resolve(process.argv[2] || (() => { throw new Error('usage: build.mjs <out>'); })());
/** address, title, line, folder ('' = runs at its own address, see worker.js) */
export const GAMES = [
  ['skybrawl', 'Sky Brawl', 'Sixteen fighters. Online with friends, up to eight in a room, or against the computer.', 'skybrawl/preview3'],
  ['carrom', 'Carrom', 'Real wood, real sounds. Computer, a friend, or 2 v 2.', 'carrom/preview3'],
  ['brawl', 'Brawl Arena', 'Team up for gems, or be the last one standing.', 'brawl/preview4'],
  ['sculta', 'Sculta Racer', '3D racing with drift and nitro. Online rooms.', '']];
const TEXT = /\.(html|js)$/, walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]), copy = (from, to, skip = () => false) => fs.cpSync(path.join(ARC, from), path.join(OUT, to), { recursive: true, filter: s => !skip(path.relative(path.join(ARC, from), s)) });
fs.rmSync(OUT, { recursive: true, force: true }); fs.mkdirSync(path.join(OUT, 'pic'), { recursive: true });
for (const [id, , , from] of GAMES) { if (from) copy(from, id, r => /^preview\d/.test(r) || r.endsWith('.md')); fs.copyFileSync(path.join(HERE, 'pic', id + '.webp'), path.join(OUT, 'pic', id + '.webp')); }
// games in a preview folder borrow the drawing library from their neighbour folder; here it lies inside
for (const id of ['carrom', 'brawl']) copy(id + '/vendor', id + '/vendor');
for (const f of walk(OUT)) if (TEXT.test(f) && !/[\\/](vendor|lib)[\\/]/.test(f)) { const s = fs.readFileSync(f, 'utf8'), t = s.replaceAll('../vendor/', './vendor/').replaceAll('https://raaghav99.github.io/wordCloud/depth-arcade/', '/'); if (t !== s) fs.writeFileSync(f, t); }
const page = fs.readFileSync(path.join(HERE, 'index.html'), 'utf8').replace('<!--GAMES-->', GAMES.map(([id, t, p]) => `<a href="/${id}/"><span style="background-image:url(/pic/${id}.webp)"></span><div><h2>${t}</h2><p>${p}</p></div></a>`).join('\n'));
fs.writeFileSync(path.join(OUT, 'index.html'), page); console.log(`${GAMES.length} games in ${OUT}`);
