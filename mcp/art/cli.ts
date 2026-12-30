import { readFileSync, statSync, writeFileSync } from 'node:fs';
import { z } from 'zod';
import { kinds, manifest, type Library } from './library.js';
import { normalize } from './generate.js';
import { packs } from './packs.js';

function read(path: string, max: number) {
  const file = statSync(path);
  if (!file.isFile() || file.size > max) throw new Error('Expected a regular file within the size limit.');
  return readFileSync(path);
}

export function artCommand(art: Library, args: string[]) {
  const [command, arg, kind, license, author] = args;
  if (command === 'list' && !arg) return art.list();
  if (command === 'search') return art.search(args.slice(1).join(' '));
  if (command === 'install' && arg && !kind) {
    if (packs.some(p => p === arg)) return { pack: arg, bundled: true };
    return art.install(JSON.parse(read(arg, 16_000_000).toString('utf8')));
  }
  if (command === 'import' && arg && kind && license && author && args.length === 5) {
    const type = z.enum(kinds).parse(kind);
    const data = normalize(read(arg, 8388608).toString('base64'), type);
    const name = arg.split(/[\\/]/).pop()!.slice(0,100);
    return art.save({ name, kind: type, license, author, version:'1.0.0', pack:'imports', tags:'' }, data);
  }
  if (command === 'pack' && arg && kind && license && author) {
    const [, pack, version, file, ...paths] = args;
    if (paths.length > 128) throw new Error('A pack can include up to 128 images.');
    const first = art.read(paths[0]!);
    const assets = paths.map(path => {
      const entry = art.read(path);
      if (!path.endsWith('.png') || entry.license !== first.license || entry.author !== first.author)
        throw new Error('Choose PNGs with matching author and license.');
      return { name: entry.name, kind: entry.kind, tags: entry.tags, png: entry.data };
    });
    const data = JSON.stringify(manifest.parse({ pack, version, author: first.author, license: first.license, assets }));
    if (Buffer.byteLength(data) > 16_000_000) throw new Error('Pack exceeds 16 MB.');
    writeFileSync(file!, data, {flag:'wx'});
    return { file, count: assets.length };
  }
  if (command === 'export' && arg && kind && !license) {
    const image = art.read(arg);
    writeFileSync(kind, Buffer.from(image.data, arg.endsWith('.png') ? 'base64' : 'utf8'), {flag:'wx'});
    return { file: kind, license: image.license, author: image.author };
  }
  throw new Error('Use art list | search <words> | install <pack.json or built-in name> | import <file.png> <kind> <license> <author> | pack <name> <version> <file.json> <paths...> | export <asset path> <file>');
}
