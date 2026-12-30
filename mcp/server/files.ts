import { readdirSync, readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';
import { zipSync, strToU8 } from 'fflate';
import { parse, stringify } from 'yaml';
import { loadGame, type Game } from '../../src/index.js';

const site = fileURLToPath(new URL('./site/', import.meta.url));
export const player = readFileSync(new URL('./player.html', import.meta.url), 'utf8');
const template = (name: string) => loadGame(parse(readFileSync(join(site, 'games', name, 'game.yaml'), 'utf8')));
export const templates = { glasshouse: template('glasshouse'), 'last-shift': template('last-shift') };
export const kits = { ...templates.glasshouse.scenes, ...templates['last-shift'].scenes };
export const slots = Object.fromEntries(Object.entries(kits).map(([id, scene]) => [id, Object.keys(scene.objects)]));
export const assets = readdirSync(join(site, 'art')).filter(name => name.endsWith('.svg')).map(name => 'art/' + name);

export function checkAssets(game: Game) {
  const paths = [game.player.sprite, ...Object.values(game.items).map(item => item.icon)];
  for (const scene of Object.values(game.scenes)) {
    paths.push(scene.background);
    if (scene.foreground) paths.push(scene.foreground);
    for (const object of Object.values(scene.objects)) if (object.sprite) paths.push(object.sprite.src);
  }
  for (const path of paths) if (!assets.includes(path)) throw new Error('Unknown artwork: ' + path);
}

// Only ship this project's catalog and YAML. Keep the bundled docs, licenses and art.
function archive(game: Game) {
  const files: Record<string, Uint8Array> = {};
  for (const entry of readdirSync(site, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile()) continue;
    const path = join(entry.parentPath, entry.name);
    const key = path.slice(site.length).replaceAll('\\', '/');
    if (!key.startsWith('games/')) files[key] = readFileSync(path);
  }
  const path = 'games/' + game.id + '/game.yaml';
  files[path] = strToU8(stringify(game));
  files['games/catalog.yaml'] = strToU8(stringify([{ id: game.id, title: game.title, path, label: 'Adventure' }]));
  return Buffer.from(zipSync(files, { level: 4 }));
}

function preview(game: Game, save?: string) {
  const data = Buffer.from(JSON.stringify({ game, save, sequence: 0 })).toString('base64');
  return player.replace('<!--wayfarer-preview-->', '<script type="application/json" id="wayfarer-preview">' + data + '</script>');
}

export function localExport(directory: string) {
  return (game: Game, browser = false, save?: string) => {
    const folder = join(directory, 'exports');
    mkdirSync(folder, { recursive: true, mode: 0o700 });
    const archivePath = join(folder, randomUUID() + (browser ? '.html' : '.zip'));
    writeFileSync(archivePath, browser ? preview(game, save) : archive(game), { flag: 'wx', mode: 0o600 });
    return browser ? { previewPath: archivePath } : { archivePath };
  };
}

export function downloads() {
  const links = new Map<string, { game: Game; save?: string; browser: boolean; expires: number }>();
  function issue(origin: string, game: Game, browser = false, save?: string) {
    for (const [key, value] of links) if (value.expires <= Date.now()) links.delete(key);
    if (links.size >= 128) throw new Error('Too many pending downloads. Try again later.');
    const token = randomUUID();
    const expires = Date.now() + 300_000;
    links.set(token, { game, save, browser, expires });
    return { [browser ? 'previewUrl' : 'downloadUrl']: origin + '/exports/' + token, expiresAt: new Date(expires).toISOString() };
  }
  function redeem(token: string) {
    const item = links.get(token);
    links.delete(token);
    if (item && item.expires > Date.now()) return item.browser ? preview(item.game, item.save) : archive(item.game);
  }
  return { issue, redeem };
}
