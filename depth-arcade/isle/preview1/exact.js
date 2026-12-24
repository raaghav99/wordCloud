// sin, cos, atan2, hypot and exp from + - * / and the square root only. Those give the same last digit in every browser; the built-in ones do not,
// and online every player's own game computes the whole match.
const P2 = Math.PI / 2;
const s0 = x => { const q = x * x; return x * (1 + q * (-1 / 6 + q * (1 / 120 + q * (-1 / 5040 + q * (1 / 362880 + q * (-1 / 39916800 + q / 6227020800)))))); }, c0 = x => { const q = x * x; return 1 + q * (-1 / 2 + q * (1 / 24 + q * (-1 / 720 + q * (1 / 40320 + q * (-1 / 3628800 + q * (1 / 479001600 - q / 87178291200)))))); };
export const sin = x => { const n = Math.round(x / P2), r = x - n * P2, k = n & 3; return k === 0 ? s0(r) : k === 1 ? c0(r) : k === 2 ? -s0(r) : -c0(r); }, cos = x => { const n = Math.round(x / P2), r = x - n * P2, k = n & 3; return k === 0 ? c0(r) : k === 1 ? -s0(r) : k === 2 ? -c0(r) : s0(r); };
const at = t => { let a = 0; if (t > 0.41421356) { a = Math.PI / 4; t = (t - 1) / (t + 1); } let k = 1; if (t > 0.2 || t < -0.2) { t = t / (1 + Math.sqrt(1 + t * t)); k = 2; } const q = t * t; let s = 0; for (let n = 21; n > 0; n -= 2) s = (n % 4 === 1 ? 1 : -1) / n + q * s; return a + k * t * s; };   // 0 <= t <= 1
export const atan2 = (y, x) => { const a = Math.abs(y), b = Math.abs(x); if (a === 0 && b === 0) return 0; let r = a <= b ? at(a / b) : P2 - at(b / a); if (x < 0) r = Math.PI - r; return y < 0 ? -r : r; };
export const hypot = (x, y) => Math.sqrt(x * x + y * y);
export const exp = x => { const n = Math.ceil(Math.abs(x) * 4), h = n ? x / n : 0; let s = 1; for (let i = 12; i > 0; i--) s = 1 + h / i * s; let r = 1; for (let i = 0; i < n; i++) r *= s; return r; };
