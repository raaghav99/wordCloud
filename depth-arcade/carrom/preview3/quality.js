// How much this device can draw. Auto times a few real pictures on the graphics chip and picks a level; it can be chosen by hand in Settings.
export const LEVEL = {
  low: { ratio: 1, shadow: 1024, board: 1024, gloss: false }, medium: { ratio: 1.5, shadow: 1536, board: 2048, gloss: false }, high: { ratio: 2, shadow: 2048, board: 2048, gloss: true } };
const KEY = 'c3-auto';
export const autoLevel = () => { const v = localStorage.getItem(KEY); return LEVEL[v] ? v : matchMedia('(pointer:coarse)').matches ? 'medium' : 'high'; };
/** Milliseconds for one picture. Reading one pixel back makes the browser wait for the chip. */
export function measure(renderer, scene, cam) { const gl = renderer.getContext(), px = new Uint8Array(4), T = []; for (let i = 0; i < 12; i++) { const t = performance.now(); renderer.shadowMap.needsUpdate = true; renderer.render(scene, cam); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); if (i > 3) T.push(performance.now() - t); } return Math.min(...T); }
const DOWN = { high: 'medium', medium: 'low', low: 'low' }, UP = { low: 'medium', medium: 'high', high: 'high' }; let fell = false;
/** The next level to use. One busy moment must not lower the picture for good: a later visit climbs back if there is plenty of time to spare. */
export function judge(level, ms) { let next = level; if (ms > 14) { next = DOWN[level]; fell = true; } else if (ms < 7 && !fell) next = UP[level]; localStorage.setItem(KEY, next); return next; }
