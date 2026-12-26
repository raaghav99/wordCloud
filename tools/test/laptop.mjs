// Runs ONE test command on the laptop and keeps the laptop usable (owner's rule, 2026-12-26: never over 70 % of the processor).
//   node tools/test/laptop.mjs "<command>"        ends with 75 = "not now, or stopped: use GitHub instead"
// A quarter of the processor at most (the command can only use 4 of 16 threads), low priority, one test at a time over all Claude sessions,
// starts only under 45 % load, stops itself after 6 seconds over 70 %, whoever causes the load.
import { spawn, execFileSync } from 'node:child_process'; import { mkdirSync, rmSync, writeFileSync, readFileSync, existsSync } from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const MAX = Math.min(70, +(process.env.TRY_MAX || 70)), START = 45, WAIT_S = +(process.env.WAIT_S || 90), cmd = process.argv[2], win = process.platform === 'win32', LOCK = path.join(existsSync('D:/Cache') ? 'D:/Cache' : os.tmpdir(), 'one-test-at-a-time');
if (!cmd) { console.log('which command?'); process.exit(2); }
const sleep = ms => new Promise(r => setTimeout(r, ms)), now = () => os.cpus().reduce((a, c) => { const t = Object.values(c.times).reduce((x, y) => x + y); return [a[0] + t, a[1] + c.times.idle]; }, [0, 0]);
const load = async ms => { const a = now(); await sleep(ms); const b = now(); return Math.round(100 - (b[1] - a[1]) / (b[0] - a[0]) * 100); };
const alive = pid => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } }, no = why => { console.log(`LAPTOP: ${why}. Use GitHub: bash tools/test.sh full, or: bash tools/test.sh github <suites>`); process.exit(75); };
const take = () => { try { mkdirSync(LOCK); writeFileSync(path.join(LOCK, 'pid'), String(process.pid)); return true; } catch { let p = 0; try { p = +readFileSync(path.join(LOCK, 'pid'), 'utf8'); } catch {} if (p && !alive(p)) rmSync(LOCK, { recursive: true, force: true }); return false; } };
const end = Date.now() + WAIT_S * 1000; let told = false; while (!take()) { if (Date.now() > end) no('another session is testing'); if (!told) { told = true; console.log('LAPTOP: another session is testing, waiting'); } await sleep(2000); }
const free = () => rmSync(LOCK, { recursive: true, force: true }); process.on('exit', free);
let l = await load(3000); while (l > START) { if (Date.now() > end) no(`already ${l} % busy (starts under ${START} %)`); console.log(`LAPTOP: ${l} % busy, waiting`); await sleep(5000); l = await load(3000); }
// the threads at the end of the list, so that everything else keeps the others; every program the test starts inherits this, and is found by it when it has to stop
const n = os.cpus().length, k = Math.max(1, Math.floor(n / 4)), MASK = win ? Number(((1n << BigInt(k)) - 1n) << BigInt(n - k)) : 0, ps = s => execFileSync('powershell', ['-NoProfile', '-Command', s], { encoding: 'utf8' });
if (win) { try { ps(`(Get-Process -Id ${process.pid}).ProcessorAffinity = ${MASK}`); os.setPriority(0, os.constants.priority.PRIORITY_BELOW_NORMAL); } catch { no('the limit could not be set'); } }
console.log(`LAPTOP: ${l} % busy, starting on ${k} of ${n} threads`);
const bash = win ? (process.env.EXEPATH ? path.join(process.env.EXEPATH, '../usr/bin/bash.exe') : 'bash') : 'bash', p = spawn(win && !existsSync(bash) ? 'bash' : bash, ['-c', cmd], { stdio: 'inherit', detached: !win, env: { ...process.env, TEST_ON_LAPTOP: '1', POOL: '1' } });
const stop = () => { try { if (win) ps(`Get-Process | Where-Object { $_.Id -ne ${process.pid} -and $_.Id -ne $PID -and $_.ProcessorAffinity -eq ${MASK} } | Stop-Process -Force -ErrorAction SilentlyContinue`); else process.kill(-p.pid, 'SIGKILL'); } catch {} };
for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(s, () => { stop(); process.exit(143); });
let done = false, code = 1, over = 0, top = 0, sum = 0, times = 0; p.on('close', c => { done = true; code = c ?? 1; }); p.on('error', e => { console.log(String(e)); done = true; });
while (!done) { l = await load(2000); top = Math.max(top, l); sum += l; times++; over = l > MAX ? over + 1 : 0; if (over >= 3 && !done) { stop(); console.log(`LAPTOP: over ${MAX} % for 6 seconds (${l} %), test stopped`); no('stopped'); } }
console.log(`LAPTOP: done, whole computer ${times ? Math.round(sum / times) : l} % on average, ${top} % at most`); process.exit(code);
