// KEY TRACKER: what the keyboard sent, next to what the car and the picture did, and how long that took. Settings > Display > Key tracker shows it live;
// a short summary (counts and times only) goes to the diagnostic log after a race. The raw log is window.__keys in #debug.
import { actionOf } from './binds.js?v=514';
const nameOf = code => { const a = actionOf(code); return a === 'back' || a === 'cam' ? null : a; };
const down = {}, log = [], wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), mid = a => a.length ? Math.round([...a].sort((x, y) => x - y)[a.length >> 1]) : null, worst = a => a.length ? Math.round(Math.max(...a)) : null;
let open = [], ended = null, S, last = null, box = null, shown = false;
const fresh = () => { S = { presses: 0, missed: 0, react: [], view: [], stop: [], alone: 0, wrong: 0, wait: [], paint: [], frames: [], blocks: 0, block: 0 }; }; fresh();
const isDown = n => Object.keys(down).some(c => down[c] && nameOf(c) === n);
const put = o => { log.push(o); if (log.length > 4000) log.shift(); };
addEventListener('keydown', e => { const n = nameOf(e.code); if (!n || e.repeat) return; S.wait.push(performance.now() - e.timeStamp); const had = isDown(n); down[e.code] = true; put({ t: e.timeStamp, from: 'keyboard', key: n, on: 1 }); if (!had) open.push({ n, t: e.timeStamp }); }, true);
addEventListener('keyup', e => { const n = nameOf(e.code); if (!n) return; down[e.code] = false; put({ t: e.timeStamp, from: 'keyboard', key: n, on: 0 }); if (n === 'left' || n === 'right') ended = { t: e.timeStamp }; }, true);
// THE BROWSER'S OWN SHARE: wait = from the key to our code; paint = from the key to the next picture on the screen (the browser measures it);
// block = something that held the browser up for more than 50 ms (the game itself, an extension, another program)
const watch = (type, f, o = {}) => { try { new PerformanceObserver(l => { for (const e of l.getEntries()) f(e); }).observe({ type, ...o }); } catch { /* this browser cannot measure it */ } };
watch('event', e => { if (e.name === 'keydown') S.paint.push(e.duration); }, { durationThreshold: 16 });
watch('longtask', e => { if (last) { S.blocks++; S.block = Math.max(S.block, e.duration); put({ t: e.startTime, from: 'browser', blocked: Math.round(e.duration) }); } });
addEventListener('blur', () => { for (const c in down) down[c] = false; open = []; });
/** once per frame, after the picture is made. q: { racing, busy (contact, flying or drifting), inp, steer, h (car), view, now } */
export function keyFrame(q) {
  if (!q.racing) { open = []; ended = last = null; paint(q); return; }
  const now = performance.now(), dh = last ? wrap(q.h - last.h) : 0, dv = last ? wrap(q.view - last.view) : 0, L = isDown('left'), R = isDown('right'), side = L === R ? 0 : L ? 1 : -1;
  if (frameAt && last) { S.frames.push(q.now - frameAt); if (S.frames.length > 9000) S.frames.shift(); } frameAt = q.now;
  trace(q, dh, side, now);
  for (const o of open) {
    const s = o.n === 'left' ? 1 : o.n === 'right' ? -1 : 0;
    if (!o.game && (s ? dh * s > 1e-4 : q.inp[{ gas: 'gas', brake: 'brake', drift: 'hand', nitro: 'nitro' }[o.n]])) { o.game = now - o.t; S.react.push(o.game); S.presses++; if (s && cur) cur.car = Math.round(o.game); put({ t: now, from: 'game', key: o.n, after: Math.round(o.game) }); }
    if (s && o.game && !o.view && dv * s > 1e-4) { o.view = now - o.t; S.view.push(o.view); if (cur) cur.view = Math.round(o.view); put({ t: now, from: 'picture', key: o.n, after: Math.round(o.view) }); }
    if (!o.game && now - o.t > 400) { if (isDown(o.n) && !(s && side !== s)) { S.presses++; S.missed++; put({ t: now, from: 'game', key: o.n, missed: 1 }); } o.done = true; }
    if (o.game && (!s || o.view || now - o.t > 600)) o.done = true;
  }
  open = open.filter(o => !o.done);
  if (ended && side) ended = null;
  if (ended && Math.abs(dh) < 2e-5) { S.stop.push(now - ended.t); put({ t: now, from: 'game', key: 'straight', after: Math.round(now - ended.t) }); ended = null; }
  quiet = side || ended || q.busy ? 0 : quiet + 1;
  if (quiet > 3 && Math.abs(dh) > 2e-4) { S.alone++; put({ t: now, from: 'game', turnedAlone: +(dh * 57.3).toFixed(3) }); }
  if (side && side === held && now - since > 250 && !q.busy && dh * side < -1e-4) S.wrong++;
  if (side !== held) { held = side; since = now; }
  last = { h: q.h, view: q.view }; paint(q);
}
let frameAt = 0, quiet = 0, held = 0, since = 0;
// every left / right press as one short word: L or R, held ms, car ms, picture ms, km/h, degrees turned while held, degrees after letting go. "L180,22,40,215,9.1,1.2"
let words = [], cur = null;
function trace(q, dh, side, now) {
  if (cur && side !== cur.side) { if (!cur.up) cur.up = now; cur.after += dh; if (side || now - cur.up > 350) { words.push(`${cur.side > 0 ? 'L' : 'R'}${Math.round(cur.up - cur.t)},${cur.car ?? '-'},${cur.view ?? '-'},${Math.round(q.kmh)},${(cur.deg * 57.3).toFixed(1)},${(cur.after * 57.3).toFixed(1)}`);  if (words.length > 300) words.shift(); cur = null; } }
  else if (cur) cur.deg += dh;
  if (side && !cur) cur = { side, t: now, deg: dh, after: 0 };
}
export function keyWords() { const w = words; words = []; return w; }
export const keySummary = () => ({ presses: S.presses, missed: S.missed, browserMs: mid(S.wait), browserWorst: worst(S.wait), screenMs: mid(S.paint), screenWorst: worst(S.paint), frameMs: S.frames.length ? +[...S.frames].sort((a, b) => a - b)[S.frames.length >> 1].toFixed(1) : null, frameWorst: worst(S.frames), slowFrames: S.frames.filter(x => x > 34).length, blocks: S.blocks, blockWorst: Math.round(S.block), carMs: mid(S.react), carWorst: worst(S.react), viewMs: mid(S.view), viewWorst: worst(S.view), stopMs: mid(S.stop), stopWorst: worst(S.stop), turnedAlone: S.alone, wrongWay: S.wrong });
export const keyReset = fresh, keyLog = () => log;
export function keyShow(on) { shown = on; if (on && !box) { box = document.createElement('div'); box.id = 'keytrack'; box.innerHTML = '<div></div><div></div><p></p>'; document.body.append(box); } if (box) box.hidden = !on; }
const KEYS = [['left', '◀'], ['gas', '▲'], ['brake', '▼'], ['right', '▶'], ['drift', 'Drift'], ['nitro', 'Nitro']];
let was = '', tick = 0;
function paint(q) {
  if (!shown || ++tick % 6) return;
  const g = { left: q.steer > 0.02, right: q.steer < -0.02, gas: q.inp.gas, brake: q.inp.brake, drift: q.inp.hand, nitro: q.inp.nitro }, m = keySummary();
  const row = (name, f) => `<b>${name}</b>` + KEYS.map(([k, t]) => `<i class="${f(k) ? 'on' : ''}">${t}</i>`).join('');
  const s = [row('Keyboard', isDown), row('Car', k => g[k]), m.presses ? `Browser ${m.browserMs} ms, car ${m.carMs} ms, picture ${m.viewMs ?? '–'} ms. Missed keys: ${m.missed}. Browser blocked: ${m.blocks}` : 'Press a key while racing'];
  if (s.join() === was) return; was = s.join(); s.forEach((h, i) => { if (box.children[i].innerHTML !== h) box.children[i].innerHTML = h; });
}
