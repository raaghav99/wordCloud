// Sculta Racer server: serves the game (static files) and runs one Durable Object per multiplayer room.
// GET /room/<CODE> with a WebSocket upgrade -> RaceRoom for that code. Everything else -> static files.
// Static files come from the ASSETS binding (wrangler dev / tests) or, when deployed with wrangler.deploy.jsonc,
// from the bundle built by server/build-static.mjs (see server/deploy.js).
export { RaceRoom } from './room.js';

const CODE_RE = /^[A-Za-z0-9]{3,12}$/;

export function makeWorker(serveStatic) {
  return {
    async fetch(request, env) {
      const url = new URL(request.url);
      if (url.pathname.startsWith('/room/')) {
        const code = url.pathname.slice(6);
        if (!CODE_RE.test(code)) return new Response('Bad room code', { status: 400 });
        if (request.headers.get('Upgrade') !== 'websocket') return new Response('Expected WebSocket upgrade', { status: 426 });
        const stub = env.RACE_ROOM.get(env.RACE_ROOM.idFromName(code.toUpperCase()));
        return stub.fetch(request);
      }
      return serveStatic(request, env);
    },
  };
}

export default makeWorker((request, env) => env.ASSETS.fetch(request));
