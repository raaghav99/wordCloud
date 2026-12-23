// Placing, aiming and shooting. PULL (standard): slide the striker along its line, pull back and let go. TAP: touch where to aim, set the power, press SHOOT.
import * as THREE from 'three';
import { P, speedOf } from './physics.js?v=301';
import { SEAT_A, rot, placeStriker, strikerX, strikerFree } from './rules.js?v=301';
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/** api: { canvas, cam, G, S, myTurn(), shoot(aim, v), say(text), changed() } */
export function initInput(api) {
  const { canvas, cam, G, S } = api, ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -1), hit = new THREE.Vector3(); let d = null;
  const board = (x, y) => { ndc.set(x / innerWidth * 2 - 1, 1 - y / innerHeight * 2); ray.setFromCamera(ndc, cam); return ray.ray.intersectPlane(plane, hit) ? rot(hit.x, -hit.z, -SEAT_A[G.st.seat]) : null; };   // as the player whose turn it is sees it
  const full = () => clamp(Math.min(innerWidth, innerHeight) * 0.3, 100, 200), DEAD = 16;
  const move = fx => { placeStriker(G.st, clamp(fx, -P.REACH, P.REACH)); api.changed(); };
  const cancel = () => { if (d) { d = null; G.pull = null; api.changed(); } };
  const aimAt = b => { const x = strikerX(G.st), dx = b.x - x, dy = b.y + P.BASE_Y; if (Math.hypot(dx, dy) > 3) { G.aim = Math.atan2(dy, dx); api.changed(); } };
  function fire(aim, pw) { if (!strikerFree(G.st)) { api.say('The striker is on a coin: slide it'); return false; } api.shoot(aim, speedOf(pw)); return true; }
  canvas.addEventListener('pointerdown', e => {
    api.touched(); if (d) { cancel(); return; }   // a second finger: stop, never shoot by accident
    if (!api.myTurn()) { G.fast = e.pointerId; return; } if (e.button) return; const b = board(e.clientX, e.clientY); if (!b) return; G.keys = false;
    const x = strikerX(G.st), near = Math.hypot(b.x - x, b.y + P.BASE_Y) < 5.2, rail = b.y < -33.2;
    d = { id: e.pointerId, sx: e.clientX, sy: e.clientY, b0: b, x0: x, log: [], mode: near ? 'grab' : rail ? 'slide' : S.control === 'tap' ? 'point' : 'pull' };
    if (d.mode === 'slide') { d.x0 = clamp(b.x, -P.REACH, P.REACH); move(b.x); } if (d.mode === 'point') aimAt(b); try { canvas.setPointerCapture(e.pointerId); } catch { /* the finger is already gone */ }
  });
  canvas.addEventListener('pointermove', e => {
    if (!d || e.pointerId !== d.id) return; if (!api.myTurn()) { cancel(); return; } const dx = e.clientX - d.sx, dy = e.clientY - d.sy, l = Math.hypot(dx, dy), b = board(e.clientX, e.clientY); if (!b) return;
    if (d.mode === 'grab' && l > 9) d.mode = Math.abs(dx) > Math.abs(dy) * 1.9 ? 'slide' : S.control === 'tap' ? 'point' : 'pull';
    if (d.mode === 'slide') move(d.x0 + b.x - d.b0.x); else if (d.mode === 'point') aimAt(b);
    else if (d.mode === 'pull') {
      const pw = clamp((l - DEAD) / (full() - DEAD), 0, 1), ax = d.b0.x - b.x, ay = d.b0.y - b.y; if (l > DEAD && Math.hypot(ax, ay) > 0.3) { const a = Math.atan2(ay, ax); G.pull = { aim: a, pw }; d.log.push({ t: e.timeStamp, aim: a, pw, x: e.clientX, y: e.clientY }); if (d.log.length > 40) d.log.shift(); } else G.pull = null; api.changed();
    }
  });
  const up = e => {
    if (G.fast === e.pointerId) G.fast = null; if (!d || e.pointerId !== d.id) return; const q = d, pull = G.pull; d = null; G.pull = null; api.changed(); if (q.mode !== 'pull' || !api.myTurn()) return;
    if (!pull || pull.pw < 0.04) { if (Math.hypot(e.clientX - q.sx, e.clientY - q.sy) > 6 || q.log.length) api.say('Pull back further, then let go'); return; }
    // a lifting finger rolls a little: take the aim from just before, unless it was really still moving
    let s = pull; for (let i = q.log.length - 1; i >= 0; i--) { const h = q.log[i]; if (Math.hypot(h.x - e.clientX, h.y - e.clientY) > 7) break; s = h; if (e.timeStamp - h.t > 55) break; } G.aim = s.aim; fire(s.aim, s.pw);
  };
  canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', e => { if (G.fast === e.pointerId) G.fast = null; cancel(); });
  addEventListener('blur', () => { cancel(); G.fast = null; }); addEventListener('resize', cancel); canvas.addEventListener('contextmenu', e => e.preventDefault());
  canvas.addEventListener('wheel', e => { if (api.myTurn()) { G.pw = clamp(G.pw - Math.sign(e.deltaY) * 0.04, 0.05, 1); G.keys = true; api.changed(); } }, { passive: true });
  addEventListener('keydown', e => {
    if (e.target.tagName === 'INPUT' || e.ctrlKey || e.metaKey || e.altKey) return; if (e.code === 'Escape' || e.code === 'KeyP') { api.pause(); return; } if (!api.myTurn() || d) return;
    const f = e.shiftKey ? 0.25 : 1, k = e.code; let used = true;
    if (k === 'ArrowLeft' || k === 'KeyA') move(strikerX(G.st) - 1.2 * f); else if (k === 'ArrowRight' || k === 'KeyD') move(strikerX(G.st) + 1.2 * f);
    else if (k === 'ArrowUp' || k === 'KeyW') G.pw = clamp(G.pw + 0.04 * f, 0.05, 1); else if (k === 'ArrowDown' || k === 'KeyS') G.pw = clamp(G.pw - 0.04 * f, 0.05, 1);
    else if (k === 'KeyQ') G.aim += 0.012 * f; else if (k === 'KeyE') G.aim -= 0.012 * f; else if ((k === 'Space' || k === 'Enter') && !e.repeat) { if (document.activeElement?.tagName === 'BUTTON') document.activeElement.blur(); fire(G.aim, G.pw); } else used = false;
    if (used) { e.preventDefault(); G.keys = true; api.changed(); }
  });
  return { cancel, fire: () => { if (api.myTurn()) fire(G.aim, G.pw); } };
}
