import { describe, expect, it } from 'vitest';
import { demo, example } from './fixtures';
import { loadGame, type Action, type Cutscene, type Game } from '../src/engine/model';
import { Adventure } from '../src/engine/runtime';

function fixture(actions: Action[] = [{ kind: 'cutscene', cutscene: 'probe' }]): Game {
  const game = loadGame(demo);
  game.cutscenes['probe'] = {
    title: 'A test sequence',
    steps: [
      { kind: 'shot', scene: 'dock', player: { x: 46, y: 165 } },
      { kind: 'caption', text: 'dock.tool', speaker: 'Mara', duration: 800 },
      { kind: 'walk', to: { x: 180, y: 175 } },
      { kind: 'shot', scene: 'concourse', player: { x: 44, y: 177 } },
      { kind: 'walk', to: { x: 150, y: 178 } },
    ],
  };
  const dock = game.scenes['dock'];
  if (!dock) throw new Error('Missing dock fixture');
  dock.rules = [{ id: 'probe', on: { verb: 'interact', target: 'locker' }, when: [], priority: 0, then: actions }];
  return game;
}

describe('cutscene definitions', () => {
  it('keeps packages without cutscenes compatible and validates the demo sequences', () => {
    expect(loadGame(example).cutscenes).toEqual({});
    expect(Object.keys(loadGame(demo).cutscenes)).toEqual(['power-restored', 'departure']);
  });

  it('requires an initial shot and rejects nested or state-changing steps', () => {
    for (const steps of [
      [],
      [{ kind: 'wait', duration: 100 }],
      [{ kind: 'shot', scene: 'dock', player: { x: 46, y: 165 } }, { kind: 'set', key: 'power', value: true }],
      [{ kind: 'shot', scene: 'dock', player: { x: 46, y: 165 } }, { kind: 'cutscene', cutscene: 'probe' }],
    ]) expect(() => loadGame({ ...fixture(), cutscenes: { probe: { title: 'Invalid', steps } } })).toThrow();
  });

  it.each([
    ['unknown scene', (cutscene: Cutscene) => { cutscene.steps[0].scene = 'missing'; }, 'unknown reference'],
    ['inherited scene name', (cutscene: Cutscene) => { cutscene.steps[0].scene = 'constructor'; }, 'unknown reference'],
    ['invalid starting point', (cutscene: Cutscene) => { cutscene.steps[0].player.y = 20; }, 'Shot outside walkable polygon'],
    ['invalid walk destination', (cutscene: Cutscene) => { cutscene.steps.push({ kind: 'walk', to: { x: 900, y: 175 } }); }, 'Cutscene walk outside walkable polygon'],
    ['unknown caption', (cutscene: Cutscene) => { cutscene.steps.push({ kind: 'caption', text: 'missing', speaker: 'Narrator', duration: 100 }); }, 'unknown reference'],
    ['negative wait', (cutscene: Cutscene) => { cutscene.steps.push({ kind: 'wait', duration: -1 }); }, undefined],
    ['excessive duration', (cutscene: Cutscene) => { cutscene.steps.push({ kind: 'caption', text: 'dock.tool', speaker: 'Narrator', duration: 30_001 }); }, undefined],
    ['excessive steps', (cutscene: Cutscene) => { for (let i = 0; i < 100; i++) cutscene.steps.push({ kind: 'wait', duration: 1 }); }, 'at most 100 steps'],
  ] as const)('rejects %s', (_, change, message) => {
    const game = fixture();
    const cutscene = game.cutscenes['probe'];
    if (!cutscene) throw new Error('Missing sequence fixture');
    change(cutscene);
    expect(() => loadGame(game)).toThrow(message);
  });

  it('checks each walk against the most recent shot, not the game starting scene', () => {
    const game = fixture();
    const cutscene = game.cutscenes['probe'];
    if (!cutscene) throw new Error('Missing sequence fixture');
    cutscene.steps.push({ kind: 'walk', to: { x: 44, y: 157 } });
    expect(() => loadGame(game)).toThrow('Cutscene walk outside walkable polygon');
    cutscene.steps.push({ kind: 'shot', scene: 'dock', player: { x: 44, y: 157 } });
    cutscene.steps.splice(-2, 1);
    expect(() => loadGame(game)).not.toThrow();
  });

  it('rejects unknown cutscenes in both rule and dialogue actions', () => {
    expect(() => loadGame(fixture([{ kind: 'cutscene', cutscene: 'missing' }]))).toThrow('cutscene: unknown reference');
    const game = fixture();
    game.dialogues['probe'] = { speaker: 'Mara', prompt: 'dock.tool', choices: [
      { id: 'watch', label: 'Watch', when: [], then: [{ kind: 'cutscene', cutscene: 'missing' }] },
    ] };
    expect(() => loadGame(game)).toThrow('cutscene: unknown reference');
  });
});

describe('cutscene state boundaries', () => {
  it('returns ordered effects while committing the complete puzzle outcome synchronously', () => {
    const engine = new Adventure(loadGame(fixture([
      { kind: 'give', item: 'multitool' },
      { kind: 'sound', cue: 'click' },
      { kind: 'cutscene', cutscene: 'probe' },
      { kind: 'set', key: 'power', value: true },
      { kind: 'go', scene: 'maintenance' },
      { kind: 'animate', duration: 50 },
      { kind: 'end', text: 'ending' },
    ])));
    expect(engine.interact({ verb: 'interact', target: 'locker' })).toEqual([
      { kind: 'sound', cue: 'click' },
      { kind: 'cutscene', cutscene: 'probe' },
      { kind: 'animate', duration: 50 },
    ]);
    expect(engine.world).toMatchObject({ scene: 'maintenance', position: engine.scene.spawn, inventory: ['multitool'], variables: { power: true }, ending: 'ending' });
    const restored = new Adventure(engine.game);
    restored.restore(engine.save());
    expect(restored.world).toEqual(engine.world);
    expect(engine.save()).not.toContain('cutscene');
  });

  it('does not turn cinematic shots, walking, or captions into saved world changes', () => {
    const engine = new Adventure(loadGame(fixture()));
    const before = engine.save();
    expect(engine.interact({ verb: 'interact', target: 'locker' })).toEqual([{ kind: 'cutscene', cutscene: 'probe' }]);
    expect(engine.save()).toBe(before);
  });

  it('rolls back a later invalid action without leaking a cutscene or a partial reward', () => {
    const engine = new Adventure(loadGame(fixture([
      { kind: 'give', item: 'multitool' },
      { kind: 'cutscene', cutscene: 'probe' },
      { kind: 'remove', item: 'fuse' },
    ])));
    const before = engine.save();
    expect(() => engine.interact({ verb: 'interact', target: 'locker' })).toThrow('unowned');
    expect(engine.save()).toBe(before);
  });

  it('returns cutscene effects from dialogue choices without keeping the old dialogue open', () => {
    const game = fixture([{ kind: 'dialogue', dialogue: 'probe' }]);
    game.dialogues['probe'] = { speaker: 'Mara', prompt: 'dock.tool', choices: [
      { id: 'watch', label: 'Watch', when: [], then: [{ kind: 'cutscene', cutscene: 'probe' }, { kind: 'give', item: 'multitool' }] },
    ] };
    const engine = new Adventure(loadGame(game));
    engine.interact({ verb: 'interact', target: 'locker' });
    expect(engine.choose('watch')).toEqual([{ kind: 'cutscene', cutscene: 'probe' }]);
    expect(engine.world.dialogue).toBeNull();
    expect(engine.world.inventory).toEqual(['multitool']);
  });
});
