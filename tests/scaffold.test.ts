import { afterEach, describe, expect, it } from 'vitest';
import { cp, mkdir, mkdtemp, readFile, readdir, rm, symlink, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { execFileSync } from 'node:child_process';
import { loadGame } from '../src/engine/model';
import { parseYaml } from '../src/content.js';

const fixtures: string[] = [];
async function fixture(): Promise<string> {
  const root = await mkdtemp(join(tmpdir(), 'wayfarer-fixture-'));
  fixtures.push(root);
  await mkdir(join(root, 'scripts'));
  await mkdir(join(root, 'src'));
  await cp('src/content.js', join(root, 'src/content.js'));
  await writeFile(join(root, 'package.json'), '{"type":"module"}');
  await symlink(resolve('node_modules'), join(root, 'node_modules'), 'dir');
  await cp('scripts/create-game.mjs', join(root, 'scripts/create-game.mjs'));
  await cp('scripts/build-art.mjs', join(root, 'scripts/build-art.mjs'));
  await cp('scripts/art', join(root, 'scripts/art'), { recursive: true });
  await cp('public/games', join(root, 'public/games'), { recursive: true });
  return root;
}
afterEach(async () => {
  for (const root of fixtures.splice(0)) await rm(root, { recursive: true, force: true });
});
describe('authoring tools', () => {
  it('creates a valid independent game and refuses to overwrite it', async () => {
    const root = await fixture();
    const command = join(root, 'scripts/create-game.mjs');
    execFileSync(process.execPath, [command, 'new-world', 'New World']);
    const path = join(root, 'public/games/new-world/game.yaml');
    const original = await readFile(path, 'utf8');
    expect(loadGame(parseYaml(original, path).toJS()).id).toBe('new-world');
    const catalogBefore = await readFile(join(root, 'public/games/catalog.yaml'), 'utf8');
    expect(catalogBefore).toContain('games/new-world/game.yaml');
    expect(() => execFileSync(process.execPath, [command, 'new-world', 'Overwrite'], { stdio: 'pipe' })).toThrow();
    expect(await readFile(path, 'utf8')).toBe(original);
    expect(await readFile(join(root, 'public/games/catalog.yaml'), 'utf8')).toBe(catalogBefore);
  });
  it('preserves author comments and quotes YAML-sensitive titles', async () => {
    const root = await fixture();
    const catalogPath = join(root, 'public/games/catalog.yaml');
    const templatePath = join(root, 'public/games/glasshouse/game.yaml');
    await writeFile(catalogPath, `# Keep the featured game first.\n${await readFile(catalogPath, 'utf8')}`);
    await writeFile(templatePath, `# Customize this room.\n${await readFile(templatePath, 'utf8')}`);
    const title = 'New World: the #1 adventure';
    execFileSync(process.execPath, [join(root, 'scripts/create-game.mjs'), 'new-world', title]);
    const source = await readFile(join(root, 'public/games/new-world/game.yaml'), 'utf8');
    expect(source).toContain('# Customize this room.');
    expect(loadGame(parseYaml(source, 'new-world/game.yaml').toJS()).title).toBe(title);
    expect(await readFile(catalogPath, 'utf8')).toContain('# Keep the featured game first.');
  });
  it('rejects malformed catalog YAML without creating a partial game', async () => {
    const root = await fixture();
    const path = join(root, 'public/games/catalog.yaml');
    const source = '- id: glasshouse\n  id: duplicate\n';
    await writeFile(path, source);
    expect(() => execFileSync(process.execPath, [join(root, 'scripts/create-game.mjs'), 'new-world', 'New World'], { stdio: 'pipe' })).toThrow(/Invalid YAML in catalog.yaml/);
    expect(await readFile(path, 'utf8')).toBe(source);
    expect(await readdir(join(root, 'public/games'))).not.toContain('new-world');
    expect(await readdir(join(root, 'public/games'))).not.toContain('.catalog.lock');
  });
  it('rejects traversal and concurrent catalog writers', async () => {
    const root = await fixture();
    const command = join(root, 'scripts/create-game.mjs');
    expect(() => execFileSync(process.execPath, [command, '../escape', 'Unsafe'], { stdio: 'pipe' })).toThrow();
    await writeFile(join(root, 'public/games/.catalog.lock'), 'test');
    expect(() => execFileSync(process.execPath, [command, 'locked-game', 'Locked'], { stdio: 'pipe' })).toThrow();
    expect(await readFile(join(root, 'public/games/.catalog.lock'), 'utf8')).toBe('test');
  });
  it('reproduces every committed artwork file byte for byte', async () => {
    const root = await fixture();
    execFileSync(process.execPath, [join(root, 'scripts/build-art.mjs')]);
    const files = (await readdir('public/art')).sort();
    expect((await readdir(join(root, 'public/art'))).sort()).toEqual(files);
    for (const file of files)
      expect((await readFile(join(root, 'public/art', file))).equals(await readFile(join('public/art', file))), file).toBe(true);
  });
});
