import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { copyFile, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const manifest = JSON.parse(await readFile(join(root, 'package.json'), 'utf8'));
const artifact = join(root, 'artifacts/package.tgz');
await rm(artifact, { force: true });
const work = await mkdtemp(join(tmpdir(), 'wayfarer-package-'));
const npm = process.env.npm_execpath;
assert.ok(npm, 'Run this check with npm run test:package.');

try {
  const result = JSON.parse(execFileSync(process.execPath, [
    npm, 'pack', '--ignore-scripts', '--json', '--pack-destination', work,
  ], { cwd: root, encoding: 'utf8' }));
  assert.equal(result.length, 1, 'Expected exactly one npm tarball.');
  const [packed] = result;
  assert.equal(packed.name, manifest.name);
  assert.equal(packed.version, manifest.version);
  const paths = new Set(packed.files.map(file => file.path));
  for (const required of [
    'package.json', 'README.md', 'LICENSE', 'lib/index.js', 'lib/index.d.ts',
    'dist/index.html', 'dist/docs.html', 'dist/games/catalog.yaml',
    'dist/games/last-shift/game.yaml', 'dist/games/glasshouse/game.yaml',
    'dist/games/last-light/game.yaml', 'dist/art/lantern.png', 'dist/art/winding-key.svg',
    'dist/licenses/wayfarer-MIT.txt', 'dist/licenses/zod-MIT.txt', 'dist/licenses/yaml-ISC.txt',
  ]) assert.ok(paths.has(required), `Missing packed file: ${required}`);
  for (const path of paths)
    assert.match(path, /^(?:lib\/|dist\/|docs\/|package\.json$|README\.md$|LICENSE(?:\.[^/]+)?$)/, `Unexpected packed file: ${path}`);

  const consumer = join(work, 'consumer');
  await mkdir(consumer);
  await writeFile(join(consumer, 'package.json'), JSON.stringify({
    private: true,
    type: 'module',
    dependencies: {
      [manifest.name]: `file:${join(work, packed.filename)}`,
      yaml: manifest.dependencies.yaml,
    },
    devDependencies: {
      typescript: manifest.devDependencies.typescript,
      '@types/node': manifest.devDependencies['@types/node'],
    },
  }));
  execFileSync(process.execPath, [npm, 'install', '--ignore-scripts', '--no-audit', '--no-fund'], { cwd: consumer, stdio: 'inherit' });
  const installed = join(consumer, 'node_modules', manifest.name);
  const license = await readFile(join(root, 'LICENSE'), 'utf8');
  assert.equal(JSON.parse(await readFile(join(installed, 'package.json'), 'utf8')).license, 'MIT');
  assert.equal(await readFile(join(installed, 'LICENSE'), 'utf8'), license);
  assert.equal(await readFile(join(installed, 'dist/licenses/wayfarer-MIT.txt'), 'utf8'), license);
  await writeFile(join(consumer, 'tsconfig.json'), JSON.stringify({
    compilerOptions: {
      target: 'ES2022', lib: ['ES2022'], module: 'NodeNext', strict: true,
      types: ['node'], noEmitOnError: true, outDir: 'out',
    },
    include: ['consumer.ts'],
  }));
  await writeFile(join(consumer, 'consumer.ts'), `
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { parse } from 'yaml';
import { Adventure, artworkLayout, loadGame, matches, type Game, type World, type Intent } from ${JSON.stringify(manifest.name)};

const require = createRequire(import.meta.url);
const root = dirname(require.resolve(${JSON.stringify(`${manifest.name}/package.json`)}));
const game: Game = loadGame(parse(readFileSync(join(root, 'dist/games/glasshouse/game.yaml'), 'utf8')));
assert.equal(artworkLayout(game.scenes[game.start]!).width, 320);
const adventure = new Adventure(game);
const before: World = adventure.world;
assert.equal(before.variables.bloomed, false);
const water: Intent = { verb: 'use', target: 'flower', item: 'rain' };
adventure.interact(water);
assert.equal(matches([{ kind: 'state', key: 'bloomed', equals: true }], adventure.world), true);
assert.deepEqual(adventure.world.inventory, []);
adventure.interact({ verb: 'interact', target: 'gate' });
assert.equal(adventure.world.ending, 'end');
const restored = new Adventure(game);
restored.restore(adventure.save());
assert.deepEqual(restored.world, adventure.world);
assert.throws(() => loadGame({ ...game, start: 'missing' }), /unknown reference/);
// @ts-expect-error Item-use intents must require an item in the published types.
const invalid: Intent = { verb: 'use', target: 'flower' };
void invalid;
console.log('Packed ESM, public types, YAML game, rules, and save round-trip passed.');
`);
  execFileSync(process.execPath, [join(consumer, 'node_modules/typescript/bin/tsc'), '-p', join(consumer, 'tsconfig.json')], { cwd: consumer, stdio: 'inherit' });
  execFileSync(process.execPath, [join(consumer, 'out/consumer.js')], { cwd: consumer, stdio: 'inherit' });
  await mkdir(join(root, 'artifacts'), { recursive: true });
  await copyFile(join(work, packed.filename), artifact);
  process.stdout.write(`Verified ${packed.name}@${packed.version}: ${packed.files.length} files, ${packed.size} bytes. Artifact: artifacts/package.tgz\n`);
} finally {
  await rm(work, { recursive: true, force: true });
}
