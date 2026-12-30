import { createHash } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { z } from 'zod';
import { draw, packs } from './packs.js';
import { normalize } from './generate.js';

export const kinds = ['background', 'foreground', 'character', 'prop', 'icon'] as const;
export type Kind = typeof kinds[number];
export const rooms = ['garden', 'dock', 'maintenance', 'concourse', 'observatory'];
const labels = {
  background: rooms, foreground: rooms, character: ['traveller'],
  icon: ['rain', 'multitool', 'fuse', 'tea', 'pass', 'key'],
  prop: ['bloom', 'clerk', 'chest', 'lantern', 'book', 'crystal'],
};
const tags = ['magic castle medieval village', 'detective city mystery', 'station space alien', 'ghost haunted mansion',
  'pirate beach island', 'neon city hacker'];
export type Credit = { pack: string; version: string; license: string; author: string };
export type Entry = Credit & { path: string; name: string; kind: Kind; tags: string };
export type Image = Entry & { data: string };
const slug = z.string().regex(/^[a-z][a-z0-9-]{0,47}$/);
const title = z.string().trim().min(1).max(100);
export const manifest = z.strictObject({
  pack: slug.refine(value => ![...packs, 'original', 'generated', 'imports'].includes(value), 'Reserved pack name.'),
  version: z.string().regex(/^\d{1,6}\.\d{1,6}\.\d{1,6}$/), license: title, author: title,
  assets: z.array(z.strictObject({
    name: title, kind: z.enum(kinds), tags: z.string().max(160).default(''), png: z.string().max(12_000_000),
  })).min(1).max(128),
}).refine(({ assets }) => new Set(assets.map(a => a.kind + '/' + a.name)).size === assets.length, 'Duplicate artwork.');
export const standard = { author: 'Wayfarer', version: '1.0.0', license: 'MIT' };
export function builtin(pack: string, kind: Kind, variant: number) {
  const name = labels[kind][variant];
  if (!name || !packs.some(p => p === pack)) throw new Error('Unknown pack or variant.');
  return { ...standard, pack, name, kind, tags: tags[packs.findIndex(p => p === pack)]!,
    path: `art/${pack}-v1-${kind}-${name}.svg` };
}
const catalog = packs.flatMap(pack => kinds.flatMap(kind => labels[kind].map((_, i) => builtin(pack, kind, i))));
const metadata = (entry: Image): Entry => {
  const { data, ...info } = entry;
  return info;
};
export function library(db: DatabaseSync, owner: string) {
  function save(info: Omit<Entry, 'path'>, data: string, png = true) {
    const digest = createHash('sha256').update(JSON.stringify([info, data])).digest('hex');
    const path = 'art/' + digest + (png ? '.png' : '.svg');
    db.prepare('INSERT OR IGNORE INTO artwork VALUES (?,?,?,?)').run(owner, path, JSON.stringify({ ...info, path }), data);
    return { ...info, path };
  }
  function search(query = '', kind?: string, pack?: string, offset = 0) {
    const tokens = query.toLowerCase().trim().split(/\s+/);
    const custom = db.prepare('SELECT info FROM artwork WHERE owner=? ORDER BY rowid DESC').all(owner)
      .map(row => JSON.parse(String(row.info)) as Entry);
    const matches = [...custom, ...catalog].filter(a => (!kind || a.kind === kind) && (!pack || a.pack === pack)
      && tokens.every(t => [a.name,a.kind,a.tags,a.pack].join(' ').toLowerCase().includes(t)));
    return { total: matches.length, assets: matches.slice(offset, offset + 30) };
  }
  function read(path: string): Image {
    const item = catalog.find(e => e.path === path);
    if (item) return { ...item, data: draw(item.pack, item.kind, labels[item.kind].indexOf(item.name), '') };
    const row = db.prepare('SELECT info,data FROM artwork WHERE owner=? AND path=?').get(owner,path);
    if (!row) throw new Error('Unknown artwork: ' + path);
    return { ...JSON.parse(String(row.info)), data: String(row.data) };
  }
  function install(input: unknown) {
    const { assets, ...credit } = manifest.parse(input);
    const prepared = assets.map(({ png, ...entry }) => ({ entry, data: normalize(png, entry.kind) }));
    db.exec('BEGIN IMMEDIATE');
    try {
      const result = prepared.map(({ entry, data }) => save({ ...credit, ...entry }, data));
      db.exec('COMMIT');
      return result;
    } catch (error) { db.exec('ROLLBACK'); throw error; }
  }
  function list() {
    const extra = db.prepare("SELECT DISTINCT json_extract(info,'$.pack') AS pack, json_extract(info,'$.version') AS version FROM artwork WHERE owner=?").all(owner);
    return [...packs.map(pack => ({pack,version: standard.version})), ...extra];
  }
  return { search, read, save, install, list };
}
export type Library = ReturnType<typeof library>;
export function payload(images: Image[]) {
  const entries = images.map(image => [image.path, image.data]);
  if (Buffer.byteLength(JSON.stringify(entries)) > 4_000_000) throw new Error('Artwork exceeds 4 MB. Use fewer or smaller assets.');
  return { images: Object.fromEntries(entries) as Record<string,string>, credits: images.map(metadata) };
}
