import test from 'node:test';
import { startEnv, openGame } from './helpers.mjs';
test('mob', async () => {
  const env = await startEnv();
  const g = await openGame(env, { track: 1, mobile: true, size: { width: 640, height: 300 } });
  await g.race(); await g.sim(12);
  await g.page.evaluate(() => { const b = document.getElementById('blastbtn'); b.style.display = 'block'; b.textContent = '💥 BLAST'; });
  await g.page.screenshot({ path: '/tmp/shots/mob-117b.png' });
  await g.close(); await env.close();
});
