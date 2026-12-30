import { closeSync, constants, fstatSync, lstatSync, mkdirSync, openSync, readSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { z } from 'zod';
import { maxPNG, normalize } from './generate.js';
import type { Kind } from './library.js';

export const sourceFields = {
  png: z.string().max(12_000_000).optional(),
  inboxFile: z.string().max(123).optional().describe('Stdio only. Simple PNG filename in the Wayfarer inbox.'),
  crop: z.strictObject({
    x: z.int().nonnegative(), y: z.int().nonnegative(), width: z.int().positive(), height: z.int().positive(),
  }).optional().describe('Crop rectangle in original pixels from the top left.'),
  removeBackground: z.boolean().optional().describe('Clear a solid backdrop connected to the top left of the crop.'),
  palette: z.array(z.string().regex(/^#[0-9a-fA-F]{6}$/)).min(1).max(32).optional(),
  spriteSheet: z.boolean().optional().describe('Import five equal-width character poses in one row.'),
};
const sourceSchema = z.strictObject(sourceFields);
export type Source = z.infer<typeof sourceSchema>;

export function ensureInbox() {
  const home = resolve(process.env.WAYFARER_HOME || resolve(homedir(), '.wayfarer'));
  const folder = join(home, 'inbox');
  mkdirSync(folder, { recursive: true, mode: 0o700 });
  if (!lstatSync(folder).isDirectory()) throw new Error('Expected a Wayfarer inbox directory without symlinks.');
  return folder;
}

function readInbox(name: string) {
  if (!/^[a-z0-9][a-z0-9_-]{0,118}\.png$/i.test(name) || /^(con|prn|aux|nul|com\d|lpt\d)\./i.test(name))
    throw new Error('Use a simple PNG inbox filename, such as lamp-1.png.');
  // Compare the opened file with the checked entry. Never follow a symlink or
  // read from a device, pipe or hard link. Bound the read even if the file grows.
  try {
    const folder = ensureInbox();
    const path = join(folder, name);
    const before = lstatSync(folder);
    const file = lstatSync(path);
    if (!before.isDirectory() || !file.isFile() || file.nlink !== 1 || file.size > maxPNG) throw new Error();
    const fd = openSync(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
    try {
      const opened = fstatSync(fd);
      const after = lstatSync(folder);
      if (opened.dev !== file.dev || opened.ino !== file.ino || opened.nlink !== 1 || opened.size !== file.size ||
          before.dev !== after.dev || before.ino !== after.ino || !after.isDirectory()) throw new Error();
      const bytes = Buffer.alloc(file.size);
      for (let pos = 0; pos < bytes.length;) {
        const n = readSync(fd, bytes, pos, bytes.length - pos, pos);
        if (!n) throw new Error();
        pos += n;
      }
      return bytes.toString('base64');
    } finally { closeSync(fd); }
  } catch {
    throw new Error('Cannot read inbox file. Supply a regular PNG up to 8 MiB without links.');
  }
}

export function ingest(source: Source, kind: Kind, local: boolean) {
  const { png, inboxFile, ...options } = sourceSchema.parse(source);
  if ((png === undefined) === (inboxFile === undefined)) throw new Error('Supply exactly one of png or inboxFile.');
  if (inboxFile !== undefined && !local) throw new Error('Inbox files require a local stdio server.');
  return normalize(png ?? readInbox(inboxFile!), kind, options);
}
