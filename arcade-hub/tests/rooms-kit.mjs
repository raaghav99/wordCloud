// What the online tests of Carrom and Brawl Arena share: the room server (wrangler dev), a file server, a browser, and people with a slow, uneven line.
// ROOMS_PAGE = address of a deployed game instead (then its real rooms are used). Needs NODE_PATH (playwright) and WRANGLER.
import { cool } from './cool.mjs'; import assert from 'node:assert/strict'; import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { spawn, execSync } from 'node:child_process'; import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), ROOT = path.join(HERE, '../../depth-arcade'), T = { '.html': 'text/html', '.js': 'text/javascript', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.mp3': 'audio/mpeg', '.glb': 'model/gltf-binary' };
export async function stage({ folder, port, ready }) {
  const live = process.env.ROOMS_PAGE; let proc, files, base = live; const { chromium } = createRequire(path.join(process.env.NODE_PATH, 'x.js'))('playwright');
  if (!live) {
    files = http.createServer((q, r) => { let f = decodeURIComponent(q.url.split('?')[0]); if (f.endsWith('/')) f += 'index.html'; fs.readFile(path.join(ROOT, f), (e, b) => { r.writeHead(e ? 404 : 200, { 'content-type': T[path.extname(f)] || 'application/octet-stream' }); r.end(e ? '' : b); }); }); await new Promise(r => files.listen(0, '127.0.0.1', r)); base = `http://127.0.0.1:${files.address().port}/${folder}/`;
    proc = spawn(process.execPath, [process.env.WRANGLER, 'dev', '-c', path.join(HERE, '../../rooms/wrangler.jsonc'), '--port', String(port), '--var', 'FAST:test', '--inspector-port', '0', '--ip', '127.0.0.1', '--persist-to', `${process.env.SHOTS || process.env.TEMP}/rooms-${port}`], { stdio: 'ignore' }); for (let i = 0; ; i++) { try { if ((await fetch(`http://127.0.0.1:${port}/`)).ok) break; } catch { /* not up yet */ } assert.ok(i < 80, 'the room server starts'); await new Promise(r => setTimeout(r, 500)); }
  }
  const browser = cool(await chromium.launch({ channel: 'msedge', args: ['--use-angle=d3d11', '--mute-audio', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'] }));
  return { async close() { await browser.close(); files?.close(); if (proc) try { process.platform === 'win32' ? execSync(`taskkill /pid ${proc.pid} /t /f`, { stdio: 'ignore' }) : proc.kill(); } catch { /* gone */ } },
    /** ms = extra delay each way, uneven but in order */
    async person(name, { room = '', ms = 45, size = { width: 640, height: 400 }, touch = false, q = '', ls = {} } = {}) {
      const ctx = await browser.newContext({ viewport: size, hasTouch: touch, isMobile: touch }), page = await ctx.newPage(), errors = []; page.on('pageerror', e => errors.push(e.message));
      await page.addInitScript(([name, ms, ls]) => { try { localStorage.setItem('da-name', name); for (const k in ls) if (!localStorage.getItem(k)) localStorage.setItem(k, ls[k]); } catch { /* none */ } const W = WebSocket; window.WebSocket = class extends W {
        constructor(u) { super(u); this.o = 0; this.i = 0; this.q = { o: [], i: [] }; } later(k, f) { const n = performance.now(), t = Math.max(this[k], n + ms * (0.7 + Math.random() * 0.9)); this[k] = t; const q = this.q[k]; q.push(f); /* timers round their time and may overtake each other; a real line never does: always the oldest first */ setTimeout(() => { if (q[0] !== f) window.__swaps = (window.__swaps || 0) + 1; q.shift()(); }, t - n); } send(d) { this.later('o', () => { if (this.readyState === 1) super.send(d); }); } set onmessage(f) { super.onmessage = e => this.later('i', () => f(e)); } }; }, [name, ms, ls]);
      await page.goto(base + '?gfx=low' + (live ? '' : `&server=127.0.0.1:${port}`) + (room && '&room=' + room) + q); await page.waitForFunction(ready, null, { timeout: 40000 }); return { page, errors, name, close: () => ctx.close() };
    } };
}
export const people = (p, n) => p.page.waitForFunction(k => document.querySelectorAll('#n-list div').length === k, n, { timeout: 15000 });
export const make = async (p, open) => { await p.page.click(open); await p.page.click('#n-new'); await people(p, 1); return p.page.textContent('#n-c'); };
