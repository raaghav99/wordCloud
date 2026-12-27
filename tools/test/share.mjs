// How the laptop is shared. The 70 % belong to ALL tests of ALL Claude sessions together: with n tests at once each gets 70 / n, and never more than a quarter of the computer.
export const MAX = 70, AT_ONCE = 3;                                                       // (a fourth waits: with 2 threads the 3D tests run into their time limits)
export const quarter = threads => Math.max(1, Math.floor(threads / 4));
export const width = (threads, n) => Math.max(1, Math.min(quarter(threads), Math.floor(threads * MAX / 100 / Math.max(1, n))));   // threads for each of n tests
export const percent = (threads, n) => width(threads, n) / threads * 100;
/** the threads of place s (0, 1, 2), from the end of the list; no two places ever share one */
export const mask = (threads, s, w) => { const q = quarter(threads), low = threads - q * (s + 1); return Number(((1n << BigInt(w)) - 1n) << BigInt(low)); };
/** Memory in GB (owner, 2026-12-27): tests may use what there is, but this much always stays free; and a test needs about this much to begin with. */
export const KEEP_FREE = 1.5, NEEDS = 1;
export const memoryForOneMore = free => free - NEEDS >= KEEP_FREE;
/** too busy: the test gets half its threads first, and is stopped only if that is not enough */
export const narrow = w => Math.max(1, Math.ceil(w / 2));
/** may one more test start? load: what the whole computer does now; n: tests at once with this one */
export const mayStart = (threads, n, load) => Math.max(load, percent(threads, n) * (n - 1)) + percent(threads, n) <= MAX;
