import { expect, it } from 'vitest';
import { checkpoints } from '../mcp/view/checkpoints';
import { Adventure } from '../src/index';
import { example } from './fixtures';

it('replays a lost acknowledgement before sending the next turn', async () => {
  const calls: [string, number][] = [];
  const save = checkpoints(4, async (snapshot, sequence) => {
    calls.push([snapshot, sequence]);
    if (calls.length === 1) throw new Error('Lost reply');
  });
  await expect(save('first')).rejects.toThrow('Lost reply');
  await save('second');
  expect(calls).toEqual([['first', 5], ['first', 5], ['second', 6]]);
});

it('keeps the newest journal entries and puzzle state when saving long Unicode text', async () => {
  const game = structuredClone(example);
  game.text.flower = '花'.repeat(4096);
  const adventure = new Adventure(game);
  for (let i = 0; i < 100; i++) adventure.interact({ verb: 'look', target: 'flower' });
  adventure.interact({ verb: 'use', target: 'flower', item: 'rain' });
  const restored = new Adventure(game);
  await checkpoints(0, async save => {
    expect(Buffer.byteLength(JSON.stringify(save))).toBeLessThanOrEqual(384_000);
    restored.restore(save);
  })(adventure.save());
  expect(restored.world.log.at(-1)).toEqual(adventure.world.log.at(-1));
  expect(restored.world.variables.bloomed).toBe(true);
  expect(restored.world.inventory).toEqual([]);
});
