const root = process.argv[2];
const { startEnv, openGame } = await import(root + '/tests/helpers.mjs');
const env = await startEnv();
for (const [t, mob] of [[1, true], [1, false]]) { const g = await openGame(env, { track: t, mobile: mob, size: mob ? { width: 800, height: 360 } : { width: 960, height: 540 }, draw: true }); await new Promise(r => setTimeout(r, 3500)); await g.race(); await g.place(60, { speed: 30 }); await g.tick(3, 30);
  await g.ev(sr => { sr.renderer.render(sr.scene, sr.camera); });
  console.log(root.split('/').pop(), 'mobile', mob, JSON.stringify(await g.ev(sr => ({ calls: sr.renderer.info.render.calls, tris: sr.renderer.info.render.triangles })))); await g.close(); }
await env.close(); process.exit(0);
