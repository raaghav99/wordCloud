// Phones: the first tap on a button hides the browser's bars (full screen; sideways where the game wants it), like Sculta Racer. Whoever leaves full screen is left alone until they press Play again.
// The same file in Sky Brawl, Brawl Arena and Carrom (rooms/tests/shared.test.mjs). iPhones have no full screen for web pages: there "Add to Home Screen" opens the game without bars (app.webmanifest).
export function fullOnPhones({ sideways, play }) {
  const d = document, root = d.documentElement, phone = () => matchMedia('(pointer:coarse)').matches && !matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches, on = () => d.fullscreenElement || d.webkitFullscreenElement; let left = false, was = false, seen = ''; const size = () => innerWidth + 'x' + innerHeight; seen = size(); addEventListener('resize', () => { seen = size(); }, true);
  const changed = () => { const n = !!on(); if (was && !n) left = true; was = n; for (const t of [60, 400, 900]) setTimeout(() => { if (size() !== seen) dispatchEvent(new Event('resize')); }, t); /* some phones do not say it themselves; without a real change stay quiet: the games let go of the stick on it */ }; d.addEventListener('fullscreenchange', changed); d.addEventListener('webkitfullscreenchange', changed);
  addEventListener('click', e => {
    const go = e.target.closest?.(play); if (!phone() || on() || (left && !go) || e.target.closest?.('input,select,textarea,a')) return; const f = root.requestFullscreen || root.webkitRequestFullscreen; if (!f) return; left = false;
    try { Promise.resolve(f.call(root, { navigationUI: 'hide' })).then(() => sideways && screen.orientation?.lock?.('landscape')).catch(() => {}); } catch { /* not allowed here */ }
  }, true);
}
