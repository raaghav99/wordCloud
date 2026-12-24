// Every rule in ACCEPTANCE.md has a test that carries its number, and that suite is in the regression set. (Rules checked by hand must say so: "by hand" or GAP.)
import { readFileSync, existsSync } from 'node:fs'; const here = new URL('.', import.meta.url), read = f => readFileSync(new URL(f, here), 'utf8'), bad = [], hand = []; let n = 0;
const set = read('regress.sh').match(/set -- (.*)/)[1].split(' '), known = new Set(); const file = f => new URL(`tests/${f}.test.mjs`, here);
for (const line of read('ACCEPTANCE.md').split(/\r?\n/)) { const m = line.match(/^- ([A-Z]{2}\d+) /); if (!m) continue; n++; const id = m[1]; if (known.has(id)) bad.push(`${id} is there twice`); known.add(id);
  const said = [...line.matchAll(/\*\(([^*]*(?:\*\*GAP\*\*)?[^*]*)\)\*/g)].map(x => x[1]).join(' '), suites = [...new Set(said.match(/[a-z][a-z0-9-]*/g) || [])].filter(f => existsSync(file(f)));
  if (!suites.length) { if (/by hand|GAP/.test(said)) hand.push(id); else bad.push(`${id} has no test`); continue; }
  for (const f of suites) { if (!set.includes(f)) bad.push(`${id}: ${f} is not in the regression set`); if (!new RegExp(`\\b(it|test)\\((['"\`])[^:]*\\b${id}\\b`).test(readFileSync(file(f), 'utf8'))) bad.push(`${id}: no test in ${f} has this number in its name`); } }
for (const f of set) for (const m of readFileSync(file(f), 'utf8').matchAll(/\b(?:it|test)\((['"`])((?:[A-Z]{2}\d+[ ,]*)+):/g)) for (const id of m[2].match(/[A-Z]{2}\d+/g)) if (!known.has(id)) bad.push(`${f} tests ${id}, which is not a rule`);
console.log(bad.length ? 'RULES AND TESTS DO NOT MATCH:\n  ' + bad.join('\n  ') : `${n} rules: ${n - hand.length} with a test that names them, ${hand.length} by hand (${hand.join(' ')})`); process.exit(bad.length ? 1 : 0);
