// Keeps the laptop cool while the browser tests run: low priority for everything a test file starts, one page after the other, and pages that draw at most FPS pictures a second.
// The games count time, not pictures, so they play the same. JOBS=3 FPS=60 for a strong computer. Imported first by every browser test.
import os from 'node:os';
export const JOBS = Math.max(1, +(process.env.JOBS || 1)), FPS = +(process.env.FPS || 24);
try { os.setPriority(0, os.constants.priority.PRIORITY_BELOW_NORMAL); } catch { /* not allowed: normal then */ }   // Windows hands it on to the browser and the room server
const slow = fps => { const raf = window.requestAnimationFrame.bind(window), gap = 1000 / fps - 4, wait = new Map(); let n = 0, last = 0, on = false; const tick = t => { if (t - last < gap) { raf(tick); return; } last = t; on = false; const l = [...wait.values()]; wait.clear(); for (const f of l) { try { f(t); } catch (e) { setTimeout(() => { throw e; }); } } }; window.requestAnimationFrame = f => { wait.set(++n, f); if (!on) { on = true; raf(tick); } return n; }; window.cancelAnimationFrame = i => wait.delete(i); };
/** every page of this browser draws calmly */
export function cool(browser) { const make = browser.newContext.bind(browser); browser.newContext = async o => { const c = await make(o); if (FPS < 60) await c.addInitScript(slow, FPS); return c; }; return browser; }
