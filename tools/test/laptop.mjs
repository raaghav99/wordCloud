// Runs ONE test command on the laptop and keeps the laptop usable (owner's rule, 2026-12-26: the whole computer never over 70 %, shared by all Claude sessions; 2026-12-27: and 1.5 GB of memory always free; share.mjs has the sums).
//   node tools/test/laptop.mjs "<command>" [folder]
// ends with the command's own number, or 75 = "not now, or stopped: use GitHub instead", or 90 = "the test TOOL is broken, not the game" (then: bash tools/test.sh selfcheck)
import { spawn, execFileSync } from 'node:child_process'; import { mkdirSync, rmSync, writeFileSync, readFileSync, existsSync, statSync } from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { MAX as LIMIT, AT_ONCE, KEEP_FREE, NEEDS, quarter, width, narrow, percent, mask, mayStart, memoryForOneMore } from './share.mjs';
const broken = e => { console.log(`TEST TOOL PROBLEM (tools/test/laptop.mjs, not the game): ${e?.message || e}\nCheck the tool: bash tools/test.sh selfcheck`); process.exit(90); }; process.on('uncaughtException', broken); process.on('unhandledRejection', broken);
const E = process.env, MAX = Math.min(LIMIT, +(E.TRY_MAX || LIMIT)), WAIT_S = +(E.WAIT_S || 90), [, , cmd, cwd] = process.argv, win = process.platform === 'win32', N = process.env.TRY_DIR ? 8 : os.cpus().length, DIR = E.TRY_DIR || path.join(existsSync('D:/Cache') ? 'D:/Cache' : os.tmpdir(), 'laptop-tests'), BEAT = +(E.TRY_BEAT || 2000);   // TRY_…: only for the tool's own tests
if (!cmd) { console.log('which command?'); process.exit(2); }
const sleep = ms => new Promise(r => setTimeout(r, ms)), now = () => os.cpus().reduce((a, c) => { const t = Object.values(c.times).reduce((x, y) => x + y); return [a[0] + t, a[1] + c.times.idle]; }, [0, 0]);
const load = async ms => { if (E.TRY_DIR && E.TRY_LOAD) { await sleep(ms); return +readFileSync(E.TRY_LOAD, 'utf8'); } const a = now(); await sleep(ms); const b = now(); return Math.round(100 - (b[1] - a[1]) / (b[0] - a[0]) * 100); };
const memory = () => E.TRY_DIR ? (E.TRY_MEM ? +readFileSync(E.TRY_MEM, 'utf8') : 8) : os.freemem() / 2 ** 30, gb = x => x.toFixed(1);
const alive = pid => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } }, no = why => { console.log(`LAPTOP: ${why}. Use GitHub: bash tools/test.sh full, or: bash tools/test.sh github <suites>`); process.exit(75); }, ps = s => execFileSync('powershell', ['-NoProfile', '-Command', s], { encoding: 'utf8' });
// ---- the places: one folder for each running test, shared by all sessions
const T0 = Date.now(), place = s => path.join(DIR, String(s)), info = s => { try { return JSON.parse(readFileSync(path.join(place(s), 'who.json'), 'utf8')); } catch { return null; } }, PLACES = [...Array(AT_ONCE).keys()]; let me = -1, w = 0; mkdirSync(DIR, { recursive: true });
/** the programs of a place: they may only use its threads and are younger than its test */
const programs = (s, since) => `$q=[int64]${mask(N, s, quarter(N))}; $t=[DateTimeOffset]::FromUnixTimeMilliseconds(${since - 1500}).LocalDateTime; Get-Process | Where-Object { $a=[int64]$_.ProcessorAffinity; $a -ne 0 -and ($a -band (-bnot $q)) -eq 0 -and $_.Id -ne $PID -and $_.StartTime -ge $t }`;
/** Everything that belongs to a test, as a list of numbers in $ids: the programs of its place, and the whole family of the command it started (a program that chose other threads for itself is no longer one of the place).
 *  root: the command. seen: when its guard was last alive; a number that was given to another program after that is not ours. */
const everything = (s, since, root, seen) => `$ids=@(${programs(s, since)} | ForEach-Object { [int]$_.Id }); $r=${root || 0}; if ($r) { $from=[DateTimeOffset]::FromUnixTimeMilliseconds(${since - 1500}).LocalDateTime; $seen=[DateTimeOffset]::FromUnixTimeMilliseconds(${seen + 5000}).LocalDateTime; $kids=@{}; $born=@{}
foreach ($x in Get-CimInstance Win32_Process -Property ProcessId,ParentProcessId,CreationDate) { $born[[int]$x.ProcessId]=$x.CreationDate; $k=[int]$x.ParentProcessId; if (-not $kids.ContainsKey($k)) { $kids[$k]=New-Object System.Collections.ArrayList }; [void]$kids[$k].Add([int]$x.ProcessId) }
$todo=New-Object System.Collections.Queue; if ($born.ContainsKey($r)) { if ($born[$r] -ge $from -and $born[$r] -le $seen) { $todo.Enqueue($r) } } else { foreach ($k in @($kids[$r])) { if ($k -and $born[$k] -ge $from -and $born[$k] -le $seen) { $todo.Enqueue($k) } } }
while ($todo.Count) { $x=$todo.Dequeue(); $ids+=$x; foreach ($k in @($kids[$x])) { if ($k -and $k -ne $x -and $born[$k] -ge $born[$x] -and $ids -notcontains $k) { $todo.Enqueue($k) } } } }
$ids=@($ids | Sort-Object -Unique | Where-Object { $_ -ne $PID -and $_ -ne ${process.pid} })`;
const END = `; if ($ids.Count) { Stop-Process -Id $ids -Force -ErrorAction SilentlyContinue }`;
let root = 0; const note = () => writeFileSync(path.join(place(me), 'who.json'), JSON.stringify({ pid: process.pid, since: T0, root, cmd: cmd.slice(0, 120) }));
const dead = s => { const i = info(s); if (i) return !alive(i.pid); try { return Date.now() - statSync(place(s)).mtimeMs > 10_000; } catch { return false; } };
const clean = s => { const i = info(s); if (i && win) try { ps(everything(s, i.since, i.root, statSync(path.join(place(s), 'who.json')).mtimeMs) + END); } catch {} rmSync(place(s), { recursive: true, force: true }); };   // a test whose session was closed: what it left running ends here
const taken = () => PLACES.filter(s => existsSync(place(s))), take = () => { for (const s of PLACES) if (existsSync(place(s)) && dead(s)) clean(s); for (const s of PLACES) try { mkdirSync(place(s)); me = s; note(); return true; } catch (e) { if (e.code !== 'EEXIST') throw e; } return false; };
process.on('exit', () => { if (me >= 0 && info(me)?.pid === process.pid) rmSync(place(me), { recursive: true, force: true }); });
const end = Date.now() + WAIT_S * 1000; let told = false; while (!take()) { if (Date.now() > end) no(`${AT_ONCE} tests are running already`); if (!told) { told = true; console.log(`LAPTOP: ${AT_ONCE} tests are running already, waiting for a place`); } await sleep(BEAT); }
let l = await load(BEAT * 1.5); while (!mayStart(N, taken().length, l)) { if (Date.now() > end) no(`already ${l} % busy, no room for another test`); console.log(`LAPTOP: ${l} % busy, waiting`); await sleep(BEAT * 2); l = await load(BEAT * 1.5); }
while (!memoryForOneMore(memory())) { const m = gb(memory()); if (Date.now() > end) no(`only ${m} GB of memory free, a test needs ${NEEDS} and ${KEEP_FREE} stay free`); console.log(`LAPTOP: ${m} GB of memory free, waiting for ${NEEDS + KEEP_FREE}`); await sleep(BEAT * 2); }
// ---- the limit: every program the test starts inherits it. It becomes smaller when another session starts a test, and larger again afterwards
let tight = false; const share = () => { const x = width(N, taken().length); return tight ? narrow(x) : x; };
const limit = () => { w = share(); if (win) ps(`${everything(me, T0, root, Date.now())}; foreach ($i in $ids + ${process.pid}) { try { (Get-Process -Id $i -ErrorAction Stop).ProcessorAffinity = ${mask(N, me, w)} } catch {} }`); };
w = width(N, taken().length); if (win) { ps(`(Get-Process -Id ${process.pid}).ProcessorAffinity = ${mask(N, me, w)}`); os.setPriority(0, os.constants.priority.PRIORITY_BELOW_NORMAL); }
console.log(`LAPTOP: ${l} % busy, ${taken().length} test(s) at once, this one gets ${w} of ${N} threads (${Math.round(percent(N, taken().length))} %), ${gb(memory())} GB of memory free`);
const p = spawn('bash', ['-c', cmd], { stdio: 'inherit', detached: !win, cwd: cwd || undefined, env: { ...E, TEST_ON_LAPTOP: '1', POOL: '1' } }), stop = () => { try { if (win) for (let i = 0; i < 2; i++) ps(everything(me, T0, root, Date.now()) + END); /* twice: for what started in between */ else process.kill(-p.pid, 'SIGKILL'); } catch {} };
root = p.pid || 0; note();
for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(s, () => { stop(); process.exit(143); });
let done = false, code = 1, over = 0, low = 0, calm = 0, tightFor = 0, least = memory(), top = 0, sum = 0, times = 0, again = 0; p.on('close', c => { done = true; code = c ?? 1; }); p.on('error', broken);
while (!done) { l = await load(BEAT); if (done) break; top = Math.max(top, l); sum += l; times++;
  if (info(me)?.pid !== process.pid) { stop(); broken('another test took the place of this one'); }
  note(); const m = memory(); least = Math.min(least, m); if (tight) { tightFor++; calm = l <= MAX - 20 ? calm + 1 : 0; if (calm >= 5) { tight = false; } }
  if (share() !== w) { limit(); again = 1; console.log(`LAPTOP: ${taken().length} test(s) at once now, this one gets ${w} threads`); } else if (again) { again = 0; limit(); }   // (once more: for programs that started in between)
  over = l > MAX ? over + 1 : 0; low = m < KEEP_FREE ? low + 1 : 0; if (over < 3 && low < 3) continue;
  // too much for 6 seconds: the test that started last gives way, the others go on. Processor: half its threads first. Memory: only ending helps.
  const why = low >= 3 ? `under ${KEEP_FREE} GB of free memory for 6 seconds (${gb(m)} GB)` : `over ${MAX} % for 6 seconds (${l} %)`, memoryOut = low >= 3; over = low = 0;
  if (taken().some(s => (info(s)?.since || 0) > T0)) continue;
  if (!memoryOut && !tight && narrow(w) < w) { tight = true; calm = 0; limit(); console.log(`LAPTOP: ${why}, this test started last and goes on with ${w} threads`); continue; }
  stop(); console.log(`LAPTOP: ${why}, this test started last and was stopped`); no('stopped'); }
if (tightFor) console.log(`LAPTOP: for ${Math.round(tightFor * BEAT / 1000)} s this test had only half its threads: a time-out in it may come from that, run that test again before looking for a fault`);
console.log(`LAPTOP: done, whole computer ${times ? Math.round(sum / times) : l} % on average, ${top} % at most, never less than ${gb(least)} GB of memory free`); process.exit(code);
