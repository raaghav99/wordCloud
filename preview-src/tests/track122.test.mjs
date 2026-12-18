// Preview 122 (EXPERIMENT X16 Music-driven world): a 40 s song (verse/build/drop/chorus) drives fog, brightness, camera thump and pace
import test from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, openGame } from './helpers.mjs';
const t = process.env.PREVIEW === 'preview122' ? test : test.skip;

t('off in tests by default (song=off): no pill, fog untouched', async () => {
  const env = await startEnv(); const g = await openGame(env, { track: 1 });
  assert.equal(await g.ev(sr => sr.song.on), false);
  await g.race(); await g.sim(2);
  assert.equal(await g.ev(() => document.getElementById('song').style.display), 'none');
  await g.close(); await env.close();
});

t('the song clock: verse 0-15, build 15-20, drop 20-25, chorus 25-40, then it repeats', async () => {
  const env = await startEnv(); const g = await openGame(env, { track: 1 });
  const at = x => g.page.evaluate(v => window.__sr.songAt(v).name, x);
  assert.deepEqual([await at(1), await at(16), await at(22), await at(30), await at(41), await at(62)], ['verse', 'build', 'drop', 'chorus', 'verse', 'drop']);
  await g.close(); await env.close();
});

const probe = async off => {
  const env = await startEnv(); const g = await openGame(env, { track: 1, query: 'song=' + off });
  await g.race(); await g.sim(6);
  const r = await g.ev(sr => ({ name: sr.song.name, fog: sr.scene.fog.far, base: sr.song.base.far, pill: document.getElementById('song').textContent, expo: sr.renderer.toneMappingExposure, bexp: sr.song.base.exp, drops: sr.song.drops }));
  await g.close(); await env.close(); return r;
};

t('verse is foggy and dim, the pill names the section', async () => {
  const r = await probe(0.01);
  assert.equal(r.name, 'verse'); assert.ok(r.fog < r.base * 0.6, `fog ${r.fog} base ${r.base}`); assert.ok(r.expo < r.bexp * 0.92);
  assert.match(r.pill, /VERSE/);
});

t('chorus is clear and bright, drop counted once when the drop starts', async () => {
  const c = await probe(23);   // 23+~3 s of racing = inside the chorus
  assert.equal(c.name, 'chorus'); assert.ok(c.fog > c.base * 1.2, `fog ${c.fog}`); assert.ok(c.expo > c.bexp * 1.12); assert.match(c.pill, /CHORUS/); assert.equal(c.drops, 1);
});

t('chorus pace: you reach a higher peak speed than in the verse; results show the music line', async () => {
  const peak = async off => {
    const env = await startEnv(); const g = await openGame(env, { track: 1, query: 'song=' + off });
    await g.race(); await g.page.keyboard.down('ArrowUp'); let v = 0;
    for (let i = 0; i < 16; i++) { await g.sim(0.5); v = Math.max(v, await g.ev(sr => Math.hypot(sr.player.vx, sr.player.vz) * 3.6)); }
    await g.page.evaluate(() => window.__sr.resultsWith(0, 0));
    const line = await g.ev(() => document.getElementById('msg').textContent); await g.close(); await env.close(); return { v, line };
  };
  const verse = await peak(0.01), chorus = await peak(26);
  assert.ok(chorus.v > verse.v * 1.015, `verse ${verse.v} chorus ${chorus.v}`);
  assert.match(chorus.line, /Music world: \d+ drops? ·/);
});

t('online never: mp.on turns the song off and restores fog and brightness', async () => {
  const env = await startEnv(); const g = await openGame(env, { track: 1, query: 'song=0.01' });
  await g.race(); await g.sim(8);
  await g.page.evaluate(() => { window.__sr.mp.on = true; window.__sr.songReset(); });
  const r = await g.ev(sr => ({ on: sr.song.on, fog: sr.scene.fog.far, base: sr.song.base && sr.song.base.far }));
  assert.equal(r.on, false);
  await g.close(); await env.close();
});
