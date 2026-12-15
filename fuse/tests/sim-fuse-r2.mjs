// Balance sim: seat 0 plays like a typical human (AI machinery with a given skill); others use their AI skill. Prints win share + tension stats.
import { newGame, step, CFG } from '../previews/preview1/rules.js';
import { newAI, aiTaps } from '../previews/preview1/ai.js';
export function sim(humanSkill, matches = 300, n = 8) {
  let wins = 0, sole = 0, close = 0, spread = 0, secs = 0, selfBoom = 0;
  for (let m = 0; m < matches; m++) {
    let s = newGame(n, 1000 + m); const ai = newAI(n, 77 + m); ai.skill[0] = humanSkill; let steps = 0;
    while (s.phase !== 'over' && steps++ < 60 * 300) s = step(s, aiTaps(ai, s, -1, 1 / 60), 1 / 60);
    if (s.winners.includes(0)) { wins += 1 / s.winners.length; if (s.winners.length === 1) sole++; }
    const mx = Math.max(...s.strikes), mn = Math.min(...s.strikes); spread += mx - mn; if (mx - mn <= 1) close++; secs += steps / 60; selfBoom += s.strikes[0];
  }
  return { humanSkill, winShare: wins / matches, soleWinRate: sole / matches, avgSpread: spread / matches, closeFinish: close / matches, avgSecs: secs / matches, avgStrikesHuman: selfBoom / matches };
}
if (import.meta.url === `file://${process.argv[1]}`) for (const k of [0.4, 0.6, 0.8, 1.0]) console.log(JSON.stringify(sim(k)));
