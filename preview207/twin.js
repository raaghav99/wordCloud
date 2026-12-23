// (207, experiment by the owner) two joysticks and nothing else. The left stick holds the BACK of the car, the right stick the FRONT; the car drives forward by itself.
//   right stick alone: normal steering.      sticks apart: the two ends go opposite ways and the car spins.
//   both to one side: the whole car is pushed over; hold it and it jumps and rolls that way. In the air the sticks keep it rolling, letting go levels it.
//   both up: nitro.  both down: brake.       Keyboard, to try it on a computer: A D W S = left stick, arrows = right stick.
export const TW = { on: true, l: [0, 0], r: [0, 0], steer: 0, spin: 0, side: 0, lean: 0, rolls: 0 };
const el = {}, ids = { l: null, r: null }, down = new Set(), KEYS = { KeyA: ['l', 0, -1], KeyD: ['l', 0, 1], KeyW: ['l', 1, 1], KeyS: ['l', 1, -1], ArrowLeft: ['r', 0, -1], ArrowRight: ['r', 0, 1], ArrowUp: ['r', 1, 1], ArrowDown: ['r', 1, -1] };
const cut = v => Math.abs(v) < 0.1 ? 0 : Math.max(-1, Math.min(1, (v - Math.sign(v) * 0.1) / 0.85));
export function twinBuild() {
  const box = document.createElement('div'); box.id = 'twin'; box.innerHTML = '<div class="stick" data-s="l"><i></i><b>Back</b></div><div class="stick" data-s="r"><i></i><b>Front</b></div>'; document.body.append(box);
  for (const s of ['l', 'r']) { const e = el[s] = box.querySelector(`[data-s=${s}]`);
    const move = p => { const r = e.getBoundingClientRect(), k = r.width * 0.36; let x = (p.clientX - r.left - r.width / 2) / k, y = -(p.clientY - r.top - r.height / 2) / k; const m = Math.hypot(x, y); if (m > 1) { x /= m; y /= m; } TW[s] = [cut(x), cut(y)]; draw(s); };
    e.addEventListener('pointerdown', p => { ids[s] = p.pointerId; try { e.setPointerCapture(p.pointerId); } catch { /* the finger is already gone */ } move(p); p.preventDefault(); });
    e.addEventListener('pointermove', p => { if (ids[s] === p.pointerId) move(p); });
    for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) e.addEventListener(ev, p => { if (ids[s] === p.pointerId) { ids[s] = null; TW[s] = [0, 0]; draw(s); } });
    for (const ev of ['touchstart', 'touchmove']) e.addEventListener(ev, p => { if (p.cancelable) p.preventDefault(); }, { passive: false }); }
  const keys = () => { for (const s of ['l', 'r']) { if (ids[s] != null) continue; const v = [0, 0]; for (const c of down) if (KEYS[c][0] === s) v[KEYS[c][1]] += KEYS[c][2]; TW[s] = v; draw(s); } };
  addEventListener('keydown', e => { if (KEYS[e.code]) { down.add(e.code); keys(); } }, true); addEventListener('keyup', e => { if (down.delete(e.code)) keys(); }, true); addEventListener('blur', twinDrop);
}
export function twinDrop() { down.clear(); for (const s of ['l', 'r']) { ids[s] = null; TW[s] = [0, 0]; if (el[s]) draw(s); } TW.lean = TW.spin = TW.side = 0; }
function draw(s) { const i = el[s].firstChild; i.style.translate = `calc(-50% + ${TW[s][0] * 36}cqw) calc(-50% - ${TW[s][1] * 36}cqw)`; el[s].classList.toggle('on', !!(TW[s][0] || TW[s][1])); }
// what the sticks ask for (steer: +1 = left, as in the game). Called once per step
export function twinRead() {
  const b = TW.l[0], f = TW.r[0], same = b * f > 0 ? Math.sign(b) * Math.min(Math.abs(b), Math.abs(f)) : 0, apart = b * f < 0 ? Math.sign(f) * Math.min(Math.abs(b), Math.abs(f)) : 0;
  TW.side = same; TW.steer = Math.max(-1, Math.min(1, -(f - same) + (b - same) * 0.7)); TW.spin = Math.abs(apart) > 0.45 ? -Math.sign(apart) * (Math.abs(apart) - 0.45) / 0.55 : 0;
  const up = Math.min(TW.l[1], TW.r[1]), dn = Math.max(TW.l[1], TW.r[1]), brake = dn < -0.5; return { gas: !brake, brake, nitro: up > 0.5, hand: Math.abs(apart) > 0.3, left: TW.steer > 0.3, right: TW.steer < -0.3 };
}
// the car leans while both sticks push the same way; returns the side it goes over to (1 = right), or 0
export function twinLean(dt, sp) {
  const want = sp > 8 ? TW.side : 0; TW.lean += (want - TW.lean) * Math.min(1, (want ? 3.4 : 7) * dt); return Math.abs(TW.lean) > 0.8 ? Math.sign(TW.lean) : 0;
}
