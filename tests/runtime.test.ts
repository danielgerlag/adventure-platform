import { describe, expect, it } from 'vitest';
import { demo, example } from './fixtures';
import { loadGame, type Game } from '../src/engine/model';
import { Adventure, matches } from '../src/engine/runtime';

const create = () => new Adventure(loadGame(demo));
function withRule(change: (game: Game) => void): Adventure {
  const game = loadGame(demo);
  change(game);
  return new Adventure(loadGame(game));
}

describe('rule contracts', () => {
  it('uses opt-in sensory rules and their game-defined fallbacks', () => {
    const engine = create();
    engine.interact({ verb: 'smell', target: 'locker' });
    expect(engine.trace?.outcome).toBe('Matched smell-locker');
    expect(engine.world.log.at(-1)?.text).toBe(demo.text['dock.lockerSmell']);
    engine.interact({ verb: 'smell', target: 'shuttle' });
    expect(engine.world.log.at(-1)?.text).toBe(demo.text['fallback.smell']);
    engine.interact({ verb: 'taste', target: 'locker' });
    expect(engine.world.log.at(-1)?.text).toBe(demo.text['fallback.taste']);
    expect(engine.world.inventory).toEqual([]);
  });

  it.each(['smell', 'taste'] as const)('rejects disabled %s without changing the world', verb => {
    const engine = new Adventure(loadGame(example));
    const before = engine.save();
    expect(() => engine.interact({ verb, target: 'flower' })).toThrow(`does not enable the ${verb} action`);
    expect(() => engine.interact({ verb, target: null })).toThrow(`does not enable the ${verb} action`);
    expect(engine.save()).toBe(before);
  });

  it('looks at the background without moving or matching an object rule', () => {
    const engine = create();
    const before = engine.world;
    engine.interact({ verb: 'look', target: null });
    expect(engine.world).toMatchObject({ position: before.position, inventory: before.inventory, variables: before.variables });
    expect(engine.world.log.at(-1)?.text).toBe(engine.text(engine.scene.description));
    expect(engine.trace).toMatchObject({ intent: 'look (scene)', candidates: [] });
  });

  it.each(['interact', 'talk', 'smell', 'taste'] as const)('uses the %s fallback on the background without walking', verb => {
    const engine = create();
    const before = engine.world.position;
    engine.interact({ verb, target: null });
    expect(engine.world.position).toEqual(before);
    expect(engine.world.log.at(-1)?.text).toBe(demo.text[`fallback.${verb}`]);
    expect(engine.trace?.candidates).toEqual([]);
  });

  it('requires ownership for background item use and does not consume an owned item', () => {
    const engine = create();
    const before = engine.save();
    expect(() => engine.interact({ verb: 'use', item: 'multitool', target: null })).toThrow('do not own');
    expect(engine.save()).toBe(before);
    engine.interact({ verb: 'interact', target: 'locker' });
    engine.interact({ verb: 'use', item: 'multitool', target: null });
    expect(engine.world.inventory).toEqual(['multitool']);
    expect(engine.world.log.at(-1)?.text).toBe(demo.text['fallback.use']);
  });

  it('picks up an item once and falls back to the empty-object rule afterwards', () => {
    const engine = create();
    engine.interact({ verb: 'interact', target: 'locker' });
    expect(engine.world.inventory).toEqual(['multitool']);
    engine.interact({ verb: 'interact', target: 'locker' });
    expect(engine.world.inventory).toEqual(['multitool']);
    expect(engine.world.log.at(-1)?.text).toContain('empty');
  });

  it('does not use an unowned item', () => {
    const engine = create();
    const before = engine.save();
    expect(() => engine.interact({ verb: 'use', item: 'fuse', target: 'shuttle' })).toThrow('do not own');
    expect(engine.save()).toBe(before);
  });

  it('keeps owned items on unsupported uses and records the fallback', () => {
    const engine = create();
    engine.interact({ verb: 'interact', target: 'locker' });
    engine.interact({ verb: 'use', item: 'multitool', target: 'shuttle' });
    expect(engine.world.inventory).toEqual(['multitool']);
    expect(engine.trace?.outcome).toBe('Fallback: fallback.use');
  });

  it('rejects unavailable objects', () => {
    const engine = withRule(game => {
      const locker = game.scenes['dock']?.objects['locker'];
      if (!locker) throw new Error('Missing fixture');
      locker.visibleWhen = [{ kind: 'state', key: 'power', equals: true }];
    });
    expect(() => engine.interact({ verb: 'interact', target: 'locker' })).toThrow('Unavailable target');
  });

  it('rejects equally ranked winners without applying either', () => {
    const engine = withRule(game => {
      game.scenes['dock']?.rules.push({
        id: 'conflict', on: { verb: 'interact', target: 'locker' }, when: [], priority: 0,
        then: [{ kind: 'say', text: 'dock.empty' }],
      });
    });
    const before = engine.save();
    expect(() => engine.interact({ verb: 'interact', target: 'locker' })).toThrow('Ambiguous rules');
    expect(engine.save()).toBe(before);
    expect(engine.trace?.outcome).toContain('no changes');
  });

  it('chooses explicit priority, not array order', () => {
    const engine = withRule(game => {
      game.scenes['dock']?.rules.push({
        id: 'override', on: { verb: 'interact', target: 'locker' }, when: [], priority: 5,
        then: [{ kind: 'say', text: 'dock.empty' }],
      });
    });
    engine.interact({ verb: 'interact', target: 'locker' });
    expect(engine.world.inventory).toEqual([]);
    expect(engine.trace?.outcome).toBe('Matched override');
  });

  it('rolls back all state actions if a later action fails', () => {
    const engine = withRule(game => {
      const dock = game.scenes['dock'];
      if (!dock) throw new Error('Missing fixture');
      dock.rules = [{
        id: 'invalid-transaction', on: { verb: 'interact', target: 'locker' }, priority: 0, when: [],
        then: [{ kind: 'set', key: 'power', value: true }, { kind: 'give', item: 'multitool' }, { kind: 'remove', item: 'fuse' }],
      }];
    });
    const before = engine.save();
    expect(() => engine.interact({ verb: 'interact', target: 'locker' })).toThrow('unowned');
    expect(engine.save()).toBe(before);
  });

  it('enters destinations at their spawn and tracks unique visits', () => {
    const engine = create();
    engine.interact({ verb: 'interact', target: 'maintenance' });
    expect(engine.world.scene).toBe('maintenance');
    expect(engine.world.position).toEqual(engine.scene.spawn);
    engine.interact({ verb: 'interact', target: 'dock' });
    expect(engine.world.visited).toEqual(['dock', 'maintenance']);
  });

  it('does not allow external mutation through a world snapshot', () => {
    const engine = create();
    const snapshot = engine.world;
    snapshot.inventory.push('fuse');
    snapshot.variables['power'] = true;
    expect(engine.world.inventory).toEqual([]);
    expect(engine.world.variables['power']).toBe(false);
  });

  it('blocks scene actions during dialogue and rechecks choice conditions', () => {
    const engine = create();
    engine.interact({ verb: 'interact', target: 'concourse' });
    engine.interact({ verb: 'talk', target: 'clerk' });
    expect(engine.world.dialogue).toBe('pip');
    expect(() => engine.interact({ verb: 'interact', target: 'dock' })).toThrow('conversation');
    expect(() => engine.choose('thanks')).toThrow('Unavailable dialogue choice');
    engine.choose('power');
    expect(engine.world.dialogue).toBeNull();
    expect(engine.world.log.at(-1)?.speaker).toBe('PIP-9');
    expect(engine.world.log.at(-1)?.text).toContain('backup power');
  });
});

describe('portable saves', () => {
  it('restores version-one saves made before optional verbs and larger player sprites', () => {
    const legacy = loadGame(demo);
    legacy.extraVerbs = [];
    legacy.player.frameWidth = 16;
    legacy.player.frameHeight = 28;
    for (const scene of Object.values(legacy.scenes))
      scene.rules = scene.rules.filter(rule => rule.on.verb !== 'smell' && rule.on.verb !== 'taste');
    const original = new Adventure(loadGame(legacy));
    original.interact({ verb: 'interact', target: 'locker' });
    original.move({ x: 150, y: 175 });
    const upgraded = create();
    upgraded.restore(original.save());
    expect(upgraded.world).toEqual(original.world);
    upgraded.interact({ verb: 'smell', target: 'locker' });
    expect(upgraded.trace?.outcome).toBe('Matched smell-locker');
  });

  it('round-trips position, inventory, state, journal, and open dialogue', () => {
    const engine = create();
    engine.interact({ verb: 'interact', target: 'locker' });
    engine.interact({ verb: 'interact', target: 'concourse' });
    engine.move({ x: 150, y: 175 });
    engine.interact({ verb: 'talk', target: 'clerk' });
    const restored = create();
    restored.restore(engine.save());
    expect(restored.world).toEqual(engine.world);
  });

  it.each([
    ['wrong game', (engine: Adventure) => engine.save().replace('"game":"last-shift"', '"game":"different"')],
    ['wrong game version', (engine: Adventure) => engine.save().replace('"gameVersion":1', '"gameVersion":9')],
    ['invalid format', (engine: Adventure) => engine.save().replace('"wayfarer-save"', '"something-else"')],
    ['unknown scene', (engine: Adventure) => engine.save().replace('"scene":"dock"', '"scene":"missing"')],
    ['prototype scene', (engine: Adventure) => engine.save().replace('"scene":"dock"', '"scene":"constructor"')],
    ['outside position', (engine: Adventure) => engine.save().replace('"x":106', '"x":-900')],
    ['wrong state type', (engine: Adventure) => engine.save().replace('"power":false', '"power":"true"')],
    ['missing state key', (engine: Adventure) => engine.save().replace('"power":false,', '')],
    ['extra state key', (engine: Adventure) => engine.save().replace('"power":false', '"power":false,"extra":true')],
    ['unknown inventory', (engine: Adventure) => engine.save().replace('"inventory":[]', '"inventory":["missing"]')],
    ['duplicate inventory', (engine: Adventure) => engine.save().replace('"inventory":[]', '"inventory":["fuse","fuse"]')],
    ['unknown dialogue', (engine: Adventure) => engine.save().replace('"dialogue":null', '"dialogue":"missing"')],
    ['unknown ending', (engine: Adventure) => engine.save().replace('"ending":null', '"ending":"missing"')],
    ['invalid visits', (engine: Adventure) => engine.save().replace('"visited":["dock"]', '"visited":[]')],
    ['malformed JSON', () => '{not a save'],
  ])('rejects %s without altering the live playthrough', (_, corrupt) => {
    const engine = create();
    const before = engine.save();
    expect(() => engine.restore(corrupt(engine))).toThrow();
    expect(engine.save()).toBe(before);
  });
});

describe('complete games through the generic runtime', () => {
  it('finishes Last Shift without domain-specific engine behavior', () => {
    const engine = create();
    engine.interact({ verb: 'interact', target: 'locker' });
    engine.interact({ verb: 'interact', target: 'maintenance' });
    engine.interact({ verb: 'use', target: 'cabinet', item: 'multitool' });
    engine.interact({ verb: 'use', target: 'panel', item: 'fuse' });
    expect(engine.world.inventory).toEqual(['multitool']);
    engine.interact({ verb: 'interact', target: 'dock' });
    engine.interact({ verb: 'interact', target: 'concourse' });
    engine.interact({ verb: 'interact', target: 'dispenser' });
    engine.interact({ verb: 'use', target: 'clerk', item: 'tea' });
    engine.interact({ verb: 'interact', target: 'observatory' });
    engine.interact({ verb: 'use', target: 'terminal', item: 'pass' });
    engine.interact({ verb: 'interact', target: 'concourse' });
    engine.interact({ verb: 'interact', target: 'dock' });
    engine.interact({ verb: 'interact', target: 'shuttle' });
    expect(engine.world.ending).toBe('ending');
    expect(engine.game.objectives.every(objective => matches(objective.when, engine.world))).toBe(true);
    expect(() => engine.interact({ verb: 'look', target: 'shuttle' })).toThrow('ended');
  });

  it('finishes an unrelated garden game with the same runtime', () => {
    const engine = new Adventure(loadGame(example));
    engine.interact({ verb: 'interact', target: 'gate' });
    expect(engine.world.ending).toBeNull();
    engine.interact({ verb: 'use', item: 'rain', target: 'flower' });
    expect(engine.world.inventory).toEqual([]);
    engine.interact({ verb: 'interact', target: 'gate' });
    expect(engine.world.ending).toBe('end');
  });
});

describe('movement boundaries', () => {
  it('locks movement until the player leaves dialogue', () => {
    const engine = create();
    engine.interact({ verb: 'interact', target: 'concourse' });
    engine.interact({ verb: 'talk', target: 'clerk' });
    const talking = engine.save();
    expect(() => engine.move({ x: 150, y: 175 })).toThrow('conversation');
    expect(engine.save()).toBe(talking);
    engine.leaveDialogue();
    engine.move({ x: 150, y: 175 });
  });

  it('locks movement after the ending', () => {
    const garden = new Adventure(example);
    garden.interact({ verb: 'use', target: 'flower', item: 'rain' });
    garden.interact({ verb: 'interact', target: 'gate' });
    const complete = garden.save();
    expect(() => garden.move({ x: 150, y: 175 })).toThrow('ended');
    expect(garden.save()).toBe(complete);
  });

  it('keeps saves portable for points with extra UI metadata', () => {
    const engine = create();
    const destination = { x: 150, y: 175, label: 'North door' };
    engine.move(destination);
    const restored = create();
    restored.restore(engine.save());
    expect(restored.world.position).toEqual({ x: 150, y: 175 });
  });
});
