// Preview 65: when the browser blocks saving, the start menu says so.
import test from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame } from './helpers.mjs';

test('storageOk is true normally and false when setItem throws', async () => {
  const env = await startEnv();
  const g = await openGame(env, { track: 1, size: { width: 800, height: 400 }, menu: true });
  assert.equal(await g.ev(sr => sr.storageOk()), true);
  assert.doesNotMatch(await g.ev(() => document.getElementById('mtip').textContent), /blocks saving/);
  await g.ev(() => { Storage.prototype.__s = Storage.prototype.setItem; Storage.prototype.setItem = () => { throw new Error('quota'); }; });
  assert.equal(await g.ev(sr => sr.storageOk()), false);
  await g.ev(() => { Storage.prototype.setItem = Storage.prototype.__s; });
  await g.close(); await env.close();
});

test('the menu shows the warning when saving is blocked at startup', async () => {
  const env = await startEnv();
  const g = await openGame(env, { track: 1, size: { width: 800, height: 400 }, menu: true });
  await g.ctx.addInitScript(() => { Storage.prototype.setItem = () => { throw new Error('blocked'); }; });
  await g.page.reload();
  await g.page.waitForFunction(() => window.__sr && document.getElementById('mtip'));
  const t = await g.ev(() => document.getElementById('mtip').textContent);
  assert.match(t, /blocks saving/);
  await g.close(); await env.close();
});
