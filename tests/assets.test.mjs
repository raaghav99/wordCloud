// Static asset integrity: car.glb structure, every imported file exists, cache-bust versions agree. No browser needed.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, parseGlb, DEFAULT_BUILD } from './helpers.mjs';

const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');

test('assets/car.glb is a valid GLB with the node names the game depends on', () => {
  const { version, json } = parseGlb(path.join(ROOT, 'assets/car.glb'));
  assert.equal(version, 2, 'glTF version');
  const names = new Set((json.nodes || []).map(n => n.name));
  const required = ['body', 'w1', 'w2', 'w3', 'w4', 'r1', 'r2', 'r3', 'r4', 'd1', 'd2', 'd3', 'd4'];
  const missing = required.filter(n => !names.has(n));
  assert.deepEqual(missing, [], `car.glb is missing mesh nodes: ${missing.join(', ')} (have: ${[...names].join(', ')})`);
  assert.ok(json.meshes && json.meshes.length > 0, 'no meshes');
  assert.ok(json.scenes && json.scenes.length > 0, 'no scenes');
});

for (const file of ['car.glb', 'car-muscle.glb']) test(`${file}: body and wheel meshes (w*, r*, d*) are actual meshes with materials; the body is textured (or plain colour for the parts car); the file stays small`, () => {
  const { json } = parseGlb(path.join(ROOT, `assets/${file}`));
  const byName = Object.fromEntries(json.nodes.map(n => [n.name, n]));
  for (const n of ['body', 'w1', 'w2', 'w3', 'w4', 'r1', 'r2', 'r3', 'r4', 'd1', 'd2', 'd3', 'd4']) {
    assert.ok(byName[n].mesh !== undefined, `node ${n} must reference a mesh (game.js traverses isMesh)`);
    const prims = json.meshes[byName[n].mesh].primitives;
    assert.ok(prims.every(p => p.material !== undefined), `mesh of node ${n} has a primitive without a material (game clones o.material)`);
  }
  const bodyMat = json.materials[json.meshes[byName.body.mesh].primitives[0].material];
  if (file !== 'car-ferrari.glb') assert.ok(bodyMat.pbrMetallicRoughness.baseColorTexture, 'the body material has the paint texture (the livery shader recolours it)');
  else assert.ok(!bodyMat.pbrMetallicRoughness.baseColorTexture && bodyMat.pbrMetallicRoughness.baseColorFactor.slice(0, 3).every(v => v === 1), 'the plain-colour car has a white base so the game can tint it');
  const tris = json.meshes.reduce((n, m) => n + m.primitives.reduce((k, p) => k + json.accessors[p.indices].count / 3, 0), 0);
  assert.ok(tris < 40000, 'phone budget: ' + tris + ' triangles');
  assert.ok(fs.statSync(path.join(ROOT, `assets/${file}`)).size < 1.4e6, 'car.glb should stay under 1.4 MB (download time on mobile data)');
});

// static `import ... from '...'`, `export ... from '...'` and side-effect `import '...'` statements at the start of a line
const imports = (src) => [...src.matchAll(/^\s*(?:import|export)\b[^'";]*?\bfrom\s*['"]([^'"]+)['"]|^\s*import\s*['"]([^'"]+)['"]/gm)].map(m => m[1] || m[2]);

test('every module imported by index.html / game.js / world.js / audio.js / vendor exists', () => {
  const html = read('index.html');
  const importMap = JSON.parse(html.match(/<script type="importmap">([\s\S]*?)<\/script>/)[1]).imports;
  assert.ok(importMap.three, 'importmap must map "three"');
  const seen = new Set(), queue = [];
  const resolveFrom = (from, spec) => {
    const clean = spec.split('?')[0];
    if (importMap[clean]) return path.join(ROOT, importMap[clean]);
    assert.ok(clean.startsWith('.') || clean.startsWith('/'), `${from}: unmapped bare import "${spec}"`);
    return path.resolve(path.dirname(path.join(ROOT, from)), clean);
  };
  for (const m of html.matchAll(/<script[^>]*\ssrc="([^"]+)"/g)) queue.push(['index.html', m[1]]);
  assert.ok(queue.length > 0, 'index.html has no module script');
  while (queue.length) {
    const [from, spec] = queue.shift();
    const file = resolveFrom(from, spec);
    assert.ok(fs.existsSync(file), `${from} imports "${spec}" but ${path.relative(ROOT, file)} does not exist`);
    const rel = path.relative(ROOT, file);
    if (seen.has(rel) || !rel.endsWith('.js')) continue;
    seen.add(rel);
    for (const s of imports(fs.readFileSync(file, 'utf8'))) queue.push([rel, s]);
  }
  for (const must of ['game.js', 'world.js', 'audio.js', 'vendor/three.module.js', 'vendor/loaders/GLTFLoader.js', 'vendor/three.core.js', 'vendor/utils/SkeletonUtils.js']) assert.ok(seen.has(must), `${must} not reached from index.html`);
});

test('cache-bust ?v= query is identical on every game module import (stale-module guard)', () => {
  // A mismatch (e.g. game.js?v=7 importing world.js?v=6) makes the browser load two copies of a module -> two separate `track` objects.
  const versions = new Map();
  for (const f of ['index.html', 'game.js', 'world.js', 'audio.js', 'mp.js']) {
    for (const m of read(f).matchAll(/['"]\.\/(game|world|audio|mp)\.js\?v=([\w.-]+)['"]/g)) {
      if (!versions.has(m[2])) versions.set(m[2], []);
      versions.get(m[2]).push(`${f}->${m[1]}.js`);
    }
  }
  assert.ok(versions.size >= 1, 'expected ?v= imports');
  assert.equal(versions.size, 1, 'inconsistent ?v= versions: ' + JSON.stringify([...versions]));
});

test('project files referenced by the docs exist (car.sculta, assets, vendor licence)', () => {
  for (const f of ['car.sculta', 'assets/car.glb', 'vendor/LICENSE-three', 'index.html']) assert.ok(fs.existsSync(path.join(ROOT, f)), f + ' missing');
});

test('helpers DEFAULT_BUILD mirrors the one in game.js', () => {
  const m = read('game.js').match(/const DEFAULT_BUILD = (\{[^}]*\});/);
  assert.ok(m, 'DEFAULT_BUILD not found in game.js');
  assert.deepEqual(Function('return ' + m[1])(), DEFAULT_BUILD);
});

test('assets/valley/pbr: the CC0 photo textures are there (colour + normal + roughness where used) with their licence note', () => {
  for (const f of ['asphalt_color.jpg', 'asphalt_normal.jpg', 'asphalt_rough.jpg', 'grass_color.jpg', 'grass_normal.jpg', 'soil_color.jpg', 'gravel_color.jpg', 'gravel_normal.jpg', 'LICENSE.txt'])
    assert.ok(fs.existsSync(path.join(ROOT, 'assets/valley/pbr', f)), f + ' missing');
  assert.match(read('assets/valley/pbr/LICENSE.txt'), /CC0/);
});
