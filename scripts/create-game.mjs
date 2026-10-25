import { mkdir, readFile, writeFile, rename, unlink } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { catalogSchema, parseYaml } from '../src/content.js';

const [id, title] = process.argv.slice(2);
if (!id || !/^[a-z][a-z0-9-]{0,39}$/.test(id) || !title?.trim()) {
  process.stderr.write('Usage: npm run create-game -- <lowercase-slug> "Game title"\n');
  process.exitCode = 1;
} else {
  const root = fileURLToPath(new URL('../public/games/', import.meta.url));
  const lock = `${root}.catalog.lock`;
  let ownsLock = false;
  try {
    await writeFile(lock, String(process.pid), { flag: 'wx' });
    ownsLock = true;
    const catalogDocument = parseYaml(await readFile(`${root}catalog.yaml`, 'utf8'), 'catalog.yaml');
    const catalog = catalogSchema.parse(catalogDocument.toJS());
    if (catalog.some(entry => entry.id === id)) throw new Error(`Game "${id}" already exists. No files changed.`);
    const template = parseYaml(await readFile(`${root}glasshouse/game.yaml`, 'utf8'), 'glasshouse/game.yaml');
    template.toJS();
    template.set('id', id);
    template.set('title', title.trim());
    template.set('subtitle', 'Your first adventure.');
    template.set('description', 'An editable game built with Wayfarer.');
    await mkdir(`${root}${id}`);
    await writeFile(`${root}${id}/game.yaml`, template.toString(), { flag: 'wx' });
    catalogDocument.add({ id, title: title.trim(), path: `games/${id}/game.yaml`, label: 'Your adventure' });
    await writeFile(`${root}catalog.yaml.tmp`, catalogDocument.toString());
    await rename(`${root}catalog.yaml.tmp`, `${root}catalog.yaml`);
    process.stdout.write(`Created public/games/${id}/game.yaml\nOpen your dev-server URL with ?game=${id}\nEdit the YAML and refresh. The template reuses the original Glasshouse artwork.\n`);
  } catch (error) {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
    process.exitCode = 1;
  } finally {
    if (ownsLock) await unlink(lock);
  }
}
