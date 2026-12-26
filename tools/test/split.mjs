// node split.mjs <machines> <suite...>     divides the suites into equally long groups, one line of JSON for the GitHub matrix
import { readFileSync } from 'node:fs'; const [, , n, ...suites] = process.argv, T = JSON.parse(readFileSync(new URL('times.json', import.meta.url), 'utf8')), W = { hunt205: 4, monkey205: 4, fps205: 3, 'mp-room2': 2 };   // W: game windows at once
const cost = s => (T[s] || 40) * (W[s] || 1), g = Array.from({ length: Math.min(+n, suites.length) }, () => ({ t: 0, s: [] })); for (const s of [...suites].sort((a, b) => cost(b) - cost(a))) { const x = g.reduce((a, b) => b.t < a.t ? b : a); x.s.push(s); x.t += cost(s); }
console.log(JSON.stringify(g.map((x, i) => ({ n: i + 1, suites: x.s.join(' ') }))));
