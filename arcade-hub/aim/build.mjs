// Builds depth-arcade/aim/: ten ways to aim, to try in the real Carrom and Brawl Arena. The games' own files are used as they are; only their input.js is swapped, by the import map.
// Run after build-preview.sh: node arcade-hub/aim/build.mjs
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), HUB = path.join(HERE, '../../depth-arcade'), OUT = path.join(HUB, 'aim'); fs.mkdirSync(OUT, { recursive: true });
for (const f of ['index.html', 'tryout.js', 'tryout.css', 'carrom.js', 'brawl.js']) fs.copyFileSync(path.join(HERE, f), path.join(OUT, f));
for (const [name, dir] of [['carrom', 'carrom/preview3'], ['brawl', 'brawl/preview4']]) {
  let s = fs.readFileSync(path.join(HUB, dir, 'index.html'), 'utf8'); const v = /game\.js\?v=(\d+)/.exec(s)[1], own = fs.readFileSync(path.join(OUT, name + '.js'), 'utf8'), put = (a, b) => { if (s.split(a).length !== 2) throw new Error(name + ': ' + a); s = s.replace(a, b); };
  for (const m of own.matchAll(/preview\d\/\w+\.js\?v=(\d+)/g)) if (m[1] !== v) throw new Error(`${name}.js uses v=${m[1]}, the game is at ${v}`);
  put('<head>', `<head><base href="../${dir}/">`); put('"imports": {', `"imports": { "./input.js?v=${v}": "../../aim/${name}.js?v=3",`); put('</head>', '<link rel="stylesheet" href="../../aim/tryout.css?v=3"></head>'); put('<title>', '<title>Try aiming: '); fs.writeFileSync(path.join(OUT, name + '.html'), s);
}
console.log('built', OUT);
