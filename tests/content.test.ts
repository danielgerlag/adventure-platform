import { describe, expect, it } from 'vitest';
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseYaml } from '../src/content.js';
import { loadGame } from '../src/engine/model';
import { demo, example, catalog, readContent } from './fixtures';

describe('published game packages', () => {
  it('defaults existing games to four actions and accepts opted-in sensory actions', () => {
    expect(loadGame(example).extraVerbs).toEqual([]);
    expect(loadGame(demo).extraVerbs).toEqual(['smell', 'taste']);
  });

  it.each(['smell', 'taste'] as const)('requires a fallback for enabled %s', verb => {
    const game = loadGame(demo);
    delete game.fallbacks[verb];
    expect(() => loadGame(game)).toThrow(`Missing fallback for enabled verb: ${verb}`);
  });

  it('rejects repeated or unsupported optional verbs and rules for disabled verbs', () => {
    expect(() => loadGame({ ...demo, extraVerbs: ['smell', 'smell'] })).toThrow('Duplicate extra verbs');
    expect(() => loadGame({ ...demo, extraVerbs: ['jump'] })).toThrow();
    expect(() => loadGame({ ...demo, extraVerbs: [] })).toThrow('Rule uses a disabled verb: smell');
    expect(() => loadGame({ ...demo, fallbacks: { ...demo.fallbacks, taste: 'missing' } })).toThrow('unknown reference');
  });

  it.each(catalog)('validates $title and every referenced artwork file', entry => {
    expect(entry.path).toMatch(/\.yaml$/);
    const game = loadGame(readContent(entry.path));
    expect(game.id).toBe(entry.id);
    const assets = [game.player.sprite, ...Object.values(game.items).map(item => item.icon)];
    for (const scene of Object.values(game.scenes)) {
      assets.push(scene.background);
      if (scene.foreground) assets.push(scene.foreground);
      for (const object of Object.values(scene.objects)) if (object.sprite) assets.push(object.sprite.src);
    }
    for (const asset of assets) expect(existsSync(resolve('public', asset)), asset).toBe(true);
  });

  it('rejects misspelled fields and broken references', () => {
    expect(() => loadGame({ ...demo, inventroy: [] })).toThrow();
    expect(() => loadGame({ ...demo, start: 'missing' })).toThrow('unknown reference');
    const game = loadGame(demo);
    const scene = game.scenes['dock'];
    if (!scene) throw new Error('Missing fixture');
    scene.rules.push({
      id: 'broken', on: { verb: 'interact', target: 'missing' }, when: [], priority: 0,
      then: [{ kind: 'set', key: 'undeclared', value: 17 }],
    });
    expect(() => loadGame(game)).toThrow('Invalid game');
  });

  it('rejects out-of-bounds hotspots and unreachable approaches', () => {
    const game = loadGame(demo);
    const object = game.scenes['dock']?.objects['locker'];
    if (!object) throw new Error('Missing fixture');
    object.approach = { x: 2000, y: 3000 };
    object.bounds = [-20, 0, 30, 10];
    expect(() => loadGame(game)).toThrow('Unreachable approach');
    expect(() => loadGame(game)).toThrow('Hotspot outside scene');
  });

  it('keeps YAML examples in documentation parseable', () => {
    let examples = 0;
    const paths = ['README.md', ...readdirSync('docs').filter(name => name.endsWith('.md')).map(name => `docs/${name}`)];
    for (const name of paths) {
      const source = readFileSync(name, 'utf8');
      expect(source, name).not.toMatch(/game\.json|catalog\.json|View game JSON/);
      for (const match of source.matchAll(/```yaml\n([\s\S]*?)\n```/g)) {
        const block = match[1];
        if (block === undefined) throw new Error(`Invalid code block in ${name}`);
        expect(() => parseYaml(block, name).toJS(), name).not.toThrow();
        examples++;
      }
    }
    expect(examples).toBeGreaterThan(0);
  });
});
