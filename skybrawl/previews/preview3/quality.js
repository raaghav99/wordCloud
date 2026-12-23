// How much this device can draw; Auto times real pictures and picks, a later visit may climb back.
export const LEVEL = { low: { ratio: 1, shadow: 1024, decor: 160 }, medium: { ratio: 1.4, shadow: 1536, decor: 320 }, high: { ratio: 2, shadow: 2048, decor: 520 } };
const KEY = 's3-auto', DOWN = { high: 'medium', medium: 'low', low: 'low' }, UP = { low: 'medium', medium: 'high', high: 'high' }; let fell = false;
export const autoLevel = () => { const v = localStorage.getItem(KEY); return LEVEL[v] ? v : matchMedia('(pointer:coarse)').matches ? 'medium' : 'high'; };
export function measure(renderer, scene, cam) { const gl = renderer.getContext(), px = new Uint8Array(4), T = []; for (let i = 0; i < 12; i++) { const t = performance.now(); renderer.render(scene, cam); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); if (i > 3) T.push(performance.now() - t); } return Math.min(...T); }
export function judge(level, ms) { let next = level; if (ms > 13) { next = DOWN[level]; fell = true; } else if (ms < 6 && !fell) next = UP[level]; localStorage.setItem(KEY, next); return next; }
