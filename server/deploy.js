// Production entry (wrangler.deploy.jsonc): the static files are bundled into the Worker by server/build-static.mjs.
import { makeWorker } from './worker.js';
import { FILES } from './static.gen.js';
export { RaceRoom } from './room.js';

const TYPES = { html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', mjs: 'text/javascript; charset=utf-8', hdr: 'application/octet-stream', bin: 'application/octet-stream', txt: 'text/plain; charset=utf-8', ico: 'image/x-icon', glb: 'model/gltf-binary', mp3: 'audio/mpeg', css: 'text/css', json: 'application/json', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', svg: 'image/svg+xml' };
const cache = new Map();

function body(path) {
  if (!cache.has(path)) {
    const [kind, data] = FILES[path];
    cache.set(path, kind === 'b64' ? Uint8Array.from(atob(data), c => c.charCodeAt(0)) : data);
  }
  return cache.get(path);
}

export default makeWorker(request => {
  if (request.method !== 'GET' && request.method !== 'HEAD') return new Response('Method not allowed', { status: 405 });
  let path; try { path = decodeURIComponent(new URL(request.url).pathname); } catch { return new Response('Bad request', { status: 400 }); }   // a broken %-escape is a 400, not a crash
  if (path.endsWith('/')) path += 'index.html';
  if (!FILES[path]) return new Response('Not found', { status: 404 });
  const ext = path.split('.').pop();
  const headers = { 'content-type': TYPES[ext] || 'application/octet-stream', 'cache-control': ext === 'html' ? 'no-cache' : 'public, max-age=3600' };
  return new Response(request.method === 'HEAD' ? null : body(path), { headers });
});
