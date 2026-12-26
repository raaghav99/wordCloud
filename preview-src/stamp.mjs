// The "tested" stamp. node stamp.mjs hash | write <hash at the start> <suites> | check [full]
//   check: has every suite passed on this game, as far as the suite looks at it (tools/test/affected.mjs)?     check full: did this very game pass the full set in one run (before a live deploy)?
import { readFileSync, writeFileSync, readdirSync } from 'node:fs'; import { createHash } from 'node:crypto'; const root = new URL('..', import.meta.url), STAMP = new URL('preview-src/TESTED.json', root), h = createHash('sha256');
const walk = d => readdirSync(new URL(d, root), { withFileTypes: true }).sort((a, b) => a.name < b.name ? -1 : 1).forEach(e => { const p = d + e.name; if (e.isDirectory()) walk(p + '/'); else h.update(p + '\0').update(/\.(js|html|css|json|md)$/.test(p) ? readFileSync(new URL(p, root), 'utf8').replace(/\r\n/g, '\n') : readFileSync(new URL(p, root))); });
walk('preview205/'); walk('preview-src/game/'); const now = h.digest('hex').slice(0, 16), v = +readFileSync(new URL('preview205/index.html', root), 'utf8').match(/game\.js\?v=(\d+)/)[1], [, , what, was, suites] = process.argv;
if (what === 'hash') console.log(now);
else {
  const A = await import('../tools/test/affected.mjs'), full = A.fullList(), game = A.snapshot(), m = A.load();
  if (what === 'write') { if (!(+suites >= full.length)) { console.log(`NOT stamped: only ${+suites || 0} of ${full.length} suites`); process.exit(1); } if (now !== was) { console.log('NOT stamped: the game changed while the tests ran'); process.exit(1); } A.save({ ...A.remember(m, game, full, full), version: v }); console.log(`stamped: v${v} (${now}) passed all ${full.length} suites`); }
  else { const left = Object.keys(A.need(m, game, full)), whole = m.full && !A.differ(m.games[m.full], game).length, ok = !left.length && (was !== 'full' || whole);
    console.log(left.length ? `NOT TESTED: v${v} still needs ${left.join(' ')} (bash tools/test.sh changed)` : `tested: v${v}, ${whole ? `all ${full.length} suites in one run` : 'every suite passed on what it looks at'}`); if (was === 'full' && !left.length && !whole) console.log('NOT the full set in one run: before a live deploy bash tools/test.sh full'); process.exit(ok ? 0 : 1); }
}
