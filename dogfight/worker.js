// Dogfight server: static files (bundled) + one Durable Object per multiplayer room at /room/<CODE> (WebSocket).
import { FILES, PREVIEW } from './static.gen.js';
export { DogfightRoom } from './room.js';

const TYPES = { html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', css: 'text/css', json: 'application/json', png: 'image/png', glb: 'model/gltf-binary', jpg: 'image/jpeg', svg: 'image/svg+xml' };
const CODE_RE = /^[A-Za-z0-9]{3,12}$/;
const cache = new Map();
const body = p => { if (!cache.has(p)) { const [k, d] = FILES[p]; cache.set(p, k === 'b64' ? Uint8Array.from(atob(d), c => c.charCodeAt(0)) : d); } return cache.get(p); };

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname.startsWith('/room/')) {
      const code = url.pathname.slice(6);
      if (!CODE_RE.test(code)) return new Response('Bad room code', { status: 400 });
      if (request.headers.get('Upgrade') !== 'websocket') return new Response('Expected WebSocket upgrade', { status: 426 });
      return env.DOGFIGHT_ROOM.get(env.DOGFIGHT_ROOM.idFromName(code.toUpperCase())).fetch(request);
    }
    if (request.method !== 'GET' && request.method !== 'HEAD') return new Response('Method not allowed', { status: 405 });
    let p; try { p = decodeURIComponent(url.pathname); } catch { return new Response('Bad request', { status: 400 }); }
    if (p.endsWith('/')) p += 'index.html';
    if (!FILES[p]) return new Response('Not found', { status: 404 });
    const ext = p.split('.').pop();
    return new Response(request.method === 'HEAD' ? null : body(p), { headers: { 'content-type': TYPES[ext] || 'application/octet-stream', 'cache-control': ext === 'html' || PREVIEW ? 'no-cache' : 'public, max-age=300', ...(PREVIEW ? { 'x-robots-tag': 'noindex' } : {}) } });
  },
};
