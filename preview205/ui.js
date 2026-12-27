// Menu building blocks: icons, setting rows (one definition, shown wherever it is useful), the settings panel, track outlines, the loading screen.
// game.js owns the settings themselves; every row says how to read and write its own value.
import { deskPage } from './desk.js?v=546';
const SVG = {
  flag: '<path d="M5 21V4m0 1c5-3 9 3 14 0v9c-5 3-9-3-14 0"/>', users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.6-4 3-6 6.500-6s5.900 2 6.500 6M16 5a3.500 3.500 0 0 1 0 6.500M18 14.500c2 .8 3.200 2.700 3.500 5.500"/>',
  gauge: '<path d="M4.200 18a9 9 0 1 1 15.600 0M12 14l4.500-5.500"/><circle cx="12" cy="14" r="1.600"/>', bolt: '<path d="M13 2 5 13.500h6L10 22l9-12h-6.500z"/>', gear: '<circle cx="12" cy="12" r="3.200"/><path d="M12 2.500v3m0 13v3M2.500 12h3m13 0h3M5.300 5.300l2.100 2.100m9.200 9.200 2.100 2.100m0-13.400-2.100 2.100m-9.200 9.200-2.100 2.100"/>',
  danger: '<path d="M12 3 22 20.500H2zM12 9.500v5.500m0 2.700v.1"/>',
  help: '<circle cx="12" cy="12" r="9.500"/><path d="M9.200 9.300a2.900 2.900 0 1 1 4.300 2.500c-1 .6-1.500 1.100-1.500 2.200m0 3.200v.1"/>', wrench: '<path d="M20.500 6.500a5 5 0 0 1-6.700 6.200L7 19.500a2.100 2.100 0 0 1-3-3l6.800-6.800A5 5 0 0 1 17 3l-3 3 .7 3.300 3.300.7z"/>',
  camera: '<path d="M3 8h4l1.500-2.500h7L17 8h4v11H3z"/><circle cx="12" cy="13" r="3.500"/>', back: '<path d="M4 5v5h5M4.500 10a8 8 0 1 1-.4 4"/>', door: '<path d="M14 4h5v16h-5M4 12h10m-3.500-3.500L14 12l-3.500 3.500"/>',
  play: '<path d="M7 4.500v15l12-7.500z"/>', link: '<path d="M10 14a4 4 0 0 0 5.700 0l3.600-3.600a4 4 0 0 0-5.700-5.700L12 6.300M14 10a4 4 0 0 0-5.700 0l-3.600 3.600a4 4 0 0 0 5.700 5.700l1.600-1.600"/>',
  plus: '<path d="M12 5v14M5 12h14"/>', key: '<circle cx="8" cy="15" r="4.500"/><path d="m11.300 11.700 8.200-8.200M16 7l3 3"/>', left: '<path d="M15 5l-7 7 7 7"/>', close: '<path d="M5 5l14 14M19 5 5 19"/>', menu: '<path d="M4 7h16M4 12h16M4 17h16"/>', down: '<path d="M12 4v11m-4.500-4L12 15.500 16.500 11M5 20h14"/>', stop: '<path d="M6 6h12v12H6z"/>',
};
export const icon = n => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${SVG[n] || ''}</svg>`;
for (const e of document.querySelectorAll('[data-ic]')) e.insertAdjacentHTML('afterbegin', icon(e.dataset.ic));
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };


// ---------- setting rows ----------
// def: { id, tab, label, note, opts: [[value, text], ...], get(), set(value) -> optional problem text, lock() -> reason it cannot change now, when: false hides it }
let DEFS = [];
const shown = new Set();   // every row on the page: one change redraws them all
export function defineSettings(defs) { DEFS = defs.filter(d => d.when !== false); }
export const setting = id => DEFS.find(d => d.id === id);
export async function choose(id, v) { const d = setting(id); if (!d || (d.lock && d.lock())) return; const problem = await d.set(v); refresh(); if (problem) for (const r of shown) if (r.d === d) r.note.textContent = problem; }
export function row(id) {
  const d = setting(id); if (!d) return document.createDocumentFragment();
  const e = el('div', 'srow'), txt = el('div', 'stxt'), note = el('small', '', d.note), seg = el('div', 'seg'); e.dataset.set = id;
  const name = el('span', '', d.label); name.id = 'lb' + Math.random().toString(36).slice(2, 8); txt.append(name, note); seg.setAttribute('role', 'group'); seg.setAttribute('aria-labelledby', name.id);
  for (const [v, t] of d.opts) { const b = el('button', '', t); b.type = 'button'; b.dataset.v = String(v); b.onclick = ev => { ev.stopPropagation(); choose(id, v); }; seg.append(b); }
  e.append(txt, seg); shown.add({ e, d, note, seg }); return e;
}
export function refresh() {
  for (const r of shown) {
    if (!r.e.isConnected && r.was) { shown.delete(r); continue; } if (r.e.isConnected) r.was = true;
    const now = String(r.d.get()), lock = r.d.lock && r.d.lock(); r.note.textContent = lock || r.d.note || ''; r.e.classList.toggle('locked', !!lock);
    for (const b of r.seg.children) { const on = b.dataset.v === now; if (r.d.text) b.textContent = r.d.text(+b.dataset.v); b.classList.toggle('on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); b.disabled = !!lock; }
  }
}
/** the two choices everybody needs before driving, in every [data-ctl] place (start menu, joining a room, the room) */
export function controlStrips(ids, keysHint) { for (const c of document.querySelectorAll('[data-ctl]')) { c.replaceChildren(...ids.map(row)); if (keysHint) c.append(el('p', 'keys', keysHint)); } refresh(); }

// ---------- settings panel: one category at a time ----------
const $set = document.getElementById('settings'), $tabs = document.getElementById('stabs'), $rows = document.getElementById('srows');
let tab = null, onClose = null, before = null; const DESK = 'Bug or idea';
export const settingsOpen = () => !$set.hidden;
// setting a key: the very next key goes to `f` and to nothing else; closing or moving on gives it null
let grab = null, eatUp = false;
export function grabKey(f) { const g = grab; grab = null; if (g) g(null); grab = f; }
addEventListener('keyup', e => { if (eatUp) { eatUp = false; e.preventDefault(); } }, true);   // (Space must not press the button again when it is let go)
function showTab(t) {
  grabKey(null);
  tab = t; for (const b of $tabs.children) { const on = b.dataset.t === t; b.setAttribute('aria-selected', on ? 'true' : 'false'); b.tabIndex = on ? 0 : -1; }
  $rows.replaceChildren(...t === DESK ? [deskPage()] : DEFS.filter(d => d.tab === t).map(d => row(d.id))); $rows.scrollTop = 0; refresh();
}
export function openSettings(t, closed) {
  before = document.activeElement; onClose = closed || null;
  if (!$tabs.children.length) for (const n of [...new Set(DEFS.map(d => d.tab).filter(Boolean)), DESK]) { const b = el('button', '', n); b.type = 'button'; b.dataset.t = n; b.setAttribute('role', 'tab'); b.onclick = () => showTab(n); $tabs.append(b); }
  $set.hidden = false; showTab(t || tab || DEFS[0].tab); $tabs.querySelector('[aria-selected=true]').focus({ preventScroll: true });
}
export function closeSettings() { if ($set.hidden) return; grabKey(null); $set.hidden = true; if (before && before.isConnected) before.focus({ preventScroll: true }); const f = onClose; onClose = null; if (f) f(); }
document.getElementById('sclose').onclick = closeSettings;
$set.addEventListener('pointerdown', e => { e.stopPropagation(); if (e.target === $set) closeSettings(); });
addEventListener('keydown', e => {
  if ($set.hidden) return;
  if (grab) { const g = grab; grab = null; eatUp = true; e.preventDefault(); e.stopImmediatePropagation(); g(e.code); return; }
  if (e.code === 'Escape') { e.preventDefault(); closeSettings(); }
  else if (/^Arrow/.test(e.code) && e.target.parentNode === $tabs) { const k = [...$tabs.children], n = k[(k.indexOf(e.target) + (/Down|Right/.test(e.code) ? 1 : k.length - 1)) % k.length]; showTab(n.dataset.t); n.focus(); e.preventDefault(); }
  e.stopImmediatePropagation();   // (the game underneath must not react to these keys)
}, true);

// ---------- track outline from its control points ----------
export function outline(pts) {
  const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]), x0 = Math.min(...xs), y0 = Math.min(...ys), w = Math.max(...xs) - x0, h = Math.max(...ys) - y0, k = 100 / Math.max(w, h), P = pts.map(([x, y]) => [(x - x0) * k + 6, (y - y0) * k + 6]), mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], f = p => p.map(v => v.toFixed(1)).join(' ');
  return `<svg class="outline" viewBox="0 0 ${(w * k + 12).toFixed(0)} ${(h * k + 12).toFixed(0)}" aria-hidden="true"><path d="M${f(mid(P[P.length - 1], P[0]))}${P.map((p, i) => `Q${f(p)} ${f(mid(p, P[(i + 1) % P.length]))}`).join('')}Z"/></svg>`;
}

// ---------- loading: a bar that really follows what is still missing ----------
const bars = {};
export function progress(where, part, text) { const e = document.getElementById(where); if (!e) return; const b = bars[where] = Math.max(part > 0 ? bars[where] || 0 : 0, Math.min(1, part)); e.querySelector('.bar i').style.transform = `scaleX(${b.toFixed(3)})`; if (text != null) e.querySelector('.ltxt').textContent = text; }
