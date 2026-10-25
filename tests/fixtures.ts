import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { catalogSchema, parseYaml } from '../src/content.js';
import { loadGame } from '../src/engine/model';

export function readContent(path: string): unknown {
  return parseYaml(readFileSync(resolve('public', path), 'utf8'), path).toJS();
}

export const demo = loadGame(readContent('games/last-shift/game.yaml'));
export const example = loadGame(readContent('games/glasshouse/game.yaml'));
export const catalog = catalogSchema.parse(readContent('games/catalog.yaml'));
