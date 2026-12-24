// Builds preview205/game.js from the parts in preview-src/game/ (joined in the order of their names, nothing else is changed) and writes preview-src/MAP.md.
//   node preview-src/build.mjs           build
//   node preview-src/build.mjs --bump    build with the next version number in every file (needed before every publish: browsers keep files by version)
//   node preview-src/build.mjs --check   only look: is game.js what the parts give, is every part complete by itself, do all names exist?
import { readFileSync, writeFileSync, readdirSync, existsSync, mkdtempSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
import os from 'node:os';
const HERE = path.dirname(fileURLToPath(import.meta.url)), GAME = path.join(HERE, 'game'), OUT = path.join(HERE, '..', 'preview205'), args = process.argv.slice(2), check = args.includes('--check'), fail = m => { console.error('BUILD: ' + m); process.exit(1); };
const read = f => readFileSync(f, 'utf8').replace(/\r\n/g, '\n'), parts = readdirSync(GAME).filter(f => f.endsWith('.js')).sort();
const now = +(read(path.join(OUT, 'index.html')).match(/game\.js\?v=(\d+)/) || [])[1]; if (!now) fail('no version in index.html');
const v = args.includes('--bump') ? now + 1 : now, stamp = t => t.replaceAll('@V@', v), restamp = t => t.replaceAll('?v=' + now, '?v=' + v).replaceAll('p205-' + now, 'p205-' + v);   // (only the exact old number: the car files and the room protocol have numbers of their own)
const texts = parts.map(f => read(path.join(GAME, f))); parts.forEach((f, i) => { if (!texts[i].endsWith('\n')) fail(f + ' must end with a new line'); });
const game = stamp(texts.join(''));
if (check) { if (read(path.join(OUT, 'game.js')) !== game) fail('preview205/game.js is not what the parts give. Change the parts, never game.js, then run the build'); }
else { writeFileSync(path.join(OUT, 'game.js'), game); if (v !== now) for (const f of readdirSync(OUT)) if (/\.(js|html)$/.test(f) && f !== 'game.js') { const a = readFileSync(path.join(OUT, f), 'utf8'), b = restamp(a); if (a !== b) writeFileSync(path.join(OUT, f), b); } }
// every file must be correct javascript
for (const f of readdirSync(OUT).filter(f => f.endsWith('.js'))) { const d = mkdtempSync(path.join(os.tmpdir(), 'sr-')), t = path.join(d, 'x.mjs'); writeFileSync(t, read(path.join(OUT, f))); try { execFileSync(process.execPath, ['--check', t], { stdio: 'pipe' }); } catch (e) { fail(f + ': ' + String(e.stderr).split('\n').slice(1, 5).join('\n')); } finally { rmSync(d, { recursive: true, force: true }); } }
// names: with a TypeScript somewhere (TS=folder of the package), every name that is used must exist, and every part must hold whole statements
const TS = [process.env.TS, path.join(HERE, '..', 'node_modules', 'typescript'), 'D:/flaregames/web/node_modules/typescript'].find(p => p && existsSync(p)); const where = {};
if (TS) { const ts = (await import(pathToFileURL(path.join(TS, 'lib', 'typescript.js')).href)).default;
  parts.forEach((f, i) => { const s = ts.createSourceFile(f, texts[i], ts.ScriptTarget.ESNext, true, ts.ScriptKind.JS); if (s.parseDiagnostics.length) fail(f + ' is not complete by itself: ' + ts.flattenDiagnosticMessageText(s.parseDiagnostics[0].messageText, ' ')); where[f] = s.statements.flatMap(n => ts.isFunctionDeclaration(n) ? [n.name.text + '()'] : ts.isVariableStatement(n) ? n.declarationList.declarations.flatMap(d => ts.isIdentifier(d.name) && d.initializer && (ts.isArrowFunction(d.initializer) || ts.isFunctionExpression(d.initializer)) ? [d.name.text + '()'] : ts.isIdentifier(d.name) && /^[A-Z][A-Z_0-9]+$/.test(d.name.text) ? [d.name.text] : []) : []); });
  const files = readdirSync(OUT).filter(f => f.endsWith('.js')), src = {}; for (const f of files) src[path.join(OUT, f).replace(/\\/g, '/')] = read(path.join(OUT, f)).replace(/\.js\?v=\d+'/g, ".js'");
  const o = { allowJs: true, checkJs: true, noEmit: true, target: ts.ScriptTarget.ESNext, module: ts.ModuleKind.ESNext, moduleResolution: ts.ModuleResolutionKind.Bundler, lib: ['lib.esnext.d.ts', 'lib.dom.d.ts', 'lib.dom.iterable.d.ts'], types: [] }, h = ts.createCompilerHost(o), g0 = h.getSourceFile; h.getSourceFile = (n, ...a) => src[n] !== undefined ? ts.createSourceFile(n, src[n], ts.ScriptTarget.ESNext, true, ts.ScriptKind.JS) : g0.call(h, n, ...a); h.fileExists = (e => n => src[n] !== undefined || e.call(h, n))(h.fileExists); h.readFile = (e => n => src[n] ?? e.call(h, n))(h.readFile);
  const BAD = new Set([2304, 2552, 2448, 2305, 2614, 2588, 2451, 2300, 1117, 2630]), P = ts.createProgram(Object.keys(src), o, h), bad = [...P.getSyntacticDiagnostics(), ...P.getSemanticDiagnostics()].filter(d => BAD.has(d.code) && d.file && src[d.file.fileName] !== undefined).map(d => `${path.basename(d.file.fileName)}:${d.file.getLineAndCharacterOfPosition(d.start).line + 1} ${ts.flattenDiagnosticMessageText(d.messageText, ' ')}`).filter(m => !/multiple properties/.test(m) || !/game\.js/.test(m));
  if (bad.length) fail('names:\n  ' + bad.slice(0, 12).join('\n  '));
  if (!check) writeFileSync(path.join(HERE, 'MAP.md'), '# Where is what (written by build.mjs, do not edit)\n\nParts of the game in `preview-src/game/`. Search a name here, then read only that part.\n\n' + parts.map((f, i) => `- **${f}** (${texts[i].split('\n').length - 1} lines): ${where[f].join(' ')}`).join('\n') + '\n');
} else console.log('no TypeScript found: names were not checked');
console.log(`${check ? 'checked' : 'built'} v${v}: ${parts.length} parts, ${game.split('\n').length} lines${TS ? ', all names exist' : ''}`);
