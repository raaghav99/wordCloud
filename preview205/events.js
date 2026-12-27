// Small diagnostic events to the game's own server (POST /event -> Cloudflare Workers Logs). No names, no addresses, nothing typed by the player.
// The server ignores them when LOG_EVENTS is not "1" (wrangler.deploy.jsonc). At most 120 per visit, so a loop can never run up a bill.
const BUILD = 'p205-545', sid = Math.random().toString(36).slice(2, 10), last = {};
let left = 120, extra = () => ({});
const ON = !/^(localhost|127\.)|\.github\.io$/i.test(location.hostname) || /[?&]events=1/.test(location.search);
// Who counts as a player: not our test programs, and not a device of our own (open the game once with ?mine=1; ?mine=0 takes it back). days = on how many different days this browser has played, kept only on the device: 1 = new, more = came back.
const who = (() => {
  try {
    const q = /[?&]mine=([01])/.exec(location.search), L = localStorage; if (q) { if (q[1] === '1') L.setItem('sr:mine', '1'); else L.removeItem('sr:mine'); }
    const today = new Date().toISOString().slice(0, 10); let [n, day] = (L.getItem('sr:days') || '0 ').split(' '); n = +n || 0; if (day !== today) L.setItem('sr:days', `${++n} ${today}`);
    return navigator.webdriver || L.getItem('sr:mine') ? { days: n, test: true } : { days: n };
  } catch { return navigator.webdriver ? { test: true } : {}; }
})();
export const eventContext = f => { extra = f; };
export const gameFacts = () => { try { return { build: BUILD, ...extra() }; } catch { return { build: BUILD }; } };   // (for a bug report: version, track, car)
export function logEvent(ev, data = {}, gapMs = 0) {
  const now = Date.now();
  if (!ON || left <= 0 || (gapMs && now - (last[ev] || 0) < gapMs)) return false;
  last[ev] = now; left--;
  let ctx = {}; try { ctx = extra(); } catch { /* the game is not ready yet */ }
  const s = JSON.stringify({ ev, build: BUILD, sid, ...who, ...ctx, ...data }).slice(0, 1900);
  try { if (!(navigator.sendBeacon && navigator.sendBeacon('/event', s))) fetch('/event', { method: 'POST', body: s, keepalive: true }).catch(() => {}); } catch { /* never disturb the game */ }
  return true;
}
const text = e => String((e && (e.stack || e.message)) || e).slice(0, 700);
addEventListener('error', e => { if (e.message) logEvent('js_error', { msg: text(e.error || e.message), at: `${String(e.filename || '').split('/').pop()}:${e.lineno}` }, 3000); });
addEventListener('unhandledrejection', e => logEvent('js_error', { msg: text(e.reason) }, 3000));
document.addEventListener('webglcontextlost', () => logEvent('gpu_lost'), true);
// the page died in the middle of a race (iPhone: out of memory) = the flag is still there at the next load
try { const t = sessionStorage.getItem('sr:inrace'); if (t) logEvent('page_died_in_race', { secs: Math.round((Date.now() - +t) / 1000) }); sessionStorage.removeItem('sr:inrace'); } catch { /* blocked storage */ }
addEventListener('pagehide', () => { try { sessionStorage.removeItem('sr:inrace'); } catch { /* ignore */ } });
export const markRace = on => { try { if (on) { if (!sessionStorage.getItem('sr:inrace')) sessionStorage.setItem('sr:inrace', String(Date.now())); } else sessionStorage.removeItem('sr:inrace'); } catch { /* ignore */ } };
