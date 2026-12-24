// AIR RESISTANCE of the design against the Racer (1): drag, plus a little for the downforce it makes. A slippery car keeps pulling at high speed and
// builds speed quickly past its top speed (FLOW); a draggy, high-downforce one builds it slowly.
const airOf = S => (S.drag / 1.178) * Math.pow(Math.max(0.1, S.Cl) / 0.583, 0.2);
const flowStep = (S, n) => FLOW_BASE_S * airOf(S) * Math.pow(1 + (FLOW_GROW - 1) * airOf(S) ** 2.5, n);   // seconds of flat-out driving for the next +1 km/h
// (205) NO LIMIT (experimental, races against the computer only). player.flowTop is "your top": it rises while you drive flat out, nitro raises it for good, and after a
// drift, a brake or a corner the car pulls straight back to it. It rises evenly for ever, and a mistake costs time, not your top.
let NOLIM = false;   // set when a race starts (resetRace), so one race is never half and half
const bestKey = k => (NOLIM ? 'bestx:' : 'best:') + k;   // its lap times are kept apart from the normal ones
const NL = { rise: 2, nos: 5.3, fade: 3, keep: 0.75, dirt: 2.8, lift: 10 };   // the owner's rules: +1 km/h every 2 s, always (a slippery car a bit sooner); nitro is as strong as in the main game (a full tank:
// about +67 km/h for the Racer) but at ANY speed, and three quarters of what it added stay as your new top (200 -> 280 -> 260)
function stepNoLimit(S, c, vf, prevVf, maxV, thr, wantNos, dt) {
  const road = state.mode === 'racing' && thr && !c.brake && !player.off && !player.lockT, slide = !!c.hand;
  // nitro below your top: back to your last top at once (about half a second from any speed), and not above it: from there on it pushes as always
  if (wantNos && prevVf >= 0 && prevVf < player.flowTop - 0.5 && state.mode === 'racing' && !c.brake && !slide) return Math.max(vf, Math.min(player.flowTop, prevVf + (45 + 5.5 * (player.flowTop - prevVf)) * dt));
  if (player.off && state.mode === 'racing' && thr && !c.brake && !player.lockT && prevVf > 18) return Math.max(vf, prevVf + ((wantNos ? NL.nos : 0) - NL.dirt) * dt);   // dirt and grass: a little slower, never a wall
  if (!player.flowTop) { if (road && !slide && vf > 0.72 * maxV && (player.accel < 0.3 || wantNos)) player.flowTop = Math.min(vf, MAX_SPEED * S.top); return vf; }
  const top = player.flowTop, health = 1 - 0.6 * player.damage;
  if (!wantNos) player.nosBase = 0;
  if (road && wantNos) {
    const v = Math.max(vf, prevVf + (NL.nos * S.top + (prevVf < top && Math.abs(player.steer) < 0.55 ? 5 + 0.05 * (top - prevVf) : 0)) * dt), base = player.nosBase ||= top;
    player.flowTop = Math.max(top, base + (v - base) * NL.keep); return v;
  }
  if (!road || slide) return vf;
  if (prevVf > top - 0.5) player.flowTop += dt / (NL.rise * airOf(S)) / 3.6 * health;   // at your top (or still above it after the nitro)
  if (prevVf > top) return Math.max(top, vf, prevVf - NL.fade * dt);
  // Below your top (after a knock, a brake, a drift): straight on the car pulls back to it, in a turn it keeps the speed it has. (Without this every turn braked it like a wall of air,
  // 340 -> 236 km/h in 1.5 s, but only after a crash: at your top nothing was lost.) A damaged engine pulls as before, only your top rises more slowly.
  if (prevVf > 18) vf = Math.max(vf, Math.min(top, prevVf + (Math.abs(player.steer) < 0.55 || prevVf > top - 8 ? 5 + 0.05 * (top - prevVf) : 0) * dt));
  return vf;
}
// A slide turns speed into sideways speed and the tyres scrub that off: at 400 km/h one second of drift cost 160. In no limit a drift costs 25 km/h at most
// (all of it after about a second and a half). Only the amount of speed is held, never its direction. The brake, lifting off, the grass and any knock still slow the car.
const DRIFT_COST = 25 / 3.6;
function holdDrift(c, thr, dA, v0, v1, dt) {   // v0 = speed when this step began, v1 = after it. Returns what to multiply the speed with
  const knock = (player.driftEnd || v0) - v0; player.driftEnd = v1;
  if (!thr || c.brake || player.off || player.flip || player.loose > 0 || player.lockT > 0 || dA < 0.03) { player.driftV = 0; return 1; }
  if (!player.driftV) { player.driftV = v0; player.driftLoss = 0; }
  else if (knock > 0.5) player.driftV -= knock;   // a rail or another car took this: do not give it back
  if (c.hand) player.driftLoss = Math.min(DRIFT_COST, player.driftLoss + DRIFT_COST / 1.5 * dt);
  const want = player.driftV - player.driftLoss; if (v1 >= want || v1 < 5) return 1;
  player.driftEnd = want; return want / v1;
}
const flowGain = (S, secs) => { let n = 0; for (let t = flowStep(S, 0); t <= secs && n < 300; t += flowStep(S, n)) n++; return n; };   // km/h earned in that time
// AIR UNDER THE CAR: the speed (m/s) above which a car is light enough to flip; more downforce (wing, low ride, the car itself) raises it
// (m/s; Infinity = never). Downforce holds a car down harder than the air can lift it: from NO_LIFT on it never takes off, at any speed. Below that the
// limit is the design's own: more downforce, more weight, a wide and low body and a shape made for high speed all raise it.
const NO_LIFT = 0.72;
const flipSpeed = S => S.Cl >= NO_LIFT ? Infinity : Math.max(57 * S.top, 224 / 3.6 * Math.pow(1 - S.Cl / NO_LIFT, -0.1) * S.stable);   // (never less than 12% above the cruising speed)
const torque = r => r >= 1 ? 0 : Math.min(1, 0.7 + r * 2.2) * (1 - 0.35 * Math.max(0, r - 0.7) / 0.3); // engine torque curve; 0 at the limiter
