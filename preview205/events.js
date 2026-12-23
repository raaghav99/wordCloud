// Small diagnostic events to the game's own server (POST /event -> Cloudflare Workers Logs). No names, no addresses, nothing typed by the player.
// The server ignores them when LOG_EVENTS is not "1" (wrangler.deploy.jsonc). At most 120 per visit, so a loop can never run up a bill.
const BUILD = 'p205-516', sid = Math.random().toString(36).slice(2, 10), last = {};
let left = 120, extra = () => ({});
const ON = !/^(localhost|127\.)|\.github\.io$/i.test(location.hostname) || /[?&]events=1/.test(location.search);
export const eventContext = f => { extra = f; };
export function logEvent(ev, data = {}, gapMs = 0) {
  const now = Date.now();
  if (!ON || left <= 0 || (gapMs && now - (last[ev] || 0) < gapMs)) return false;
  last[ev] = now; left--;
  let ctx = {}; try { ctx = extra(); } catch { /* the game is not ready yet */ }
  const s = JSON.stringify({ ev, build: BUILD, sid, ...ctx, ...data }).slice(0, 1900);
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
