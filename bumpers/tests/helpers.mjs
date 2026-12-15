// Test helpers for Bumper Rally: static server for the BUILT preview + Playwright launcher.
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url'; import { execSync } from 'node:child_process';
export const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
export const BUILT = n => path.join(REPO, 'depth-arcade/bumpers/preview' + n);
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.png': 'image/png', '.txt': 'text/plain' };
export function serve(root) {
  const s = http.createServer((req, res) => { const u = decodeURIComponent(new URL(req.url, 'http://x').pathname), f = path.join(root, u === '/' ? 'index.html' : u);
    if (!f.startsWith(root)) { res.writeHead(403).end(); return; }
    fs.readFile(f, (e, b) => { if (e) { res.writeHead(404).end(); return; } res.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' }); res.end(b); }); });
  return new Promise(r => s.listen(0, '127.0.0.1', () => r({ base: `http://127.0.0.1:${s.address().port}`, close: () => new Promise(x => { s.closeAllConnections?.(); s.close(x); }) })));
}
export function playwright() {
  const roots = [process.env.NODE_PATH, (() => { try { return execSync('npm root -g', { encoding: 'utf8' }).trim(); } catch { return ''; } })()].filter(Boolean);
  for (const r of roots) { try { return createRequire(path.join(r, 'x.js'))('playwright'); } catch { /* next */ } }
  throw new Error('playwright not found (set NODE_PATH=$(npm root -g))');
}
export async function launch() { const pw = playwright(); return pw.chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }); }
