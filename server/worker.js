// Sculta Racer server: serves the game (static files) and runs one Durable Object per multiplayer room.
// GET /room/<CODE> with a WebSocket upgrade -> RaceRoom for that code. Everything else -> static files.
// Static files come from the ASSETS binding (wrangler dev / tests) or, when deployed with wrangler.deploy.jsonc,
// from the bundle built by server/build-static.mjs (see server/deploy.js).
export { RaceRoom } from './room.js';

const CODE_RE = /^[A-Za-z0-9]{3,12}$/;
// Where a NEW room lives. A room is ONE Durable Object: every player's traffic goes through that single instance, so a player's
// delay is simply their distance to it. Without a hint Cloudflare puts it next to whoever opens the room first (a Delhi phone got
// Paris). We pick the region instead: 'me' (Middle East) is roughly halfway between Europe and Singapore, so friends there and
// here get a similar delay. The player who CREATES the room can choose another one with ?loc=apac|me|weur|eeur|enam|wnam|sam|oc|afr
// on the page address. Only used when a room code is first created; an existing room stays where it is.
const REGIONS = ['wnam', 'enam', 'sam', 'weur', 'eeur', 'apac', 'oc', 'afr', 'me'];
export const DEFAULT_REGION = 'me';

export function makeWorker(serveStatic) {
  return {
    async fetch(request, env) {
      const url = new URL(request.url);
      if (url.pathname.startsWith('/room/')) {
        const code = url.pathname.slice(6);
        if (!CODE_RE.test(code)) return new Response('Bad room code', { status: 400 });
        if (request.headers.get('Upgrade') !== 'websocket') return new Response('Expected WebSocket upgrade', { status: 426 });
        const stub = env.RACE_ROOM.get(env.RACE_ROOM.idFromName(code.toUpperCase()), { locationHint: REGIONS.includes(url.searchParams.get('loc')) ? url.searchParams.get('loc') : DEFAULT_REGION });
        return stub.fetch(request);
      }
      return serveStatic(request, env);
    },
  };
}

export default makeWorker((request, env) => env.ASSETS.fetch(request));
