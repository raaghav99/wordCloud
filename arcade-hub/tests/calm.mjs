// Waits until the computer has little to do, before a browser test set: other work on it makes such tests slow, hot and falsely red. Gives up waiting after 15 minutes and says so.
import os from 'node:os';
const now = () => os.cpus().reduce((a, c) => { const t = Object.values(c.times).reduce((x, y) => x + y); return [a[0] + t, a[1] + c.times.idle]; }, [0, 0]), wait = ms => new Promise(r => setTimeout(r, ms)), end = Date.now() + 15 * 60_000;
for (;;) { const a = now(); await wait(6000); const b = now(), busy = 100 - (b[1] - a[1]) / (b[0] - a[0]) * 100; if (busy < 50) break; if (Date.now() > end) { console.log(`the computer is still busy (${Math.round(busy)} %): tests that watch the clock may fail`); break; } await wait(10_000); }
