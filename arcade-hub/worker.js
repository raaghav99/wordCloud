// Depth Arcade hub. Each game lives at /<slug>. Games that already run elsewhere are simple redirects
// (add a new game = one line in GAMES). Everything else is the hub page, inlined (asset upload 401s here).
const GAMES = {
  sculta: { redirect: 'https://sculta-racer.temp66081.workers.dev/' }, // Sculta Racer (rooms + multiplayer live there)
  dogfight: { redirect: 'https://depth-dogfight.temp66081.workers.dev/' }, // fighter-jet dogfight (AI mode + online rooms)
  // brawl:    { redirect: '...' },   // Brawl-Stars-like arena - not built yet
  // mutant:   { redirect: '...' },   // Mutant Year Zero-like tactics - idea stage
};

const HUB = "<!doctype html>\n<html lang=\"en\"><head><meta charset=\"utf-8\">\n<meta name=\"viewport\" content=\"width=device-width,initial-scale=1\">\n<title>Depth Arcade</title>\n<style>\n:root{color-scheme:dark}\n*{box-sizing:border-box}\nbody{margin:0;min-height:100vh;font-family:system-ui,sans-serif;color:#e8ecf4;\n background:radial-gradient(1200px 600px at 50% -10%,#24305a,#0b0e1a 70%)}\nheader{text-align:center;padding:56px 16px 24px}\nh1{margin:0;font-size:clamp(2.2rem,7vw,4rem);letter-spacing:.04em}\nh1 span{color:#6ea8ff}\np.tag{margin:8px 0 0;opacity:.7}\nmain{max-width:980px;margin:0 auto;padding:16px;display:grid;gap:16px;\n grid-template-columns:repeat(auto-fit,minmax(220px,1fr))}\n.card{display:block;text-decoration:none;color:inherit;padding:22px;border-radius:16px;\n background:#141a2e;border:1px solid #2a3558;transition:transform .15s,border-color .15s}\na.card:hover{transform:translateY(-4px);border-color:#6ea8ff}\n.card h2{margin:0 0 6px;font-size:1.25rem}\n.card p{margin:0;opacity:.75;font-size:.95rem}\n.badge{display:inline-block;margin-top:14px;padding:3px 10px;border-radius:99px;font-size:.75rem;background:#1f2b4d}\n.live .badge{background:#1d5c3a}\n.soon{opacity:.55}\n</style></head><body>\n<header><h1>DEPTH <span>ARCADE</span></h1><p class=\"tag\">3D games in your browser</p></header>\n<main>\n <a class=\"card live\" href=\"/sculta\"><h2>\ud83c\udfce\ufe0f Sculta Racer</h2><p>3D racing with drift, nitro and online rooms.</p><span class=\"badge\">Play</span></a>\n <a class=\"card live\" href=\"/dogfight\"><h2>\u2708\ufe0f Dogfight</h2><p>Fighter jets: practice vs AI pilots, or online rooms.</p><span class=\"badge\">Play</span></a>\n <div class=\"card soon\"><h2>\ud83d\udca5 Brawl Arena</h2><p>Simple Brawl-Stars-style multiplayer arena.</p><span class=\"badge\">Coming soon</span></div>\n <div class=\"card soon\"><h2>\ud83c\udfaf Carrom 3D</h2><p>Wooden-board carrom for 2\u20134 friends, turn by turn.</p><span class=\"badge\">Coming soon</span></div>\n <div class=\"card soon\"><h2>\u2622\ufe0f Mutant Tactics</h2><p>Post-apocalyptic stealth and turn-based tactics.</p><span class=\"badge\">Idea stage</span></div>\n</main>\n</body></html>\n";

export default {
  async fetch(request) {
    const url = new URL(request.url);
    const slug = url.pathname.split('/')[1]?.toLowerCase();
    const game = slug && GAMES[slug];
    if (game) {
      // keep ?room=CODE style invite params when redirecting
      const target = new URL(game.redirect);
      target.search = url.search;
      return Response.redirect(target.toString(), 302);
    }
    return new Response(HUB, { headers: { 'content-type': 'text/html; charset=utf-8' } });
  },
};
