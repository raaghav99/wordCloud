// UI8: the live page can be found and shared, a preview stays hidden, and nothing but the head changes.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { pathToFileURL } from 'node:url';
// run-tests.sh runs this in a copy: the tests one level higher, the page of the preview in the main folder
const HERE = path.dirname(fileURLToPath(import.meta.url)), ROOT = [path.join(HERE, '..'), path.join(HERE, '../..')].find(d => fs.existsSync(path.join(d, 'server/live-head.mjs')));
const { liveHead, SITE } = await import(pathToFileURL(path.join(ROOT, 'server/live-head.mjs')));
const page = fs.readFileSync([path.join(ROOT, 'preview205/index.html'), path.join(ROOT, 'index.html')].find(f => fs.existsSync(f)), 'utf8');

test('UI8: the live page: listed, own title, sentence and picture', () => {
  const live = liveHead(page), head = live.slice(0, live.indexOf('<style>'));
  assert.doesNotMatch(head.replaceAll('../preview202/', './'), /noindex|preview/i); assert.match(head, /<title>Sculta Racer: /); assert.match(head, /name="description" content=".{60,160}"/);
  assert.ok(head.includes(`og:image" content="${SITE}share.jpg"`)); assert.equal((live.match(/<title>/g) || []).length, 1);
  assert.equal(live.slice(live.indexOf('<style>')), page.slice(page.indexOf('<style>')), 'the game itself is untouched');
});
test('UI8: the picture is a real 1200 x 630 JPEG and small enough for WhatsApp (300 KB)', () => {
  const b = fs.readFileSync(path.join(ROOT, 'server/share.jpg')); assert.equal(b.readUInt16BE(0), 0xffd8); assert.ok(b.length < 300_000, b.length + ' bytes');
  let i = 2; while (!(b[i] === 0xff && b[i + 1] >= 0xc0 && b[i + 1] <= 0xc2)) i += 2 + b.readUInt16BE(i + 2); assert.deepEqual([b.readUInt16BE(i + 7), b.readUInt16BE(i + 5)], [1200, 630]);
});
test('UI8: previews stay hidden; a page without the known head stops the build', () => {
  assert.match(page, /name="robots" content="noindex/); assert.throws(() => liveHead('<html><head></head></html>'));
});
