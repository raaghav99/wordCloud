// (205, owner) A RELOAD BRINGS YOU BACK. The page writes down where you are (start menu, garage, track screen, or the race itself) for this browser tab only.
// After a reload the title is skipped and you stand in the same place; a race against the computer waits, paused, with everything as it was. A new visit starts at the title.
const KEY = 'sr:here', MAX_AGE = 30 * 60e3, V = 1;
const flat = v => typeof v === 'number' ? Number.isFinite(v) : v === null || typeof v === 'boolean' || (Array.isArray(v) && v.length < 200 && v.every(x => typeof x === 'number' && Number.isFinite(x)));
/** only plain numbers, yes / no and lists of numbers: no 3D objects */
export const plainOf = o => Object.fromEntries(Object.entries(o).filter(([, v]) => flat(v)));
const read = () => { try { const h = JSON.parse(sessionStorage.getItem(KEY) || 'null'); return h && h.v === V && Date.now() - h.at < MAX_AGE && typeof h.page === 'string' ? h : null; } catch { return null; } };
export const HERE = read();   // where the player was when this page loaded
export function saveHere(h) { try { if (h) sessionStorage.setItem(KEY, JSON.stringify({ ...h, v: V, at: Date.now() })); else sessionStorage.removeItem(KEY); } catch { /* storage is blocked: a reload starts at the title */ } }
/** put saved values back, only those that still exist with the same kind of value */
export function putBack(o, saved) { for (const k in saved || {}) if (flat(saved[k]) && k in o && (o[k] === null || saved[k] === null || typeof o[k] === typeof saved[k])) o[k] = saved[k]; }

// The files stay on the device (sw.js), so a reload or the next visit downloads nothing again
export function keepFiles(v) {
  const on = location.protocol === 'https:' || /[?&]sw=1/.test(location.search);
  if (on && 'serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js?v=' + v).catch(() => { /* private window: the browser's own cache does the work */ });
}
